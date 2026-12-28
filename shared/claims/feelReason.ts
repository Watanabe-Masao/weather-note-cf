// 体感が変わったわけの状態（2026-12-28 渡辺さん「シャープリー要因分解の考え方で分解すべき」）：昨日と今日の同じ時刻どうしで、
// 体感温度（UTCI）の差を、気温・湿度・風・日差しの 4 つに分け、時間帯で平均する。文は shared/words/feelReason.ts、画面は src/ui/today/FeelReason.tsx。
// 肌感（β）でも、保存している体感温度（気象局の式）でもない別の物で、どちらも変えない。
//   日差し … 日照と雨と太陽の高さから推す（shared/mrt.ts hourRadiation）。今日の速報には日射の観測が無いので、昨日も今日も同じ物差しにそろえる。
//             測った日射で分けた答えと、いちばん効いた物が 96%、上がり下がりが 99.7% 同じ（高知の 5 年）
//   風     … 定点の観測として、風速計の高さから 10m へ一定の割合で直す。高さの違う日どうし（2023-03-02 の移設をまたぐ）は比べない
//   欠け   … どれか 1 つでも欠けた時刻は計算しない（埋めない）。そろう時刻が半分に満たない時間帯は出さない
//   日なた … 空が全部見える開けた場所。日かげは空が 4 割だけ見える建物や木のかげ（SKY_VIEW）。曇りの日も空からの日射は届くので、日なたに日かげの値は入れない
//             （日照 0 の 9〜15 時で、日かげは体感が平均 2.3 低い。高知の 5 年。12/28 渡辺さんの問い「日射を計算に含めてないが適切？」）。
//             昨日も今日も日照が 0 の時間帯は、直射が無いことを印（noBeam）で伝える。夜には付けない
//   予報   … 予報の時刻が入る時間帯は、いちばん効いた物を決めない（予報では 60〜72% しか合わなかった）
import { anemometerHeightOn } from "../availability";
import { dayParts, type PartId } from "../dayParts";
import { apparentTemperature, FORECAST_WIND_HEIGHT, sunWarming, windAtPerson } from "../feel";
import { hourRadiation } from "../mrt";
import { hoursOf } from "../timeBands";
import type { WeatherRow } from "../types";
import { utci } from "../utci";
import { WORD_BOUNDS } from "../wpe/ledger";

/** 画面の並びの順（効きやすい物から）。 */
export const FACTORS = ["sun", "wind", "temp", "humidity"] as const;
export type Factor = (typeof FACTORS)[number];
export type Exposure = "sun" | "shade";
export type Way = "warmer" | "colder";

/** 線（どれも仮。5 年の観測で、わけを言える日の数を見て決めた）。 */
export const FEEL_REASON_LINES = {
  /** 体感の差がこれより小さければ「ほぼ同じ」。 */
  same: 2,
  /** 差がこれより小さければ「少し」。 */
  slight: 3,
  /** いちばん効いた物と 2 番目の差。 */
  margin: 1,
  /** 別の式（ミスナールの改良式）でも、全体がこれだけ動く。 */
  other: 0.5,
  /** 平均気温の差がこれより小さければ「ほぼ同じ」（気温の続きを切る線と同じ）。 */
  flatTemp: WORD_BOUNDS.nearSame.run,
  /** そろう時刻の割合。 */
  hours: 0.5,
  /** 2 日の平均気温がこれ以上なら、暖かい側を「暑く」・寒い側を「涼しく」と言う。 */
  hot: 25,
  cool: 20,
} as const;
/** 風速計の高さから 10m への割合（移設の前後の平均から見積もった、高知の値）。 */
const WIND_EXPONENT = 0.3;
/** 別の式で使う、市街地の風と、日差しを受ける割合（shared/feel.ts の初めの設定と同じ）。 */
const OTHER = { alpha: 0.4, absorb: 0.2 } as const;

interface Hour {
  temp: number;
  humidity: number;
  /** 測った風と、その高さ。 */
  wind: { v: number; height: number };
  sun: { hours: number; onSun: number; onShade: number; global: number };
  forecast: boolean;
}
type Parts = Readonly<Record<Factor, number>>;

/** 画面の一言が言うこと。reason＝わけまで、change＝暖かい・寒いまで、same＝ほぼ同じ、unclear＝向きを決められない。 */
export type FeelSay =
  | { kind: "reason"; way: Way; felt: FeltWord; slight: boolean; by: Factor; flatTemp: boolean }
  | { kind: "change"; way: Way; felt: FeltWord; slight: boolean }
  | { kind: "same" }
  | { kind: "unclear" };
export type FeltWord = "warm" | "hot" | "cold" | "cool";

export interface FeelSide {
  parts: Parts;
  total: number;
  /** いちばん効いた物。決められない・予報が入るときは null。 */
  lead: Factor | null;
  say: FeelSay;
}
/** 時間帯と、その初めと終わり（時）。季節で動くので、名前にはいつも時間を添える（12/28 渡辺さん「朝とか使う時は念のため時間を入れて」）。 */
export interface FeelSpan {
  id: PartId;
  from: number;
  to: number;
}
export interface FeelBand extends FeelSpan {
  /** 一部の時刻だけで計算したときの、使った時刻の数。全部そろえば null。 */
  only: number | null;
  /** 予報の時刻が入る。 */
  forecast: boolean;
  /** 昨日と今日の実際の値（日差しは日照の時間の合計、ほかは平均）。 */
  values: Readonly<Record<Factor, { before: number; after: number }>>;
  /** 昨日も今日も日が差さない（値は、空からの日射だけの開けた場所の値）。 */
  noBeam: boolean;
  sun: FeelSide;
  shade: FeelSide;
}
/** 計算できない時間帯。 */
export interface FeelGap extends FeelSpan {
  gap: true;
}
export interface FeelReason {
  bands: readonly (FeelBand | FeelGap)[];
  /** はじめに開く時間帯（面ごと）。 */
  first: Readonly<Record<Exposure, PartId>>;
}

/** 行の値。資料不足・予報から借りた値・まだ出ていない値は、無いのと同じ。 */
function valueOf(row: WeatherRow, key: string): number | null {
  const v = row[key];
  if (typeof v !== "number" || !Number.isFinite(v) || row.quality?.[key] === "insufficient") return null;
  const origin = row.origin as Partial<Record<string, string>> | undefined;
  return row.type === "actual" && origin?.[key] === "forecast" ? null : v;
}

/** 1 時間の計算の入力。1 つでも欠けていれば null。 */
function hourOf(row: WeatherRow | undefined, station: string): Hour | null {
  if (!row) return null;
  const [temp, humidity, wind] = [valueOf(row, "temp"), valueOf(row, "humidity"), valueOf(row, "wind")];
  if (temp == null || humidity == null || wind == null || humidity < 0 || humidity > 100 || wind < 0) return null;
  const forecast = row.type === "forecast";
  const height = forecast ? FORECAST_WIND_HEIGHT : anemometerHeightOn(row.date).height;
  // 太陽がずっと沈んでいる 1 時間：日照の空欄は 0。
  const night = hourRadiation(row.date, row.n, station, 1)?.ghi === 0;
  const [hours, rain] = night ? [0, 0] : [valueOf(row, "sun"), valueOf(row, "rain")];
  if (hours == null || rain == null || hours < 0) return null;
  const r = hourRadiation(row.date, row.n, station, hours, rain);
  return r && { temp, humidity, wind: { v: wind, height }, sun: { hours, onSun: r.dmrtSun, onShade: r.dmrtShade, global: r.ghi }, forecast };
}

const at10m = (w: Hour["wind"], exponent: number) => w.v * (FORECAST_WIND_HEIGHT / w.height) ** exponent;
type Feel = (h: Hour) => number;
/** 体感温度（UTCI）。 */
const feelOn = (exposure: Exposure): Feel => (h) => utci(h.temp, h.temp + (exposure === "sun" ? h.sun.onSun : h.sun.onShade), at10m(h.wind, WIND_EXPONENT), h.humidity);
/** 照らし合わせる別の式。 */
const otherOn = (exposure: Exposure): Feel => (h) =>
  apparentTemperature(h.temp, h.humidity, windAtPerson(h.wind.v, h.wind.height, OTHER.alpha)) + (exposure === "sun" ? sunWarming(h.sun.global, at10m(h.wind, OTHER.alpha), OTHER.absorb) : 0);

/** 先に入れ替えた物の数ごとの重み：|S|!(3−|S|)! ÷ 4!（24 通りの順番の平均）。 */
const WEIGHTS = [6 / 24, 2 / 24, 2 / 24, 6 / 24] as const;
/** 昨日の 1 時間から今日の 1 時間への差を、4 つに分ける。足すと差にちょうど一致し、昨日と同じ物は 0。 */
export function splitFeel(feel: Feel, before: Hour, after: Hour): Parts {
  const subsets = Array.from({ length: 2 ** FACTORS.length }, (_, mask) => FACTORS.filter((_f, i) => (mask >> i) & 1));
  const swapped = (set: readonly Factor[]): number => feel({ ...before, ...Object.fromEntries(set.map((k) => [k, after[k]])) });
  const part = (f: Factor) => subsets.filter((s) => !s.includes(f)).reduce((sum, s) => sum + WEIGHTS[s.length]! * (swapped([...s, f]) - swapped(s)), 0);
  return { sun: part("sun"), wind: part("wind"), temp: part("temp"), humidity: part("humidity") };
}

const mean = (v: readonly number[]) => v.reduce((a, b) => a + b, 0) / v.length;
const sum = (v: readonly number[]) => v.reduce((a, b) => a + b, 0);
const totalOf = (p: Parts) => sum(FACTORS.map((f) => p[f]));
/** 効いた大きさの順。 */
export const byWeight = (p: Parts): Factor[] => [...FACTORS].sort((a, b) => Math.abs(p[b]) - Math.abs(p[a]));
type Pair = readonly [Hour, Hour];
const averaged = (pairs: readonly Pair[], feel: Feel): Parts => {
  const each = pairs.map(([a, b]) => splitFeel(feel, a, b));
  return { sun: mean(each.map((p) => p.sun)), wind: mean(each.map((p) => p.wind)), temp: mean(each.map((p) => p.temp)), humidity: mean(each.map((p) => p.humidity)) };
};

/** その物の実際の値の増減が、体感を動かした向きと合うか（風は強まると寒く、湿度は式の向きのまま）。 */
function shownWay(f: Factor, part: number, v: FeelBand["values"]): boolean {
  const d = v[f].after - v[f].before;
  return f === "humidity" ? d !== 0 : (f === "wind" ? -d : d) * part > 0;
}

function sideOf(pairs: readonly Pair[], exposure: Exposure, values: FeelBand["values"], forecast: boolean): FeelSide {
  const L = FEEL_REASON_LINES;
  const parts = averaged(pairs, feelOn(exposure));
  const other = averaged(pairs, otherOn(exposure));
  const [total, otherTotal] = [totalOf(parts), totalOf(other)];
  const [first, second] = byWeight(parts) as [Factor, Factor, ...Factor[]];
  if (Math.abs(total) < L.same) return { parts, total, lead: null, say: { kind: "same" } };
  if (total * otherTotal <= 0 || Math.abs(otherTotal) < L.other) return { parts, total, lead: null, say: { kind: "unclear" } };
  const clear =
    !forecast &&
    byWeight(other)[0] === first &&
    other[first] * parts[first] > 0 &&
    parts[first] * total > 0 &&
    Math.abs(parts[first]) - Math.abs(parts[second]) >= L.margin &&
    shownWay(first, parts[first], values);
  const level = mean([values.temp.before, values.temp.after]);
  const way: Way = total > 0 ? "warmer" : "colder";
  const felt: FeltWord = way === "warmer" ? (level >= L.hot ? "hot" : "warm") : level >= L.cool ? "cool" : "cold";
  const slight = Math.abs(total) < L.slight;
  if (!clear) return { parts, total, lead: null, say: { kind: "change", way, felt, slight } };
  return { parts, total, lead: first, say: { kind: "reason", way, felt, slight, by: first, flatTemp: first !== "temp" && Math.abs(values.temp.after - values.temp.before) < L.flatTemp } };
}

function bandOf(window: { id: PartId; from: number; to: number }, before: readonly WeatherRow[], after: readonly WeatherRow[], station: string): FeelBand | FeelGap {
  const all = hoursOf(window);
  const span: FeelSpan = { id: window.id, from: (all[0] ?? 1) - 1, to: all[all.length - 1] ?? 0 };
  const at = (rows: readonly WeatherRow[], n: number) => hourOf(rows.find((r) => r.n === n), station);
  const pairs = all.flatMap((n) => {
    const [a, b] = [at(before, n), at(after, n)];
    // 比べる相手は観測だけ。高さの違う風速計どうしも比べない（予報は 10m の風）。
    return a && b && !a.forecast && (b.forecast || a.wind.height === b.wind.height) ? [[a, b] as const] : [];
  });
  if (!pairs.length || pairs.length < all.length * FEEL_REASON_LINES.hours) return { ...span, gap: true };
  const pair = (of: (h: Hour) => number, join: (v: readonly number[]) => number) => ({ before: join(pairs.map(([a]) => of(a))), after: join(pairs.map(([, b]) => of(b))) });
  const values = { sun: pair((h) => h.sun.hours, sum), wind: pair((h) => at10m(h.wind, WIND_EXPONENT), mean), temp: pair((h) => h.temp, mean), humidity: pair((h) => h.humidity, mean) };
  const forecast = pairs.some(([, b]) => b.forecast);
  const noBeam = window.id !== "night" && values.sun.before === 0 && values.sun.after === 0;
  return {
    ...span,
    only: pairs.length < all.length ? pairs.length : null,
    forecast,
    values,
    noBeam,
    sun: sideOf(pairs, "sun", values, forecast),
    shade: sideOf(pairs, "shade", values, forecast),
  };
}

export const isGap = (b: FeelBand | FeelGap): b is FeelGap => "gap" in b;

/** はじめに開く時間帯：わけを言える所のうち差の大きい所、無ければ差の大きい所。 */
function firstBand(bands: readonly FeelBand[], exposure: Exposure): PartId {
  const sides = bands.map((b) => ({ id: b.id, side: b[exposure] }));
  const told = sides.filter((s) => s.side.lead != null);
  return [...(told.length ? told : sides)].sort((a, b) => Math.abs(b.side.total) - Math.abs(a.side.total))[0]!.id;
}

/** 昨日と今日の時間ごとの行から。計算できる時間帯が 1 つも無ければ null。 */
export function feelReasonOf(station: string, today: string, before: readonly WeatherRow[], after: readonly WeatherRow[]): FeelReason | null {
  const bands = dayParts(today, station).map((w) => bandOf(w, before, after, station));
  const ready = bands.filter((b): b is FeelBand => !isGap(b));
  if (!ready.length) return null;
  return { bands, first: { sun: firstBand(ready, "sun"), shade: firstBand(ready, "shade") } };
}

/** 段の図：昨日の高さ（0）から、効いた順に上がり下がりして今日の高さに着くまでの、段の初めと終わり。 */
export interface FeelStep {
  factor: Factor;
  from: number;
  to: number;
}
export function stepsOf(side: FeelSide): FeelStep[] {
  const order = byWeight(side.parts);
  return order.map((factor, i) => {
    const from = sum(order.slice(0, i).map((f) => side.parts[f]));
    return { factor, from, to: from + side.parts[factor] };
  });
}
/** 表のますの濃さ：この差でいちばん濃くする（見せ方の刻み）。 */
const HEAT_TOP = 6;
export const heatOf = (part: number): { way: Way | null; share: number } => ({ way: Math.abs(part) < 0.05 ? null : part > 0 ? "warmer" : "colder", share: Math.min(1, Math.abs(part) / HEAT_TOP) });
