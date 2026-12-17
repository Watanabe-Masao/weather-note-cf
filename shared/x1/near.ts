// X1：見ている日と前後の日（1 日・7 日）の比べを、両側の答えからまとめて作る（Project『X1_引き渡し_01_構想書第4.1版』3〜5 章）。
// 端末は店から作った答えを、Worker は送られてきた答え（shared/x1/wire.ts）を入れる。どちらも同じ問いと同じ確かめを通る（構想書 7 章）。
import { claimKeyText } from "../claims/period";
import type { Claim } from "../claims/types";
import { x1DiffClaim } from "./claim";
import { type Compared, combine, type Offset, type Question, question } from "./question";
import type { Got } from "./types";

/** 問いが片側に頼む値の種類：T＝1〜T 時の最高、D＝日の最高（観測）、F＝予報の最高（量は正本が決める）。 */
export type Ask = "T" | "D" | "F";
export const askOf = (q: Question): Ask => (q.how === "forecast" ? "F" : q.quantity.q === "upToT" ? "T" : "D");

/** 比べの材料：時計（T を決める）、読み取りの時点、日付と頼む種類ごとの答え。 */
export interface X1Input {
  station: string;
  now: number;
  readAt: number;
  /** 鍵は `${date}|${ask}`。 */
  sides: ReadonlyMap<string, Got>;
}
export const sideKey = (date: string, ask: Ask) => `${date}|${ask}`;

export const OFFSETS: readonly Offset[] = [-7, -1, 1, 7];

/** 見ている日の比べに要る、日付と頼む種類の組（端末が店から作る物、Worker が受け取ってよい物）。 */
export function sidesWanted(station: string, seen: string, today: string, now: number): { date: string; ask: Ask }[] {
  const out = new Map<string, { date: string; ask: Ask }>();
  for (const off of OFFSETS) {
    const q = question(station, seen, off, today, now);
    for (const date of [q.later, q.earlier]) out.set(sideKey(date, askOf(q)), { date, ask: askOf(q) });
  }
  return [...out.values()];
}

const MISSING: Got = { state: "none", why: "送られていない" };

/** 4 つの比べ（7 日前・1 日前・1 日後・7 日後の順）。 */
export function nearAll(x: X1Input, seen: string, today: string): Compared[] {
  return OFFSETS.map((off) => {
    const q = question(x.station, seen, off, today, x.now);
    const ask = askOf(q);
    return combine(q, x.sides.get(sideKey(q.later, ask)) ?? MISSING, x.sides.get(sideKey(q.earlier, ask)) ?? MISSING);
  });
}

/** 4 つの比べの主張。 */
export const nearClaims = (x: X1Input, seen: string, today: string): Claim[] => nearAll(x, seen, today).map(x1DiffClaim);

/** 主張を比べるための文字（鍵と値と向き）。送って戻した前と後で同じかを確かめる。 */
export const claimText = (c: Claim): string => `${claimKeyText(c.key)}#${c.value.kind}:${c.value.v ?? ""}:${c.value.why ?? ""}#${c.answer?.dir ?? ""}`;
