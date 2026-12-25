// 日の記録の状態の数え方（分け方は dayStates.ts の頭の説明と同じ）。年の概要だけが使う。
import type { DayStateCounts } from "../../shared/claims/dayStateNote";
import type { WeatherStore } from "./store";

export function dayStateCounts(store: WeatherStore | null, station: string, days: readonly string[]): DayStateCounts {
  const c: DayStateCounts = { loading: 0, failed: 0, none: 0, ready: 0 };
  for (const d of days) {
    const v = store?.getDay(station, d);
    if (!v || v.state === "empty") c.loading++;
    else if (v.state === "error") c.failed++;
    else if (v.state === "ready" && v.row) c.ready++;
    else c.none++;
  }
  return c;
}
