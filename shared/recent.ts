// 「ここ5年」（ui-11、12/1 渡辺さん Q21・Q22・Q23）：月・年の概要で、気象庁の平年の代わりに使う Weather Note の計算。
// 過去5年の同じ日々の値を、近い年を少し重くして平均する（去年 4・2年前 4・3年前 3・4年前 2・5年前 2。12/1 渡辺さん、調査 #678 の比べから）。
// 近い2年を同じ重さにするのは、1年だけの多い・少ないに基準が引っぱられないため（5・4・3・2・1 だと去年1年で基準の 1/3 が決まり、
// 去年が欠けると雨の基準が最大 216mm 動いた。単純平均は5年前の極端な年で最大 268mm。4・4・3・2・2 は1年進んだときの跳びが最も小さい）。
//   ここ5年 ＝ Σ w(k) × その年の値(k) ÷ Σ w(k)   （k ＝ 採用した年。重みは詰め直さず、採用した年の重みの和で割る）
// 気象庁の平年は統計の面だけで使う（DS-12）。
//
// 比べ方（12/1 独立レビューの指摘で直した。月の概要・年の概要・管理者の AI のふりかえりが、この1つの計算を読む）：
//   1. 先に比べる日を決める：終わった日だけ（今日・先の日は入れない）。月・年まるごと（とびの無い日々）は、各年の同じ期間の暦の日すべて
//      （2/29 も入る。12/10 暦の決まり 段 3）。選んだ日々（とびのある日々）は 1 日ずつ同じ月日で、2/29 は外す。
//   2. 項目ごと（気温・雨・日照）に、比べる日が全部そろった年だけを使う：日の行があり、実績で、その項目に値があり、資料不足でない（DS-10）。
//      0mm・0時間はそろった値。見ている年の側が1日でも欠ければ、その項目の差は出さない（保留）。
//   3. 気温は日々の平均、雨・日照は合計。採用した年が 3 年に満たなければ出さない（比較の資料不足）。
//   4. 差と幅の言葉は、項目ごとに決めた表示の桁で丸めてから（画面と AI で同じ数）。幅の端ちょうどは中。
//
// 定義（重み・採用する年の数・まとめ方・桁・条件）は WPE の基準の登録 shared/wpe/reference.ts の REF_RECENT5 が正本（ER-10、12/2）。
// ここはその定義で計算し、結果に使った定義の名前（ref.recent5@版）と、採用しなかった年のわけを残す。
// 採用の条件も定義（selection）から読む（第5回 R5-03）。試験は、定義を変えると動きが変わることを確かめる（関数は def を受け取れる）。
import { assertReference, EXCLUDE, type ExcludeWhy, REF_RECENT5, type ReferenceDef, type ReferenceResult, referenceName } from "./wpe/reference";

export const RECENT_WEIGHTS: readonly number[] = REF_RECENT5.weights!;
/** ⓘ の言葉（重みから作る）。「去年 4・2年前 4・3年前 3・4年前 2・5年前 2」。 */
export const RECENT_WEIGHTS_TEXT = RECENT_WEIGHTS.map((w, i) => `${i ? `${i + 1}年前` : "去年"} ${w}`).join("・");
export const RECENT_MIN_YEARS = REF_RECENT5.minYears!;
/** 2/29 の当て方（定義の leapDay。画面が取りに行く日を同じ当て方で作るため）。 */
export const RECENT_LEAP = REF_RECENT5.selection!.leapDay;
/** 2/29 をどの年からも外した定義（暦の決まり ①A の内訳の確かめだけに使う。画面の数は REF_RECENT5 のまま）。 */
export const RECENT_WITHOUT_2_29: ReferenceDef = { ...REF_RECENT5, selection: { ...REF_RECENT5.selection!, leapDay: "exclude" } };
/** 使った定義の名前（"ref.recent5@4"）。 */
export const RECENT_REF = referenceName(REF_RECENT5);

export type RecentKey = "temp" | "rain" | "sun";
export const RECENT_KEYS: readonly RecentKey[] = ["temp", "rain", "sun"];
/** 項目ごとの表示の桁（差・幅の言葉・AI の事実の文で同じ）。 */
export const RECENT_DIGITS: Record<RecentKey, number> = { temp: REF_RECENT5.items.temp.digits, rain: REF_RECENT5.items.rain.digits, sun: REF_RECENT5.items.sun.digits };
const sel = (def: ReferenceDef) => def.selection!;
export const roundTo = (v: number, digits: number) => +v.toFixed(digits);

// k 年前の同じ月日は、前年の対応の正本（shared/prevYear.ts）から（全体レビュー L-01）。
export { yearsBack } from "./prevYear";
// 2/29 の扱いと、ほかの年の同じ期間の当て方は、暦の決まりの入口（shared/calendar.ts）から。
import { perDayPeriod, recentDaysBack, recentOwnDays } from "./calendar";

/** 比べる日：今日より前の日だけ（completedDaysOnly）。2/29 は、とびのある日々（選んだ日）だけ外す（leapDay "calendar"、暦の決まり 段 3）。 */
export function compareDays(days: readonly string[], today: string, def: ReferenceDef = REF_RECENT5): string[] {
  const s = sel(def);
  const done = days.filter((d) => !s.completedDaysOnly || d < today);
  return recentOwnDays(done, s.leapDay);
}

/** 比べに使う日の行の形（WeatherRow のうち、ここで見る所だけ）。 */
export interface RecentRow {
  type?: string;
  provider?: string;
  /** 欄ごとの出どころ（src/data/authority.ts：予報から補った欄は "forecast" など）。 */
  origin?: Record<string, string | undefined> | null;
  quality?: Record<string, string | undefined> | null;
  [k: string]: unknown;
}

/**
 * その日のその項目を採るか（第5回 R5-04：「予報でない」ではなく「観測実績である」）。採るなら値、採らないならわけ。
 * 種別（type）→ 出どころ（provider）→ 欄ごとの出どころ（origin）→ 資料不足 → 値、の順に見る。
 */
export function judgeDay(row: RecentRow | null | undefined, key: RecentKey, def: ReferenceDef = REF_RECENT5): { v: number } | { why: ExcludeWhy } {
  const a = sel(def).accept;
  if (!row) return { why: EXCLUDE.noRow };
  if (typeof row.type !== "string") return { why: EXCLUDE.unknownType };
  if (!a.types.includes(row.type)) return { why: row.type === "forecast" ? EXCLUDE.forecast : EXCLUDE.notObserved };
  if (typeof row.provider === "string") {
    if (!a.providers.includes(row.provider)) return { why: EXCLUDE.notObserved };
  } else if (a.noProvider === "exclude") return { why: EXCLUDE.unknownType };
  const o = row.origin?.[key];
  if (o != null && !a.fieldOrigins.includes(o)) return { why: EXCLUDE.lent };
  if (sel(def).insufficient === "exclude" && row.quality?.[key] === "insufficient") return { why: EXCLUDE.insufficient };
  const v = row[key];
  return typeof v === "number" && Number.isFinite(v) ? { v } : { why: EXCLUDE.noValue };
}

/** その日のその項目の値：観測実績で、有限で、資料不足でないときだけ。 */
export function dayValue(row: RecentRow | null | undefined, key: RecentKey, def: ReferenceDef = REF_RECENT5): number | null {
  const j = judgeDay(row, key, def);
  return "v" in j ? j.v : null;
}

/** 日々の値をまとめる（completeness "all-days"：1日でも欠ければ null）。 */
export function aggregate(rows: readonly (RecentRow | null | undefined)[], key: RecentKey, def: ReferenceDef = REF_RECENT5): number | null {
  if (!rows.length) return null;
  const vs = rows.map((r) => dayValue(r, key, def));
  if (vs.some((v) => v == null)) return null;
  const s = (vs as number[]).reduce((a, b) => a + b, 0);
  return def.items[key].agg === "mean" ? s / vs.length : s;
}

/** その年を採用しなかったわけ（aggregate が null のとき）。日の順に見て、最初に当たったもの。 */
export function whyMissing(rows: readonly (RecentRow | null | undefined)[], key: RecentKey, def: ReferenceDef = REF_RECENT5): ExcludeWhy | undefined {
  for (const r of rows) {
    const j = judgeDay(r, key, def);
    if ("why" in j) return j.why;
  }
  return rows.length ? undefined : EXCLUDE.noRow;
}

export interface RecentYear {
  /** 1＝去年。 */
  k: number;
  w: number;
  /** その年の値。使えなかった年は null。 */
  v: number | null;
}

export interface Recent {
  /** 加重平均。 */
  v: number;
  /** 使えた年のいちばん低い・高い値（言葉の幅）。 */
  lo: number;
  hi: number;
  /** 使えた年（k・値・重み）。 */
  years: { k: number; v: number; w: number }[];
  /** 採用した年の重みの和（分母）。 */
  sw: number;
}

/** values[k-1] ＝ k 年前の値（そろわなければ null）。 */
export function recentOf(values: readonly (number | null)[], def: ReferenceDef = REF_RECENT5): Recent | null {
  // missingYearWeights "preserve"：欠けた年の重みは詰め直さず、採用した年の重みの和で割る
  const years = def.weights!.map((w, i) => ({ k: i + 1, v: values[i] ?? null, w })).filter((y): y is { k: number; v: number; w: number } => y.v != null);
  if (years.length < def.minYears!) return null;
  const sw = years.reduce((a, y) => a + y.w, 0);
  const v = years.reduce((a, y) => a + y.w * y.v, 0) / sw;
  const vs = years.map((y) => y.v);
  return { v, lo: Math.min(...vs), hi: Math.max(...vs), years, sw };
}

export type RecentPlace = "in" | "above" | "below";

/** 幅のどこか（幅の端ちょうどは中）。比べは表示の桁で（呼ぶ側が丸めた値を渡す）。 */
export const recentPlace = (a: number, r: Pick<Recent, "lo" | "hi">): RecentPlace => (a > r.hi ? "above" : a < r.lo ? "below" : "in");

export interface RecentItem {
  /** 見ている日々の値（比べる日だけで）。欠けていれば null（差は出さない）。 */
  target: number | null;
  /** ここ5年。採用した年が足りなければ null。 */
  recent: Recent | null;
  /** 5年それぞれの値（使えない年は null）。ⓘ の表。 */
  years: RecentYear[];
  /** 表示の桁で丸めた差（target − ここ5年）。どちらかが無ければ null。 */
  diff: number | null;
  /** 表示の桁で丸めて比べた、幅の中か外か。 */
  place: RecentPlace | null;
  /** 基準の結果（使った定義の名前・比べた日・採用した年と重み・外した年とわけ）。ER-10 */
  ref: ReferenceResult;
  /** 日数の違う年の合計を、見ている年の日数（この数）に直して比べた（段 3c）。ⓘ で言う。 */
  scaledTo?: number;
}

export interface RecentCompare {
  /** 使った定義（"ref.recent5@4"）。 */
  ref: string;
  /** 比べた日（終わった日、2/29 を除く）。 */
  days: string[];
  temp: RecentItem;
  rain: RecentItem;
  sun: RecentItem;
}

/**
 * ここ5年との比べ（月・年の概要と AI が読む1つの計算）。rowOf は日の行（読めていなければ undefined、無い日は null）。
 * 比べる日の5年前までに、まだ読んでいる日があれば null（読めた年だけで先に出すと、あとから数が変わる）。
 */
export function recentCompare(days: readonly string[], today: string, rowOf: (d: string) => RecentRow | null | undefined, def: ReferenceDef = REF_RECENT5): RecentCompare | null {
  assertReference(def); // 期間の年の数と重みの数・最低の年の数・まとめ方が合わなければ、計算の前に断る（第5回 R5-03）
  const name = referenceName(def);
  const cd = compareDays(days, today, def);
  if (!cd.length) return null;
  const n = def.period.kind === "rolling" ? def.period.years : 0;
  const back = Array.from({ length: n }, (_, i) => recentDaysBack(cd, i + 1, sel(def).leapDay));
  if (back.some((ds) => ds.some((d) => rowOf(d) === undefined))) return null;
  const here = cd.map(rowOf);
  const item = (key: RecentKey): RecentItem => {
    const target = aggregate(here, key, def);
    // 日数の違う年（段 3c、審査 L-05）：perDay の期間なら、その年の合計を見ている年の日数に直す（言葉と差を決める数を 1 つに）
    const scale = def.items[key].agg === "sum" && perDayPeriod(def.items[key].perDay, cd);
    const values = back.map((ds) => {
      const v = aggregate(ds.map(rowOf), key, def);
      return v != null && scale && ds.length !== cd.length ? (v * cd.length) / ds.length : v;
    });
    const recent = recentOf(values, def);
    const dg = def.items[key].digits;
    const ok = target != null && recent != null;
    const years = def.weights!.map((w, i) => {
      const why = values[i] == null ? whyMissing(back[i].map(rowOf), key, def) : undefined;
      return why ? { k: i + 1, w, v: null, why } : { k: i + 1, w, v: values[i] };
    });
    const ref: ReferenceResult = {
      ref: name,
      key,
      days: cd,
      v: recent?.v ?? null,
      lo: recent?.lo ?? null,
      hi: recent?.hi ?? null,
      sw: recent?.sw ?? 0,
      years,
      ...(recent ? {} : { why: EXCLUDE.tooFew }),
    };
    return {
      target,
      recent,
      ref,
      years: def.weights!.map((w, i) => ({ k: i + 1, w, v: values[i] })),
      diff: ok ? roundTo(roundTo(target, dg) - roundTo(recent.v, dg), dg) : null,
      place: ok ? recentPlace(roundTo(target, dg), { lo: roundTo(recent.lo, dg), hi: roundTo(recent.hi, dg) }) : null,
      ...(scale && back.some((ds) => ds.length !== cd.length) ? { scaledTo: cd.length } : {}),
    };
  };
  return { ref: name, days: cd, temp: item("temp"), rain: item("rain"), sun: item("sun") };
}

/** 何年で比べたか：5 なら「5年」、3・4 なら「比べられた3年」。 */
export const yearsWord = (n: number) => (n >= RECENT_WEIGHTS.length ? `${n}年` : `比べられた${n}年`);

/**
 * 1行の言葉（「ここ5年と比べると、…」の中身）。差の出せない項目は言わない。
 * without2_29（暦の決まり ①A、段 3c）：2/29 をどの年からも外して比べた結果。幅の言葉が変わる項目は「（2/29 を除くと幅の中）」と添える。
 */
export function recentLean(c: RecentCompare, without2_29: RecentCompare | null = null): string[] {
  const out: string[] = [];
  const placeWord = (p: RecentPlace, up: string, down: string) => (p === "in" ? "幅の中" : p === "above" ? `どの年より${up}` : `どの年より${down}`);
  const say = (name: string, x: RecentItem, up: string, down: string) => {
    if (!x.place || !x.recent) return;
    const n = yearsWord(x.recent.years.length);
    const key = name === "気温" ? "temp" : name === "雨" ? "rain" : "sun";
    const other = without2_29?.[key];
    const note = other?.place && other.place !== x.place ? `（2/29 を除くと${placeWord(other.place, up, down)}）` : "";
    out.push(`${name}は${n}の${placeWord(x.place, up, down)}${note}`);
  };
  say("気温", c.temp, "高い", "低い");
  say("雨", c.rain, "多い", "少ない");
  say("日差し", c.sun, "多い", "少ない");
  return out;
}
