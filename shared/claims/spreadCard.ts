// 寒暖差・日照・湿りの端の日の札の中身（12/29 渡辺さん「どの日よりも上か下の日だけ出す」）：昨日の値が、最近 5 年のこの時季（同じ月日の前後 15 日）のどの日よりも大きい（小さい）か。
// 数え方は seasonSpread.ts・recentRank.ts のまま。
// 決まり：
//   - 出すのは、どの日よりも大きい（小さい）日だけ。同じ値の日があれば出さない（日照は、雲の無い日に同じ長さが並ぶため）。
//   - 日照は長い側だけ（0 時間の日は 4〜10 日に 1 日あり、端と言えない）。
//   - 湿りは露点の一日の平均で言う（湿度は気温が上がるだけで下がる）。24 時間そろわなければ出さない。
//   - 5 回分の季節しか無いので「記録」「異常」とは言わない。わけも言わない。
import { addDays } from "../dates";
import type { Day, PastDay, StationId } from "../facts";
import type { PlotPoint } from "../plotted";
import type { SpreadItem } from "../seasonSpread";
import type { WeatherRow } from "../types";
import { dayRangeOf } from "./dayRange";
import { dewMeanOf, SPREAD_HALF, seasonSpreadOf } from "./seasonSpread";

export interface SpreadSay {
  item: SpreadItem;
  side: "high" | "low";
  v: number;
  /** 比べた日数と月日。 */
  days: number;
  from: string;
  to: string;
}
export interface SpreadCard {
  say: SpreadSay;
  points: PlotPoint[];
}

export function spreadCardOf(today: Day, station: StationId, past: readonly PastDay[], hours: readonly WeatherRow[], item: SpreadItem): SpreadCard | null {
  const date = addDays(today, -1);
  const day = past.find((d) => d.date === date);
  const dew = Array.from({ length: 24 }, (_, i) => hours.find((r) => r.date === date && r.n === i + 1)?.dew as number | null | undefined);
  const v = { range: dayRangeOf(day?.max ?? null, day?.min ?? null), sun: day?.sun ?? null, dew: dewMeanOf(dew) }[item];
  const c = seasonSpreadOf({ station, date, item, v });
  if (c.kind !== "ok" || !c.place?.beyond || !c.rank) return null;
  const side = c.v > c.place.ends[1] ? "high" : "low";
  if (item === "sun" && side === "low") return null;
  return {
    say: { item, side, v: c.v, days: c.days, from: addDays(date, -SPREAD_HALF), to: addDays(date, SPREAD_HALF) },
    points: [...c.rank.days, [date, c.v] as const].map(([d, x]) => ({ date: d, v: x, how: "observed" })),
  };
}
