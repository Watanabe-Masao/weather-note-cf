// まとめの6行（気温・雨・風・空・光・湿度・気圧・空気）を、表と同じ値から組む。1日のまとめ（DayDetail）と
// その日の要約（DayOne、12/1 渡辺さん「各項目のより重要な部分を入れる」）が同じ行を使う。
import { leftHours } from "../../shared/daySplit";
import { useContext, useMemo } from "react";
import { addDays } from "../../shared/dates";
import { sunDaytime } from "../../shared/timeBands";
import { airGistText } from "../airSummary";
import { airInRange, useAir } from "../data/air";
import type { WeatherStore } from "../data/store";
import { shownClock, shownSun } from "../data/sun";
import { summaryLines } from "../daySummaryLines";
import { dayValueClaim } from "../../shared/claims/day";
import { tap } from "../claimTap";
import { dayHighLow } from "../sourceTag";
import { dayFeelStep } from "./dayFeelStep";
import { FeelContext } from "./FeelBar";

/** 日の出・日の入りの時刻。無い日は null。 */
const clock = (min: number | null) => (min == null ? null : shownClock(min));

export function useSummaryLines(store: WeatherStore | null, station: string, date: string, today: string, opts: { saysNextMorning: boolean; air: boolean }) {
  const day = store?.getDay(station, date);
  const row = day?.state === "ready" ? (day.row ?? null) : null;
  const hours = store?.getHours(station, date);
  const rows = hours?.state === "ready" ? hours.rows : null;
  const next = date === today ? store?.getDay(station, addDays(date, 1)) : null;
  const nextRow = next?.state === "ready" ? next.row : null;
  const nextMin = dayHighLow(nextRow).min;
  const feelSettings = useContext(FeelContext);
  const sunTimes = useMemo(() => shownSun(date, station), [date, station]);
  const latest = date === today ? (store?.getLatest(station) ?? null) : null;
  // 空気（11/25）：PM2.5 の日平均と黄砂の最大（CAMS）。持っていない日は行を出さない。読み込み中・取れなかった・無いは、そう言う。
  const air = useAir(station, date, opts.air);
  const airText = !airInRange(date, today) || air.unsupported ? null : air.r ? (airGistText(air.r) ?? "PM2.5・黄砂のデータはありません") : air.failed ? "PM2.5・黄砂を取れませんでした" : "PM2.5・黄砂は読み込み中…";
  return summaryLines({
    air: airText,
    row,
    // 雨の行の日の量は、ひと目・日のカードと同じ日の主張から（12/15 再審査 2 回目 4 章「1 日の雨が T35 にない」、渡辺さん (a)）。
    rainDay: row ? tap(`summaryLine.${date}.rain`, store, dayValueClaim(row, station, "rain")) : null,
    // 今の 1 時間の予報の雨は、まだ観測していない分だけ（「ここまで／このあと」と同じ量にする）。
    hours: rows && leftHours(rows, latest),
    feel: dayFeelStep(rows, station, feelSettings),
    nextMin: opts.saysNextMorning ? null : nextMin,
    sun: { rise: clock(sunTimes.rise), set: clock(sunTimes.set) },
    daytime: sunDaytime(date, station),
    past: date < today,
    today: date === today,
    hourNow: date === today ? new Date(Date.now() + 9 * 3_600_000).getUTCHours() : undefined,
    // 今日は「このあと」の予報の様子（観測だけ先に届いても、予報を待っているなら読み込み中）。
    hoursState:
      date === today && store
        ? store.forecastState(station)
        : hours?.state === "ready"
          ? "ready"
          : hours?.state === "error"
            ? "error"
            : store?.hoursComing(station, date)
              ? "loading"
              : "none",
    now: latest ? { temp: typeof latest.temp === "number" ? latest.temp : null, rain: typeof latest.rain === "number" ? latest.rain : null, at: typeof latest.observedAt === "string" ? latest.observedAt : null } : null,
  });
}
