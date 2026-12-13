// 月・年の概要だけが使う主張の言葉（段2、移すだけ）：組の差の文字と、日のカードの欄。src/claimWords.ts（ひと目も使う）と分けたのは、
// 最初に読む JS の予算（scripts/bundle-budget.json）に収めるため（12/13 #1018：ひと目が月の言葉まで読み込んで 7 バイト超えた）。
import { dayValueClaim } from "../shared/claims/day";
import type { Claim } from "../shared/claims/types";
import { NO_VALUE } from "../shared/numbers";
import type { WeatherRow } from "../shared/types";
import { LEAP_DAY_TEXT } from "../shared/calendar";
import { claimValueText } from "./claimWords";
import { withInsufficientMark } from "./compareBoardRead";
import { signedDiff } from "./design/format";

/** 組の差の文字：出せなければ NO_VALUE。組が欠けていれば比べた日数を添える。 */
export function claimDiffText(c: Claim, digits: number): string {
  const { pairA, pairB, pairs, expectedPairs, onlyUsed } = c.conds;
  if (c.value.kind === "unknown" || pairA == null || pairB == null) return NO_VALUE;
  const days = pairs != null && expectedPairs != null && pairs < expectedPairs ? `（${pairs}日${onlyUsed?.length ? `と${LEAP_DAY_TEXT}` : ""}で）` : "";
  return `${signedDiff(pairA, pairB, digits)}${days}`;
}

/** 表の欄の文字：主張が無ければ NO_VALUE、資料不足の値には気象庁の表と同じ「]」（DS-10、withInsufficientMark）。 */
export const claimCellText = (c: Claim | null, digits: number): string => (c ? withInsufficientMark(claimValueText(c, digits), !!c.marks.insufficient) : NO_VALUE);

/**
 * 日のカード（月の概要の日ごとの面）の欄：最高・最低・雨は、両側の日の主張から欄の文字を作る（段2、移すだけ）。ほかの項目と差はそのまま。
 * 鍵の地点は描くだけなので空（カードは地点を持たない）。
 */
export function claimCardRow<R extends { key: string; a?: unknown; b?: unknown }>(r: R, a: WeatherRow | null, b: WeatherRow | null): R {
  const k = r.key;
  if (k !== "max" && k !== "min" && k !== "rain") return r;
  const c = (row: WeatherRow | null) => (row ? dayValueClaim(row, "", k) : null);
  return { ...r, a: claimCellText(c(a), 1), b: claimCellText(c(b), 1) };
}
