// 第2層：パターン（外部レビュー第2回 R2-08、マージ判断の注意 2026-12-02）。
//
// パターンは「特徴量（第1層 series.features）に対する条件の組」を、版を持つ定義として書く（条件2：閾値を演算の中に固定しない）。
//   - 特徴量の計算（ops/features.ts）と、型の判定の条件（ここ）を分ける（条件1）。
//   - 型は排他にしない：定義ごとに独立して判定し、持続と強まりが同時に成り立ってよい（R2-08）。
//   - 判定は3つ：成り立つ（match）・成り立たない（no）・判定できない（unknown＝データ不足）（条件5）。
//   - 成り立った理由と、成り立たなかった理由を、条件ごとに残す（条件4）。
//   - 同じ特徴量の演算を、降水・湿度・風に使う（承認の注意②：降水の持続時間の演算を、高湿度・強風の持続時間に）。
// 閾値の数は仮（高知の観測で確かめる、段階5）。合成データで分けられることは、実際の気象での妥当性の証明ではない（条件6）。
import { opName, run } from "./op";
import { seriesFeatures } from "./ops/features";
import type { Finding, Series, Shortage } from "./types";

export type Cmp = ">=" | ">" | "<=" | "<" | "==";

export interface Condition {
  /** 特徴量の名前（series.features の主張のキー：events・longest・concentration・build …）。 */
  feature: string;
  cmp: Cmp;
  value: number;
  /** その数の出どころ。 */
  basis: string;
}

export interface PatternDef {
  id: string;
  version: number;
  label: string;
  /** 使う変数（系列の var）。 */
  var: string;
  /** 特徴量の演算に渡す閾値など（series.features のパラメータの上書き）。 */
  features: Record<string, number>;
  /** すべて満たせば成り立つ。 */
  all: readonly Condition[];
}

export const patternName = (d: Pick<PatternDef, "id" | "version">) => `${d.id}@${d.version}`;

export interface Reason {
  feature: string;
  cmp: Cmp;
  value: number;
  /** 特徴量の値（無ければ null：その特徴量が出ない＝例：雨が無いので集中度が無い）。 */
  actual: number | null;
  ok: boolean;
}

export type PatternState = "match" | "no" | "unknown";

export interface PatternResult {
  pattern: string;
  state: PatternState;
  /** 条件ごとの理由（判定できないときは空）。 */
  reasons: Reason[];
  /** 判定できないときの、足りないわけ。 */
  short?: Shortage;
  /** 根拠の特徴量（判定できないときは無い）。 */
  features?: Finding;
}

const RAIN = { at: 0.5, above: 1, gap: 3, win: 3 };
const B = "仮（ER-08 の実証。高知の観測で確かめる）";

/** 登録したパターン。降水の4つと、同じ特徴量の演算を使う湿度・風の持続（承認の注意②）。 */
export const PATTERNS: readonly PatternDef[] = [
  {
    id: "rain.burst",
    version: 1,
    label: "一時集中（短い時間にまとまって降る）",
    var: "hour.rain",
    features: RAIN,
    all: [
      { feature: "total", cmp: ">=", value: 0.5, basis: "雨がある（気象庁のいちばん小さい単位）" },
      { feature: "concentration", cmp: ">=", value: 0.7, basis: `3時間に合計の7割以上（${B}）` },
    ],
  },
  {
    id: "rain.steady",
    version: 1,
    label: "持続（長く続けて降る）",
    var: "hour.rain",
    features: RAIN,
    all: [{ feature: "longest", cmp: ">=", value: 6, basis: `続けて6時間以上（実際の時間、${B}）` }],
  },
  {
    id: "rain.intermittent",
    version: 1,
    label: "断続（降ったりやんだり）",
    var: "hour.rain",
    features: RAIN,
    all: [{ feature: "events", cmp: ">=", value: 2, basis: `3時間以上やんで分かれたまとまりが2つ以上（${B}）` }],
  },
  {
    id: "rain.intensifying",
    version: 1,
    label: "強まり（降り始めより後で強い）",
    var: "hour.rain",
    features: RAIN,
    all: [
      { feature: "total", cmp: ">=", value: 0.5, basis: "雨がある" },
      { feature: "build", cmp: ">=", value: 0.4, basis: `(後半 − 前半)/合計（${B}）` },
    ],
  },
  {
    id: "humidity.highPersist",
    version: 1,
    label: "高湿の持続（湿度 90% 以上が続く）",
    var: "hour.humidity",
    features: { at: 90, above: 1, gap: 1, win: 3 },
    all: [{ feature: "longest", cmp: ">=", value: 6, basis: `90% 以上が続けて6時間以上（${B}）` }],
  },
  {
    id: "wind.strongPersist",
    version: 1,
    label: "強い風の持続（10 m/s 以上が続く）",
    var: "hour.wind",
    features: { at: 10, above: 1, gap: 1, win: 3 },
    all: [{ feature: "longest", cmp: ">=", value: 3, basis: `平均風速 10 m/s 以上が続けて3時間以上（${B}。気象庁の「やや強い風」の下の端）` }],
  },
];

const test = (a: number, c: Cmp, b: number) => (c === ">=" ? a >= b : c === ">" ? a > b : c === "<=" ? a <= b : c === "<" ? a < b : a === b);

/** 特徴量の結果に、1つの定義の条件を当てる。 */
export function judge(def: PatternDef, f: Finding): PatternResult {
  const reasons: Reason[] = def.all.map((c) => {
    const x = f.claim[c.feature];
    const actual = typeof x === "number" ? x : null;
    return { feature: c.feature, cmp: c.cmp, value: c.value, actual, ok: actual !== null && test(actual, c.cmp, c.value) };
  });
  return { pattern: patternName(def), state: reasons.every((r) => r.ok) ? "match" : "no", reasons, features: f };
}

/** 系列に、その変数のパターンをすべて当てる（独立に。同時に成り立ってよい）。特徴量はパラメータの組ごとに1回だけ出す。 */
export function patternsOf(s: Series, defs: readonly PatternDef[] = PATTERNS): PatternResult[] {
  const mine = defs.filter((d) => d.var === s.var);
  const cache = new Map<string, ReturnType<typeof run>>();
  return mine.map((d) => {
    const key = JSON.stringify(d.features);
    if (!cache.has(key)) cache.set(key, run(seriesFeatures, s, d.features));
    const o = cache.get(key)!;
    if ("short" in o) return { pattern: patternName(d), state: "unknown", reasons: [], short: o.short };
    return judge(d, o.finding);
  });
}

/** パターンが使う演算（依存の図に出す）。 */
export const PATTERN_USES = [opName(seriesFeatures)];
