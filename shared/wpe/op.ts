// 演算の登録（WPE Phase 1・V15-1-01、D-01：登録した演算＋レシピ。汎用の実行の仕組みは作らない）。
// 形は src/core/estimate/engine.ts の defineFormula に合わせた（id・版・params の出どころ・enough・compute）。
// 共通の前処理：値の無い点・資料不足（DS-10）・演算の品質の条件に合わない点を外し、打ち切り（D-06）は演算の扱い方に従う。
// 外した点は excluded に理由を残す。外部レビュー（12/1）で足したもの：
//   ER-02 変数の登録（shared/wpe/vars.ts）で、時間の意味・値の性質・単位・細かさが合わない系列を断る（R2-02 で2つの軸に）
//   R2-11 内部の入力の検証：上書きのパラメータ（名前・有限・範囲・整数）と、値が有限か
//   ER-03・04 打ち切りは外すか、区間として持つ（"interval"：中央値・平均を下と上の端で出す、shared/wpe/censored.ts）
//   ER-07 実際に使ったパラメータと変数の版を結果に残す
//   ER-12 演算ごとに使える品質を決め、使った品質の数を残す
import type { Quality } from "../types";
import type { CPoint, Range } from "./censored";
import type { Computed, Evidence, Finding, Outcome, Series, Shortage } from "./types";
import { hasV } from "./types";
import { sourceOf, type TimeMeaning, type ValueNature, varOf } from "./vars";

export interface Param {
  value: number;
  unit: string;
  /** その数の出どころ（決まりの番号・調査の名前）。 */
  basis: string;
  /** 上書きしてよい範囲（R2-11：内部の入力の検証）。書かなければ有限の数ならよい。 */
  min?: number;
  max?: number;
  /** 整数だけ（時間・日の数など）。 */
  int?: boolean;
}

/** compute が受け取る点：外す物を外したあとの、数（打ち切りを区間で持つ演算なら、その向きも）。 */
export interface Point extends CPoint {
  t: string;
  /** 値の保証（Val.limit：締めの前の速報なら、最高は lower・最低は upper）。読む演算だけが使い方を決める（R4-01 の恒久）。 */
  limit?: "lower" | "upper";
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
  /** 受け付ける時間の意味（ER-02・R2-02）。 */
  time: readonly TimeMeaning[];
  /** 受け付ける値の性質（R2-02）。書かなければ連続量だけ（円周量の風向を平均に渡すような取り違えを断る）。 */
  nature?: readonly ValueNature[];
  /**
   * 系列の並びの意味（第2回 R2-07）：time＝続いた時刻（t は ISO の時刻。持続・変化を時間で数える演算）。
   * 書かなければ問わない（時刻ごとの平均は「ある時刻の、何日分か」の並びで、t は日の番号でもよい）。
   */
  axis?: "time";
  /** 打ち切りの値の扱い（ER-03・04）：exclude＝外す（ふだん）、interval＝区間として持つ（compute が bound を見る）。 */
  censored?: "exclude" | "interval";
  /** 使える品質（ER-12）。省くと正常・準正常・現象なし。資料不足（DS-10）は、ここに書いても使わない。 */
  quality?: readonly Quality[];
  /** 疑問値（#）の扱い（WPE Phase 3 レビュー R3-05）：exclude＝使わない。省くと使う（2026-12-03 案A：今の計算は変えない）。 */
  doubtful?: "exclude";
  /** ほかの演算の結果を使うとき、その演算の名前（"standing.stats@1"）。登録に無い名前・循環・自分自身は試験で落とす。 */
  uses?: readonly string[];
  params: Record<P, Param>;
  /** 足りるか：足りなければ Shortage。s は元の系列（並びの位置で足りるかを決める演算のため。ER-08）。 */
  enough: (points: readonly Point[], p: Record<P, number>, s: Series) => Shortage | null;
  /** 外したあとの点から、主張の数を出す。 */
  compute: (points: readonly Point[], p: Record<P, number>, s: Series) => Computed;
}

export function defineOp<P extends string>(op: Op<P>): Op<P> {
  return op;
}

export const opName = (op: Pick<Op, "id" | "version">) => `${op.id}@${op.version}`;

const DEFAULT_QUALITY: readonly Quality[] = ["normal", "partial", "none"];

/** 外す物を外す（無い・資料不足・品質の条件・打ち切り）。 */
export function usable(s: Series, op: Pick<Op, "censored" | "quality" | "doubtful"> = {}): { points: Point[]; evidence: Evidence[]; excluded: Finding["excluded"]; quality: Finding["quality"] } {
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
    else if (val.doubt && op.doubtful === "exclude") excluded.push({ t, why: "doubtful" });
    else {
      points.push({ t, v: val.v, ...(val.bound ? { bound: val.bound } : {}), ...(val.limit ? { limit: val.limit } : {}) });
      evidence.push({ key: s.key, t, v: val.v, src: val.src, q: val.q, ...(val.bound ? { bound: val.bound } : {}), ...(val.limit ? { limit: val.limit } : {}) });
      quality[val.q] = (quality[val.q] ?? 0) + 1;
    }
  }
  return { points, evidence, excluded, quality };
}

/** 正しい日付（YYYY-MM-DD、暦にある日）。 */
export function validDay(t: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(t);
  if (!m) return false;
  const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
  return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3];
}

/** 正しい時刻（YYYY-MM-DDTHH:MM、暦にある日、0〜23時・0〜59分）。 */
export function validTime(t: string): boolean {
  const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})(?::\d{2})?$/.exec(t);
  return !!m && validDay(m[1]) && +m[2] <= 23 && +m[3] <= 59;
}

/** 系列が演算に合うか（ER-02）。合わなければ投げる（呼ぶ側の誤り）。 */
export function checkSeries(op: Op<string>, s: Series): void {
  const def = varOf(s.var);
  const name = opName(op);
  if (!def) throw new Error(`${name}：登録に無い変数 ${s.var}`);
  if (s.grain !== op.grain || def.grain !== op.grain) throw new Error(`${name} は ${op.grain} の系列だけ（${s.var} は ${def.grain}、系列は ${s.grain}）`);
  if (s.unit !== def.unit) throw new Error(`${name}：${s.var} の単位は ${def.unit}（系列は ${s.unit}）`);
  if (!op.time.includes(def.time)) throw new Error(`${name} は ${op.time.join("・")} の値だけ（${s.var} は ${def.time}）`);
  const natures = op.nature ?? ["continuous"];
  if (!natures.includes(def.nature)) throw new Error(`${name} は ${natures.join("・")} の値だけ（${s.var} は ${def.nature}）`);
  if (s.source) {
    const src = sourceOf(s.source);
    if (!src) throw new Error(`${name}：登録に無い取得元 ${s.source}`);
    if (!src.items.some((i) => i.var === s.var)) throw new Error(`${name}：${s.source} は ${s.var} を出さない`);
  }
  if (op.axis === "time") {
    const bad = s.points.find((p) => !validTime(p.t));
    if (bad) throw new Error(`${name} は続いた時刻の系列だけ（t は正しい ISO の時刻。${bad.t}）`);
    for (let i = 1; i < s.points.length; i++) if (s.points[i].t <= s.points[i - 1].t) throw new Error(`${name}：時刻が古い順でない（${s.points[i].t}）`);
  }
  // 日の系列は、正しい日付だけ（第3回 R3-02：2026-99-99 を断る）。
  if (s.grain === "1d") {
    const badDay = s.points.find((p) => !validDay(p.t));
    if (badDay) throw new Error(`${name}：正しくない日付（${badDay.t}）`);
  }
  // 1つずつの値（R2-11・第3回 R3-02）：有限・系列と同じ単位・物理的な範囲の中・打ち切りで空の区間にならない・取得元と同じ出どころ。
  const src = s.source ? sourceOf(s.source) : undefined;
  const range = def.range ?? {};
  for (const { t, val } of s.points) {
    if (!("v" in val)) continue;
    if (!Number.isFinite(val.v)) throw new Error(`${name}：有限でない値（${s.var} の ${t}）`);
    if (val.unit !== s.unit) throw new Error(`${name}：${t} の値の単位 ${val.unit} が系列の単位 ${s.unit} と違う`);
    if ((range.min != null && val.v < range.min) || (range.max != null && val.v > range.max)) throw new Error(`${name}：${t} の値 ${val.v} が物理的な範囲（${range.min ?? "…"}〜${range.max ?? "…"}）の外`);
    if (val.bound) {
      const empty =
        (val.bound === "above" && range.max != null && val.v >= range.max) ||
        (val.bound === "below" && range.min != null && val.v <= range.min);
      if (empty) throw new Error(`${name}：${t} の打ち切り（${val.bound} ${val.v}）は物理的な範囲で空の区間になる`);
      if (src && !src.items.some((i) => i.var === s.var && i.censored?.bound === val.bound)) throw new Error(`${name}：${s.source} の ${s.var} は ${val.bound} で打ち切らない`);
    }
    if (src && val.src !== src.provider) throw new Error(`${name}：${t} の値の出どころ ${val.src} が取得元 ${s.source}（${src.provider}）と違う`);
  }
  const wild = op.needs.filter((n) => n.endsWith(".*")).map((n) => n.slice(0, -1));
  if (!op.needs.includes(s.var) && !wild.some((w) => s.var.startsWith(w))) throw new Error(`${name} の材料に ${s.var} は無い`);
}

/** 上書きのパラメータを確かめる（R2-11）：登録に無い名前・有限でない数・範囲の外・整数でない数を断る。 */
export function checkParams(op: Pick<Op<string>, "id" | "version" | "params">, over: Record<string, unknown>): void {
  const name = opName(op);
  for (const [k, x] of Object.entries(over)) {
    const def = (op.params as Record<string, Param>)[k];
    if (!def) throw new Error(`${name}：パラメータ ${k} は無い`);
    if (typeof x !== "number" || !Number.isFinite(x)) throw new Error(`${name}：${k} は有限の数だけ（${String(x)}）`);
    if (def.min != null && x < def.min) throw new Error(`${name}：${k} は ${def.min} 以上（${x}）`);
    if (def.max != null && x > def.max) throw new Error(`${name}：${k} は ${def.max} 以下（${x}）`);
    if (def.int && !Number.isInteger(x)) throw new Error(`${name}：${k} は整数（${x}）`);
  }
}

/** 系列の変数の物理的な範囲（打ち切りの区間を切る）。 */
export const rangeOf = (s: Series): Range => varOf(s.var)?.range ?? {};

/** compute の答えを Finding の欄に（主張だけなら claim に）。 */
function full(c: Computed): Pick<Finding, "claim" | "unknown" | "lower" | "upper" | "estimated" | "events"> {
  if ("__full" in c && c.__full === true) {
    const x = c as Extract<Computed, { __full: true }>;
    return { claim: x.claim, ...(x.unknown && Object.keys(x.unknown).length ? { unknown: x.unknown } : {}), ...(x.lower?.length ? { lower: x.lower } : {}), ...(x.upper?.length ? { upper: x.upper } : {}), ...(x.estimated?.length ? { estimated: x.estimated } : {}), ...(x.events ? { events: x.events } : {}) };
  }
  return { claim: c as Finding["claim"] };
}

/** 演算を1回走らせる。params は登録の値に、呼ぶ側の上書きを重ねる。 */
export function run<P extends string>(op: Op<P>, s: Series, over: Partial<Record<P, number>> = {}, bandName?: string): Outcome {
  // 区切りで切った系列（shared/wpe/bands.ts）なら、その区切りの名前を結果に残す（Phase 2・V15-2-02）
  const band = bandName ?? (s.band ? `${s.band.set}:${s.band.id}` : undefined);
  checkSeries(op as Op<string>, s);
  checkParams(op as Op<string>, over as Record<string, unknown>);
  const p = Object.fromEntries(Object.entries(op.params).map(([k, v]) => [k, (over as Record<string, number>)[k] ?? (v as Param).value])) as Record<P, number>;
  const { points, evidence, excluded, quality } = usable(s, op);
  const short = op.enough(points, p, s);
  if (short) return { short, excluded };
  const from = s.points[0]?.t ?? "";
  const to = s.points[s.points.length - 1]?.t ?? "";
  const def = varOf(s.var)!;
  const src = s.source ? sourceOf(s.source) : undefined;
  return {
    finding: {
      op: opName(op),
      subject: { key: s.key, from, to, ...(band ? { band } : {}) },
      ...full(op.compute(points, p, s)),
      evidence,
      excluded,
      params: { ...p },
      var: { id: def.id, ...(src ? { source: { id: src.id, spec: src.spec } } : {}), ...(s.origin ? { origin: s.origin } : {}) },
      quality,
      ...(s.asOf ? { asOf: s.asOf } : {}),
    },
  };
}
