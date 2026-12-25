// 状態：雨の降り方の時刻の言い分け（言葉 shared/words/rainShape.ts が読む名前）。
// 時は対象の日の 0 時から数えた数（shared/claims/rainShape.ts の HourSpan）なので、24 を超えれば翌日の時刻に直し、予報にかかるか（ahead）も添える。
// 始まりの 24 時は「翌日の 0 時」、終わりの 24 時は「24 時」。予報にかかるのは、始まりはその後の 1 時間、終わりはその前の 1 時間が予報のとき。
import type { Edge, HourSpan, RainLean, RainShape } from "./rainShape";

/** 時刻：hour は言う時、day はその日か翌日か、ahead は予報にかかるか。 */
export interface HourAt {
  hour: number;
  day: "same" | "next";
  ahead: boolean;
}
/** 時間のまとまり。long は 1 時間だけか、2 時間以上か。 */
export interface SpanAt {
  from: HourAt;
  to: HourAt;
  long: "hour" | "hours";
}
export interface RainTimes {
  /** 雨の始まり：いまから・前の日から・その時刻より前から・少なくともその時刻から（外が分からない）・その時刻から。 */
  start: "now" | "dayBefore" | "before" | "atLeast" | "at";
  /** 雨の終わり：日付が変わっても・その時刻より後も・少なくともその時刻まで（外が分からない）・その時刻まで。 */
  end: "pastMidnight" | "after" | "atLeast" | "at";
  /** 端が、対象の時間の外へ続く（か、外が分からない）か。 */
  startOpen: boolean;
  endOpen: boolean;
  /** いま降っている雨の続きか（予報だけの時間で、直前の観測が雨）。 */
  goingOn: boolean;
  /** 雨の時間のつながりと、1 つ目と 2 つ目の間（つながりが 1 つ以下なら null）。 */
  runs: readonly SpanAt[];
  gap: SpanAt | null;
  /** 雨の時間の全体（初めのつながりの始まりから、終わりのつながりの終わりまで。雨の時間が無ければ null）。 */
  whole: SpanAt | null;
  leans: { readonly [K in RainLean]?: readonly SpanAt[] };
}

const hourAt = (h: number, next: boolean, ahead: boolean): HourAt => (next ? { hour: h - 24, day: "next", ahead } : { hour: h, day: "same", ahead });
const isOpen = (e: Edge) => e.touch && e.beyond !== "dry";
const leadsTo = (e: Edge, b: Edge["beyond"]) => e.touch && e.beyond === b;

/** 降り方に、時刻の言い分けの名前を付ける。 */
export function rainTimesOf(i: Omit<RainShape, "times">): RainTimes {
  const span = ({ s, e }: HourSpan): SpanAt => ({ from: hourAt(s, s >= 24, s >= i.nowH), to: hourAt(e, e > 24, e > i.nowH), long: e - s === 1 ? "hour" : "hours" });
  const [first, second] = i.runs;
  const whole = first ? { s: first.s, e: i.runs.at(-1)!.e } : null;
  const startsNow = whole != null && whole.s === i.nowH;
  return {
    start: whole && leadsTo(i.start, "wet") ? (startsNow ? "now" : whole.s % 24 === 0 ? "dayBefore" : "before") : leadsTo(i.start, "unknown") ? "atLeast" : "at",
    end: whole && leadsTo(i.end, "wet") ? (whole.e % 24 === 0 ? "pastMidnight" : "after") : leadsTo(i.end, "unknown") ? "atLeast" : "at",
    startOpen: isOpen(i.start),
    endOpen: isOpen(i.end),
    goingOn: i.by === "forecast" && startsNow && leadsTo(i.start, "wet"),
    runs: i.runs.map(span),
    gap: first && second ? span({ s: first.e, e: second.s }) : null,
    whole: whole && span(whole),
    leans: Object.fromEntries(Object.entries(i.leans).map(([k, v]) => [k, v.spans.map(span)])),
  };
}
