// 1日の画面の「ひと目」（2026-12-01 渡辺さんと見本を重ねて決めた形。見本は UI の参考で、形はデザインシステムに従う）。
//
// 並び（1枚の浮いた面）：
//   1. 天気・出どころ・強風／暴風の言葉と、要約の1文。押すと文字のまとめ（今までの概要）をシートで。
//   2. 絵の札7つ（気温・降水・日照・風・湿度・気圧・空気）。押すと下のグラフがその項目に（選んでいる札をもう一度押すと、その項目の画面）。
//   3. 選んだ項目のグラフ（沈んだ面）。上は時間ごと（比べる日を重ねる）、下は日の値の棒4本（先週・昨日・この日・明日）。
//      グラフを左右になぞると比べる日が変わる（昨日 → 先週の同じ曜日 → 明日）。上のチップと下の点で、いまの比べる日。
// 見せ方：この日の観測は実線・塗り、予報は細かい点線・斜線、比べる日は点線・枠。目盛り・基準は今ある決まり（気象庁の強風・暴風、
// 環境基準、標準気圧）だけ。新しい天気の値は作らない（差は丸めた値どうし、DS-08）。
// 気温の順位は、データの選び方の土台ができてから。入れるときは気温のグラフの面に、［最高｜最低｜平均］に連動させる。
import { glanceLines, linePath } from "./glanceLine";
import { claimMissingOf, dayClaimOf } from "../data/dayClaimOf";
import { airMissOf, chartEmptyOf, type OneState } from "../../shared/claims/fetched";
import { airMissSaid, chartEmptySaid, missingSaid } from "../fetchedSaid";
import { hoursFieldWhy, hoursStateOf } from "../data/dayStates";
import { NoValue } from "./NoValue";
import { wxMissing, wxMissingDetail } from "./wxMissing";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { addDays, jstToday } from "../../shared/dates";
import { weekdayNumber } from "../../shared/claims/dayRef";
import { partnerText } from "../dayRef";
import { STORM } from "../../shared/storm";
import type { AirHour } from "../../shared/airQuality";
import type { WeatherRow } from "../../shared/types";
import { windDirDeg } from "../../shared/ids/windDir";
import { windSummary } from "../../shared/windDirection";
import { airDay, PM25_STANDARD } from "../airSummary";
import { hourlyExtreme } from "../chartMetrics";
import { airInRange, useAir } from "../data/air";
import { dayInputOf } from "../data/insightInput";
import { Priority } from "../data/plan";
import type { WeatherStore } from "../data/store";
import { isNightAt, shownDayLength, shownSun, shownSunHours } from "../data/sun";
import { dateLabel, digitsOf, formatValue, num } from "../design/format";
import { type NowPoint, nowOf, withNow } from "../nowPoint";
import { DATA, type DataColor, STROKE } from "../design/tokens";
import { camsWord, dayText, hoursMeanText } from "../sourceTag";
import type { MetricId } from "../metrics";
import { Badge, Button, Chip, confidenceOfRow, Glyph, type Kind } from "./kit";
import { useRadarSay } from "./rainNow/RainNowCard";
import { SaidText } from "./SaidText";
import { TyphoonTag } from "./TyphoonTag";
import { DayWeatherIcon, WeatherIcon, wxMarkClass } from "./WeatherIcon";
import { dayWeatherOf, hoursWeather } from "../../shared/dayWeather";
import { breakBeforeTurns, dayWeatherWords } from "../../shared/weatherWords";
import { formatNumber, NO_VALUE } from "../../shared/numbers";
import { INSUFFICIENT, isInsufficient } from "../../shared/availability";
import { dayValueClaim } from "../../shared/claims/day";
import { claimValueText, tap } from "../claimWords";
import { DayBars, type Item, OFFSET, type TempKey, type Who } from "./DayBars";
import { NearBars } from "./nearBars/NearBars";
import { DayFlow } from "./day/DayFlow";
import { DayTiles } from "./day/DayTiles";
import { type TempGuide, TempGuideLine, tempGuidesOf } from "./day/TempGuide";
import { dayStormOf, inMonthSpanSaid, mainWindSaid, plainWhy, rainSeen, rangeText, stormSaid, sunShareOf, sunShareSaid, tempHead as headOfTemp, tempNameText, tempText, visibilityMinSaid } from "./day/tileWords";
import { DayDiffBars } from "./nearBars/DayDiffBars";
import { AIR_SHORT, BASIS, GLANCE_TITLE, gustText, hoursChartLabel, hourTick, monthRangeLabel, pageLabel, pmLabel, pressureRangeLabel, windMaxLabel } from "../partText";

const WHO: Who[] = ["prev", "week", "next"];
/** 項目の色の名前。値は描くときに DATA から読む（テーマで入れ替わる、design-system 2.0b）。 */
const TONE: Record<Item, DataColor> = { temp: "temp", rain: "rain", sun: "sun", wind: "wind", humidity: "humidity", pressure: "pressure", air: "humidityLow" };
/** 項目の画面（帯）。空気は空気の画面。 */
const METRIC: Partial<Record<Item, MetricId>> = { temp: "temp", rain: "rain", sun: "light", wind: "wind", humidity: "humidity", pressure: "pressure" };

export function DayGlance({
  store,
  station,
  date,
  kind,
  lead,
  onOpenText,
  onPickItem,
  onPickAirq,
  onOpenRadar,
  extra,
}: {
  store: WeatherStore | null;
  station: string;
  date: string;
  /** 出どころの札（確定・暫定・府県…）。 */
  kind: string;
  /** 要約の1文（概要の見出しと同じ）。 */
  lead?: string | null;
  /** 天気の面を押したとき（文字のまとめを開く）。無ければ押せない。 */
  onOpenText?: () => void;
  /** 選んでいる札をもう一度押したとき（その項目の画面へ）。 */
  onPickItem?: (id: MetricId) => void;
  onPickAirq?: () => void;
  /** 雨雲レーダーを開く（今日）。 */
  onOpenRadar?: () => void;
  /** 天気の面の下に添える物（台風の詳細への入口など）。 */
  extra?: ReactNode;
}) {
  const today = jstToday();
  const rowOf = (d: string) => {
    const v = store?.getDay(station, d);
    return v?.state === "ready" ? (v.row ?? null) : null;
  };
  const row = rowOf(date);
  const [item, setItem] = useState<Item>("temp");
  const [tk, setTk] = useState<TempKey>("max");
  const [who, setWho] = useState<Who>("prev");
  // 比べる日の時間ごと（3つとも）を見ている間だけ取りに行く。
  useEffect(() => {
    store?.wantHours(station, [date, ...WHO.map((w) => addDays(date, OFFSET[w]))], Priority.Visible, "glance");
    return () => store?.wantHours(station, [], Priority.Visible, "glance");
  }, [store, station, date]);
  const airOn = airInRange(date, today);
  // グラフを左右になぞる順：項目ごとに 昨日 → 先週 → 明日、続けて次の項目へ（12/1 渡辺さん「気温の明日の次は降水の昨日」）。
  const items: Item[] = ["temp", "rain", "sun", "wind", "humidity", "pressure", ...(airOn ? (["air"] as const) : [])];
  // 行が無いわけ（S-03）：読み込み中だけを骨組みに。失敗・記録なしは、そう言う。
  if (!row) {
    // 段2 工程5（移すだけ）：行が無いわけは日の主張の不明のわけから（1 日の画面と同じ）。
    const why = claimMissingOf(dayClaimOf(store, station, date, today, "max"), today);
    return why ? <p className="dg-empty dd-hint"><SaidText said={missingSaid(why)} /></p> : <div className="dg-empty skeleton" />;
  }
  const pick = (it: Item) => {
    if (it !== item) return setItem(it);
    if (it === "air") onPickAirq?.();
    else if (METRIC[it]) onPickItem?.(METRIC[it]!);
  };

  return (
    <div className="ds-lead dg">
      <Lead row={row} station={station} date={date} kind={kind} lead={lead ?? null} onOpen={onOpenText} />
      {extra}
      <DayFlow store={store} station={station} date={date} today={today} />
      <DayTiles store={store} row={row} station={station} date={date} today={today} item={item} onPick={pick} />
      <Graph store={store} station={station} date={date} today={today} items={items} item={item} setItem={setItem} tk={tk} setTk={setTk} who={who} setWho={setWho} onOpenRadar={onOpenRadar} />
    </div>
  );
}

/** 天気の面：天気の絵・出どころ・強風／暴風と、要約の1文。押すと文字のまとめ。 */
function Lead({ row, station, date, kind, lead, onOpen }: { row: WeatherRow; station: string; date: string; kind: string; lead: string | null; onOpen?: () => void }) {
  const storm = dayStormOf(row);
  const words = dayWeatherWords(dayWeatherOf(row, station));
  const body = (
    <>
      <span className="dg-wx">
        <DayWeatherIcon row={row} station={station} size={40} compound />
        <TyphoonTag date={date} inline />
        {kind && <Badge kind={kind as Kind} confidence={confidenceOfRow(row)} />}
      </span>
      <span className="dg-say">
        {/* 天気の言葉（雨のち曇り、推定は（推定）。12/6 渡辺さん）。絵と同じ元（dayWeatherOf）。無い日は何も出さない。 */}
        {words && <b className="dg-words wx-words">{breakBeforeTurns(words)}</b>}
        {storm && (
          <b className="dg-storm">
            <SaidText said={stormSaid(storm)} />{gustText(dayText(row, "gust", formatValue(row.gust, "m/s")))}
          </b>
        )}
        {lead && <span>{lead}</span>}
        {/* 先頭の文の条件（前後1か月：◯日分。先は◯日先の予報まで）は、最初の画面に出さず、押した先の文字のまとめに（rd-25、12/18 渡辺さん「勧めで」）。 */}
      </span>
      {onOpen && <Glyph name="next" />}
    </>
  );
  return onOpen ? (
    <Button kind="quiet" className="dg-lead-btn" onClick={onOpen} aria-label={`${dateLabel(date)}の文字のまとめを開く`}>
      {body}
    </Button>
  ) : (
    <div className="dg-lead-btn">{body}</div>
  );
}

/**
 * 絵の札7つ。押すと下のグラフがその項目に。
 * 比べる日の札（12/18 渡辺さん「デザインはちゃんと揃えてください」：「今日」のページと比較のまとめの概要）も同じ札を使う：
 * vs は札の下に足す 1 行（比較日の値、気温は列ごとに k）、diff はこの日の数のすぐ右に置く差（12/18 初見の予行：比較日の数の横の ↓ は
 * どちらが下がったか迷った。渡辺さん 案「差は今日の数のすぐ右」）、hide は出さない札、onPick が無ければ押さない札。
 */
export function GlanceTiles({ store, row, station, date, today, item = null, onPick, vs, diff, hide = [] }: { store: WeatherStore | null; row: WeatherRow; station: string; date: string; today: string; item?: Item | null; onPick?: (it: Item) => void; vs?: (it: Item, k?: string) => ReactNode; diff?: (it: Item, k?: string) => ReactNode; hide?: Item[] }) {
  const D = (it: Item, k?: string) => diff?.(it, k) ?? null;
  const v = (k: string, unit: string) => dayText(row, k, formatValue(row[k], unit));
  const hv = store?.getHours(station, date);
  const hours = hv?.state === "ready" && hv.rows.length ? hv.rows : null;
  // 段2（移すだけ）：最高・最低・雨の数と雨の札の言葉は、日の主張から（shared/claims/day.ts・src/claimWords.ts。1 日の画面と同じ）。
  const rainC = tap(`glance.${date}.rain`, store, dayValueClaim(row, station, "rain"));
  // 日照・風・湿度・平均気温も、資料不足の値は「]」（dayText）と「資料不足」を添えるだけで、輪・棒・割合にはしない（DS-10、12/24）。
  const usable = (k: string) => (isInsufficient(row, k) ? null : num(row[k]));
  const short = (k: string) => (isInsufficient(row, k) ? INSUFFICIENT.label : null);
  const sun = usable("sun");
  const dayLen = shownDayLength(shownSun(date, station)) / 60;
  const share = sunShareOf(sun, dayLen);
  const wind = hours ? windSummary(hours) : null;
  const windMax = usable("windMax");
  const hum = usable("humidity");
  const pLo = hourlyExtreme(hours, "pressure", "min");
  const pHi = hourlyExtreme(hours, "pressure", "max");
  const visMin = hourlyExtreme(hours, "visibility", "min");
  const air = useAir(station, date, true);
  const pm = air.r?.hours.length ? airDay(air.r.hours) : null;
  const airOn = airInRange(date, today) && !air.unsupported;
  const radar = useRadarSay(station);
  // 気温：この1か月（前の30日は観測した日だけ、SA-C-02）とこの日の幅の中の、この日。資料不足の値は幅にも棒にも置かない（DS-10、SA-C-04）。
  const x = dayInputOf(store, station, date, today, null);
  const month = [...x.before.filter((r) => r.type !== "forecast"), row];
  const ok = (r: WeatherRow, k: "max" | "min") => (r.quality?.[k] === "insufficient" ? null : num(r[k]));
  const lows = month.map((r) => ok(r, "min")).filter((q): q is number => q != null);
  const highs = month.map((r) => ok(r, "max")).filter((q): q is number => q != null);
  // 範囲の端は切り捨て・切り上げをせず、表示の桁（0.1℃）で言う（全体レビュー D-07、engineering-principles の例）。
  const mLo = lows.length ? Math.min(...lows) : null;
  const mHi = highs.length ? Math.max(...highs) : null;

  const tile = (it: Item, head: ReactNode, body: ReactNode, wide = false) =>
    hide.includes(it) ? null : (
      <div key={it} className={`dg-tile${wide ? " wide" : ""}${item === it ? " on" : ""}`} style={{ ["--tile-tone" as string]: DATA[TONE[it]] }}>
        {onPick ? (
          <Button kind="quiet" className="dg-tile-btn" onClick={() => onPick(it)} aria-pressed={item === it}>
            <span className="dg-tile-head">{head}</span>
            {body}
            {vs?.(it)}
          </Button>
        ) : (
          <div className="btn quiet dg-tile-btn static">
            <span className="dg-tile-head">{head}</span>
            {body}
            {vs?.(it)}
          </div>
        )}
      </div>
    );

  const tempHead = (k: TempKey) => headOfTemp(row, station, date, today, k);

  return (
    <div className="dg-tiles">
      {tile(
        "temp",
        <>
          <span>気温</span>
          <span>{mLo != null && mHi != null && <SaidText said={inMonthSpanSaid({ lo: mLo, hi: mHi })} />}</span>
        </>,
        <>
          <span className="dg-temps">
            {(["max", "min", "temp"] as const).map((k) => (
              <span key={k} className="dg-t">
                <small>{tempHead(k)}</small>
                <b className={k === "min" ? "tone-cold" : "tone-hot"}>
                  {k === "temp" ? (
                    <>
                      {v(k, "℃")}
                      <i>℃</i>
                    </>
                  ) : (
                    tempText(tap(`glance.${date}.${k}`, store, dayValueClaim(row, station, k)))
                  )}
                </b>
                {D("temp", k)}
                {vs?.("temp", k)}
              </span>
            ))}
          </span>
          {mLo != null && mHi != null && <TempRange lo={ok(row, "min")} hi={ok(row, "max")} mean={usable("temp")} min={mLo} max={mHi} />}
        </>,
        true,
      )}
      {tile(
        "rain",
        <>
          <span>降水</span>
          {/* 「雨なし」は実績で気象庁の表が「--」（品質 none）のときだけ（DS-10、#1011）。決まりは shared/claims/dayTile.ts dayRainSeen。 */}
          {!(date === today && radar) && <span className="tone-rain">{rainSeen(rainC)}</span>}
        </>,
        <>
          {/* レーダーの一言は、名前の横ではなく下の行に（改善レビュー R-06、12/10 渡辺さん A）：横だと 2 行に折れて窮屈。 */}
          {date === today && radar && <span className="dg-radar tone-rain">{BASIS.radar}<SaidText said={radar.said} /></span>}
          <b className="dg-v tone-rain">
            {claimValueText(rainC, 1)}
            <i>mm</i>
          </b>
          {D("rain")}
          <svg className="dg-strip" viewBox="0 0 120 12" role="img" aria-label="1時間ごとの雨（降った時間を塗る）">
            {Array.from({ length: 24 }, (_, i) => {
              const r = num(hours?.find((h) => h.n === i + 1)?.rain);
              return <rect key={i} x={i * 5} y={1} width={4} height={10} className={r != null && r > 0 ? "dg-cell on" : r == null ? "dg-cell none" : "dg-cell"} />;
            })}
          </svg>
        </>,
      )}
      {tile(
        "sun",
        <>
          <span>日照</span>
          <span>{short("sun") ?? (share != null && <SaidText said={sunShareSaid(Math.round(Math.min(100, share)))} />)}</span>
        </>,
        <span className="dg-row">
          <Ring part={sun != null && dayLen > 0 ? Math.min(1, sun / dayLen) : null} color={DATA.sun} />
          <b className="dg-v tone-sun">
            {v("sun", "h")}
            <i>h</i>
          </b>
          {D("sun")}
        </span>,
      )}
      {tile(
        "wind",
        <>
          <span>風</span>
          <span>{short("wind") ?? short("windMax") ?? (wind?.mode != null && <SaidText said={mainWindSaid({ dir: wind.mode })} />)}</span>
        </>,
        <>
          <span className="dg-row">
            {wind?.mode != null && <WindArrow deg={windDirDeg(wind.mode)} />}
            <b className="dg-v tone-wind">
              {v("wind", "m/s")}
              <i>m/s</i>
            </b>
            {D("wind")}
          </span>
          <Bar value={windMax} max={25} color={DATA.wind} marks={[STORM.strong.mean, STORM.storm.mean]} label={windMaxLabel(windMax == null ? "—" : formatNumber(windMax, 1), STORM)} />
        </>,
      )}
      {tile(
        "humidity",
        <>
          <span>湿度</span>
          <span>{short("humidity") ?? BASIS.dayMean}</span>
        </>,
        <span className="dg-row">
          <Ring part={hum == null ? null : hum / 100} color={DATA.humidity} />
          <b className="dg-v tone-humidity">
            {v("humidity", "%")}
            <i>%</i>
          </b>
          {D("humidity")}
        </span>,
      )}
      {tile(
        "pressure",
        <>
          <span>気圧</span>
          <span>1日の幅</span>
        </>,
        <>
          <b className="dg-v tone-pressure">
            {pLo == null || pHi == null ? <span className="dg-none">{NO_VALUE}</span> : rangeText(pLo, pHi, digitsOf("hPa"))}
            {pLo != null && pHi != null && <i>hPa</i>}
          </b>
          {D("pressure")}
          {(pLo == null || pHi == null) && <small className="dg-s">{plainWhy(hoursFieldWhy(store, station, date, "pressure", today))}</small>}
          <Range lo={pLo} hi={pHi} min={980} max={1040} mark={1013} color={DATA.pressure} />
        </>,
      )}
      {airOn &&
        tile(
          "air",
          <>
            <span>空気</span>
            <span>{air.r ? camsWord(air.r.kind) : ""}</span>
          </>,
          <>
            <small className="dg-s dg-s-main">PM2.5 {pm?.pmMean != null ? `${formatNumber(pm.pmMean, 0)} µg/m³${pm.pmHours < 24 ? hoursMeanText(pm.pmHours) : ""}` : <SaidText said={airMissSaid(airMissOf(!!air.failed, !!air.r))} />}
              {D("air")}
            </small>
            {/* 環境基準（日平均 35）と並べるのは、24 時間そろった日平均だけ（airSummary.ts の決まり、全体レビュー S-04） */}
            <Bar value={pm?.pmMean ?? null} max={PM25_STANDARD * 2} color={DATA.humidityLow} marks={pm && pm.pmHours >= 24 ? [PM25_STANDARD] : []} label={pmLabel(pm && pm.pmHours >= 24 ? PM25_STANDARD : null)} />
            <small className="dg-s">
              <SaidText said={visibilityMinSaid(visMin)} />
              {visMin == null && plainWhy(hoursFieldWhy(store, station, date, "visibility", today))}
            </small>
          </>,
        )}
    </div>
  );
}

/** 選んだ項目のグラフ：比べる日を重ねた時間ごとと、日の値の棒4本。左右になぞると比べる日が変わる。 */
function Graph({
  store,
  station,
  date,
  today,
  items,
  item,
  setItem,
  tk,
  setTk,
  who,
  setWho,
  onOpenRadar,
}: {
  store: WeatherStore | null;
  station: string;
  date: string;
  today: string;
  items: Item[];
  item: Item;
  setItem: (it: Item) => void;
  tk: TempKey;
  setTk: (k: TempKey) => void;
  who: Who;
  setWho: (w: Who) => void;
  onOpenRadar?: () => void;
}) {
  const pages = useRef<HTMLDivElement>(null);
  const rowOf = (d: string) => {
    const v = store?.getDay(station, d);
    return v?.state === "ready" ? (v.row ?? null) : null;
  };
  const hoursOf = (d: string) => {
    const h = store?.getHours(station, d);
    return h?.state === "ready" ? h.rows : [];
  };
  const isToday = date === today;
  const nameOf = (w: Who, plain = false) => {
    const d = addDays(date, OFFSET[w]);
    const fc = !plain && (rowOf(d)?.type === "forecast" || d > today);
    return partnerText({ who: w, fromToday: isToday, weekday: weekdayNumber(d), forecast: fc });
  };
  // ページは 項目 × 比べる日 を1列に。なぞった位置 → 項目と比べる日。札・チップを押したら、その位置へ。
  const pageOf = (it: Item, w: Who) => Math.max(0, items.indexOf(it)) * WHO.length + WHO.indexOf(w);
  const at = pageOf(item, who);
  const onScroll = () => {
    const el = pages.current;
    if (!el || !el.clientWidth) return;
    const i = Math.round(el.scrollLeft / el.clientWidth);
    const it = items[Math.floor(i / WHO.length)];
    const w = WHO[i % WHO.length];
    if (it && it !== item) setItem(it);
    if (w && w !== who) setWho(w);
  };
  const go = (w: Who) => {
    setWho(w);
    const el = pages.current;
    if (el) el.scrollTo({ left: pageOf(item, w) * el.clientWidth, behavior: "smooth" });
  };
  // 札で項目を選んだとき（なぞった結果でないとき）は、その項目のいまの比べる日の位置へ。
  useEffect(() => {
    const el = pages.current;
    if (el && Math.round(el.scrollLeft / (el.clientWidth || 1)) !== at) el.scrollLeft = at * el.clientWidth;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item]);
  const airNear = Math.abs(items.indexOf("air") * WHO.length - at) <= WHO.length && items.includes("air");
  const air = useAir(station, date, airNear);
  const airPrev = useAir(station, addDays(date, -1), airNear);
  const airWeek = useAir(station, addDays(date, -7), airNear);
  const airNext = useAir(station, addDays(date, 1), airNear);
  const airOf: Record<Who | "self", AirHour[]> = { self: air.r?.hours ?? [], prev: airPrev.r?.hours ?? [], week: airWeek.r?.hours ?? [], next: airNext.r?.hours ?? [] };
  const color = DATA[TONE[item]];
  const title = GLANCE_TITLE[item];
  const night = useMemo(() => {
    const s = shownSun(date, station);
    return s.rise != null && s.set != null ? { rise: s.rise / 60, set: s.set / 60 } : null;
  }, [date, station]);
  const self = hoursOf(date);
  const stateOf = (d: string) => hoursStateOf(store, station, d);
  const guides = tempGuidesOf(rowOf(date), station, date, today);

  return (
    <div className="dg-graph">
      <div className="dg-graph-head">
        <b style={{ color }}>{title}</b>
        {item === "temp" && (
          <span className="dg-pick" role="group" aria-label="棒で比べる気温">
            {(["max", "min", "temp"] as const).map((k) => (
              <Chip key={k} size="sm" on={tk === k} tone={k === "min" ? DATA.cold : DATA.hot} onClick={() => setTk(k)}>
                {tempNameText(k)}
              </Chip>
            ))}
          </span>
        )}
        {/* 雨雲レーダーもチップで（グラフの中の操作はチップにそろえる、12/1 渡辺さん）。 */}
        {item === "rain" && isToday && onOpenRadar && (
          <Chip size="sm" tone={DATA.rain} onClick={onOpenRadar}>
            雨雲レーダー
          </Chip>
        )}
      </div>
      <div className="dg-pages" ref={pages} onScroll={onScroll}>
        {items.flatMap((it, ii) =>
          WHO.map((w, wi) => {
            const i = ii * WHO.length + wi;
            const other = addDays(date, OFFSET[w]);
            // いまのページと両隣だけ描く（なぞる間に次が見えるように。遠いページは空の枠）。
            const near = Math.abs(i - at) <= 1;
            return (
              <section key={`${it}-${w}`} className="dg-page" aria-label={pageLabel(it === "air" ? AIR_SHORT : it, nameOf(w))} aria-hidden={i !== at}>
                {near && (
                  <>
                    {/* 気温は、0・6・12・18・24時の天気を、この日（大）と比べる日（小）で（12/1 渡辺さん「時間帯の名前は不要、時刻に絞る」）。 */}
                    {it === "temp" && <TickWeather self={self} other={hoursOf(other)} station={station} date={date} otherDate={other} selfState={stateOf(date)} otherState={stateOf(other)} />}
                    <HourChart item={it} selfState={it === "air" ? (air.failed ? "failed" : air.r ? "ready" : "loading") : stateOf(date)} future={date > today} self={self} other={hoursOf(other)} airSelf={airOf.self} airOther={airOf[w]} otherName={nameOf(w)} otherForecast={nameOf(w).endsWith("（予報）")} color={DATA[TONE[it]]} now={nowOf({ latest: store?.getLatest(station), date, today, item: it, points: self.map((r) => ({ hour: r.n, v: num(r[SERIES[it].key]), forecast: r.type === "forecast" })) })} night={it === "sun" ? night : null} guides={it === "temp" ? guides : []} guideKey={tk} />
                  </>
                )}
              </section>
            );
          }),
        )}
      </div>
      {/* 比べる日はグラフの下に（12/1 渡辺さん）。なぞっても、押しても切り替わる。 */}
      <div className="dg-who" role="group" aria-label="比べる日">
        {WHO.map((w) => (
          <Chip key={w} size="sm" on={who === w} onClick={() => go(w)}>
            {nameOf(w)}
          </Chip>
        ))}
      </div>
      <div className="dg-dots" aria-hidden>
        {WHO.map((w) => (
          <i key={w} className={who === w ? "on" : ""} />
        ))}
      </div>
      {/* 日の値の棒は、比べる日を変えても同じ（中身が同じなのに変わったように見えないよう、なぞる面の外に、12/1 渡辺さん）。 */}
      {/* 最高気温は、前後の日の比べ（X1）の差の棒（12/17 渡辺さん「C で」）。最低・平均も同じ形の差の棒（12/18 渡辺さん 案A「差の棒にそろえる」）。ほかの項目は日の値の棒のまま。 */}
      {item === "temp" && tk === "max" ? <NearBars store={store} station={station} date={date} today={today} nameOf={nameOf} /> : item === "temp" ? <DayDiffBars item={item} valueKey={tk} store={store} station={station} date={date} today={today} rowOf={rowOf} airOf={airOf} nameOf={nameOf} /> : <DayBars item={item} valueKey={item === "air" ? "" : SERIES[item].key} store={store} station={station} date={date} today={today} rowOf={rowOf} airOf={airOf} nameOf={nameOf} color={color} />}
    </div>
  );
}

/** 0・6・12・18・24時の天気（その時刻の前後1時間）：この日は大きく、比べる日は小さく。位置はグラフの時刻の目盛りと同じ。 */
const TICKS = [0, 6, 12, 18, 24];
function TickWeather({ self, other, station, date, otherDate, selfState, otherState }: { self: WeatherRow[]; other: WeatherRow[]; station: string; date: string; otherDate: string; selfState: OneState; otherState: OneState }) {
  const around = (h: number) => [h, h + 1].filter((n) => n >= 1 && n <= 24);
  const sunA = shownSunHours(date, station);
  const sunB = shownSunHours(otherDate, station);
  const pos = (h: number) => `${((L + (h / 24) * (W - L - R)) / W) * 100}%`;
  const icon = (rows: WeatherRow[], h: number, sun: { rise: number; set: number }, size: number, state: OneState) => {
    // 時間ごとの記録の状態で分ける（R-01）：読み込み中は何も出さない（骨組み）。取れなかったは「取得失敗」、記録が無い日は出さない（下のグラフの文が言う）。
    if (state === "loading" || state === "none") return <span className="dg-tw-none" />;
    if (state === "failed") return <NoValue why="failed" />;
    const w = hoursWeather(rows, around(h), station, 1);
    const why = w.text ? null : wxMissing(rows, around(h));
    return w.text ? (
      // 推定は下に点・予報は点線（Q177 B、wxMarkClass）
      <span className={`dg-tw-icon${wxMarkClass(w)}`}>
        <WeatherIcon wx={w.wx} size={size} night={isNightAt(h === 0 ? 0.5 : h - 0.5, sun)} />
      </span>
    ) : (
      <NoValue why={why!} detail={wxMissingDetail(rows, around(h), why!)} />
    );
  };
  return (
    <div className="dg-tw" aria-label="0・6・12・18・24時の天気（大きい方がこの日、小さい方が比べる日）">
      {TICKS.map((h) => (
        <span key={h} className="dg-tw-at" style={{ left: pos(h) }}>
          {icon(self, h, sunA, 18, selfState)}
          {icon(other, h, sunB, 12, otherState)}
        </span>
      ))}
    </div>
  );
}

/** 項目ごとの時間ごとの値（気温は線、雨・日照・PM2.5 は棒）。 */
const SERIES: Record<Item, { key: string; kind: "line" | "bar"; unit: string; lo?: number; hi?: number; marks?: number[]; base?: number }> = {
  temp: { key: "temp", kind: "line", unit: "℃" },
  rain: { key: "rain", kind: "bar", unit: "mm", lo: 0 },
  sun: { key: "sun", kind: "bar", unit: "h", lo: 0, hi: 1 },
  wind: { key: "wind", kind: "line", unit: "m/s", lo: 0, marks: [STORM.strong.mean, STORM.storm.mean] },
  humidity: { key: "humidity", kind: "line", unit: "%", lo: 0, hi: 100 },
  pressure: { key: "pressure", kind: "line", unit: "hPa", base: 1013 },
  air: { key: "pm2_5", kind: "bar", unit: "µg/m³", lo: 0, marks: [PM25_STANDARD] },
};

const W = 340;
const H = 140;
const L = 30;
const R = 8;
const T = 14;
const B = 20;

function HourChart({
  item,
  selfState,
  future,
  self,
  other,
  airSelf,
  airOther,
  otherName,
  otherForecast,
  color,
  now,
  night,
  guides,
  guideKey,
}: {
  item: Item;
  /** この日の時間ごとの記録の状態（空気は CAMS の状態）。値が無いときの文を分ける（R-01）。 */
  selfState: OneState;
  future: boolean;
  self: WeatherRow[];
  other: WeatherRow[];
  airSelf: AirHour[];
  airOther: AirHour[];
  otherName: string;
  otherForecast: boolean;
  color: string;
  /** 最新の観測（src/nowPoint.ts）。 */
  now: NowPoint | null;
  night: { rise: number; set: number } | null;
  /** 気温の補助線（最高・最低・平均）。軸は 3 つとも入る幅にし、選び直しても動かさない。描くのは guideKey の 1 本。 */
  guides: TempGuide[];
  guideKey: TempKey;
}) {
  const s = SERIES[item];
  type Pt = { n: number; v: number; fc: boolean };
  const pts = (rows: WeatherRow[]): Pt[] => rows.map((r) => ({ n: r.n, v: num(r[s.key]), fc: r.type === "forecast" })).filter((p): p is Pt => p.v != null);
  // 空気は CAMS の時間（0〜23 時）。棒は n 時の前の1時間に置くので、h 時 → n = h + 1。
  const airPts = (hs: AirHour[]): Pt[] => hs.filter((x) => typeof x.pm2_5 === "number").map((x) => ({ n: x.h + 1, v: x.pm2_5 as number, fc: false }));
  const a = item === "air" ? airPts(airSelf) : withNow(pts(self).map((p) => ({ hour: p.n, v: p.v, forecast: p.fc })), now).flatMap((p) => (p.v == null ? [] : [{ n: p.hour, v: p.v, fc: p.forecast }]));
  const b = item === "air" ? airPts(airOther) : pts(other);
  const all = [...[...a, ...b].map((p) => p.v), ...guides.map((g) => g.v)];
  if (!a.length) {
    return <p className="ds-note dg-none"><SaidText said={chartEmptySaid(chartEmptyOf(selfState, future, item === "air"))} /></p>;
  }
  let lo = s.lo ?? Math.floor(Math.min(...all) - 1);
  let hi = s.hi ?? Math.ceil(Math.max(...all) * (s.kind === "bar" ? 1.25 : 1) + 1);
  if (item === "wind") hi = Math.max(8, Math.ceil(Math.max(...all) * 1.3));
  if (item === "rain") hi = Math.max(2, hi);
  if (item === "pressure") {
    lo = Math.min(lo, 1013) - 1;
    hi = Math.max(hi, 1013) + 1;
  }
  const x = (h: number) => L + (h / 24) * (W - L - R);
  const y = (v: number) => T + ((hi - v) / (hi - lo || 1)) * (H - T - B);
  const step = (W - L - R) / 24;
  const path = (p: Pt[]) => linePath(p, x, y);
  const { obs, fcLine } = glanceLines(a);
  const mid = (lo + hi) / 2;
  const ticks = [lo, Math.round(mid * 10) / 10, hi];
  const marks = (s.marks ?? []).filter((m) => m <= hi);
  const guide = guides.find((g) => g.key === guideKey);
  const xy = (p: Pt[]) => p.map((q) => ({ x: x(q.n), y: y(q.v) }));
  // 補助線の名前は「いま」の字と縦の線も避ける。
  const nowMark = now ? [[{ x: x(now.t) + (now.t > 21 ? -20 : 20), y: T + 4 }, { x: x(now.t), y: T + 4 }], Array.from({ length: 28 }, (_, i) => ({ x: x(now.t), y: T + i * 4 }))] : [];
  return (
    <svg className="dg-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={hoursChartLabel(item === "air" ? "PM2.5" : SERIES[item].key, otherName)}>
      {night && night.rise > 0 && <rect x={x(0)} y={T} width={x(night.rise) - x(0)} height={H - T - B} className="chart-night" />}
      {night && night.set < 24 && <rect x={x(night.set)} y={T} width={x(24) - x(night.set)} height={H - T - B} className="chart-night" />}
      {ticks.map((t) => (
        <g key={t}>
          <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} className="chart-grid" />
          <text x={L - 4} y={y(t) + (t === hi ? 7 : 3)} className="chart-tick" textAnchor="end">
            {Math.round(t)}
          </text>
        </g>
      ))}
      <text x={L - 4} y={T - 4} className="chart-tick" textAnchor="end">
        {s.unit}
      </text>
      {marks.map((m) => (
        <line key={m} x1={L} x2={W - R} y1={y(m)} y2={y(m)} className="dg-mark" />
      ))}
      {s.base != null && s.base >= lo && s.base <= hi && (
        <g>
          <line x1={L} x2={W - R} y1={y(s.base)} y2={y(s.base)} className="dg-axis" />
          <text x={W - R} y={y(s.base) - 3} className="chart-tick" textAnchor="end">
            {s.base}
          </text>
        </g>
      )}
      {guide && <TempGuideLine guide={guide} y={y(guide.v)} left={L} right={W - R} bottom={H - B + 4} lines={[xy(a), xy(b), ...nowMark]} />}
      {s.kind === "line" ? (
        <>
          <path d={path(b)} fill="none" stroke={color} className={otherForecast ? "dg-other fc" : "dg-other"} />
          {obs.length > 1 && <path d={path(obs)} fill="none" stroke={color} className="dg-self" />}
          {fcLine.length > 1 && <path d={path(fcLine)} fill="none" stroke={color} className="dg-self fc" />}
        </>
      ) : (
        <>
          {b.map((p) => (p.v > 0 ? <rect key={`o${p.n}`} x={x(p.n - 1) + step * 0.52} y={y(p.v)} width={step * 0.4} height={y(lo) - y(p.v)} fill={otherForecast ? "url(#dg-hatch)" : "none"} stroke={color} className="dg-other-bar" /> : null))}
          {a.map((p) => (p.v > 0 ? <rect key={`s${p.n}`} x={x(p.n - 1) + step * 0.08} y={y(p.v)} width={step * 0.42} height={y(lo) - y(p.v)} fill={color} opacity={p.fc ? 0.45 : 1} /> : null))}
        </>
      )}
      {now && (
        <g>
          <line x1={x(now.t)} x2={x(now.t)} y1={T} y2={H - B} className="dg-now" />
          <text x={x(now.t) + (now.t > 21 ? -3 : 3)} y={T + 8} className="chart-tick" textAnchor={now.t > 21 ? "end" : "start"}>
            いま
          </text>
        </g>
      )}
      <defs>
        <pattern id="dg-hatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="5" stroke={color} className="dg-hatch" />
        </pattern>
      </defs>
      {[0, 6, 12, 18, 24].map((h) => (
        <text key={h} x={x(h)} y={H - 4} className="chart-tick" textAnchor={h === 0 ? "start" : h === 24 ? "end" : "middle"}>
          {hourTick(h)}
        </text>
      ))}
    </svg>
  );
}

function WindArrow({ deg }: { deg: number }) {
  return (
    <svg className="dg-arrow" viewBox="0 0 30 30" aria-hidden>
      <circle cx="15" cy="15" r="13" className="dg-ring-bg" fill="none" strokeWidth={STROKE.hair} />
      {/* 吹いてくる向きから、吹いていく向きへ（16方位の n 番目、北から時計回り）。 */}
      <g transform={`rotate(${deg + 180} 15 15)`}>
        <path d="M15 4 L19 13 L15 11 L11 13 Z" fill={DATA.wind} />
        <line x1="15" y1="11" x2="15" y2="25" stroke={DATA.wind} strokeWidth={STROKE.focus} />
      </g>
    </svg>
  );
}

/** 気温の札の帯：この1か月の幅（min〜max）の中に、この日の最低〜最高と、平均の線。 */
function TempRange({ lo, hi, mean, min, max }: { lo: number | null; hi: number | null; mean: number | null; min: number; max: number }) {
  const Wd = 300;
  const x = (q: number) => Math.max(0, Math.min(Wd, ((q - min) / (max - min || 1)) * Wd));
  return (
    <svg className="dg-bar" viewBox={`0 0 ${Wd} 14`} role="img" aria-label={monthRangeLabel(min, max)}>
      <defs>
        <linearGradient id="dg-temp-grad">
          <stop offset="0" stopColor={DATA.cold} />
          <stop offset="1" stopColor={DATA.hot} />
        </linearGradient>
      </defs>
      <rect x={0} y={5} width={Wd} height={4} rx={2} className="dg-track" />
      {lo != null && hi != null && <rect x={x(lo)} y={4} width={Math.max(4, x(hi) - x(lo))} height={6} rx={3} fill="url(#dg-temp-grad)" />}
      {mean != null && <line x1={x(mean)} x2={x(mean)} y1={1} y2={13} className="dg-mean" />}
    </svg>
  );
}

/** 輪：part（0〜1）だけ塗る。値が無ければ輪だけ。 */
function Ring({ part, color }: { part: number | null; color: string }) {
  const r = 16;
  const c = 2 * Math.PI * r;
  return (
    <svg className="dg-ring" viewBox="0 0 42 42" aria-hidden>
      <circle cx="21" cy="21" r={r} fill="none" strokeWidth="6" className="dg-ring-bg" />
      {part != null && part > 0 && <circle cx="21" cy="21" r={r} fill="none" stroke={color} strokeWidth="6" strokeDasharray={`${c * part} ${c}`} strokeLinecap="round" transform="rotate(-90 21 21)" />}
    </svg>
  );
}

/** 棒：0 から value まで。marks は基準の目盛り（注意の黄）。 */
function Bar({ value, max, color, marks, label }: { value: number | null; max: number; color: string; marks: number[]; label: string }) {
  const Wd = 140;
  const x = (q: number) => Math.min(Wd, (q / max) * Wd);
  return (
    <svg className="dg-bar" viewBox={`0 0 ${Wd} 14`} role="img" aria-label={label}>
      <rect x={0} y={4} width={Wd} height={6} rx={3} className="dg-track" />
      {value != null && value > 0 && <rect x={0} y={4} width={Math.max(4, x(value))} height={6} rx={3} fill={color} />}
      {marks.map((m) => (
        <line key={m} x1={x(m)} x2={x(m)} y1={0} y2={14} className="dg-mark" />
      ))}
    </svg>
  );
}

/** 幅：lo〜hi を min〜max の中に。mark は基準の線。 */
function Range({ lo, hi, min, max, mark, color }: { lo: number | null; hi: number | null; min: number; max: number; mark: number; color: string }) {
  const Wd = 140;
  const x = (q: number) => Math.max(0, Math.min(Wd, ((q - min) / (max - min)) * Wd));
  return (
    <svg className="dg-bar" viewBox={`0 0 ${Wd} 14`} role="img" aria-label={pressureRangeLabel(min, max, mark)}>
      <rect x={0} y={4} width={Wd} height={6} rx={3} className="dg-track" />
      {lo != null && hi != null && <rect x={x(lo)} y={4} width={Math.max(5, x(hi) - x(lo))} height={6} rx={3} fill={color} />}
      <line x1={x(mark)} x2={x(mark)} y1={0} y2={14} className="dg-axis" />
    </svg>
  );
}
