// Corrections ledger: when JMA corrects published (fixed) values, or we correct how we read them, list the affected period here.
// Both copies follow it: the Worker puts the revision into its edge cache keys (so old edge copies
// are no longer served), and the app treats stored fixed data in the period as needing a re-fetch.
// Only the listed period is fetched again; everything else stays cached.

export interface Correction {
  /** Increasing number; never reuse or change one once released. */
  id: number;
  /** First and last affected day (inclusive). */
  from: string;
  to: string;
  /** Affected stations (block numbers); omitted = all stations. */
  stations?: string[];
  /** What was corrected, for the record. */
  note: string;
}

export const CORRECTIONS: Correction[] = [
  // 気象庁の訂正ではなく、こちらの読み方の直し（12/22）：表の「--)」（現象なし・準正常）を、値なしと読んでいた。
  // 高知の5項目（平均・最高・最低気温・降水量・日照時間）で当たるのは、全期間の点検で見つかったこの1日だけ。
  { id: 1, from: "2008-07-04", to: "2008-07-04", stations: ["47893"], note: "降水量「--)」を 0mm（準正常）と読む" },
];

/** The latest correction touching `station` between `from` and `to`, or 0. */
export function correctionRev(station: string, from: string, to: string, list: Correction[] = CORRECTIONS): number {
  let rev = 0;
  for (const c of list) {
    if (c.to < from || c.from > to) continue;
    if (c.stations && !c.stations.includes(station)) continue;
    rev = Math.max(rev, c.id);
  }
  return rev;
}
