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
//   予報   … 予報の時刻が入る時間帯は、いちばん効いた物を決めない（予報では 60〜72% しか合わなかった）。予報が入るかは、欠けた時刻を除く前の、
//             時間帯の全部の時刻で見る（除いてから見ると、値の欠けた予報の時刻が消えて、観測だけの答えに見える。12/28 外部レビュー R3 ①）
//   対比   … 「〇〇は同じでも、△△は違う」（12/28 渡辺さん「〇〇は同じでも　朝と昼過ぎ　ひなたと日かげでは」、札「表の4つとも作る」）。
//             打ち消し（cancel）と、気温と体感が逆（against）は 1 つの時間帯の一言。日なたと日かげ（exposures）・朝と昼過ぎ（parts）は、
//             はじめに出す一言（head）の候補で、どれを出すかは差の大きさで決める（1 つだけ）
//   範囲   … ありえない値（1 時間の日照が 1 より大きい、負の雨など）と、UTCI の式が使える範囲の外は、欠けと同じ（R3 ④）
import { anemometerHeightOn } from "../availability";
import { addDays } from "../dates";
import { dayParts, type PartId } from "../dayParts";
import { apparentTemperature, FORECAST_WIND_HEIGHT, sunWarming, windAtPerson } from "../feel";
import { at10m, type Exposure, type FeelHour, readFeelHour, swapFits, utciOf } from "../feelHour";
import { hoursOf } from "../timeBands";
import type { WeatherRow } from "../types";
import type { CozySun } from "./cozySun";
import type { FeelFlow } from "./feelFlow";
import { WORD_BOUNDS } from "../wpe/ledger";

/** 画面の並びの順（効きやすい物から）。 */
export const FACTORS = ["sun", "wind", "temp", "humidity"] as const;
export type Factor = (typeof FACTORS)[number];
export type { Exposure };
export type Way = "warmer" | "colder";

/** 対比（どれも仮。5 年の昼過ぎで、日なたと日かげ・朝と昼過ぎ・打ち消し・気温と逆に当たる日を数えて置いた）。 */
const CONTRAST_LINES = {
  /** 「ほぼ同じ」の側：体感の差がこれより小さい（ふつうの「ほぼ同じ」より厳しくする。1.9 と 2.1 を対比にしない）。 */
  still: 1,
  /** 2 つの側の、差の開き。 */
  apart: 2,
  /** 打ち消し：上げた物と下げた物が、どちらもこれだけ効いた。 */
  push: 2,
  /** 気温と体感が逆：平均気温の差がこれ以上。 */
  temp: WORD_BOUNDS.nearSame.run,
} as const;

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
  /** 比べた日のその時間の体感温度（UTCI の平均）がこれより低ければ、暖かい側を「寒さがやわらいだ」と言う（2026-12-30 渡辺さん。UTCI の区分で「寒さの負担なし」の下の端）。 */
  eased: 9,
} as const;
/** 別の式で使う、市街地の風と、日差しを受ける割合（shared/feel.ts の初めの設定と同じ）。 */
const OTHER = { alpha: 0.4, absorb: 0.2 } as const;

type Hour = FeelHour;
type Parts = Readonly<Record<Factor, number>>;

/** 画面の一言が言うこと。reason＝わけまで、change＝暖かい・寒いまで、same＝ほぼ同じ、unclear＝向きを決められない。 */
export type FeelSay =
  | { kind: "reason"; way: Way; felt: FeltWord; slight: boolean; by: Factor; flatTemp: boolean }
  | { kind: "change"; way: Way; felt: FeltWord; slight: boolean }
  | { kind: "same" }
  /** 打ち消し：ほぼ同じだが、うち 2 つが大きく逆に効いた。 */
  | { kind: "cancel"; though: Factor; thoughWay: Way; by: Factor; byWay: Way }
  /** 気温は上がった（下がった）のに、体感は逆。by は、いちばん効いた物（言えなければ null）。 */
  | { kind: "against"; way: Way; felt: FeltWord; slight: boolean; by: Factor | null }
  | { kind: "unclear" };
/** 2 つの側の対比：same＝片方はほぼ同じ、opposite＝向きが逆。言うのは、動いた側（opposite では後の側）の一言。 */
export interface FeelContrast {
  kind: "exposures" | "parts";
  how: "same" | "opposite";
  /** 先に言う側（ほぼ同じ側・逆の側）の時間帯と面、その暖かい・寒い。later＝言いたい側はもう過ぎたのに、こちらはまだ（朝が過ぎ、昼過ぎは見込み）。 */
  other: { band: FeelPart; exposure: Exposure; felt: FeltWord | null; later: boolean };
  way: Way;
  felt: FeltWord;
  slight: boolean;
  by: Factor | null;
}
/** はじめに出す一言：開く時間帯と、2 つの側の対比（無ければ、その時間帯の一言）。 */
export interface FeelHead {
  band: FeelPart;
  contrast: FeelContrast | null;
}
export type FeltWord = "warm" | "eased" | "hot" | "cold" | "cool";

export interface FeelSide {
  parts: Parts;
  total: number;
  /** いちばん効いた物。決められない・予報が入るときは null。 */
  lead: Factor | null;
  say: FeelSay;
}
/**
 * 札の時間帯：太陽で決まる 5 つ（shared/dayParts.ts）の前後に、0 時からの「夜明け前」と、24 時までの「夜遅く」を足して、一日を切れ目なく覆う
 * （2026-12-29 渡辺さん「20から24時と24から6時を追加すべき？」）。
 */
export type FeelPart = PartId | "predawn" | "late";
const feelParts = (date: string, station: string): readonly { id: FeelPart; from: number; to: number }[] => {
  const parts = dayParts(date, station);
  return [{ id: "predawn", from: 0, to: parts[0]!.from }, ...parts, { id: "late", from: parts[parts.length - 1]!.to, to: 24 * 60 }];
};
/** 暗い時間帯：直射の印を付けない。 */
const DARK: readonly FeelPart[] = ["predawn", "night", "late"];
/** はじめの一言に選ばない時間帯：多くの人が寝ている。 */
const ASLEEP: readonly FeelPart[] = ["predawn", "late"];
/** 時間帯と、その初めと終わり（時）。季節で動くので、名前にはいつも時間を添える（12/28 渡辺さん「朝とか使う時は念のため時間を入れて」）。 */
export interface FeelSpan {
  id: FeelPart;
  from: number;
  to: number;
}
/** 比べる元の時間帯（1 つ前の時間と比べるとき）。yesterday＝夜明け前の元になる、昨日の夜遅く。 */
export interface FeelFrom extends FeelSpan {
  yesterday: boolean;
  /** 一部の時刻だけで計算したときの、使った時刻の数。 */
  only: number | null;
}
export interface FeelBand extends FeelSpan {
  /** 1 つ前の時間と比べたときの元。昨日の同じ時間と比べたときは null。 */
  base: FeelFrom | null;
  /** 一部の時刻だけで計算したときの、使った時刻の数。全部そろえば null。 */
  only: number | null;
  /** 予報の時刻が入る。 */
  forecast: boolean;
  /** もう過ぎた時間帯（終わりの時刻か、その後の観測が届いている）。一言を「感じられたはず」と言う。 */
  over: boolean;
  /** 昨日と今日の実際の値（日差しは日照の時間の合計、ほかは平均）。1 つ前の時間との比べでは、長さが違うので、日差しは 1 時間あたりの分。 */
  values: Readonly<Record<Factor, { before: number; after: number }>>;
  /** 昨日も今日も日が差さない（値は、空からの日射だけの開けた場所の値）。 */
  noBeam: boolean;
  sun: FeelSide;
  shade: FeelSide;
}
/** 1 つ前の時間との比べで、一言に言うこと：向きと大きさまで。要因は言わない（同じ日の中の比べは、いちばん効いた物がほぼ毎日同じ。昼過ぎ → 夜の日なたは 99% が日差し）。 */
const plainSay = (s: FeelSay): FeelSay =>
  s.kind === "cancel" ? { kind: "same" } : s.kind === "reason" || s.kind === "against" ? { kind: "change", way: s.way, felt: s.felt, slight: s.slight } : s;
/** 計算できない時間帯。 */
export interface FeelGap extends FeelSpan {
  gap: true;
}
export interface FeelReason {
  bands: readonly (FeelBand | FeelGap)[];
  /** はじめに出す一言（面ごと）。 */
  head: Readonly<Record<Exposure, FeelHead>>;
  /** 段の図の上から下までの、いちばん大きい幅（全部の時間帯、日なたと日かげ）。図の縦の尺度を、どれを開いても同じにするため。 */
  reach: number;
}

/**
 * 答えの版：答えの形・式・言えるかの線を変えたら上げる。サーバーの端の置き場も、端末に残した札の答えも、版の違う物は使わない
 * （端末の前の答えを新しい形の札が描くと、アプリ全体が「画面を表示できませんでした」になり、開き直しても直らない。2026-12-29 外部レビュー）。
 * 上げ忘れは test/feel-compare.test.ts の「版」が落とす。
 */
export const FEEL_COMPARE_VERSION = 6;

/** 札 1 枚分の答え（/api/feel-today）：昨日の同じ時間との比べと、1 つ前の時間との比べ。比べられる時間帯が無い方は null。 */
export interface FeelToday {
  version: number;
  station: string;
  today: string;
  yesterday: FeelReason | null;
  /** 一日の流れ（yesterday と同じ比べから）。 */
  flow: Readonly<Record<Exposure, FeelFlow>> | null;
  /** 風をよけられる日なたならポカポカする昼過ぎ（flow と同じ札に出す）。 */
  cozy: CozySun | null;
  previous: FeelReason | null;
}

/** 選んだ 2 日の、比べる元がどの日か（比べ方の名前と同じ。src/compare.ts の presetOf が日付から決める）。 */
export type FeelBaseDay = "sameDate" | "sameWeekday" | "yesterday" | "lastWeek" | "nextWeek" | "custom";

/** 選んだ 2 日の札の答え（/api/feel-pair）。比べられなければ reason は null で、わけが refused。 */
export interface FeelPair {
  version: number;
  station: string;
  base: string;
  target: string;
  reason: FeelReason | null;
  refused: FeelRefusal | null;
  /** target の日の中の、1 つ前の時間との比べ（「日ごと」の札）。base が前の日のときだけ。比べられる時間帯が無ければ null。 */
  previous: FeelReason | null;
  /** 一日の流れ。base が前の日のときだけ。 */
  flow: Readonly<Record<Exposure, FeelFlow>> | null;
  /** 風をよけられる日なたならポカポカする昼過ぎ（flow と同じ札に出す）。 */
  cozy: CozySun | null;
}

/** 1 時間の計算の入力（shared/feelHour.ts）。計算できなければ null。 */
function hourOf(row: WeatherRow | undefined, station: string): Hour | null {
  const h = row && readFeelHour(row, station);
  return typeof h === "object" ? h : null;
}

type Feel = (h: Hour) => number;
/** 体感温度（UTCI）。 */
const feelOn = (exposure: Exposure): Feel => (h) => utciOf(h, exposure);
/** 照らし合わせる別の式。 */
const otherOn = (exposure: Exposure): Feel => (h) =>
  apparentTemperature(h.temp, h.humidity, windAtPerson(h.wind.v, h.wind.height, OTHER.alpha)) + (exposure === "sun" ? sunWarming(h.sun.global, h.wind.v * (FORECAST_WIND_HEIGHT / h.wind.height) ** OTHER.alpha, OTHER.absorb) : 0);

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

/** 打ち消し：いちばん上げた物といちばん下げた物が、どちらも大きく効き、別の式と実際の値でも同じ向き。湿度は「変わって」としか言えないので使わない。 */
export function cancelOf(parts: Parts, other: Parts, values: FeelBand["values"]): FeelSay | null {
  const order = FACTORS.filter((f) => f !== "humidity").sort((a, b) => parts[b] - parts[a]);
  const pushed = [order[0]!, order[order.length - 1]!] as const;
  const [up, down] = pushed;
  const told = parts[up] >= CONTRAST_LINES.push && parts[down] <= -CONTRAST_LINES.push && pushed.every((f) => other[f] * parts[f] > 0 && shownWay(f, parts[f], values));
  if (!told || Math.abs(totalOf(other)) >= FEEL_REASON_LINES.same) return null;
  const wayOf = (f: Factor): Way => (parts[f] > 0 ? "warmer" : "colder");
  // 気温を先に言う（読む人が知っている値から）。気温が入らなければ、大きく効いた方から
  const [though, by] = down === "temp" || (up !== "temp" && -parts[down] > parts[up]) ? [down, up] : [up, down];
  return { kind: "cancel", though, thoughWay: wayOf(though), by, byWay: wayOf(by) };
}

/** 気温と体感が逆：平均気温は線（CONTRAST_LINES.temp）より動いたのに、体感は逆へ動いた。 */
export const againstOf = (dTemp: number, total: number): boolean => Math.abs(dTemp) >= CONTRAST_LINES.temp && dTemp * total < 0;

function sideOf(pairs: readonly Pair[], exposure: Exposure, values: FeelBand["values"], forecast: boolean): FeelSide {
  const L = FEEL_REASON_LINES;
  const parts = averaged(pairs, feelOn(exposure));
  const other = averaged(pairs, otherOn(exposure));
  const [total, otherTotal] = [totalOf(parts), totalOf(other)];
  const [first, second] = byWeight(parts) as [Factor, Factor, ...Factor[]];
  if (Math.abs(total) < L.same) return { parts, total, lead: null, say: (!forecast && cancelOf(parts, other, values)) || { kind: "same" } };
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
  const stillCold = mean(pairs.map(([, now]) => utciOf(now, exposure))) < L.eased;
  const felt: FeltWord = way === "warmer" ? (level >= L.hot ? "hot" : stillCold ? "eased" : "warm") : level >= L.cool ? "cool" : "cold";
  const slight = Math.abs(total) < L.slight;
  const dTemp = values.temp.after - values.temp.before;
  if (!forecast && againstOf(dTemp, total)) return { parts, total, lead: clear ? first : null, say: { kind: "against", way, felt, slight, by: clear ? first : null } };
  if (!clear) return { parts, total, lead: null, say: { kind: "change", way, felt, slight } };
  return { parts, total, lead: first, say: { kind: "reason", way, felt, slight, by: first, flatTemp: first !== "temp" && Math.abs(dTemp) < L.flatTemp } };
}

interface Slot extends FeelSpan {
  date: string;
  hours: readonly number[];
}
const slotOf = (w: { id: FeelPart; from: number; to: number }, date: string): Slot => {
  const hours = hoursOf(w);
  return { id: w.id, date, hours, from: (hours[0] ?? 1) - 1, to: hours[hours.length - 1] ?? 0 };
};
/** その日のその時刻の行。別の日の行は使わず、同じ時刻の行が 2 つあれば、どちらとも決めずに無いのと同じ（R3 ③）。 */
const rowsAt = (rows: readonly WeatherRow[], slot: Pick<Slot, "date" | "hours">) =>
  slot.hours.map((n) => {
    const found = rows.filter((r) => r.date === slot.date && r.n === n);
    return found.length === 1 ? found[0] : undefined;
  });
/** 高さの違う風速計どうしは比べない（予報は 10m の風）。 */
const sameGauge = (a: Hour, b: Hour) => a.forecast || b.forecast || a.wind.height === b.wind.height;
/** その時間帯が過ぎたか：予報が入らず、終わりの時刻か、その後の観測がある。 */
const overOf = (rows: readonly WeatherRow[], today: string, to: number, forecast: boolean) => !forecast && rows.some((r) => r.date === today && r.n >= to && r.type !== "forecast");
const someForecast = (rows: readonly (WeatherRow | undefined)[]) => rows.some((r) => r?.type === "forecast");
const valuesOf = (before: readonly Hour[], after: readonly Hour[], sunJoin: (v: readonly number[]) => number): FeelBand["values"] => {
  const pair = (of: (h: Hour) => number, join: (v: readonly number[]) => number) => ({ before: join(before.map(of)), after: join(after.map(of)) });
  return { sun: pair((h) => h.sun.hours, sunJoin), wind: pair((h) => at10m(h.wind), mean), temp: pair((h) => h.temp, mean), humidity: pair((h) => h.humidity, mean) };
};

/** 比べられないわけ：元の時間に予報が入る・風速計が移った（2023-03-02 をまたぐ）・そろう時刻が半分に満たない。 */
export type FeelRefusal = "baseForecast" | "gauge" | "few";
/** 比べる時間：日付と、初めと終わり（時）。 */
export interface FeelHours {
  date: string;
  from: number;
  to: number;
}
export interface FeelCompared {
  /** 計算に使った時刻（1〜24。その時刻までの 1 時間）。 */
  used: readonly number[];
  /** 求めた時間に予報の時刻がある（要因を言わない）。 */
  forecast: boolean;
  /** 計算に使った時刻に予報がある。 */
  usedForecast: boolean;
  /** 実際の値（日差しは日照の時間の合計、ほかは平均）。 */
  values: FeelBand["values"];
  sun: FeelSide;
  shade: FeelSide;
}
/** 違う日の同じ時間の比べ：同じ時刻どうし。札（feelReasonOf）と、体感を比べる API（worker/src/answers/feelCompare.ts）が、同じこれを使う。 */
export function feelCompareOf(station: string, base: FeelHours, target: FeelHours, before: readonly WeatherRow[], after: readonly WeatherRow[]): FeelCompared | { refused: FeelRefusal } {
  if (base.date === target.date || base.from !== target.from || base.to !== target.to) throw new RangeError("違う日の同じ時間だけ");
  const hours = Array.from({ length: target.to - target.from }, (_, i) => target.from + 1 + i);
  const [wasRows, nowRows] = [rowsAt(before, { date: base.date, hours }), rowsAt(after, { date: target.date, hours })];
  // 元にできるのは観測だけ：元の時間に予報が 1 つでも残っていれば、値が欠けていても比べない。
  if (someForecast(wasRows)) return { refused: "baseForecast" };
  // 風速計の高さは日付で決まるので、値を読む前に断る。比べる時間が全部予報なら 10m の風なので比べられる。
  const allForecast = nowRows.every((r) => r?.type === "forecast");
  if (!allForecast && anemometerHeightOn(base.date).height !== anemometerHeightOn(target.date).height) return { refused: "gauge" };
  const met = hours.flatMap((n, i) => {
    const [a, b] = [hourOf(wasRows[i], station), hourOf(nowRows[i], station)];
    return a && b && swapFits(a, b) ? [{ n, pair: [a, b] as const }] : [];
  });
  if (!met.length || met.length < hours.length * FEEL_REASON_LINES.hours) return { refused: "few" };
  const pairs = met.map((x) => x.pair);
  const values = valuesOf(pairs.map(([a]) => a), pairs.map(([, b]) => b), sum);
  const forecast = someForecast(nowRows);
  return { used: met.map((x) => x.n), forecast, usedForecast: pairs.some(([, b]) => b.forecast), values, sun: sideOf(pairs, "sun", values, forecast), shade: sideOf(pairs, "shade", values, forecast) };
}

/** 元の日（base）の同じ時間帯との比べ。比べられなければ、そのわけ（why。札の行には出さない）。 */
function bandOf(now: Slot, base: string, today: string, before: readonly WeatherRow[], after: readonly WeatherRow[], station: string): FeelBand | (FeelGap & { why: FeelRefusal }) {
  const span: FeelSpan = { id: now.id, from: now.from, to: now.to };
  const r = feelCompareOf(station, { ...span, date: base }, { ...span, date: today }, before, after);
  if ("refused" in r) return { ...span, gap: true, why: r.refused };
  const { used, forecast, values, sun, shade } = r;
  return { ...span, base: null, only: used.length < now.hours.length ? used.length : null, forecast, over: overOf(after, today, now.to, forecast), values, noBeam: noBeamOf(now.id, values), sun, shade };
}
const noBeamOf = (id: FeelPart, v: FeelBand["values"]) => !DARK.includes(id) && v.sun.before === 0 && v.sun.after === 0;

/** 1 つ前の時間帯との比べ。長さが違うので、すべての組を等しく平均する（足すと、2 つの時間帯の平均の体感の差にちょうど一致する）。 */
function stepOf(was: Slot, now: Slot, today: string, before: readonly WeatherRow[], after: readonly WeatherRow[], station: string): FeelBand | FeelGap {
  const span: FeelSpan = { id: now.id, from: now.from, to: now.to };
  const yesterday = was.date !== today;
  const [wasRows, nowRows] = [rowsAt(yesterday ? before : after, was), rowsAt(after, now)];
  if (yesterday && someForecast(wasRows)) return { ...span, gap: true };
  const hours = (rows: readonly (WeatherRow | undefined)[]) => rows.flatMap((r) => hourOf(r, station) ?? []);
  const [from, to] = [hours(wasRows), hours(nowRows)];
  const enough = (got: readonly Hour[], slot: Slot) => got.length > 0 && got.length >= slot.hours.length * FEEL_REASON_LINES.hours;
  const pairs = from.flatMap((a) => to.map((b) => [a, b] as const));
  // 組を 1 つでも落とすと、時間帯の平均の差に一致しなくなるので、全部が使えるときだけ
  if (!enough(from, was) || !enough(to, now) || !pairs.every(([a, b]) => sameGauge(a, b) && swapFits(a, b))) return { ...span, gap: true };
  const values = valuesOf(from, to, mean);
  // 長さが違うので、日差しは 1 時間あたりの分で渡す
  const shown = { ...values, sun: { before: values.sun.before * 60, after: values.sun.after * 60 } };
  const forecast = someForecast(wasRows) || someForecast(nowRows);
  const side = (e: Exposure): FeelSide => {
    const made = sideOf(pairs, e, values, forecast);
    return { ...made, say: plainSay(made.say) };
  };
  return {
    ...span,
    base: { id: was.id, from: was.from, to: was.to, yesterday, only: from.length < was.hours.length ? from.length : null },
    only: to.length < now.hours.length ? to.length : null,
    forecast,
    over: overOf(after, today, now.to, forecast),
    values: shown,
    noBeam: noBeamOf(now.id, values),
    sun: side("sun"),
    shade: side("shade"),
  };
}

export const isGap = (b: FeelBand | FeelGap): b is FeelGap => "gap" in b;

/** その側の、暖かい・寒いの言葉（ほぼ同じ・決められない側は null）。 */
const feltOf = (s: FeelSay) => ("felt" in s ? s : null);
/** 2 つの側の対比。here が言いたい側（opposite では後に言う側）。どちらにも当たらなければ null。 */
function contrastOf(kind: FeelContrast["kind"], other: { band: FeelBand; exposure: Exposure }, here: { band: FeelBand; exposure: Exposure }): FeelContrast | null {
  const [a, b] = [other.band[other.exposure], here.band[here.exposure]];
  const [saidA, saidB] = [feltOf(a.say), feltOf(b.say)];
  if (!saidB || Math.abs(a.total - b.total) < CONTRAST_LINES.apart) return null;
  const how = Math.abs(a.total) < CONTRAST_LINES.still ? "same" : saidA && saidA.way !== saidB.way ? "opposite" : null;
  if (!how) return null;
  return { kind, how, other: { band: other.band.id, exposure: other.exposure, felt: how === "same" ? null : saidA!.felt, later: how === "same" && here.band.over && !other.band.over }, way: saidB.way, felt: saidB.felt, slight: saidB.slight, by: b.lead };
}

/** 日なたと日かげの対比：同じ時間帯の、もう片方の面と。 */
export const exposuresOf = (band: FeelBand, exposure: Exposure): FeelContrast | null => contrastOf("exposures", { band, exposure: exposure === "sun" ? "shade" : "sun" }, { band, exposure });
/** 朝と昼過ぎの対比：同じ面の、もう片方の時間帯と。 */
export const partsOf = (other: FeelBand, here: FeelBand, exposure: Exposure): FeelContrast | null => contrastOf("parts", { band: other, exposure }, { band: here, exposure });

/** はじめに出す一言。わけを言える時間帯のうち差の大きい所（無ければ差の大きい所）と、対比の、大きい方。対比の大きさは 2 つの側の開き、打ち消しの大きさは消し合った分。 */
function headOf(bands: readonly FeelBand[], exposure: Exposure): FeelHead {
  const weight = (b: FeelBand) => {
    const { say, parts, total } = b[exposure];
    return say.kind === "cancel" ? Math.min(Math.abs(parts[say.though]), Math.abs(parts[say.by])) : Math.abs(total);
  };
  const told = bands.filter((b) => b[exposure].lead != null || b[exposure].say.kind === "cancel" || b[exposure].say.kind === "against");
  const alone = [...(told.length ? told : bands)].sort((a, b) => weight(b) - weight(a))[0]!;
  const at = (id: FeelPart) => bands.find((b) => b.id === id);
  const [morning, noon] = [at("morning"), at("noon")];
  const gapOf = (c: FeelContrast, here: FeelBand) => Math.abs(here[exposure].total - bands.find((b) => b.id === c.other.band)![c.other.exposure].total);
  const found = [
    noon && { here: noon, c: exposuresOf(noon, exposure) },
    morning && noon && { here: noon, c: partsOf(morning, noon, exposure) },
    // 昼過ぎはほぼ同じで、朝が違う日
    morning && noon && Math.abs(noon[exposure].total) < CONTRAST_LINES.still && { here: morning, c: partsOf(noon, morning, exposure) },
  ].flatMap((x) => (x && x.c ? [{ band: x.here.id, contrast: x.c, gap: gapOf(x.c, x.here) }] : []));
  const best = found.sort((a, b) => b.gap - a.gap)[0];
  const plain: FeelHead = { band: alone.id, contrast: null };
  if (!best) return plain;
  const { say } = alone[exposure];
  // 「平均気温はほぼ同じでも」と言える一言は、もう「〇〇は同じでも」の形なので、ほぼ同じ側との対比には替えない
  const flat = exposure === "sun" && say.kind === "reason" && say.flatTemp;
  const wins = best.band === alone.id ? !(flat && best.contrast.how === "same") : best.gap >= weight(alone);
  return wins ? { band: best.band, contrast: best.contrast } : plain;
}

/**
 * 選んだ 2 日の、同じ時間帯どうしの比べ（「比べる」のページの札。2026-12-29 渡辺さんの札「「比べる」から作る」）。時間帯の区切りは、比べる方の日（target）の太陽で決める。
 * 線は昨日との比べと同じ物を使う：測った日射で分けた答えと、いちばん効いた物が 98%、上がり下がりが 99.6% 同じだった（前週・前年同日・前年同曜日の日なた。高知の 2021-11〜2026-11）。
 * 比べられる時間帯が 1 つも無ければ、そのわけ。
 */
export function feelPairOf(station: string, base: string, target: string, before: readonly WeatherRow[], after: readonly WeatherRow[]): FeelReason | { refused: FeelRefusal } {
  const made = feelParts(target, station).map((w) => bandOf(slotOf(w, target), base, target, before, after, station));
  const ready = made.filter((b): b is FeelBand => !isGap(b));
  if (!ready.length) {
    const whys = made.flatMap((b) => ("why" in b ? [b.why] : []));
    return { refused: (["gauge", "baseForecast"] as const).find((w) => whys.includes(w)) ?? "few" };
  }
  const awake = ready.filter((b) => !ASLEEP.includes(b.id));
  const first = awake.length ? awake : ready;
  const bands = made.map((b) => (isGap(b) ? { id: b.id, from: b.from, to: b.to, gap: b.gap } : b));
  return { bands, head: { sun: headOf(first, "sun"), shade: headOf(first, "shade") }, reach: reachOf(ready) };
}

/** 昨日と今日の時間ごとの行から。計算できる時間帯が 1 つも無ければ null。 */
export function feelReasonOf(station: string, today: string, before: readonly WeatherRow[], after: readonly WeatherRow[]): FeelReason | null {
  const r = feelPairOf(station, addDays(today, -1), today, before, after);
  return "refused" in r ? null : r;
}

/** 1 つ前の時間と比べる（2026-12-29 渡辺さん「基準を昨日と時間で切り替え」「朝なら前日の夜との比較」）。夜明け前は昨日の夜遅くと、ほかは今日の 1 つ前の時間帯と。 */
export function feelStepsOf(station: string, today: string, before: readonly WeatherRow[], after: readonly WeatherRow[]): FeelReason | null {
  const yesterday = addDays(today, -1);
  const last = feelParts(yesterday, station).find((w) => w.id === "late");
  const slots = feelParts(today, station).map((w) => slotOf(w, today));
  const bands = slots.map((now, i) => {
    const was = i ? slots[i - 1] : last && slotOf(last, yesterday);
    return was ? stepOf(was, now, today, before, after, station) : { id: now.id, from: now.from, to: now.to, gap: true as const };
  });
  const ready = bands.filter((b): b is FeelBand => !isGap(b));
  if (!ready.length) return null;
  const awake = ready.filter((b) => !ASLEEP.includes(b.id));
  const first = awake.length ? awake : ready;
  const widest = (e: Exposure): FeelHead => ({ band: [...first].sort((a, b) => Math.abs(b[e].total) - Math.abs(a[e].total))[0]!.id, contrast: null });
  return { bands, head: { sun: widest("sun"), shade: widest("shade") }, reach: reachOf(ready) };
}

/** 段の図：昨日の高さ（0）から、FACTORS の順（下の表と同じ列）に上がり下がりして今日の高さに着くまでの、段の初めと終わり。 */
export interface FeelStep {
  factor: Factor;
  from: number;
  to: number;
}
export function stepsOf(side: FeelSide): FeelStep[] {
  return FACTORS.map((factor, i) => {
    const from = sum(FACTORS.slice(0, i).map((f) => side.parts[f]));
    return { factor, from, to: from + side.parts[factor] };
  });
}
/** 段の図の、いちばん上と下（比べる元＝0 を含む）。 */
export const edgesOf = (side: FeelSide): { hi: number; lo: number } => {
  const levels = [0, ...stepsOf(side).map((s) => s.to)];
  return { hi: Math.max(...levels), lo: Math.min(...levels) };
};
const reachOf = (bands: readonly FeelBand[]): number =>
  Math.max(...bands.flatMap((b) => [b.sun, b.shade]).map((s) => {
    const { hi, lo } = edgesOf(s);
    return hi - lo;
  }));

/** 表のますの濃さ：この差でいちばん濃くする（見せ方の刻み）。 */
export const HEAT_TOP = 6;
export const heatOf = (part: number): { way: Way | null; share: number } => ({ way: Math.abs(part) < 0.05 ? null : part > 0 ? "warmer" : "colder", share: Math.min(1, Math.abs(part) / HEAT_TOP) });
