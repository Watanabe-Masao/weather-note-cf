// 今月の雨の日の札の入力（shared/words/monthRainDays.ts）を、店の行（aggDayOf、時間帯なし）から作る。組は shared/claims/monthRain.ts が作る。
// 読み込み中の日があれば "loading"（欠けと取り違えない）。組が足りない・断られたら null（札にしない）。
import { monthRainDates, type MonthRainInput, monthRainOf } from "../../../shared/claims/monthRain";
import { aggDayOf } from "../../bandRow";
import type { WeatherStore } from "../../data/store";

export { monthRainDates };

export function monthRainInputOf(store: WeatherStore, station: string, today: string, now?: string): MonthRainInput | "loading" | null {
  const { a, b } = monthRainDates(today);
  if ([...a, ...b].some((d) => store.getDay(station, d).state === "empty")) return "loading";
  return monthRainOf(station, today, (d) => aggDayOf(store, station, d, store.getDay(station, d).row ?? null), now);
}
