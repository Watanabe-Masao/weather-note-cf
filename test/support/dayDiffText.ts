// 差の 1 文（shared/words/dayDiff.ts）と値の範囲（shared/claims/dayDiff.ts）を、試験で読む文字にする。画面は Said のまま描く。
// 名前と相手を文字で渡せる形にして、どの項目の名前でも同じ決まりを試せるようにする。
import { dayDiff, dayScope, type DayScope, type RestAhead, restAheadOf } from "../../shared/claims/dayDiff";
import type { CompareMode } from "../../shared/facts";
import type { RestTemp } from "../../shared/restTemp";
import { nameFor, readSaid, say } from "../../shared/said";
import type { WeatherRow } from "../../shared/types";
import { dayDiffSaid, restSaid, scopedName } from "../../shared/words/dayDiff";
import { partnerNoun, restNote as noteOf } from "../../src/dayDiff";

/** 文字の名前を、文に差し込める形に。 */
const word = (t: string) => say`${nameFor(t)}`;

/** 範囲は future（予報の値）か rest（今日ここまでの観測で、このあとのことを添える）で。どちらも無ければ決まった値。 */
export function diffSentence(label: string, unit: string, a: number | null, b: number | null, digits: number, who: string, future: boolean, cap?: number, apart = false, insufficient = false, rest?: RestAhead | null): string | null {
  const scope: DayScope = future ? { target: "forecast" } : rest !== undefined ? { target: "soFar", rest } : { target: "settled" };
  const d = dayDiff(a, b, unit, digits, scope, { cap, apart, insufficient });
  return d && readSaid(dayDiffSaid(d, word(label), word(who)));
}

/** 値の範囲を、名前・見込みか・今日ここまでか・添え書きで。 */
export function todayLead(row: WeatherRow | null | undefined, station: string, s: { key: string; label: string }, a: number | null, b: number | null, digits: number, day: string, today: string, rest: RestTemp | null): { label: string; future: boolean; soFar: boolean; note?: string } {
  const scope = dayScope(row, station, s.key, { a, b, digits, day, today, rest });
  const note = noteOf(scope);
  return { label: readSaid(scopedName(scope, word(s.label))), future: scope.target === "forecast", soFar: scope.target === "soFar", ...(note ? { note: readSaid(note) } : {}) };
}

export { restAheadOf };
export const restText = (key: "max" | "min", so: number | null, rest: RestTemp | null, digits: number): string | undefined => {
  const r = restAheadOf(key, so, rest, digits);
  const said = r && restSaid(r);
  return said ? readSaid(said) : undefined;
};
export const compareNoun = (mode: CompareMode, day: string, today: string): string | null => {
  const said = partnerNoun(mode, day, today);
  return said && readSaid(said);
};
