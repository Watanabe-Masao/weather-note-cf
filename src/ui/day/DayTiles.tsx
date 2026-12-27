// 日ごとの概要の札（12/19 渡辺さん「日ごとの概要も変えたい」「気圧と空気用も作っておいた方が統一感出ます」）：今日の画面と同じ骨組み
// （FactCard：何の話か → 答え → 図 → 根拠）と、ものさしつきの図（図の辞書 4.1a）。押すと下のグラフがその項目に（今までの札と同じ）。
// 値と言葉は今までの札（GlanceTiles）と同じ所から読む：最高・最低・雨は日の主張、ほかは日の行と時間ごとの行。ここでは値を作らない。
//   最高・最低＝点と帯（ふつう＝最近 5 年のこの時季に半分の日が入る範囲、shared/usual.ts。目盛りはこの 1 か月の幅）／降水＝時間の棒／日照・風・空気＝0 からの棒／
//   湿度＝輪／気圧＝折れ線（1 日の流れ）。
import { INSUFFICIENT, isInsufficient } from "../../../shared/availability";
import { splitOf } from "../../../shared/daySplit";
import { dayValueClaim } from "../../../shared/claims/day";
import { airMissOf } from "../../../shared/claims/fetched";
import { airMissSaid } from "../../fetchedSaid";
import { usualScaleAt } from "../../../shared/usual";
import { formatNumber, NO_VALUE } from "../../../shared/numbers";
import { STORM } from "../../../shared/storm";
import type { WeatherRow } from "../../../shared/types";
import { windSummary } from "../../../shared/windDirection";
import { airDay, PM25_STANDARD } from "../../airSummary";
import { hourlyExtreme } from "../../chartMetrics";
import { claimValueText, tap } from "../../claimWords";
import { airInRange, useAir } from "../../data/air";
import { hoursFieldWhy } from "../../data/dayStates";
import { dayInputOf } from "../../data/insightInput";
import type { WeatherStore } from "../../data/store";
import { shownDayLength, shownSun } from "../../data/sun";
import { digitsOf, formatValue, num, UNIT } from "../../design/format";
import { DATA } from "../../design/tokens";
import { camsWord, dayText, hoursMeanText } from "../../sourceTag";
import type { Item } from "../DayBars";
import { FactCard } from "../figures/FactCard";
import { AmountBars, AmountPair, FlowFigure, PositionFigure, ShareRing, SoFarBar, withBandNote } from "../figures/figures";
import { niceScale } from "../figures/scale";
import { useRadarSay } from "../rainNow/RainNowCard";
import { SaidText } from "../SaidText";
import { axisOf } from "../todayAnswer/tiles";
import { mainWindSaid, monthSpanSaid, plainWhy, rainSeen, rangeText, sunShareOf, sunShareSaid, tempHead, tempText, visibilityMinSaid } from "./tileWords";
import { BASIS, pmBasisText, pmPairLabel, splitEndText, usualBandLabel, windFrameText, windPairLabel } from "../../partText";

const f1 = (v: number) => formatNumber(v, 1);
const ruled = (s: { lo: number; hi: number } | null, count: number, marks = count) => (s ? niceScale(s.lo, s.hi, count, marks) : null);
const HOURS = Array.from({ length: 24 }, (_, i) => i + 1);

export function DayTiles({ store, row, station, date, today, item, onPick }: { store: WeatherStore | null; row: WeatherRow; station: string; date: string; today: string; item: Item; onPick: (it: Item) => void }) {
  const hv = store?.getHours(station, date);
  const hours = hv?.state === "ready" && hv.rows.length ? hv.rows : null;
  const hourOf = (k: "rain" | "pressure") => HOURS.map((n) => num(hours?.find((h) => h.n === n)?.[k]));
  const air = useAir(station, date, true);
  const radar = useRadarSay(station);
  const press = (it: Item) => ({ on: item === it, onPick: () => onPick(it) });
  const v = (k: string, unit: string) => dayText(row, k, formatValue(row[k], unit));

  // 日照・風・湿度：資料不足の値は数に「]」（dayText）と「資料不足」を添えるだけで、棒・輪・割合にはしない（DS-10、12/24 渡辺さん）。
  const usable = (k: string) => (isInsufficient(row, k) ? null : num(row[k]));
  const short = (...ks: string[]) => (ks.some((k) => isInsufficient(row, k)) ? INSUFFICIENT.label : null);

  // 最高・最低：この 1 か月（観測した日だけ）の幅を目盛りに、ふつうの幅を帯に。資料不足の値は点にしない（DS-10）。
  const ok = (r: WeatherRow, k: "max" | "min") => (r.quality?.[k] === "insufficient" ? null : num(r[k]));
  const month = [...dayInputOf(store, station, date, today, null).before.filter((r) => r.type !== "forecast"), row];
  const bandOf = (k: "max" | "min") => {
    const s = usualScaleAt(station, k, date);
    return s ? { lo: s.usual[0], hi: s.usual[1] } : null;
  };
  // この 1 か月の幅：範囲の端は切り捨て・切り上げをせず、表示の桁（0.1℃）で言う（全体レビュー D-07）。下の端は最低、上の端は最高から。
  const span = { lo: axisOf(month.map((r) => ok(r, "min")), 0)?.lo ?? null, hi: axisOf(month.map((r) => ok(r, "max")), 0)?.hi ?? null };
  const spanText = span.lo != null && span.hi != null ? <SaidText said={monthSpanSaid({ lo: span.lo, hi: span.hi })} /> : null;
  const tempScale = ruled(axisOf([span.lo, span.hi, bandOf("max")?.hi ?? null, bandOf("min")?.lo ?? null], 0), 4)?.scale;
  const tempCard = (k: "max" | "min") => {
    const tone = k === "max" ? DATA.hot : DATA.cold;
    const band = bandOf(k);
    const x = ok(row, k);
    return (
      <FactCard key={k} tone={tone} label={tempHead(row, station, date, today, k)} answer={<span className="fact-claim">{tempText(tap(`glance.${date}.${k}`, store, dayValueClaim(row, station, k)))}</span>} none={x == null && num(row[k]) == null} figure={<PositionFigure size="m" color={tone} scale={tempScale ?? { lo: 0, hi: 1 }} unit={UNIT.temp} bandLabel="ふつう" target={x} band={band} label={usualBandLabel(k, "ふつう")} />} basis={withBandNote(k === "max" ? spanText : <>{tempHead(row, station, date, today, "temp")} {v("temp", UNIT.temp)}{UNIT.temp}</>, band, "ふつう")} {...press("temp")} />
    );
  };

  const rainC = tap(`glance.${date}.rain`, store, dayValueClaim(row, station, "rain"));
  const rainHours = hourOf("rain");
  const rainRule = ruled(axisOf(rainHours, 0, true), 2);
  // 今日は「◯時まで」と「このあと」を 1 本の棒で（12/25 渡辺さん）。時間ごとの棒は上の「1 日の流れ」にある。
  const rainSplit = splitOf(row, "rain");
  const rainParts = rainSplit && rainSplit.seen + rainSplit.rest > 0 ? rainSplit : null;
  const radarSay = date === today && radar ? <>{BASIS.radar}<SaidText said={radar.said} /></> : null;

  const sun = num(row.sun);
  const dayLen = shownDayLength(shownSun(date, station)) / 60;
  const sunShare = sunShareOf(sun, dayLen);
  const sunTicks = niceScale(0, dayLen, 3).ticks.filter((t) => t < dayLen);

  const wind = hours ? windSummary(hours) : null;
  const windMean = num(row.wind);
  const windMax = num(row.windMax);
  const windRule = ruled(axisOf([usable("wind"), usable("windMax")], 0, true), 2);

  const hum = num(row.humidity);
  const humShare = usable("humidity");

  const pLo = hourlyExtreme(hours, "pressure", "min");
  const pHi = hourlyExtreme(hours, "pressure", "max");
  // 目盛りの数は、雨の札と同じく上下の端の 2 つだけ：札の図は低く、途中の目盛りまで書くと数字が重なる（2026-12-28、12/6 は 4 つが重なっていた）。
  const pRule = pLo == null || pHi == null ? null : ruled({ lo: pLo - 1, hi: pHi + 1 }, 4);

  const airOn = airInRange(date, today) && !air.unsupported;
  const pm = air.r?.hours.length ? airDay(air.r.hours) : null;
  const pmFull = pm != null && pm.pmHours >= 24;
  const visMin = hourlyExtreme(hours, "visibility", "min");

  return (
    <div className="dg-tiles day-tiles">
      {tempCard("max")}
      {tempCard("min")}
      <FactCard tone={DATA.rain} label="降水" answer={claimValueText(rainC, 1)} unit={UNIT.rain} figure={rainParts ? <SoFarBar color={DATA.rain} seen={rainParts.seen} rest={rainParts.rest} start={splitEndText(rainParts)} end="このあと" label="今日の雨の、観測した分とこのあとの予報" /> : <AmountBars size="m" color={DATA.rain} max={rainRule?.scale.hi ?? 1} ticks={rainRule ? [0, rainRule.scale.hi] : undefined} values={rainHours} start="1時" end="24時" label="1時間ごとの雨" />} basis={rainParts ? <b>{f1(rainParts.seen)}</b> : radarSay ?? BASIS.hourly} note={rainParts ? <b>{f1(rainParts.rest)}</b> : radarSay ? undefined : rainSeen(rainC) ?? ""} {...press("rain")}>
        {rainParts && radarSay && <div className="fact-basis">{radarSay}</div>}
      </FactCard>
      <FactCard tone={DATA.sun} label="日照" answer={sun == null ? NO_VALUE : v("sun", UNIT.hours)} unit={UNIT.hours} none={sun == null} figure={<AmountPair size="m" color={DATA.sun} max={dayLen} ticks={sunTicks} maxLabel={`${f1(dayLen)}${UNIT.hours}`} target={usable("sun")} label="日照時間と昼の長さ" />} basis={short("sun") ?? (sunShare != null ? <SaidText said={sunShareSaid(sunShare)} /> : undefined)} note="右端＝昼の長さ" {...press("sun")} />
      <FactCard tone={DATA.wind} label="風" answer={windMean == null ? NO_VALUE : v("wind", UNIT.wind)} unit={UNIT.wind} none={windMean == null} figure={<AmountPair size="m" color={DATA.wind} max={windRule?.scale.hi ?? 1} ticks={windRule?.ticks} maxLabel={`${windRule?.scale.hi ?? 1}${UNIT.wind}`} target={usable("wind")} compare={usable("windMax")} label={windPairLabel(STORM)} />} basis={[short("wind", "windMax"), windMax == null ? BASIS.dayMean : windFrameText(v("windMax", UNIT.wind))].filter(Boolean).join("・")} note={wind?.mode != null ? <SaidText said={mainWindSaid({ dir: wind.mode })} /> : undefined} {...press("wind")} />
      <FactCard tone={DATA.humidity} label="湿度" answer={hum == null ? NO_VALUE : v("humidity", UNIT.percent)} unit={UNIT.percent} none={hum == null} figure={<ShareRing size="m" color={DATA.humidity} share={humShare == null ? null : humShare / 100} label="平均湿度" />} basis="1日の平均" note={short("humidity")} {...press("humidity")} />
      <FactCard tone={DATA.pressure} label="気圧" answer={pLo == null || pHi == null ? NO_VALUE : rangeText(pLo, pHi, digitsOf("hPa"))} unit="hPa" none={pLo == null || pHi == null} figure={pRule ? <FlowFigure size="m" color={DATA.pressure} scale={pRule.scale} ticks={[pRule.scale.lo, pRule.scale.hi]} points={hourOf("pressure")} start="1時" end="24時" label="1時間ごとの気圧" /> : undefined} basis={pRule ? BASIS.flow : plainWhy(hoursFieldWhy(store, station, date, "pressure", today))} note={pRule ? BASIS.flowWidth : undefined} {...press("pressure")} />
      {airOn && (
        <FactCard tone={DATA.humidityLow} label="空気（PM2.5）" answer={pm?.pmMean != null ? formatNumber(pm.pmMean, 0) : <SaidText said={airMissSaid(airMissOf(!!air.failed, !!air.r))} />} unit="µg/m³" none={pm?.pmMean == null} figure={<AmountPair size="m" color={DATA.humidityLow} max={PM25_STANDARD * 2} ticks={pmFull ? [PM25_STANDARD] : []} maxLabel={pmFull ? pmBasisText(PM25_STANDARD) : `${PM25_STANDARD * 2}`} target={pm?.pmMean ?? null} label={pmPairLabel(pmFull ? PM25_STANDARD : null)} />} basis={`${air.r ? camsWord(air.r.kind) : ""}${pm && pm.pmHours < 24 ? hoursMeanText(pm.pmHours) : ""}` || undefined} note={<><SaidText said={visibilityMinSaid(visMin)} />{visMin == null && plainWhy(hoursFieldWhy(store, station, date, "visibility", today))}</>} {...press("air")} />
      )}
    </div>
  );
}
