// 演算の登録（WPE Phase 1・V15-1-01、D-01：登録した演算＋レシピ。汎用の実行の仕組みは作らない）。
// 形は src/core/estimate/engine.ts の defineFormula に合わせた（id・版・params の出どころ・enough・compute）。
// 共通の前処理：値の無い点・資料不足（DS-10）・打ち切り（D-06）を外し、excluded に理由を残してから compute に渡す。
import type { Evidence, Finding, Outcome, Series, Shortage } from "./types";
import { hasV } from "./types";

export interface Param {
  value: number;
  unit: string;
  /** その数の出どころ（決まりの番号・調査の名前）。 */
  basis: string;
}

/** compute が受け取る点：外す物を外したあとの、数だけ。 */
export interface Point {
  t: string;
  v: number;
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
  /** 材料：どの値の系列を受け取るか（WeatherRow の欄の名前。時別のどの欄でもよいときは "hourly"）。依存の図（V15-1-03、docs/wpe-map.md）の線になる。 */
  needs: readonly string[];
  /** ほかの演算の結果を使うとき、その演算の名前（"standing.stats@1"）。登録に無い名前・循環・自分自身は試験で落とす。 */
  uses?: readonly string[];
  /** 打ち切りの値（bound）も数に入れるか（中央値など、打ち切りに強い演算だけ）。ふだんは外す。 */
  keepBound?: boolean;
  params: Record<P, Param>;
  /** 足りるか：足りなければ Shortage。 */
  enough: (points: readonly Point[], p: Record<P, number>) => Shortage | null;
  /** 外したあとの点から、主張の数を出す。 */
  compute: (points: readonly Point[], p: Record<P, number>, s: Series) => Finding["claim"];
}

export function defineOp<P extends string>(op: Op<P>): Op<P> {
  return op;
}

export const opName = (op: Pick<Op, "id" | "version">) => `${op.id}@${op.version}`;

/** 外す物を外す（無い・資料不足・打ち切り）。 */
export function usable(s: Series, keepBound = false): { points: Point[]; evidence: Evidence[]; excluded: Finding["excluded"] } {
  const points: Point[] = [];
  const evidence: Evidence[] = [];
  const excluded: Finding["excluded"] = [];
  for (const { t, val } of s.points) {
    if (!hasV(val)) excluded.push({ t, why: val.none });
    else if (val.q === "insufficient") excluded.push({ t, why: "insufficient" });
    else if (val.bound && !keepBound) excluded.push({ t, why: `bound:${val.bound}` });
    else {
      points.push({ t, v: val.v });
      evidence.push({ key: s.key, t, v: val.v, src: val.src, q: val.q });
    }
  }
  return { points, evidence, excluded };
}

/** 演算を1回走らせる。params は登録の値に、呼ぶ側の上書きを重ねる。 */
export function run<P extends string>(op: Op<P>, s: Series, over: Partial<Record<P, number>> = {}, band?: string): Outcome {
  if (s.grain !== op.grain) throw new Error(`${opName(op)} は ${op.grain} の系列だけ（${s.grain} を渡された）`);
  const p = Object.fromEntries(Object.entries(op.params).map(([k, v]) => [k, (over as Record<string, number>)[k] ?? (v as Param).value])) as Record<P, number>;
  const { points, evidence, excluded } = usable(s, op.keepBound);
  const short = op.enough(points, p);
  if (short) return { short, excluded };
  const from = s.points[0]?.t ?? "";
  const to = s.points[s.points.length - 1]?.t ?? "";
  return { finding: { op: opName(op), subject: { key: s.key, from, to, ...(band ? { band } : {}) }, claim: op.compute(points, p, s), evidence, excluded, ...(s.asOf ? { asOf: s.asOf } : {}) } };
}
