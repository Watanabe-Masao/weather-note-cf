// 届き具合の文を文字で読む（試験と台帳だけ）。画面は SaidText で描く。
import { type DayStateCounts, dayStateNoteOf } from "../../shared/claims/dayStateNote";
import { missingOf, type OneState } from "../../shared/claims/fetched";
import type { Claim } from "../../shared/claims/types";
import { readSaid } from "../../shared/said";
import { dayStateNoteSaid } from "../../shared/words/dayStateNote";
import { missingSaid } from "../../shared/words/fetched";
import { claimMissingOf } from "../../src/data/dayClaimOf";

export { dayClaimOf } from "../../src/data/dayClaimOf";
export function missingText(state: OneState, what: "day" | "hours", future: boolean): string | null {
  const m = missingOf(state, what, future);
  return m && readSaid(missingSaid(m));
}
export function claimMissingText(c: Claim, today: string): string | null {
  const m = claimMissingOf(c, today);
  return m && readSaid(missingSaid(m));
}
export function dayStateNote(c: DayStateCounts, total: number): string | null {
  const n = dayStateNoteOf(c, total);
  return n && readSaid(dayStateNoteSaid(n));
}
