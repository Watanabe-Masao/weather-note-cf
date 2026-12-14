// 主張から画面の言葉を作る（段2 工程2 で作り、工程3〜5 でひと目・1 日の画面・まとめの札・月と年のタイル・日のカードが使うようになった）。
// 正しさは手で決めた答え（test/data/claims-vs-record.test.ts の独立の答え、test/data/claims-consistency.test.ts の食い違い 0、claims-child-side.test.ts）で確かめる。
// 言い方の決まり：下限は見せる桁で切り捨て（formatLower、SA-01）、下限 0 は「—」（R3-03）、差は見せる桁の差（signedDiff、N9）、
// 組が欠けたら「（N日で）」、相手の無い日を足していれば「（N日と」＋LEAP_DAY_TEXT＋「で）」、「雨なし」は実績の「--」だけ（DS-10）。
import { formatLower, formatNumber, NO_VALUE } from "../shared/numbers";
import type { Claim } from "../shared/claims/types";
import { meets, TH } from "../shared/weatherThresholds";

/** 単独の値の部品：見せない（不明・下限 0）なら null。下限は切り捨てた数と「少なくとも」の印（部品が印を別の要素で描くため）。 */
export function claimValueParts(c: Claim, digits: number): { lower: boolean; num: string } | null {
  const { kind, v } = c.value;
  if (v == null || kind === "unknown" || (kind === "lower" && v === 0)) return null;
  return kind === "lower" ? { lower: true, num: formatLower(v, digits) } : { lower: false, num: formatNumber(v, digits) };
}

/**
 * 単独の値の文字：不明・下限 0 は NO_VALUE（「—」）、下限は「少なくとも 」＋切り捨て、ほかは見せる桁。
 * 資料不足の値には気象庁の表と同じ「]」を添える（DS-10。12/14 段2 の完了審査 A の SA-C-04：前は日のカードの欄だけが添え、
 * ひと目・まとめの札・1 日の画面の見出しは印なしだった）。値を言葉にする入口をここ 1 つにして、印を必ず受ける。
 */
export function claimValueText(c: Claim, digits: number): string {
  const p = claimValueParts(c, digits);
  if (p == null) return NO_VALUE;
  return `${p.lower ? `少なくとも ${p.num}` : p.num}${c.marks.insufficient ? "]" : ""}`;
}

/** ひと目の降水の札の言葉：0 より多ければ「雨あり」、実績の「--」なら「雨なし」、ほかは言わない。 */
export function dayRainWord(c: Claim): string {
  const v = c.value.v;
  if (v == null) return "";
  return meets(TH.dayRainAny, v) ? "雨あり" : c.marks.noPhenomenon ? "雨なし" : "";
}

