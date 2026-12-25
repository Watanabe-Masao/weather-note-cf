// 月・年の概要だけが使う主張の言葉（段2、移すだけ）：組の差の文字と、日のカードの欄。src/claimWords.ts（ひと目も使う）と分けたのは、
// 最初に読む JS の予算（scripts/bundle-budget.json）に収めるため（12/13 #1018：ひと目が月の言葉まで読み込んで 7 バイト超えた）。
import type { BandMiss } from "../shared/claims/bandMiss";
import { dayValueClaim } from "../shared/claims/day";
import type { Claim } from "../shared/claims/types";
import { NO_VALUE } from "../shared/numbers";
import type { WeatherRow } from "../shared/types";
import type { Said } from "../shared/said";
import { claimValueText } from "./claimWords";
import { pairedDiffSaid, signedDiff } from "./shownDiff";

/** 組の差の言葉：出せなければ null。組が欠けていれば比べた日数を添える。 */
export function claimDiffText(c: Claim, digits: number): Said | null {
  const { pairA, pairB, pairs, expectedPairs, onlyUsed } = c.conds;
  // 差は確定の値だけ言う（上限・推定・下限の差を確定の差の形で言わない。段3 条件 5。組の差は今は確定か不明だけ）。
  const diff = c.value.kind === "fixed" ? signedDiff(pairA, pairB, digits) : null;
  return diff && pairedDiffSaid(diff, pairs != null && expectedPairs != null && pairs < expectedPairs ? { days: pairs, leap: !!onlyUsed?.length } : null);
}

/** 表の欄の文字：主張が無ければ NO_VALUE。資料不足の「]」は claimValueText が添える（DS-10。12/14 SA-C-04 で入口を 1 つにした）。 */
export const claimCellText = (c: Claim | null, digits: number): string => (c ? claimValueText(c, digits) : NO_VALUE);

/**
 * 日のカード（月の概要の日ごとの面）の欄：最高・最低・雨は、両側の日の主張から欄の文字を作る（段2、移すだけ）。ほかの項目と差はそのまま。
 * 主張は、親から受けた地点と時間帯で作る（12/14 意味の鍵の独立審査 MK-04：前は地点が空で、帯の行も 1 日まるごとと同じ鍵だった）。
 * 作った主張も返す（親の側の試験が、カードが実際に使った鍵を拾う）。
 */
export function claimCardRow<R extends { key: string; a?: unknown; b?: unknown }>(
  r: R,
  a: WeatherRow | null,
  b: WeatherRow | null,
  at: { place: string; bands: Iterable<string> | null; missing?: { a?: Partial<Record<string, BandMiss>>; b?: Partial<Record<string, BandMiss>> } },
): R & { claims?: { a: Claim | null; b: Claim | null } } {
  const k = r.key;
  if (k !== "max" && k !== "min" && k !== "rain") return r;
  // 帯の値にしなかったわけ（MK-03 の残り）：親が帯の入口（bandDayOf）から受けた、その日のわけを渡す。
  const c = (row: WeatherRow | null, m?: Partial<Record<string, BandMiss>>) => (row ? dayValueClaim(row, at.place, k, at.bands, m?.[k] ?? null) : null);
  const claims = { a: c(a, at.missing?.a), b: c(b, at.missing?.b) };
  return { ...r, a: claimCellText(claims.a, 1), b: claimCellText(claims.b, 1), claims };
}
