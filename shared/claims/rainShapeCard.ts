// 雨の降り方の札の中身（12/29 渡辺さん「この形と条件で作る」）：昨日の雨が、いつ強まったか。形と寄り方の決まりは rainShape.ts のまま。
// 決まり：
//   - 話すのは昨日の 0 時から 24 時まで。1 時間でも欠けていれば出さない（24 時の観測が届く前の、日付が変わってすぐも出ない）。
//   - 強まった時間を言える日（寄り方が 1 つでも成り立つ日）だけ。言うのは RAIN_LEANS の順で先の 1 つ。
//   - 1 時間ごとの合計が、昨日の雨の量（日ごとの値）と違うときは出さない（同じ日の量が、画面の中で 2 通りに見えないように）。
//   - 図の点は 24 個（upTo は何時までの 1 時間か）。強まった時間に印を付け、その中のいちばん多い 1 時間に量の字を添える。
import { addDays } from "../dates";
import type { Day, PastDay, StationId } from "../facts";
import type { PlotPoint } from "../plotted";
import type { WeatherRow } from "../types";
import { r1 } from "../wpe/ops/standing";
import { RAIN_LEANS, type RainLean, type RainShape, rainShapeOf } from "./rainShape";
import type { SpanAt } from "./rainTimes";

export interface RainShapeSay {
  lean: RainLean;
  /** 強まった時間と、2 回強まった日の 2 つ目（ほかは null）。 */
  at: SpanAt;
  next: SpanAt | null;
  /** 寄り方の量（同じ強さの日の「1 時間に◯mm 前後」に使う）。 */
  mm: number;
  /** 昨日の雨の量。 */
  total: number;
}
export interface RainShapeCard {
  say: RainShapeSay;
  shape: RainShape;
  points: PlotPoint[];
}

const DAY_H = 24;

/** hours は、おとといから今日までの 1 時間ごとの観測（昨日の雨が、前の日や今日へ続くかを見るため）。past は昨日までの日ごとの値。 */
export function rainShapeCardOf(today: Day, station: StationId, hours: readonly WeatherRow[], past: readonly PastDay[]): RainShapeCard | null {
  const date = addDays(today, -1);
  const shape = rainShapeOf({ station, date, frame: { s: 0, e: DAY_H }, nowH: DAY_H * 2, rows: hours });
  if (shape.kind !== "ok") return null;
  const lean = RAIN_LEANS.find((k) => shape.leans[k]);
  if (!lean) return null;
  const daily = past.find((d) => d.date === date)?.rain;
  if (typeof daily === "number" && r1(daily) !== shape.total) return null;

  const { spans, mm } = shape.leans[lean]!;
  const [at, next] = shape.times.leans[lean]!;
  const byHour = new Map(hours.filter((r) => r.date === date).map((r) => [r.n, r.rain as number]));
  const list = Array.from({ length: DAY_H }, (_, i) => ({ upTo: i + 1, v: byHour.get(i + 1)! }));
  const strong = list.filter((h) => spans.some((p) => h.upTo > p.s && h.upTo <= p.e));
  const top = strong.reduce((a, b) => (b.v > a.v ? b : a));
  const mark = (h: { upTo: number }) => (h.upTo === top.upTo ? { mark: strong.length === 1 ? ("only" as const) : ("top" as const) } : strong.some((x) => x.upTo === h.upTo) ? { mark: "part" as const } : {});
  return { say: { lean, at: at!, next: next ?? null, mm, total: shape.total }, shape, points: list.map((h) => ({ date, v: h.v, how: "observed", upTo: h.upTo, ...mark(h) })) };
}
