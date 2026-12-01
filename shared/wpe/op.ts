// 演算の登録（WPE Phase 1・V15-1-01、D-01：登録した演算＋レシピ。汎用の実行の仕組みは作らない）。
// 形は src/core/estimate/engine.ts の defineFormula に合わせた（id・版・params の出どころ・enough・compute）。
// 共通の前処理：値の無い点・資料不足（DS-10）・演算の品質の条件に合わない点を外し、打ち切り（D-06）は演算の扱い方に従う。
// 外した点は excluded に理由を残す。外部レビュー（12/1）で足したもの：
//   ER-02 変数の登録（shared/wpe/vars.ts）で、時間の意味・単位・細かさ・打ち切りが合わない系列を断る
//   ER-03・04 打ち切りは外すか、区間として持つ（"interval"：中央値・平均を下と上の端で出す、shared/wpe/censored.ts）
//   ER-07 実際に使ったパラメータと変数の版を結果に残す
//   ER-12 演算ごとに使える品質を決め、使った品質の数を残す
import type { Quality } from "../types";
import type { CPoint } from "./censored";
import type { Evidence, Finding, Outcome, Series, Shortage } from "./types";
import { hasV } from "./types";
import { type VarKind, varOf } from "./vars";

export interface Param {
  value: number;
  unit: string;
  /** その数の出どころ（決まりの番号・調査の名前）。 */
  basis: string;
}

/** compute が受け取る点：外す物を外したあとの、数（打ち切りを区間で持つ演算なら、その向きも）。 */
export interface Point extends CPoint {
  t: string;
}

export interface Op<P extends string = string> {
  id: string;
  version: number;
  /** A06 の段：1 は必須、2・3 は予定の型（登録はできるが、画面からは呼ばない）。 */
  stage: 1 | 2 | 3;
  label: string;
  unit: string;
  /** 受け取る系列の細かさ。 */
  grain: Series["grain"];
  /** 材料：どの変数の系列を受け取るか（登録の id。時別のどれでもよいときは "hour.*"）。依存の図（docs/wpe-map.md）の線になる。 */
  needs: readonly string[];
  /** 受け付ける時間の意味（ER-02）。円周量（風向）を平均に渡すような取り違えを断る。 */
  kinds: readonly VarKind[];
  /** 打ち切りの値の扱い（ER-03・04）：exclude＝外す（ふだん）、interval＝区間として持つ（compute が bound を見る）。 */
  censored?: "exclude" | "interval";
  /** 使える品質（ER-12）。省くと正常・準正常・現象なし。資料不足（DS-10）は、ここに書いても使わない。 */
  quality?: readonly Quality[];
  /** ほかの演算の結果を使うとき、その演算の名前（"standing.stats@1"）。登録に無い名前・循環・自分自身は試験で落とす。 */
  uses?: readonly string[];
  params: Record<P, Param>;
  /** 足りるか：足りなければ Shortage。s は元の系列（並びの位置で足りるかを決める演算のため。ER-08）。 */
  enough: (points: readonly Point[], p: Record<P, number>, s: Series) => Shortage | null;
  /** 外したあとの点から、主張の数を出す。 */
  compute: (points: readonly Point[], p: Record<P, number>, s: Series) => Finding["claim"];
}

export function defineOp<P extends string>(op: Op<P>): Op<P> {
  return op;
}

export const opName = (op: Pick<Op, "id" | "version">) => `${op.id}@${op.version}`;

const DEFAULT_QUALITY: readonly Quality[] = ["normal", "partial", "none"];

/** 外す物を外す（無い・資料不足・品質の条件・打ち切り）。 */
export function usable(s: Series, op: Pick<Op, "censored" | "quality"> = {}): { points: Point[]; evidence: Evidence[]; excluded: Finding["excluded"]; quality: Finding["quality"] } {
  const ok = new Set((op.quality ?? DEFAULT_QUALITY).filter((q) => q !== "insufficient"));
  const points: Point[] = [];
  const evidence: Evidence[] = [];
  const excluded: Finding["excluded"] = [];
  const quality: Finding["quality"] = {};
  for (const { t, val } of s.points) {
    if (!hasV(val)) excluded.push({ t, why: val.none });
    else if (val.q === "insufficient") excluded.push({ t, why: "insufficient" });
    else if (!ok.has(val.q)) excluded.push({ t, why: `quality:${val.q}` });
    else if (val.bound && op.censored !== "interval") excluded.push({ t, why: `bound:${val.bound}` });
    else {
      points.push({ t, v: val.v, ...(val.bound ? { bound: val.bound } : {}) });
      evidence.push({ key: s.key, t, v: val.v, src: val.src, q: val.q, ...(val.bound ? { bound: val.bound } : {}) });
      quality[val.q] = (quality[val.q] ?? 0) + 1;
    }
  }
  return { points, evidence, excluded, quality };
}

/** 系列が演算に合うか（ER-02）。合わなければ投げる（呼ぶ側の誤り）。 */
export function checkSeries(op: Op<string>, s: Series): void {
  const def = varOf(s.var);
  const name = opName(op);
  if (!def) throw new Error(`${name}：登録に無い変数 ${s.var}`);
  if (s.grain !== op.grain || def.grain !== op.grain) throw new Error(`${name} は ${op.grain} の系列だけ（${s.var} は ${def.grain}、系列は ${s.grain}）`);
  if (s.unit !== def.unit) throw new Error(`${name}：${s.var} の単位は ${def.unit}（系列は ${s.unit}）`);
  if (!op.kinds.includes(def.kind)) throw new Error(`${name} は ${op.kinds.join("・")} の値だけ（${s.var} は ${def.kind}）`);
  const wild = op.needs.filter((n) => n.endsWith(".*")).map((n) => n.slice(0, -1));
  if (!op.needs.includes(s.var) && !wild.some((w) => s.var.startsWith(w))) throw new Error(`${name} の材料に ${s.var} は無い`);
}

/** 演算を1回走らせる。params は登録の値に、呼ぶ側の上書きを重ねる。 */
export function run<P extends string>(op: Op<P>, s: Series, over: Partial<Record<P, number>> = {}, band?: string): Outcome {
  checkSeries(op as Op<string>, s);
  const p = Object.fromEntries(Object.entries(op.params).map(([k, v]) => [k, (over as Record<string, number>)[k] ?? (v as Param).value])) as Record<P, number>;
  const { points, evidence, excluded, quality } = usable(s, op);
  const short = op.enough(points, p, s);
  if (short) return { short, excluded };
  const from = s.points[0]?.t ?? "";
  const to = s.points[s.points.length - 1]?.t ?? "";
  const def = varOf(s.var)!;
  return {
    finding: {
      op: opName(op),
      subject: { key: s.key, from, to, ...(band ? { band } : {}) },
      claim: op.compute(points, p, s),
      evidence,
      excluded,
      params: { ...p },
      var: { id: def.id, spec: def.spec },
      quality,
      ...(s.asOf ? { asOf: s.asOf } : {}),
    },
  };
}
