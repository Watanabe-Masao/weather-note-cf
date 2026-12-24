import type { FeelSettings, FeelStep } from "../../shared/feel";
import { levelOf } from "../../shared/feel";
import type { WeatherRow } from "../../shared/types";
import { METRICS } from "../metrics";

/** 日中の肌感の段（表の肌感・肌感の1行と同じ、chartMetrics の気温の feel）。名前は言葉の層が付ける（shared/wordNames.ts feelNameOf）。 */
export function dayFeelStep(rows: WeatherRow[] | null, station: string, feel: FeelSettings): FeelStep | null {
  const temp = METRICS.find((m) => m.id === "temp")!;
  const s = temp.series.find((x) => x.key === "feel");
  const v = s && rows?.length ? s.value(null, rows, feel, station) : null;
  return v == null ? null : { level: levelOf(v, feel), scale: feel.scale ?? 7 };
}
