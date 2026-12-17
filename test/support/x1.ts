// 試験用：気づきの候補の入力（DayInput）に、前後の日との比べの材料（X1）を付ける（12/17 X1 PR 5b）。
// 端末と同じ入口（src/data/x1/input.ts x1InputOf）を、偽物の店（test/support/store.ts）から通す。日の行は重ねる前の行として扱う。
// 時間の行を渡した日だけ「頼んだ」ことにする（D2：渡さない日は断る）。時計（now）を渡さなければ、今日の 12 時半（T＝12）。
import type { DayInput } from "../../shared/insights";
import type { WeatherRow } from "../../shared/types";
import type { X1Input } from "../../shared/x1/near";
import { x1InputOf } from "../../src/data/x1/input";
import { fakeStore } from "./store";

export interface X1Spec {
  now?: number;
  hours?: Readonly<Record<string, readonly WeatherRow[]>>;
  official?: Readonly<Record<string, unknown>>;
  station?: string;
}

export const noonOf = (today: string) => Date.parse(`${today}T12:30:00+09:00`);

/** 日の行の並びから、比べの材料を作る。 */
export function x1Of(rows: Readonly<Record<string, WeatherRow | null>>, seen: string, today: string, spec: X1Spec = {}): X1Input {
  const store = fakeStore({ days: rows, other: "ready", kind: "fixed", fetchedAt: 1, hours: spec.hours ?? {}, hoursAsked: Object.keys(spec.hours ?? {}), official: spec.official ?? {} });
  return x1InputOf(store, spec.station ?? "47893", seen, today, spec.now ?? noonOf(today));
}

/** DayInput の行（row・prev・next・prevWeek・nextWeek・before・after）から、比べの材料を付けた DayInput を作る。 */
export function withX1(x: DayInput, spec: X1Spec = {}): DayInput {
  const rows: Record<string, WeatherRow | null> = {};
  for (const r of [...x.before, ...x.after, x.row, x.prev, x.next, x.prevWeek, x.nextWeek]) if (r) rows[r.date] = r;
  return { ...x, x1: x1Of(rows, x.date, x.today, spec) };
}
