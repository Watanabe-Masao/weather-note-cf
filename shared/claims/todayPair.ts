// 今日を、比べ方の相手の日と比べた状態（段3 の 1 つ目、12/17 渡辺さん 案 A。文は shared/words/todayPair.ts）。4 つの問いの「今日」（questions.ts）。
// 項目は最高・最低・降水の全部（12/14 渡辺さん、8a）。向きと大きさは、表に出す桁どうしの差（数と単位の正本 N9）で決める。
// 差を作らない場合：0 時の締めの前の速報（最高は下限・最低は上限、S2）・資料不足（「]」、DS-10）・片方の値が無い。
// 比べられないときは、わけを言い分ける：相手の日が無い／相手の記録が無い／取れなかった（Q4）／今日の予報をまだ取れていない。
// 図に描く点も、ここで比べた値から作る（札の数と点の離れ具合が、いつも一致するように）。
import { isInsufficient } from "../availability";
import { jstHour } from "../dates";
import type { ChosenCompare, Clock, Day, FetchedDay } from "../facts";
import { roundJma } from "../numbers";
import { digitsOf } from "../shownDigits";
import { type PlotPoint, type Plotted, plotted } from "../plotted";
import { type RestTemp, restOutlook, restTempOf } from "../restTemp";
import { type OnDay, type Stated, stated } from "../stated";
import type { WeatherRow } from "../types";
import { closingPending, type DayTarget, dayTargetOf } from "./day";

export type PairItem = "max" | "min" | "rain";
/** 比べ方の相手と、その日（無ければ null）。 */
export interface PairVersus {
  mode: ChosenCompare["mode"];
  date: Day | null;
  /** 相手の日が今日と同じ年か（違う年の日付には年を付けて言う）。 */
  year: "same" | "other" | null;
}
/** 今日ここまでの値が、このあと変わりうるか：予報が越えうる／予報の無い時間が残る／変わらない・今日ここまでの値ではない。 */
export type PairLater = "crosses" | "open" | null;
export type PairResult =
  | { kind: "closing" }
  /** 差は作らないが、今日の値は表と同じに出す（12/25 渡辺さん）。short は、今日の値が資料不足か。 */
  | { kind: "insufficient"; shownToday: number; short: boolean }
  | { kind: "missing"; side: "today" | "partner" }
  | { kind: "same"; today: number; later: PairLater }
  | { kind: "differs"; way: "more" | "less"; by: number; today: number; later: PairLater };
export interface PairOf {
  item: PairItem;
  /** 今日の値が、今日ここまでの観測・1 日の予報・1 日の観測のどれか。 */
  scope: DayTarget;
  /** 相手の日の値（差を作らないときも、あれば持つ）。 */
  partner: number | null;
  /** 相手の日の値が資料不足か（「]」を添える、DS-10）。 */
  partnerShort: boolean;
  result: PairResult;
}
export interface PairWay {
  way: "more" | "less";
  scope: DayTarget;
}
/** 最高と最低を 1 つにまとめた向き。together は向きも範囲も同じ、also は向きだけ同じ、apart は向きが逆。 */
export interface PairOverall {
  kind: "together" | "also" | "apart";
  max: PairWay;
  min: PairWay;
}
export type TodayPair =
  | { kind: "noPartner" }
  | { kind: "partnerAbsent"; why: "failed" | "noRecord"; from: "past" | "future" }
  | { kind: "todayAbsent" }
  | { kind: "compared"; items: PairOf[]; overall: PairOverall | null };
export interface TodayPairState {
  versus: PairVersus;
  pair: TodayPair;
}
/** 状態と、項目ごとの図の点（描く値が無ければ null）。 */
export interface TodayPairAnswer {
  state: Stated<OnDay<TodayPairState>>;
  max: Plotted | null;
  min: Plotted | null;
  rain: Plotted | null;
}

/** 札に出す桁。 */
const SHOWN_DIGITS: Record<PairItem, number> = { max: digitsOf("℃"), min: digitsOf("℃"), rain: digitsOf("mm") };
const ITEMS: readonly PairItem[] = ["max", "min", "rain"];
const shown = (row: WeatherRow, item: PairItem): number | null => (typeof row[item] === "number" && Number.isFinite(row[item]) ? roundJma(row[item], SHOWN_DIGITS[item]) : null);

function resultOf(a: WeatherRow, b: WeatherRow, item: PairItem, later: PairLater): PairResult | null {
  if (closingPending(a, item) || closingPending(b, item)) return { kind: "closing" };
  const [x, y] = [shown(a, item), shown(b, item)];
  if (x == null && y == null) return null;
  if (x == null || y == null) return { kind: "missing", side: y == null ? "partner" : "today" };
  if (isInsufficient(a, item) || isInsufficient(b, item)) return { kind: "insufficient", shownToday: x, short: isInsufficient(a, item) };
  const d = roundJma(x - y, SHOWN_DIGITS[item]);
  return d === 0 ? { kind: "same", today: x, later } : { kind: "differs", way: d > 0 ? "more" : "less", by: Math.abs(d), today: x, later };
}
function pairOf(a: WeatherRow, b: WeatherRow, item: PairItem, rest: RestTemp | null): PairOf | null {
  const scope = dayTargetOf(a, item);
  const later = scope === "soFar" && item !== "rain" ? restOutlook(item, shown(a, item), rest, SHOWN_DIGITS[item]) : null;
  const result = resultOf(a, b, item, later);
  return result && { item, scope, partner: shown(b, item), partnerShort: isInsufficient(b, item), result };
}
function overallOf(items: readonly PairOf[]): PairOverall | null {
  const wayOf = (item: PairItem): PairWay | null => {
    const p = items.find((x) => x.item === item);
    return p?.result.kind === "differs" ? { way: p.result.way, scope: p.scope } : null;
  };
  const [max, min] = [wayOf("max"), wayOf("min")];
  if (!max || !min) return null;
  return { kind: max.way !== min.way ? "apart" : max.scope === min.scope ? "together" : "also", max, min };
}
function pointsOf(today: Day, partner: Day, { scope, partner: v, result }: PairOf, partnerRow: WeatherRow): Plotted | null {
  const points: PlotPoint[] = [
    ...("today" in result ? [{ date: today, v: result.today, how: scope === "forecast" ? ("forecast" as const) : ("observed" as const) }] : []),
    ...(v == null ? [] : [{ date: partner, v, how: partnerRow.type === "forecast" ? ("forecast" as const) : ("observed" as const) }]),
  ];
  return points.length ? plotted({ day: today, points }) : null;
}

const versusOf = (today: Day, mode: PairVersus["mode"], date: Day | null): PairVersus => ({ mode, date, year: date == null ? null : date.slice(0, 4) === today.slice(0, 4) ? "same" : "other" });
/** 比べ方と、その比べ方での今日の相手。 */
export const pairVersus = (today: Day, { mode, partnerOfToday }: ChosenCompare): Stated<OnDay<PairVersus>> => stated({ day: today, of: versusOf(today, mode, partnerOfToday) });

/** 相手の日に行が無いわけ。 */
const ABSENT_WHY: Readonly<Record<FetchedDay["state"], "failed" | "noRecord">> = { error: "failed", ready: "noRecord", empty: "noRecord", outside: "noRecord" };
/** 今日を相手の日と比べた状態。a は今日、b は相手の日（相手の日が無ければ null）、hours は今日の時間の行（まだ無ければ null）。 */
export function todayPair(today: Day, chosen: ChosenCompare, a: FetchedDay, b: FetchedDay | null, hours: readonly WeatherRow[] | null, now: Clock): TodayPairAnswer {
  const partner = chosen.partnerOfToday;
  const answer = (pair: TodayPair): Stated<OnDay<TodayPairState>> => stated({ day: today, of: { versus: versusOf(today, chosen.mode, partner), pair } });
  const none = { max: null, min: null, rain: null };
  if (partner == null) return { state: answer({ kind: "noPartner" }), ...none };
  // 取れなかった（error）と、読めたが記録が無い（ready で行なし）を言い分ける（Q4「無い」と「確かめられなかった」）。
  if (!b?.row) return { state: answer({ kind: "partnerAbsent", why: b ? ABSENT_WHY[b.state] : "noRecord", from: partner > today ? "future" : "past" }), ...none };
  if (!a.row) return { state: answer({ kind: "todayAbsent" }), ...none };
  const [ra, rb] = [a.row, b.row];
  const rest = restTempOf(hours, jstHour(now));
  const items = ITEMS.map((item) => pairOf(ra, rb, item, rest)).filter((x) => x != null);
  const figure = (item: PairItem) => {
    const p = items.find((x) => x.item === item);
    return p ? pointsOf(today, partner, p, rb) : null;
  };
  return { state: answer({ kind: "compared", items, overall: overallOf(items) }), max: figure("max"), min: figure("min"), rain: figure("rain") };
}
