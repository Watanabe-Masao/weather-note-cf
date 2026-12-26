// 「この記事で見たデータ」の行を、物の id から作る。知らない id（一覧から外した物）は出さない。
import { firstDay, SHOWN } from "../../../shared/dataHoldings";
import { DATA_WORDS as W } from "./words";

const held = (ids: readonly string[]) => SHOWN.filter((h) => ids.includes(h.id));

/** 見たデータの行：同じ組（group）の物は「組（物・物）」の 1 行に。 */
export function seenLines(ids: readonly string[]): string[] {
  const rows = held(ids);
  return [...new Set(rows.map((h) => h.group ?? h.id))].map((g) => {
    const same = rows.filter((h) => (h.group ?? h.id) === g);
    return same[0].group ? `${g}（${same.map((h) => h.brief).join("・")}）` : same[0].brief;
  });
}
export const briefs = (ids: readonly string[]): string[] => held(ids).map((h) => h.brief);

/** 取れない物を、わけごとに。 */
export function noneGroups(ids: readonly string[]): { why: string; items: string[] }[] {
  const rows = held(ids);
  const since = (day: string) => W.since(day.slice(0, 4), +day.slice(5, 7), +day.slice(8));
  return [
    { why: W.observe, items: rows.filter((h) => h.absent === "observe").map((h) => h.brief) },
    { why: W.before, items: rows.flatMap((h) => { const day = firstDay(h); return day ? [`${h.brief}${since(day)}`] : []; }) },
    { why: W.save, items: rows.filter((h) => h.absent === "save").map((h) => h.brief) },
  ].filter((g) => g.items.length > 0);
}
