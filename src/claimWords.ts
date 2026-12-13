// 主張から画面の言葉を作る（段2 工程2、移すだけ）。今の部品（月・年のタイル、ひと目の札）と同じ文字になることを、
// test/claims/claims-vs-record.test.ts が今の出力の記録（test/data/current-output.json）と照らす。部品はまだこれを使わない（工程3〜5）。
// 言い方の決まり：下限は見せる桁で切り捨て（formatLower、SA-01）、下限 0 は「—」（R3-03）、差は見せる桁の差（signedDiff、N9）、
// 組が欠けたら「（N日で）」、相手の無い日を足していれば「（N日と」＋LEAP_DAY_TEXT＋「で）」、「雨なし」は実績の「--」だけ（DS-10）。
import { LEAP_DAY_TEXT } from "../shared/calendar";
import { formatLower, formatNumber, NO_VALUE } from "../shared/numbers";
import { dayValueClaim } from "../shared/claims/day";
import type { Claim } from "../shared/claims/types";
import type { WeatherRow } from "../shared/types";
import { meets, TH } from "../shared/weatherThresholds";
import { withInsufficientMark } from "./compareBoardRead";
import { signedDiff } from "./design/format";

/** 単独の値の部品：見せない（不明・下限 0）なら null。下限は切り捨てた数と「少なくとも」の印（部品が印を別の要素で描くため）。 */
export function claimValueParts(c: Claim, digits: number): { lower: boolean; num: string } | null {
  const { kind, v } = c.value;
  if (v == null || kind === "unknown" || (kind === "lower" && v === 0)) return null;
  return kind === "lower" ? { lower: true, num: formatLower(v, digits) } : { lower: false, num: formatNumber(v, digits) };
}

/** 単独の値の文字：不明・下限 0 は NO_VALUE（「—」）、下限は「少なくとも 」＋切り捨て、ほかは見せる桁。 */
export function claimValueText(c: Claim, digits: number): string {
  const p = claimValueParts(c, digits);
  return p == null ? NO_VALUE : p.lower ? `少なくとも ${p.num}` : p.num;
}

/** 組の差の文字：出せなければ NO_VALUE。組が欠けていれば比べた日数を添える。 */
export function claimDiffText(c: Claim, digits: number): string {
  const { pairA, pairB, pairs, expectedPairs, onlyUsed } = c.conds;
  if (c.value.kind === "unknown" || pairA == null || pairB == null) return NO_VALUE;
  const days = pairs != null && expectedPairs != null && pairs < expectedPairs ? `（${pairs}日${onlyUsed?.length ? `と${LEAP_DAY_TEXT}` : ""}で）` : "";
  return `${signedDiff(pairA, pairB, digits)}${days}`;
}

/** 表の欄の文字：主張が無ければ NO_VALUE、資料不足の値には気象庁の表と同じ「]」（DS-10、withInsufficientMark）。 */
export const claimCellText = (c: Claim | null, digits: number): string => (c ? withInsufficientMark(claimValueText(c, digits), !!c.marks.insufficient) : NO_VALUE);

/** ひと目の降水の札の言葉：0 より多ければ「雨あり」、実績の「--」なら「雨なし」、ほかは言わない。 */
export function dayRainWord(c: Claim): string {
  const v = c.value.v;
  if (v == null) return "";
  return meets(TH.dayRainAny, v) ? "雨あり" : c.marks.noPhenomenon ? "雨なし" : "";
}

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
