import { dayRole } from "../compare";
import { shortDay } from "../design/format";
// 気づきの候補（shared/insights）の入力を、表と同じ値（WeatherStore）から組む。新しく計算しない。
import { addDays } from "../../shared/dates";
import { dayWeatherOf } from "../../shared/dayWeather";
import { weatherGroupOf } from "../../shared/ids/weather";
import type { DayInput, PairInput } from "../../shared/insights";
import { withoutInsufficient } from "../../shared/availability";
import type { WeatherRow } from "../../shared/types";
import type { WeatherStore } from "./store";
import { jstHour } from "../../shared/dates";
import { restTempOf } from "../todaySplit";
import { x1InputOf } from "./x1/input";

// まとめの文の材料からは、資料不足の値を外す（DS-10・Q10：値は表に出すが、文の比べには使わない。ui-9）。
const rowOf = (store: WeatherStore | null, station: string, date: string): WeatherRow | null => {
  const v = store?.getDay(station, date);
  return v?.state === "ready" ? withoutInsufficient(v.row ?? null) : null;
};
const have = (r: WeatherRow | null): r is WeatherRow => r != null;

/** 1か月の流れに要る日（前の30日と後の30日）。まだ持っていない日は、見ている日の後で取りに行く（store.prefetch）。 */
export const insightDates = (date: string): string[] => Array.from({ length: 61 }, (_, i) => addDays(date, i - 30)).filter((d) => d !== date);

/**
 * now を渡すと、前後の日との比べの材料（X1、src/data/x1/input.ts）も作る。時間の行は、呼ぶ部品が useX1Hours で頼んでおく（D2）。
 * 12/17 PR 5a の時点では、気づきの文はまだ読まない。
 */
export function dayInputOf(store: WeatherStore | null, station: string, date: string, today: string, typhoon: string | null, now: number | null = null): DayInput {
  const g = (k: number) => rowOf(store, station, addDays(date, k));
  return {
    date,
    today,
    row: g(0),
    prev: g(-1),
    next: g(1),
    prevWeek: g(-7),
    nextWeek: g(7),
    before: Array.from({ length: 30 }, (_, i) => g(i - 30)).filter(have),
    after: Array.from({ length: 30 }, (_, i) => g(i + 1)).filter(have),
    typhoon,
    // 今日の「このあと」の気温（比べのグラフ・表と同じ値、src/ui/restTemp.ts と同じ読み方。12/17 渡辺さん「おすすめで」）。
    rest: date === today ? restOfToday(store, station, date) : null,
    // 今日の今の観測（明日の朝の言い方、shared/nextMorning.ts。1 日の画面の「いま」・今日の分け方と同じ値、store.getLatest）。
    nowTemp: date === today ? latestTemp(store, station) : null,
    x1: store && now != null ? x1InputOf(store, station, date, today, now) : null,
  };
}
const latestTemp = (store: WeatherStore | null, station: string): number | null => {
  const t = store?.getLatest(station)?.temp;
  return typeof t === "number" && Number.isFinite(t) ? t : null;
};
const restOfToday = (store: WeatherStore | null, station: string, date: string) => {
  const h = store?.getHours(station, date);
  return h?.state === "ready" ? restTempOf(h.rows, jstHour()) : null;
};

export function pairInputOf(store: WeatherStore | null, station: string, target: string, compare: string, typhoon: PairInput["typhoon"] = null, today?: string): PairInput {
  const week = (d: string) => [-3, -2, -1, 0, 1, 2, 3].map((k) => rowOf(store, station, addDays(d, k)));
  const sky = (d: string) => weatherGroupOf(dayWeatherOf(rowOf(store, station, d), station).wx);
  const names = today ? { targetName: dayRole(target, today), compareLabel: shortDay(compare, today, { weekday: true }) } : {};
  return { ...names, target, compare, targetWeek: week(target), compareWeek: week(compare), targetSky: sky(target), compareSky: sky(compare), typhoon };
}
