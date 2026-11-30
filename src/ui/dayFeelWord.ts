import type { FeelSettings } from "../../shared/feel";
import { levelOf } from "../../shared/feel";
import type { WeatherRow } from "../../shared/types";
import { METRICS } from "../metrics";
import { levelName } from "./FeelBar";

/** 日中の肌感の言葉（表の肌感・肌感の1行と同じ、chartMetrics の気温の feel）。 */
export function dayFeelWord(rows: WeatherRow[] | null, station: string, feel: FeelSettings): string | null {
  const temp = METRICS.find((m) => m.id === "temp")!;
  const s = temp.series.find((x) => x.key === "feel");
  const v = s && rows?.length ? s.value(null, rows, feel, station) : null;
  return v == null ? null : levelName(levelOf(v, feel), feel.scale);
}
