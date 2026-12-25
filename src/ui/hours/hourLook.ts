// 24 時間の図で分け合う見た目：項目の色・日付の書き方・図の余白。
import type { DetailMetricId } from "../../dayDetail";
import type { DataColor } from "../../design/tokens";
import { dateLabel } from "../../design/format";

/** The colour of an hourly item: the same for both days (they differ by solid / dashed). */
export const HOUR_TONE: Record<DetailMetricId, DataColor> = {
  temp: "temp",
  feel: "feel",
  rain: "rain",
  snow: "snow",
  probability: "rain",
  humidity: "humidity",
  visibility: "visibility",
  wind: "wind",
  radiation: "radiation",
  sun: "sun",
  pressure: "pressure",
};

export const shortDate = (d: string) => dateLabel(d, { year: true, weekday: false });

export const PAD = { right: 10, top: 18, bottom: 26 };
/** The sun's height has its own strip under the plot (degrees, not the item's unit; #151). */
export const SUN_H = 22;
