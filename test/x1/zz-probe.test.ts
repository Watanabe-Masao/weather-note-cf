import { it } from "vitest";
import { addDays } from "../../shared/dates";
import { dayInsights } from "../../shared/insightText";
import type { WeatherRow } from "../../shared/types";
import { ROWS, TODAY } from "../../test/insights/realData";
import { withX1 } from "../../test/support/x1";
const g = (d: string) => ROWS[d] ?? null;
const have = (r: WeatherRow | null): r is WeatherRow => r != null;
const hr = (date: string, n: number, temp: number) => ({ date, n, type: "actual", provider: "JMA-amedas", raw: {}, quality: {}, temp }) as unknown as WeatherRow;
const h = (date: string, peak: number) => Array.from({ length: 12 }, (_, i) => hr(date, i + 1, i === 10 ? peak : peak - 4));
it("probe", () => {
  const d = TODAY;
  const x = withX1({ rest: null, date: d, today: TODAY, row: g(d), prev: g(addDays(d, -1)), next: g(addDays(d, 1)), prevWeek: g(addDays(d, -7)), nextWeek: g(addDays(d, 7)), before: Array.from({ length: 30 }, (_, i) => g(addDays(d, i - 30))).filter(have), after: Array.from({ length: 30 }, (_, i) => g(addDays(d, i + 1))).filter(have) }, { hours: { "2026-11-29": h("2026-11-29", 14.5), "2026-11-28": h("2026-11-28", 20.0), "2026-11-22": h("2026-11-22", 13.0) } });
  process.stdout.write("\nP " + JSON.stringify(["max", g(d)?.max, g("2026-11-30")?.max, g("2026-12-06")?.max, g(d)?.type]) + "\n");
  for (const i of dayInsights(x)) if (i.kind.startsWith("day.flow")) process.stdout.write("\nP " + JSON.stringify({ k: i.kind, t: i.text, h: i.head, r: i.rows, f: i.facts }) + "\n");
});
