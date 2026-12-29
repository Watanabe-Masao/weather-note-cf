// 今日の札の状態：事実（日の行・平年値・X1 の材料）から、札の台帳（TODAY_CARDS）の言葉が読む状態を決める。
// 札の置き場（worker/src/cards/）はこの答えの中を見ずに、言葉の層の 〜Said へ渡すだけ（shared/stated.ts、test/layers の state.handed）。
// 計算と比べは今の画面と同じ主張がする（ここは組にするだけ）。材料が足りず状態が決まらなければ null。
// 受け取るのは事実だけ。線の値・段の名前・真偽は受け取らない（test/layers の state.facts）。
// 札に出すかの線（あと 2℃ 以内・3 日からなど）と順は、ここで決めない。
import { type NightFallSay, nightFallCardOf } from "./nightFallCard";
import { type SpreadSay, spreadCardOf } from "./spreadCard";
import type { Clock, Day, PastDay, SeenDay, SoFarMax, StationId, TenDay } from "../facts";
import type { OfficialDay } from "../jmaOfficial";
import { type Plotted, plotted } from "../plotted";
import type { WeatherRow } from "../types";
import { type OnDay, type Stated, stated } from "../stated";
import type { AggDay } from "../wpe/publicPeriod";
import { maxPairsOf, type X1Input } from "../x1/near";
import { maxFlowState, type MaxFlowState, type MaxNearState, nearState } from "../x1/state";
import { dayValueClaim } from "./day";
import { type EdgeTimeSay, edgeTimeCardOf } from "./edgeTimeCard";
import type { FlowSay } from "./dayFlow";
import { type LastYearMaxClaim, lastYearMaxClaimOf } from "./lastYearMax";
import { type MaxRunBasis, maxRunCardOf } from "./maxRunCard";
import { type MinLowInput, minLowOf } from "./minLow";
import { type MonthRainInput, monthRainOf } from "./monthRain";
import { periodLowDiffClaim } from "./periodLow";
import { rainDryOf, type StreakInput } from "./rainDry";
import { type MonthRainRankSay, monthRainRankOf } from "./monthRainRankCard";
import type { RainShape } from "./rainShape";
import { rainShapeCardOf, type RainShapeSay } from "./rainShapeCard";
import type { SameSeasonItem } from "./sameSeason";
import { type SeasonFirstCard, type SeasonFirstSay, seasonFirstCardOf } from "./seasonFirstCard";
import { type SeasonNormals, type SeasonTempClaim, seasonTempClaimOf } from "./seasonTemp";
import { type SinceRankSay, sinceRankCardOf } from "./sinceRankCard";
import { type SolsticeClaim, solsticeClaimOf } from "./solstice";
import { todayMaxHeld } from "./todayMaxHeld";
import { type UsualTempClaim, usualTempClaimOf } from "./usualTemp";

type Ok<T> = Extract<T, { kind: "ok" }>;
type State<T> = Stated<OnDay<T>>;
const on = <T>(day: string, of: T | null): State<T> | null => (of == null ? null : stated({ day, of }));
/** 札に出す答え（ok）と、出さない答え（none・まだの loading）だけを受ける。答えの種類が増えたら、呼ぶ所が型の検査で止まる。 */
const ok = <T extends { kind: "ok" } | { kind: "none" | "loading" }>(day: string, c: T): State<Ok<T>> | null => (c.kind === "ok" ? stated({ day, of: c as Ok<T> }) : null);

/** 最高気温：流れと、2 日ずつの比べ（明日と今日・今日 T 時までと昨日・昨日と一昨日）。 */
export interface MaxStates {
  flow: State<MaxFlowState>;
  ahead: State<MaxNearState>;
  soFar: State<MaxNearState>;
  past: State<MaxNearState>;
}
export function maxStates(today: Day, seenToday: X1Input, seenYday: X1Input): MaxStates {
  const p = maxPairsOf(seenToday, seenYday, today);
  const day = <T>(of: T): State<T> => stated({ day: today, of });
  return { flow: day(maxFlowState(p)), ahead: day({ ...nearState(p.ahead), todayHeld: todayMaxHeld(p.soFar, p.ahead) }), soFar: day(nearState(p.soFar)), past: day(nearState(p.past)) };
}
/** 最高気温の続き（言える日だけ）：文の材料・根拠の行の材料・図の点。now は今の時刻、days は今日ここまでと前の日の観測、ahead は今日からの気象庁の予報。 */
export interface MaxRunStates {
  run: State<FlowSay>;
  basis: State<MaxRunBasis>;
  figure: Plotted;
}
export function maxRunStates(today: Day, station: StationId, now: Clock, days: readonly SeenDay[], ahead: readonly OfficialDay[]): MaxRunStates | null {
  const c = maxRunCardOf(today, station, now, days, ahead);
  return c && { run: stated({ day: today, of: c.say }), basis: stated({ day: today, of: c.basis }), figure: plotted({ day: today, points: c.points }) };
}
/** 季節の始まり（昨日が、はじめて・はじめて 3 日続いた・14 日以上ぶりに当たる日だけ）：文の材料と、図の点（はじめての日だけ）。past は昨日までの日ごとの値。 */
export interface SeasonFirstStates {
  say: State<SeasonFirstSay>;
  figure: Plotted | null;
}
const seasonFirstOn = (today: Day, c: SeasonFirstCard | null): SeasonFirstStates | null => c && { say: stated({ day: today, of: c.say }), figure: c.points.length ? plotted({ day: today, points: c.points }) : null };
/** 寒い側（冬日・最高 10℃ 未満・最低 5℃ 未満）。 */
export const seasonFirstColdState = (today: Day, station: StationId, past: readonly PastDay[]): SeasonFirstStates | null => seasonFirstOn(today, seasonFirstCardOf(today, station, past, "cold"));
/** 暖かい側（夏日・真夏日・猛暑日・最低 25℃ 以上）。 */
export const seasonFirstWarmState = (today: Day, station: StationId, past: readonly PastDay[]): SeasonFirstStates | null => seasonFirstOn(today, seasonFirstCardOf(today, station, past, "warm"));
/** 1978 年からの順位（昨日の値が、前後 7 日の月日の中で何番目か）：文の材料と、図の点（年ごとの値と、最後に昨日）。何番目まで札に出すかは重さの側。 */
export interface SinceRankStates {
  say: State<SinceRankSay>;
  figure: Plotted;
}
function sinceRankOn(today: Day, station: StationId, past: readonly PastDay[], item: SameSeasonItem): SinceRankStates | null {
  const c = sinceRankCardOf(today, station, past, item);
  return c && { say: stated({ day: today, of: c.say }), figure: plotted({ day: today, points: c.points }) };
}
export const sinceRankMaxState = (today: Day, station: StationId, past: readonly PastDay[]): SinceRankStates | null => sinceRankOn(today, station, past, "max");
export const sinceRankMinState = (today: Day, station: StationId, past: readonly PastDay[]): SinceRankStates | null => sinceRankOn(today, station, past, "min");
export const sinceRankRainState = (today: Day, station: StationId, past: readonly PastDay[]): SinceRankStates | null => sinceRankOn(today, station, past, "rain");
/** 昨日の最高・最低が、日中・朝の時間帯の外で出たか：文の材料と、図の点。どれだけ違えば札に出すかは重さの側。 */
export interface EdgeTimeStates {
  say: State<EdgeTimeSay>;
  figure: Plotted;
}
function edgeTimeOn(today: Day, ten: readonly TenDay[], past: readonly PastDay[], item: EdgeTimeSay["item"]): EdgeTimeStates | null {
  const c = edgeTimeCardOf(today, ten, past, item);
  return c && { say: stated({ day: today, of: c.say }), figure: plotted({ day: today, points: c.points }) };
}
export const edgeMaxState = (today: Day, ten: readonly TenDay[], past: readonly PastDay[]): EdgeTimeStates | null => edgeTimeOn(today, ten, past, "max");
export const edgeMinState = (today: Day, ten: readonly TenDay[], past: readonly PastDay[]): EdgeTimeStates | null => edgeTimeOn(today, ten, past, "min");
/** 昨日の雨の降り方（いつ強まったかを言える日だけ）：文の材料・降り始めからやむまで（時刻は昨日の 0 時から数えるので、昨日を基準の日にする）・図の点。 */
export interface RainShapeStates {
  say: State<RainShapeSay>;
  shape: State<RainShape>;
  figure: Plotted;
}
export function rainShapeStates(today: Day, station: StationId, hours: readonly WeatherRow[], past: readonly PastDay[]): RainShapeStates | null {
  const c = rainShapeCardOf(today, station, hours, past);
  return c && { say: stated({ day: today, of: c.say }), shape: stated({ day: c.shape.date, of: c.shape }), figure: plotted({ day: today, points: c.points }) };
}
/** 夜の冷え方（下がりが前の 30 夜のどれよりも大きい朝だけ）：文の材料・図の点。 */
export interface NightFallStates {
  say: State<NightFallSay>;
  figure: Plotted;
}
export function nightFallState(today: Day, station: StationId, hours: readonly WeatherRow[]): NightFallStates | null {
  const c = nightFallCardOf(today, station, hours);
  return c && { say: stated({ day: today, of: c.say }), figure: plotted({ day: today, points: c.points }) };
}
/** 寒暖差・日照・湿りの端の日（最近 5 年のこの時季のどの日よりも上か下の日だけ）：文の材料・図の点。 */
export interface SpreadStates {
  say: State<SpreadSay>;
  figure: Plotted;
}
const spreadOn = (today: Day, station: StationId, past: readonly PastDay[], hours: readonly WeatherRow[], item: SpreadSay["item"]): SpreadStates | null => {
  const c = spreadCardOf(today, station, past, hours, item);
  return c && { say: stated({ day: today, of: c.say }), figure: plotted({ day: today, points: c.points }) };
};
export const spreadRangeState = (today: Day, station: StationId, past: readonly PastDay[], hours: readonly WeatherRow[]): SpreadStates | null => spreadOn(today, station, past, hours, "range");
export const spreadSunState = (today: Day, station: StationId, past: readonly PastDay[], hours: readonly WeatherRow[]): SpreadStates | null => spreadOn(today, station, past, hours, "sun");
export const spreadDewState = (today: Day, station: StationId, past: readonly PastDay[], hours: readonly WeatherRow[]): SpreadStates | null => spreadOn(today, station, past, hours, "dew");
/** 1 mm 以上の雨が無い日の続き。days は昨日までの日（古い順）。 */
export const rainDryState = (today: Day, station: StationId, days: readonly AggDay[]): State<StreakInput> | null => on(today, rainDryOf(station, today, days));
/** 今月の雨の日と前年の同じ曜日。 */
export const monthRainState = (today: Day, station: StationId, days: readonly AggDay[]): State<MonthRainInput> | null =>
  on(today, monthRainOf(station, today, (date) => days.find((d) => d.date === date) ?? { date, row: null, fixed: false }));
/** 今月の雨の日の数の、1978 年からの順位（「今月の雨」の札に添える 1 行）。 */
export const monthRainRankState = (today: Day, station: StationId, past: readonly PastDay[]): State<MonthRainRankSay> | null => {
  const c = monthRainRankOf(today, station, past);
  return c && stated({ day: today, of: c });
};
/** row の日（今日か昨日）の最低と、今冬のその前の日まで（days）のいちばん低い最低。 */
export const minLowState = (today: Day, station: StationId, row: WeatherRow, days: readonly AggDay[]): State<MinLowInput> | null =>
  days.length ? stated({ day: today, of: minLowOf(periodLowDiffClaim({ target: dayValueClaim(row, station, "min"), place: station, days: [...days] })) }) : null;
/** 今日の最高と去年のこの時期。seen は今日ここまでの観測。 */
export const lastYearMaxState = (today: Day, station: StationId, row: WeatherRow, days: readonly AggDay[], seen: SoFarMax): State<Ok<LastYearMaxClaim>> | null =>
  ok(today, lastYearMaxClaimOf({ today, target: dayValueClaim(row, station, "max"), place: station, days: [...days], soFar: seen.soFar }));
/** 今日の最高と同じ平年になる時季。 */
export const seasonTempState = (today: Day, station: StationId, row: WeatherRow, normals: SeasonNormals | null): State<Ok<SeasonTempClaim>> | null => ok(today, seasonTempClaimOf(today, dayValueClaim(row, station, "max"), normals));
/** 今日の最高の、この時季としての段。 */
export const usualMaxState = (today: Day, station: StationId, row: WeatherRow): State<Ok<UsualTempClaim>> | null => ok(today, usualTempClaimOf(today, dayValueClaim(row, station, "max")));
/** 今日の最低の、この時季としての段。 */
export const usualMinState = (today: Day, station: StationId, row: WeatherRow): State<Ok<UsualTempClaim>> | null => ok(today, usualTempClaimOf(today, dayValueClaim(row, station, "min")));
/** 朝と夕方の折り返し（冬至のころ）。 */
export const solsticeState = (today: Day, station: StationId): State<Ok<SolsticeClaim>> | null => ok(today, solsticeClaimOf(today, station));
