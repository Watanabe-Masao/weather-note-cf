// 今日の「このあと」の気温を、画面の部品が src/dayDiff.ts の dayScope に渡す形で読む（12/16 23:42 実機、段3 中の決まり①）。
// 今日でない日・時間の行がまだ無い日は null（文は「このあと変わることがある」と言う）。
import { jstHour } from "../../shared/dates";
import type { WeatherStore } from "../data/store";
import { type RestTemp, restTempOf } from "../todaySplit";

export function restTempFor(store: WeatherStore | null | undefined, station: string, day: string, today: string): RestTemp | null {
  if (day !== today || !store) return null;
  const h = store.getHours(station, day);
  return h.state === "ready" ? restTempOf(h.rows, jstHour()) : null;
}
