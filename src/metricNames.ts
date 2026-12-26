// 項目の名前と単位だけの表（最初に読む JS に入る：下の帯・引き出しの見出し・保存した項目の読み直し）。
// 値の出し方を持つ項目の表は src/metrics.ts（「比べる」「日ごと」の部品と一緒に、後から読む）。名前はここの 1 か所だけに書く。
import type { ChartMetric, ChartMetricId } from "./chartMetrics";

export type MetricId = ChartMetricId;
export type MetricHead = Pick<ChartMetric, "id" | "label" | "title" | "unit" | "needsHours">;

export const METRIC_HEADS: readonly MetricHead[] = [
  { id: "temp", label: "気温", unit: "℃" },
  { id: "rain", label: "降水", unit: "mm" },
  { id: "radiation", label: "日差し", unit: "MJ/㎡", needsHours: true },
  { id: "light", label: "日照", title: "日照と明るさ", unit: "h", needsHours: true },
  { id: "humidity", label: "湿度", unit: "%" },
  // 帯とシートの名前は「空気」（11/25：PM2.5・黄砂と視程を1つの項目に。表の行は視程のまま）。
  { id: "visibility", label: "視程", title: "空気", unit: "km", needsHours: true },
  { id: "wind", label: "風速", unit: "m/s" },
  { id: "pressure", label: "気圧", unit: "hPa", needsHours: true },
];

export const metricHead = (id: MetricId): MetricHead => METRIC_HEADS.find((m) => m.id === id)!;

/** A saved item that no longer exists falls back to temperature. */
export const knownMetric = (id: unknown): MetricId =>
  METRIC_HEADS.some((m) => m.id === id) ? (id as MetricId) : id === "snow" || id === "probability" ? "rain" : id === "sun" || id === "brightness" ? "light" : id === "gust" ? "wind" : "temp";
