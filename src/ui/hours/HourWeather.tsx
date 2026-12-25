// 24 時間の図の天気：読み取りの枠の 1 時間の天気と、時刻の目盛りの下の天気（対象と比較）。
import type { ShownWeather } from "../../../shared/dayWeather";
import type { StormLevel } from "../../../shared/storm";
import type { NoValueWhy } from "../../../shared/availability";
import { NoValue } from "../NoValue";
import { StormMark, WeatherIcon, wxMarkClass } from "../WeatherIcon";
import { summaryAttr } from "../daySummaryPress";

/** One tick's weather, and its 強風／暴風 by the strongest hourly (mean) wind around it (#175). missing：天気が無いときの理由（値が無いときの印、shared/availability.ts）。 */
export type BandWx = ShownWeather & { storm?: StormLevel | null; why?: string; missing?: NoValueWhy; detail?: string };

/** The hours of the x axis's labels, under which the weather is shown. */
export const WX_TICKS = [0, 3, 6, 9, 12, 15, 18, 21, 24];

/** One hour's weather in the readout card: icon and words; faint when estimated. */
export function HourWeather({ w, night = false }: { w: BandWx; night?: boolean }) {
  if (!w.text) return <NoValue why={w.missing ?? "absent"} detail={w.detail} />;
  return (
    // Icon only: the value columns are narrow (the words are in the title and the label).
    <span className={`ro-wx${wxMarkClass(w)}`} title={w.estimated ? `${w.text}（日照と降水からの推定）` : w.text} aria-label={w.estimated ? `${w.text}（推定）` : w.text}>
      <WeatherIcon wx={w.wx} size={20} night={night} />
    </span>
  );
}

/** One band's weather: the day's icon, and the partner day's smaller beside it. Estimates are faint. */
export function BandWeatherIcons({ main, other, night, otherNight, dates }: { main: BandWx; other: BandWx | null; night: boolean; otherNight: boolean; dates: [string, string | null] }) {
  // Each picture opens its own day's summary on a long press (#176): the comparison day's beside the target.
  const icon = (w: BandWx, size: number, cls: string, night: boolean, day: string | null, against: string | null) =>
    w.text ? (
      <span className={`${cls}${wxMarkClass(w)}${w.storm ? " wx-with-storm" : ""}`} title={w.estimated ? `${w.text}（推定：日照と降水から）` : w.text} {...summaryAttr(day, against)}>
        <WeatherIcon wx={w.wx} size={size} night={night} />
        {w.storm && <StormMark level={w.storm} why={w.why} />}
      </span>
    ) : (
      <span className={`${cls} none`}>
        <NoValue why={w.missing ?? "absent"} detail={w.detail} />
      </span>
    );
  return (
    <>
      {icon(main, 18, "band-wx-main", night, dates[0], dates[1])}
      {other ? icon(other, 13, "band-wx-other", otherNight, dates[1], dates[0]) : null}
    </>
  );
}
