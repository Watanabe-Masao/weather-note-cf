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
import { claimMissingText, dayClaimOf } from "../data/dayClaimOf";
import { hoursFieldWord, hoursStateOf, missingText, type OneState } from "../data/dayStates";
import { NoValue } from "./NoValue";
import { wxMissing, wxMissingDetail } from "./wxMissing";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { addDays, jstToday } from "../../shared/dates";
import { weekdayOf } from "../../shared/holidays";
import { trendOf } from "../../shared/insights/month";
import { P } from "../../shared/insights/params";
import { diff } from "../../shared/insights/words";
import { STORM, stormOfRow } from "../../shared/storm";
import type { AirHour } from "../../shared/airQuality";
import type { WeatherRow } from "../../shared/types";
import { SECTORS, windSummary } from "../../shared/windDirection";
import { airDay, PM25_STANDARD } from "../airSummary";
import { hourlyExtreme } from "../chartMetrics";
import { airInRange, useAir } from "../data/air";
import { dayInputOf } from "../data/insightInput";
import { Priority } from "../data/plan";
import type { WeatherStore } from "../data/store";
import { isNightAt, shownDayLength, shownSun, shownSunHours } from "../data/sun";
import { dateLabel, digitsOf, formatValue, num } from "../design/format";
import { DATA, STROKE } from "../design/tokens";
import { dayText } from "../sourceTag";
import type { MetricId } from "../metrics";
import { Badge, Button, Chip, confidenceOfRow, Glyph, type Kind } from "./kit";
import { useRadarText } from "./rainNow/RainNowCard";
import { TyphoonTag } from "./TyphoonTag";
import { DayWeatherIcon, WeatherIcon, wxMarkClass } from "./WeatherIcon";
import { dayWeatherOf, hoursWeather } from "../../shared/dayWeather";
import { breakBeforeTurns, dayWeatherWords } from "../../shared/weatherWords";
import { formatNumber, roundJma } from "../../shared/numbers";
import { dayValueClaim } from "../../shared/claims/day";
import { claimValueText, dayRainWord, soFarLabel, tap } from "../claimWords";

/** 差の書き方：+3.0 ／ −1.2 ／ ±0.0（丸めた値どうしの差）。 */
const signedText = (d: number, digits = 1) => `${d > 0 ? "+" : d < 0 ? "−" : "±"}${formatNumber(Math.abs(d), digits)}`;

type Item = "temp" | "rain" | "sun" | "wind" | "humidity" | "pressure" | "air";
type TempKey = "max" | "min" | "temp";
type Who = "prev" | "week" | "next";
const WHO: Who[] = ["prev", "week", "next"];
const OFFSET: Record<Who, number> = { prev: -1, week: -7, next: 1 };
const COLOR: Record<Item, string> = { temp: DATA.temp, rain: DATA.rain, sun: DATA.sun, wind: DATA.wind, humidity: DATA.humidity, pressure: DATA.pressure, air: DATA.humidityLow };
const TEMP_NAME: Record<TempKey, string> = { max: "最高", min: "最低", temp: "平均" };
/** 項目の画面（帯）。空気は空気の画面。 */
const METRIC: Partial<Record<Item, MetricId>> = { temp: "temp", rain: "rain", sun: "light", wind: "wind", humidity: "humidity", pressure: "pressure" };

export function DayGlance({
  store,
  station,
  date,
  kind,
  lead,
  leadNote,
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
  /** 先頭の文の条件（下の小さい行に、R-08）。 */
  leadNote?: string;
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
    const why = claimMissingText(dayClaimOf(store, station, date, today, "max"), today);
    return why ? <p className="dg-empty dd-hint">{why}</p> : <div className="dg-empty skeleton" />;
  }
  const pick = (it: Item) => {
    if (it !== item) return setItem(it);
    if (it === "air") onPickAirq?.();
    else if (METRIC[it]) onPickItem?.(METRIC[it]!);
  };

  return (
    <div className="ds-lead dg">
      <Lead row={row} station={station} date={date} kind={kind} lead={lead ?? null} note={leadNote} onOpen={onOpenText} />
      {extra}
      <Tiles store={store} row={row} station={station} date={date} today={today} item={item} onPick={pick} />
      <Graph store={store} station={station} date={date} today={today} items={items} item={item} setItem={setItem} tk={tk} setTk={setTk} who={who} setWho={setWho} onOpenRadar={onOpenRadar} />
    </div>
  );
}

/** 天気の面：天気の絵・出どころ・強風／暴風と、要約の1文。押すと文字のまとめ。 */
function Lead({ row, station, date, kind, lead, note, onOpen }: { row: WeatherRow; station: string; date: string; kind: string; lead: string | null; note?: string; onOpen?: () => void }) {
  const storm = stormOfRow(row);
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
            {STORM[storm].label}
            {row.type === "forecast" ? "の見込み" : ""}（最大瞬間 {dayText(row, "gust", formatValue(row.gust, "m/s"))} m/s）
          </b>
        )}
        {lead && <span>{lead}</span>}
        {lead && note && <small className="dg-lead-note">{note}</small>}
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

/** 丸めた最小と最大が同じなら 1 つだけ（R-07：「1015〜1015」と言わない）。 */
const rangeText = (lo: number, hi: number, digits: number) => (formatNumber(lo, digits) === formatNumber(hi, digits) ? formatNumber(lo, digits) : `${formatNumber(lo, digits)}〜${formatNumber(hi, digits)}`);

/** 絵の札7つ。押すと下のグラフがその項目に。 */
function Tiles({ store, row, station, date, today, item, onPick }: { store: WeatherStore | null; row: WeatherRow; station: string; date: string; today: string; item: Item; onPick: (it: Item) => void }) {
  const v = (k: string, unit: string) => dayText(row, k, formatValue(row[k], unit));
  const hv = store?.getHours(station, date);
  const hours = hv?.state === "ready" && hv.rows.length ? hv.rows : null;
  // 段2（移すだけ）：最高・最低・雨の数と雨の札の言葉は、日の主張から（shared/claims/day.ts・src/claimWords.ts。1 日の画面と同じ）。
  const rainC = tap(`glance.${date}.rain`, store, dayValueClaim(row, station, "rain"));
  const sun = num(row.sun);
  const dayLen = shownDayLength(shownSun(date, station)) / 60;
  const wind = hours ? windSummary(hours) : null;
  const windMax = num(row.windMax);
  const hum = num(row.humidity);
  const pLo = hourlyExtreme(hours, "pressure", "min");
  const pHi = hourlyExtreme(hours, "pressure", "max");
  const visMin = hourlyExtreme(hours, "visibility", "min");
  const air = useAir(station, date, true);
  const pm = air.r?.hours.length ? airDay(air.r.hours) : null;
  const airOn = airInRange(date, today) && !air.unsupported;
  const radar = useRadarText(station);
  // 気温：この1か月（前の30日は観測した日だけ、SA-C-02）とこの日の幅の中の、この日。資料不足の値は幅にも棒にも置かない（DS-10、SA-C-04）。
  const x = dayInputOf(store, station, date, today, null);
  const month = [...x.before.filter((r) => r.type !== "forecast"), row];
  const ok = (r: WeatherRow, k: "max" | "min") => (r.quality?.[k] === "insufficient" ? null : num(r[k]));
  const lows = month.map((r) => ok(r, "min")).filter((q): q is number => q != null);
  const highs = month.map((r) => ok(r, "max")).filter((q): q is number => q != null);
  // 範囲の端は切り捨て・切り上げをせず、表示の桁（0.1℃）で言う（全体レビュー D-07、engineering-principles の例）。
  const mLo = lows.length ? Math.min(...lows) : null;
  const mHi = highs.length ? Math.max(...highs) : null;

  const tile = (it: Item, head: ReactNode, body: ReactNode, wide = false) => (
    <div key={it} className={`dg-tile${wide ? " wide" : ""}${item === it ? " on" : ""}`} style={{ ["--tile-tone" as string]: COLOR[it] }}>
      <Button kind="quiet" className="dg-tile-btn" onClick={() => onPick(it)} aria-pressed={item === it}>
        <span className="dg-tile-head">{head}</span>
        {body}
      </Button>
    </div>
  );

  return (
    <div className="dg-tiles">
      {tile(
        "temp",
        <>
          <span>気温</span>
          <span>{mLo != null && mHi != null ? `この1か月 ${formatNumber(mLo, 1)}〜${formatNumber(mHi, 1)}℃ の中` : ""}</span>
        </>,
        <>
          <span className="dg-temps">
            {(["max", "min", "temp"] as const).map((k) => (
              <span key={k} className="dg-t">
                <small>{k === "temp" ? TEMP_NAME[k] : soFarLabel(dayValueClaim(row, station, k), TEMP_NAME[k]).replace("今日", "")}</small>
                <b className={k === "min" ? "tone-cold" : "tone-hot"}>
                  {k === "temp" ? v(k, "℃") : claimValueText(tap(`glance.${date}.${k}`, store, dayValueClaim(row, station, k)), 1)}
                  <i>℃</i>
                </b>
              </span>
            ))}
          </span>
          {mLo != null && mHi != null && <TempRange lo={ok(row, "min")} hi={ok(row, "max")} mean={num(row.temp)} min={mLo} max={mHi} />}
        </>,
        true,
      )}
      {tile(
        "rain",
        <>
          <span>降水</span>
          {/* 「雨なし」は実績で気象庁の表が「--」（品質 none）のときだけ（DS-10、#1011）。決まりは主張の言葉 dayRainWord に移した。 */}
          {!(date === today && radar) && <span className="tone-rain">{dayRainWord(rainC)}</span>}
        </>,
        <>
          {/* レーダーの一言は、名前の横ではなく下の行に（改善レビュー R-06、12/10 渡辺さん A）：横だと 2 行に折れて窮屈。 */}
          {date === today && radar && <span className="dg-radar tone-rain">レーダー：{/雨$/.test(radar) && radar !== "いま雨" ? `${radar}の見込み` : radar}</span>}
          <b className="dg-v tone-rain">
            {claimValueText(rainC, 1)}
            <i>mm</i>
          </b>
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
          <span>{sun != null && dayLen > 0 ? `昼の ${Math.round(Math.min(1, sun / dayLen) * 100)}%` : ""}</span>
        </>,
        <span className="dg-row">
          <Ring part={sun != null && dayLen > 0 ? Math.min(1, sun / dayLen) : null} color={DATA.sun} />
          <b className="dg-v tone-sun">
            {v("sun", "h")}
            <i>h</i>
          </b>
        </span>,
      )}
      {tile(
        "wind",
        <>
          <span>風</span>
          <span>{wind?.mode != null ? `主に${SECTORS[wind.mode]}` : ""}</span>
        </>,
        <>
          <span className="dg-row">
            {wind?.mode != null && <WindArrow sector={wind.mode} />}
            <b className="dg-v tone-wind">
              {v("wind", "m/s")}
              <i>m/s</i>
            </b>
          </span>
          <Bar value={windMax} max={25} color={DATA.wind} marks={[STORM.strong.mean, STORM.storm.mean]} label={`最大風速 ${windMax == null ? "—" : formatNumber(windMax, 1)}。強風 ${STORM.strong.mean}・暴風 ${STORM.storm.mean}`} />
        </>,
      )}
      {tile(
        "humidity",
        <>
          <span>湿度</span>
          <span>1日の平均</span>
        </>,
        <span className="dg-row">
          <Ring part={hum == null ? null : hum / 100} color={DATA.humidity} />
          <b className="dg-v tone-humidity">
            {v("humidity", "%")}
            <i>%</i>
          </b>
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
            {pLo == null || pHi == null ? <small className="dg-s">{hoursFieldWord(store, station, date, "pressure", today)}</small> : rangeText(pLo, pHi, digitsOf("hPa"))}
            {pLo != null && pHi != null && <i>hPa</i>}
          </b>
          <Range lo={pLo} hi={pHi} min={980} max={1040} mark={1013} color={DATA.pressure} />
        </>,
      )}
      {airOn &&
        tile(
          "air",
          <>
            <span>空気</span>
            <span>{air.r ? (air.r.kind === "forecast" ? "CAMS の予測" : "CAMS のモデル") : ""}</span>
          </>,
          <>
            <small className="dg-s dg-s-main">PM2.5 {pm?.pmMean != null ? `${formatNumber(pm.pmMean, 0)} µg/m³${pm.pmHours < 24 ? `（${pm.pmHours}時間の平均）` : ""}` : air.failed ? "取れませんでした" : air.r ? "値なし" : "読み込み中"}</small>
            {/* 環境基準（日平均 35）と並べるのは、24 時間そろった日平均だけ（airSummary.ts の決まり、全体レビュー S-04） */}
            <Bar value={pm?.pmMean ?? null} max={PM25_STANDARD * 2} color={DATA.humidityLow} marks={pm && pm.pmHours >= 24 ? [PM25_STANDARD] : []} label={pm && pm.pmHours >= 24 ? `環境基準 ${PM25_STANDARD}` : "PM2.5"} />
            <small className="dg-s">見通しの最小 {visMin == null ? hoursFieldWord(store, station, date, "visibility", today) : `${formatNumber(visMin, 1)} km`}</small>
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
  const nameOf = (w: Who) => {
    const d = addDays(date, OFFSET[w]);
    const fc = rowOf(d)?.type === "forecast" || d > today;
    const base = w === "prev" ? (isToday ? "昨日" : "前日") : w === "next" ? (isToday ? "明日" : "翌日") : `${isToday ? "先週" : "前週"}の${weekdayOf(d)}曜`;
    return `${base}${fc ? "（予報）" : ""}`;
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
  const color = COLOR[item];
  const title = { temp: "気温", rain: "降水", sun: "日照", wind: "風", humidity: "湿度", pressure: "気圧", air: "空気（PM2.5）" }[item];
  const night = useMemo(() => {
    const s = shownSun(date, station);
    return s.rise != null && s.set != null ? { rise: s.rise / 60, set: s.set / 60 } : null;
  }, [date, station]);
  const self = hoursOf(date);
  const stateOf = (d: string) => hoursStateOf(store, station, d);

  return (
    <div className="dg-graph">
      <div className="dg-graph-head">
        <b style={{ color }}>{title}</b>
        {item === "temp" && (
          <span className="dg-pick" role="group" aria-label="棒で比べる気温">
            {(["max", "min", "temp"] as const).map((k) => (
              <Chip key={k} size="sm" on={tk === k} tone={k === "min" ? DATA.cold : DATA.hot} onClick={() => setTk(k)}>
                {TEMP_NAME[k]}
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
              <section key={`${it}-${w}`} className="dg-page" aria-label={`${it === "air" ? "空気" : it}：${nameOf(w)}と比べる`} aria-hidden={i !== at}>
                {near && (
                  <>
                    {/* 気温は、0・6・12・18・24時の天気を、この日（大）と比べる日（小）で（12/1 渡辺さん「時間帯の名前は不要、時刻に絞る」）。 */}
                    {it === "temp" && <TickWeather self={self} other={hoursOf(other)} station={station} date={date} otherDate={other} selfState={stateOf(date)} otherState={stateOf(other)} />}
                    <HourChart item={it} selfState={it === "air" ? (air.failed ? "failed" : air.r ? "ready" : "loading") : stateOf(date)} future={date > today} self={self} other={hoursOf(other)} airSelf={airOf.self} airOther={airOf[w]} otherName={nameOf(w)} otherForecast={nameOf(w).endsWith("（予報）")} color={COLOR[it]} now={isToday} night={it === "sun" ? night : null} />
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
      <DayBars item={item} tk={tk} store={store} station={station} date={date} today={today} rowOf={rowOf} airOf={airOf} nameOf={nameOf} color={color} />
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
        <WeatherIcon text={w.text} size={size} night={isNightAt(h === 0 ? 0.5 : h - 0.5, sun)} />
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
  now: boolean;
  night: { rise: number; set: number } | null;
}) {
  const s = SERIES[item];
  type Pt = { n: number; v: number; fc: boolean };
  const pts = (rows: WeatherRow[]): Pt[] => rows.map((r) => ({ n: r.n, v: num(r[s.key]), fc: r.type === "forecast" })).filter((p): p is Pt => p.v != null);
  // 空気は CAMS の時間（0〜23 時）。棒は n 時の前の1時間に置くので、h 時 → n = h + 1。
  const airPts = (hs: AirHour[]): Pt[] => hs.filter((x) => typeof x.pm2_5 === "number").map((x) => ({ n: x.h + 1, v: x.pm2_5 as number, fc: false }));
  const a = item === "air" ? airPts(airSelf) : pts(self);
  const b = item === "air" ? airPts(airOther) : pts(other);
  const all = [...a, ...b].map((p) => p.v);
  if (!a.length) {
    const why = selfState === "ready" ? null : missingText(selfState, "hours", future);
    return <p className="ds-note dg-none">{selfState === "loading" ? "時間ごとの値を読み込んでいます…" : why ? `この日の${why}。` : `この日の${item === "air" ? "空気の" : ""}時間ごとの値はありません。`}</p>;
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
  const path = (p: Pt[]) => p.map((q, i) => `${i ? "L" : "M"}${x(q.n)},${y(q.v)}`).join("");
  const obs = a.filter((p) => !p.fc);
  const fc = a.filter((p) => p.fc);
  // 観測と予報のつなぎ目は、観測の最後の点から予報を引く（線が切れないように）。
  const fcLine = obs.length && fc.length ? [obs[obs.length - 1], ...fc] : fc;
  const lastObs = obs.length ? obs[obs.length - 1].n : null;
  const mid = (lo + hi) / 2;
  const ticks = [lo, Math.round(mid * 10) / 10, hi];
  const marks = (s.marks ?? []).filter((m) => m <= hi);
  return (
    <svg className="dg-chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`この日の時間ごとの${item === "air" ? "PM2.5" : SERIES[item].key}と、${otherName}`}>
      {night && night.rise > 0 && <rect x={x(0)} y={T} width={x(night.rise) - x(0)} height={H - T - B} className="chart-night" />}
      {night && night.set < 24 && <rect x={x(night.set)} y={T} width={x(24) - x(night.set)} height={H - T - B} className="chart-night" />}
      {ticks.map((t) => (
        <g key={t}>
          <line x1={L} x2={W - R} y1={y(t)} y2={y(t)} className="chart-grid" />
          <text x={L - 4} y={y(t) + 3} className="chart-tick" textAnchor="end">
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
      {now && lastObs != null && (
        <g>
          <line x1={x(lastObs)} x2={x(lastObs)} y1={T} y2={H - B} className="dg-now" />
          <text x={x(lastObs) + 3} y={T + 8} className="chart-tick">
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
          {h}時
        </text>
      ))}
    </svg>
  );
}

/** 日の値の棒4本（先週・昨日・この日・明日）。この日は塗り、予報は斜線。差は この日 − その日。 */
function DayBars({
  item,
  tk,
  store,
  station,
  date,
  today,
  rowOf,
  airOf,
  nameOf,
  color,
}: {
  item: Item;
  tk: TempKey;
  store: WeatherStore | null;
  station: string;
  date: string;
  today: string;
  rowOf: (d: string) => WeatherRow | null;
  airOf: Record<Who | "self", AirHour[]>;
  nameOf: (w: Who) => string;
  color: string;
}) {
  const key = item === "temp" ? tk : item === "air" ? "" : SERIES[item].key;
  const digits = item === "humidity" || item === "pressure" || item === "air" ? 0 : 1;
  const valueOf = (w: Who | "self"): number | null => {
    if (item === "air") {
      const h = airOf[w];
      const d = h.length ? airDay(h) : null;
      return d?.pmMean != null ? roundJma(d.pmMean, 0) : null;
    }
    const r = rowOf(w === "self" ? date : addDays(date, OFFSET[w]));
    const v = num(r?.[key]);
    return v == null ? null : roundJma(v, digits);
  };
  // 予報か実績かは行の種類で（全体レビュー C-06）。最高・最低の棒は項目の出どころで：今日の観測に替えた値は観測（12/15 再審査 K2-08）。
  const seen = (w: Who) => (key === "max" || key === "min") && !!(rowOf(addDays(date, OFFSET[w]))?.observed as Record<string, unknown> | undefined)?.[key];
  const side = (w: "week" | "prev") => ({ w, name: seen(w) ? nameOf(w).replace("（予報）", "") : nameOf(w), v: valueOf(w), fc: !seen(w) && (rowOf(addDays(date, OFFSET[w]))?.type === "forecast" || addDays(date, OFFSET[w]) > today) });
  const bars: { w: Who | "self"; name: string; v: number | null; fc: boolean }[] = [side("week"), side("prev"),
    { w: "self", name: date === today ? "今日" : "この日", v: valueOf("self"), fc: rowOf(date)?.type === "forecast" },
    { w: "next", name: nameOf("next"), v: valueOf("next"), fc: rowOf(addDays(date, 1))?.type === "forecast" || addDays(date, 1) > today },
  ];
  const own = bars[2].v;
  // 気温：1か月の流れ（はっきりした流れのときだけ、要約の文と同じ計算）。
  let trend: number | null = null;
  if (item === "temp" && own != null) {
    const x = dayInputOf(store, station, date, today, null);
    const before = x.before.filter((r) => num(r[tk]) != null);
    const t = before.length >= P.month.minDays ? trendOf(before, own, tk) : null;
    if (t?.clear) trend = +(own - t.off).toFixed(1);
  }
  const vals = [...bars.map((b) => b.v), trend].filter((q): q is number => q != null);
  if (!vals.length) return null;
  // 量（雨・日照・風・湿度・PM2.5）は 0 から。高さ（気温・気圧）は値の幅に合わせる。
  const fit = item === "temp" || item === "pressure";
  let lo = 0;
  let hi = Math.max(...vals, 0.1) * 1.25;
  if (fit) {
    const m = Math.min(...vals);
    const M = Math.max(...vals);
    lo = Math.floor(m - (M - m) * 0.5 - 1);
    hi = Math.ceil(M + (M - m) * 0.2 + 1);
  }
  const BW = 340;
  const base = 78;
  const top = 28;
  const y = (q: number) => base - ((q - lo) / (hi - lo || 1)) * (base - top);
  return (
    <figure className="dg-bars">
      <figcaption className="ds-note">
        日の値（色の数は この日 − その日）{trend != null ? "・点線は1か月の流れ" : ""}
        {fit ? "・目盛りは0からではない" : ""}
      </figcaption>
      <svg viewBox={`0 0 ${BW} 98`} className="dg-chart" role="img" aria-label={bars.map((b) => `${b.name} ${b.v == null ? "値なし" : b.v}`).join("、")}>
        <defs>
          <pattern id={`dg-bh-${item}`} width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <line x1="0" y1="0" x2="0" y2="5" stroke={color} className="dg-hatch" />
          </pattern>
        </defs>
        <line x1={24} x2={BW - 24} y1={base} y2={base} className="dg-axis" />
        {bars.map((b, i) => {
          const cx = 50 + i * 80;
          if (b.v == null)
            return (
              <text key={b.w} x={cx} y={base - 6} className="chart-tick" textAnchor="middle">
                —
              </text>
            );
          const me = b.w === "self";
          const d = me || own == null ? null : diff(own, b.v);
          return (
            <g key={b.w}>
              <rect x={cx - 20} y={y(b.v)} width={40} height={Math.max(1, base - y(b.v))} rx={3} fill={me ? color : b.fc ? `url(#dg-bh-${item})` : "none"} stroke={color} className={b.fc && !me ? "dg-bar fc" : "dg-bar"} />
              <text x={cx} y={y(b.v) - 4} className={me ? "dg-bar-v me" : "dg-bar-v"} textAnchor="middle" style={me ? { fill: color } : undefined}>
                {formatNumber(b.v, digits)}
              </text>
              {d != null && (
                <text x={cx} y={y(b.v) - 16} className="chart-tick" textAnchor="middle" style={{ fill: d > 0 ? DATA.hot : d < 0 ? DATA.cold : undefined }}>
                  {signedText(d, digits)}
                </text>
              )}
              <text x={cx} y={94} className="chart-tick" textAnchor="middle">
                {b.name}
              </text>
            </g>
          );
        })}
        {trend != null && (
          <g>
            <line x1={24} x2={BW - 30} y1={y(trend)} y2={y(trend)} className="dg-trend" />
            <text x={BW - 4} y={y(trend) + 3} className="chart-tick" textAnchor="end">
              流れ
            </text>
          </g>
        )}
      </svg>
    </figure>
  );
}

function WindArrow({ sector }: { sector: number }) {
  return (
    <svg className="dg-arrow" viewBox="0 0 30 30" aria-hidden>
      <circle cx="15" cy="15" r="13" className="dg-ring-bg" fill="none" strokeWidth={STROKE.hair} />
      {/* 吹いてくる向きから、吹いていく向きへ（16方位の n 番目、北から時計回り）。 */}
      <g transform={`rotate(${sector * 22.5 + 180} 15 15)`}>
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
    <svg className="dg-bar" viewBox={`0 0 ${Wd} 14`} role="img" aria-label={`この1か月 ${min}〜${max}℃ の中の、この日の最低〜最高`}>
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
    <svg className="dg-bar" viewBox={`0 0 ${Wd} 14`} role="img" aria-label={`${min}〜${max} hPa の中の位置。線は ${mark}（標準）`}>
      <rect x={0} y={4} width={Wd} height={6} rx={3} className="dg-track" />
      {lo != null && hi != null && <rect x={x(lo)} y={4} width={Math.max(5, x(hi) - x(lo))} height={6} rx={3} fill={color} />}
      <line x1={x(mark)} x2={x(mark)} y1={0} y2={14} className="dg-axis" />
    </svg>
  );
}
