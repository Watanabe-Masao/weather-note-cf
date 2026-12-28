// 主張：季節の始まり（はじめて・はじめて 3 日続けて・何日ぶり。道B 季節の物差し 順3、12/26 渡辺さん「案の形で作る」）。
// 毎日の記事の材料と、今日のページの札（seasonFirstCard.ts、12/28 渡辺さん「3つとも作る」）が使う。定義の案 https://claude.ai/artifact/DB6kw2Xx2BGi2da8SqYS5w
// 決まり：
//   - 数える期間は、寒い側の線が 8/1 から（気象庁が初霜・初雪を数える「寒候年」と同じ、前の年の 8 月〜7/31）、暖かい側の線が 1/1 から。
//   - 続きは「はじめて 3 日続いた日」にだけ言う。続き始めた日には言わない（その後も続いたかは、後の日を見ないと分からない）。
//   - 後の日は読まない。期間に値の無い日（欠測・資料不足）があれば「はじめて」も「はじめて 3 日続いた」も言わない（その日に起きていたかもしれない）。
//     「何日ぶり」は、前に起きた日とのあいだに値の無い日があれば言わない。
//   - はじめての日が 1978 年からの中で早いか遅いか：各年のはじめての日と、月日で比べる。起きなかった年は「もっと遅い」に数える。
//     はじめての日より前に値の無い日がある年は比べない（日数でなく年の数で返す）。
//   - 「冬が戻った」「春が来た」のような季節の判定も、温暖化のせいとも言わない。
//   - 最低 25℃ 以上を「熱帯夜」と呼ばない（熱帯夜は夜の間の最低気温で決まる。一日の最低とは別）。
import { addDays, daysBetween } from "../dates";
import { meets, TH, type Threshold } from "../weatherThresholds";
import { r1 } from "../wpe/ops/standing";
import { SAME_SEASON_FROM, SAME_SEASON_STATIONS } from "./sameSeason";

type Line = { id: string; item: "max" | "min"; side: "cold" | "warm"; th: Pick<Threshold, "cmp" | "value"> };
export const FIRST_LINES = [
  { id: "winterDay", item: "min", side: "cold", th: TH.winterDay },
  { id: "min5", item: "min", side: "cold", th: { cmp: "<", value: 5 } },
  { id: "max10", item: "max", side: "cold", th: { cmp: "<", value: 10 } },
  { id: "summerDay", item: "max", side: "warm", th: TH.summerDay },
  { id: "midsummerDay", item: "max", side: "warm", th: TH.midsummerDay },
  { id: "hotDay", item: "max", side: "warm", th: { cmp: ">=", value: 35 } }, // 猛暑日（気象庁「予報用語」：日最高気温が 35 度以上の日）
  { id: "min25", item: "min", side: "warm", th: { cmp: ">=", value: 25 } },
] as const satisfies readonly Line[];
export type FirstLineId = (typeof FIRST_LINES)[number]["id"];
/** 「はじめて ○ 日続いた」と言う日数。 */
export const FIRST_RUN = 3;
/** 「何日ぶり」と言う下限。 */
export const AGO_MIN = 14;
/** 早い方・遅い方から何番目までを言うか。 */
export const ORDER_TOP = 10;

export interface FirstLineClaim {
  id: FirstLineId;
  side: "cold" | "warm";
  /** 数え始めた日。 */
  from: string;
  /** この日が線に当てはまるか（値が無ければ null）。当てはまらない日は、下は全部 null。 */
  hit: boolean | null;
  /** 期間の中ではじめてか。値の無い日があって言えなければ null。 */
  first: boolean | null;
  /** 期間の中ではじめて FIRST_RUN 日続いた日か。言えなければ null。 */
  firstRun: boolean | null;
  /** 期間の中で前に当てはまった日と、何日ぶりか（続いていれば 1）。はじめての日と、言えないときは null。 */
  ago: { days: number; last: string } | null;
  /** はじめての日だけ：1978 年からの years 年（この年を含む）の中で、早い方から・遅い方から何番目か。same は同じ月日の年の数、left は比べなかった年の数。 */
  order: { early: number; late: number; years: number; same: number; left: number } | null;
}
export type SeasonFirstClaim = { kind: "ok"; station: string; date: string; lines: FirstLineClaim[] } | { kind: "none"; why: "station" | "history" };

const startOf = (side: "cold" | "warm", date: string): string => (side === "warm" ? `${date.slice(0, 4)}-01-01` : `${+date.slice(0, 4) - (date.slice(5) < "08-01" ? 1 : 0)}-08-01`);
const nextStart = (from: string): string => `${+from.slice(0, 4) + 1}${from.slice(4)}`;
/** 期間の中の月日の順（年をまたいだ 1〜7 月は後ろ）。 */
const orderKey = (side: "cold" | "warm", date: string): string => `${side === "cold" && date.slice(5) < "08-01" ? 1 : 0}${date.slice(5)}`;

/** past：その日までの日の値（欠測・資料不足は null、表に行が無い日は undefined）。date より後の日は読まない。 */
export function seasonFirstOf(x: { station: string; date: string; past: (date: string, item: "max" | "min") => number | null | undefined }): SeasonFirstClaim {
  if (!SAME_SEASON_STATIONS.includes(x.station)) return { kind: "none", why: "station" };
  let hole = false;
  const lines = FIRST_LINES.map(({ id, item, side, th }): FirstLineClaim => {
    /** 線に当てはまるか。値が無ければ null。 */
    const on = (d: string): boolean | null => {
      const v = x.past(d, item);
      if (v === undefined) hole = true;
      return v == null ? null : meets(th as Threshold, r1(v));
    };
    const from = startOf(side, x.date);
    const hit = on(x.date);
    const none = { id, side, from, hit, first: null, firstRun: null, ago: null, order: null };
    if (!hit) return none;
    const before = daysBetween(from, x.date).slice(0, -1).map((d) => ({ d, on: on(d) }));
    const known = before.every((b) => b.on !== null);
    const had = before.some((b) => b.on);
    // この日までの続きの長さと、それより前に FIRST_RUN 日続いたことがあるか
    let run = 0;
    let ran = false;
    for (const b of before) {
      run = b.on ? run + 1 : 0;
      if (run >= FIRST_RUN) ran = true;
    }
    const lastAt = before.findLastIndex((b) => b.on !== false);
    const last = before[lastAt];
    const first = had ? false : known ? true : null;
    return {
      ...none,
      first,
      firstRun: ran || run + 1 < FIRST_RUN ? false : known ? true : null,
      ago: last?.on ? { days: before.length - lastAt, last: last.d } : null,
      order: first ? orderOf(side, from, x.date, on) : null,
    };
  });
  return hole ? { kind: "none", why: "history" } : { kind: "ok", station: x.station, date: x.date, lines };
}

/** 1978 年から前の季節までの、年ごとのはじめての日。null は起きなかった年、"unknown" は、はじめての日より前に値の無い日がある年。 */
function firstDays(thisFrom: string, on: (d: string) => boolean | null): (string | null | "unknown")[] {
  const out: (string | null | "unknown")[] = [];
  for (let from = `${SAME_SEASON_FROM}${thisFrom.slice(4)}`; from < thisFrom; from = nextStart(from)) {
    const end = nextStart(from);
    let d = from;
    let got = on(d);
    while (got === false && addDays(d, 1) < end) {
      d = addDays(d, 1);
      got = on(d);
    }
    out.push(got === null ? "unknown" : got ? d : null);
  }
  return out;
}
/** 図の元：線 id の、1978 年から date の前の季節までの、年ごとのはじめての日と、起きなかった年・値の無い日があって分からない年の数。 */
export function firstDaysOf(id: FirstLineId, date: string, past: (date: string, item: "max" | "min") => number | null | undefined): { days: string[]; never: number; unknown: number } {
  const { item, side, th } = FIRST_LINES.find((l) => l.id === id)!;
  const all = firstDays(startOf(side, date), (d) => {
    const v = past(d, item);
    return v == null ? null : meets(th as Threshold, r1(v));
  });
  return { days: all.filter((d): d is string => d !== null && d !== "unknown"), never: all.filter((d) => d === null).length, unknown: all.filter((d) => d === "unknown").length };
}

function orderOf(side: "cold" | "warm", thisFrom: string, date: string, on: (d: string) => boolean | null): NonNullable<FirstLineClaim["order"]> {
  const key = orderKey(side, date);
  const n = { earlier: 0, later: 0, same: 0, left: 0 };
  for (const d of firstDays(thisFrom, on)) {
    if (d === "unknown") n.left++;
    else if (d === null || orderKey(side, d) > key) n.later++;
    else if (orderKey(side, d) < key) n.earlier++;
    else n.same++;
  }
  return { early: n.earlier + 1, late: n.later + 1, years: n.earlier + n.later + n.same + 1, same: n.same, left: n.left };
}
