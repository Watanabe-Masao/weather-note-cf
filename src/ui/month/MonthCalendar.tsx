// 月の概要の上で開くカレンダー（天気・最高／最低・肌感・雨。日を選ぶ）と、曜日の名前。
import { Fragment } from "react";
import type { WeatherStore } from "../../data/store";
import type { WeatherRow } from "../../../shared/types";
import type { TyphoonDay } from "../../../shared/typhoon";
import { summaryAttr, useDaySummaryPress } from "../daySummaryPress";
import { num } from "../../design/format";
import { dayTone } from "../../../shared/holidays";
import { DayWeatherIcon } from "../WeatherIcon";
import { DATA } from "../../design/tokens";
import { formatNumber } from "../../../shared/numbers";
import { FeelBar } from "../FeelBar";
import { meets, TH } from "../../../shared/weatherThresholds";
import { sameWeekdayBack } from "../../../shared/prevYear";

export const WEEK = ["月", "火", "水", "木", "金", "土", "日"];
/** The month as a calendar: each day its weather, 最高／最低, its 肌感 band and its rain. */
export function MonthCalendar({
  store,
  station,
  days,
  rows,
  picked,
  onPick,
  typhoons,
}: {
  store: WeatherStore | null;
  station: string;
  days: string[];
  rows: (WeatherRow | null)[];
  /** Choosing days: the chosen ones, and a call with the days a tap chooses (a day, a week, a weekday). */
  picked?: ReadonlySet<string>;
  onPick?: (days: string[]) => void;
  /** 台風の日: the days the station lay inside a typhoon's 強風域 / 暴風域. */
  typhoons?: Map<string, TyphoonDay>;
}) {
  const lead = (new Date(`${days[0]}T00:00:00Z`).getUTCDay() + 6) % 7; // Monday first
  const cells: (string | null)[] = [...Array.from({ length: lead }, () => null), ...days];
  while (cells.length % 7) cells.push(null);
  const weeks = Array.from({ length: cells.length / 7 }, (_, k) => cells.slice(k * 7, k * 7 + 7));
  const pickable = !!onPick;
  const press = useDaySummaryPress();
  const on = (ds: string[]) => ds.length > 0 && ds.every((d) => picked?.has(d));
  const day = (d: string) => {
    const i = days.indexOf(d);
    const r = rows[i];
    const mx = num(r?.max);
    const mn = num(r?.min);
    const rain = num(r?.rain);
    const chosen = picked?.has(d);
    const body = (
      <>
        <span className={`month-cal-date tone-${dayTone(d)}`}>{+d.slice(8)}</span>
        <span className="month-cal-icon">{r ? <DayWeatherIcon row={r} station={station} size={18} /> : null}</span>
        <span className="month-cal-temp">
          <i style={{ color: DATA.hot }}>{mx == null ? "—" : formatNumber(mx, 0)}</i>
          <i style={{ color: DATA.cold }}>{mn == null ? "—" : formatNumber(mn, 0)}</i>
        </span>
        <span className="month-cal-feel">
          <FeelBar store={store} station={station} date={d} />
        </span>
        <span className="month-cal-rain">{rain != null && meets(TH.calendarRainShown, rain) ? formatNumber(rain, 0) : ""}</span>
        {typhoons?.get(d)?.gale && (
          // 台風: outlined inside the 強風域, filled inside the 暴風域 (as the 強風／暴風 tag on the table).
          <span className={`month-cal-ty${typhoons.get(d)!.violent ? " violent" : ""}`} title={`台風${typhoons.get(d)!.storm.number}号 ${typhoons.get(d)!.violent ? "暴風域" : "強風域"}`}>
            台
          </span>
        )}
      </>
    );
    return pickable ? (
      // A long press opens the day's summary (#176, as everywhere a day's picture is), beside 前年同曜日.
      <button key={d} className={`month-cal-day${chosen ? " picked" : picked?.size ? " muted" : ""}`} onClick={() => onPick!([d])} aria-pressed={!!chosen} {...summaryAttr(d, sameWeekdayBack(d))}>
        {body}
      </button>
    ) : (
      <div key={d} className="month-cal-day">
        {body}
      </div>
    );
  };
  return (
    <div className={`month-cal${pickable ? " pickable" : ""}`} {...press}>
      {pickable && (
        <button className={`month-cal-pick corner${picked?.size ? "" : " on"}`} onClick={() => onPick!(picked?.size ? [...picked] : [])} aria-label="選んだ日をすべて外す">
          全
        </button>
      )}
      {WEEK.map((w, i) => {
        const col = weeks.map((wk) => wk[i]).filter((d): d is string => d != null);
        const cls = `month-cal-head${i === 5 ? " tone-saturday" : i === 6 ? " tone-holiday" : ""}`;
        return pickable ? (
          <button key={w} className={`${cls} month-cal-pick${on(col) ? " on" : ""}`} onClick={() => onPick!(col)} aria-label={`${w}曜日をまとめて選ぶ`} aria-pressed={on(col)}>
            {w}
          </button>
        ) : (
          <span key={w} className={cls}>
            {w}
          </span>
        );
      })}
      {weeks.map((wk, k) => {
        const ds = wk.filter((d): d is string => d != null);
        return (
          <Fragment key={k}>
            {pickable && (
              <button className={`month-cal-pick week${on(ds) ? " on" : ""}`} onClick={() => onPick!(ds)} aria-label={`${k + 1}週目をまとめて選ぶ`} aria-pressed={on(ds)}>
                {k + 1}
                <small>週</small>
              </button>
            )}
            {wk.map((d, i) => (d ? day(d) : <span key={`e${k}-${i}`} />))}
          </Fragment>
        );
      })}
    </div>
  );
}
export const dowName = (d: string) => WEEK[(new Date(`${d}T00:00:00Z`).getUTCDay() + 6) % 7];
