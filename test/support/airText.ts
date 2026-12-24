// 空気のひとことと実測の名前を、試験で読む文字にする。画面は Said のまま描く。
import { readSaid } from "../../shared/said";
import * as summary from "../../src/airSummary";
import { airVerdict } from "../../src/airVerdict";

export function verdictText(...a: Parameters<typeof airVerdict>): { facts: { key: string; text: string; who: string }[]; quiet: string | null } {
  const { facts, quiet } = airVerdict(...a);
  return { facts: facts.map((f) => ({ key: f.key, text: readSaid(f.text), who: readSaid(f.who) })), quiet: quiet && readSaid(quiet) };
}
export const measuredMissing = (...a: Parameters<typeof summary.measuredMissing>): string => readSaid(summary.measuredMissing(...a));
export const measuredLabel = (...a: Parameters<typeof summary.measuredLabel>): string => readSaid(summary.measuredLabel(...a));
