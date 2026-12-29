// 前後の日と比べて（12/18 渡辺さん「今日の画面においてください」）：言葉の層（shared/words）の言葉を「今日」のページに出す。
// 12/19 渡辺さん「伝えたいことが主役。その一言をいちばん伝えやすくする形を必然として」：札ごとに伝えたいことを 1 つ決め、一言（台帳の文のまま）と
// それを見せる図（nearCards.tsx）にする。雨＝しばらく降っていない（数珠）、最高＝暖かさの流れ（3 点の線）、最低＝今冬いちばんの冷え込みに近い（今冬の線）。
// 札に出す線は重さの層が持つ（shared/weight。雨 3 日から・最低 あと 2℃ 以内）。言葉は台帳の条件を通ったものだけで、ここで言い換えない・数え直さない。
// 置き場所は概要の札の下（あとから出ても上の札が動かない）。
import { useEffect, useState } from "react";
import { addDays, daysBetween } from "../../../shared/dates";
import { RAIN_DRY_BY_ID, RAIN_DRY_LAST, RAIN_DRY_STREAK, rainDaysSaid, type StreakInput } from "../../../shared/words/rainDry";
import { MIN_LOW, MIN_LOW_BY_ID, minLowFigureSaid } from "../../../shared/words/minLow";
import { sayOneOf, type WordResult } from "../../../shared/words/rule";
import { minLowWeightOf } from "../../../shared/weight/minLow";
import { monthRainWeightOf } from "../../../shared/weight/monthRain";
import { rainDryWeightOf } from "../../../shared/weight/rainDry";
import { aggDayOf } from "../../bandRow";
import { Priority } from "../../data/plan";
import type { WeatherStore } from "../../data/store";
import { useX1Hours } from "../../data/x1/input";
import { DATA } from "../../design/tokens";
import { FactCard } from "../figures/FactCard";
import { Button, Glyph } from "../kit";
import { useNearTime } from "../nearBars/nearPick";
import { maxCardOf } from "./maxLines";
import { minLowDates, minLowInputOf, minLowNeed, winterLineOf } from "./minLowInput";
import { type Bead, RainBeads, Say, WarmthFlow, WinterLow } from "./nearCards";
import { SaidText } from "../SaidText";
import { EdgeTile, FirstTile, isEdge, isFirst, isSince, isSpread, NightFallTile, RainShapeTile, SinceTile, SpreadTile } from "./pastCard";
import { RunTile } from "./RunCard";
import { SunSplit, SunTurn } from "./sunCards";
import { MonthRainTile } from "./monthRainCard";
import { SeasonTile, seasonCardOf, seasonPastDates, seasonPastOf } from "./seasonCard";
import { LastYearTile, lastYearCardOf, lastYearNeed } from "./lastYearCard";
import { useNormals } from "../../data/normals";
import { useTodayCards } from "../../data/useTodayCards";
import { monthRainDates, monthRainInputOf } from "./monthRainInput";
import { MONTH_RAIN_BY_ID, MONTH_RAIN_MAIN, monthRainCardSaid } from "../../../shared/words/monthRainDays";
import { type RainDay, rainDryOf } from "../../../shared/claims/rainDry";
import { type SolsticeStage, solsticeClaimOf } from "../../../shared/claims/solstice";
import { SOLSTICE_MAIN, SOLSTICE_WORDS_BY_ID, sunSaid } from "../../../shared/words/solstice";
import { ReadingSheet } from "../lazyScreens";
import { TOJI_ENTRY_STAGES, TOJI_MINUTES, TOJI_TITLE } from "../../reading/catalog";
import tojiThumb from "../../reading/art/toji-thumb.webp";
import "./todayAnswer.css";
import "../../reading/readEntry.css";

/** 雨の続きを数える日の数（昨日までの 30 日。頭まで続けば「少なくとも 30 日」）。 */
export const RAIN_DAYS = 30;
const OWNER = "today-words";
const MIN_LOW_IDS = MIN_LOW.map((r) => r.id);

/** 雨の続きの言葉の入力（入口 aggregateOf の答えと呼んだ引数）。読み込み中・作れないときは null。 */
export function rainInputOf(store: WeatherStore, station: string, today: string): StreakInput | "loading" | null {
  const dates = Array.from({ length: RAIN_DAYS }, (_, i) => addDays(today, i - RAIN_DAYS));
  if (dates.some((d) => store.getDay(station, d).state === "empty")) return "loading";
  return rainDryOf(station, today, dates.map((d) => aggDayOf(store, station, d, store.getDay(station, d).row ?? null)));
}

const said = (r: WordResult) => (r.kind === "accepted" ? r.text : null);

export function NearWords({ store, station, today }: { store: WeatherStore | null; station: string; today: string }) {
  const { nowT, now } = useNearTime(station, today, today);
  useX1Hours(store, "today", station, today, today, nowT);
  const normals = useNormals(station);
  const cards = useTodayCards(station, today);
  const need = [...new Set([...Array.from({ length: RAIN_DAYS }, (_, i) => addDays(today, i - RAIN_DAYS)), ...minLowNeed(today), ...monthRainDates(today).a, ...monthRainDates(today).b, ...seasonPastDates(today), ...lastYearNeed(today)])].sort().join(",");
  useEffect(() => {
    if (!store) return;
    store.prefetch(station, need.split(","), OWNER, Priority.Prefetch);
    return () => store.prefetch(station, [], OWNER);
  }, [store, station, need]);
  if (!store) return null;
  const ctx = { baseDate: today };
  const rain = rainInputOf(store, station, today);
  const rainIn = rain && rain !== "loading" ? rain : null;
  const streakR = rainIn ? sayOneOf(RAIN_DRY_STREAK, RAIN_DRY_BY_ID, rainIn, ctx) : null;
  // 雨は続きが重さの線（rainDry.card）以上の日だけ札に（12/19 渡辺さん）。最後の雨の日の言葉は根拠の行に（同じ主張から）。
  const rainShown = rainIn && streakR?.kind === "accepted" && rainDryWeightOf(rainIn).card ? { input: rainIn, say: said(streakR)!, last: said(sayOneOf(RAIN_DRY_LAST, RAIN_DRY_BY_ID, rainIn, ctx)) } : null;
  // 最高気温：続きが言える日は Worker の札（12/24 渡辺さん「見本の形でつなぐ」）。無い日・取れなかったときは前からの札。同じ話の 2 枚は並べない。
  const run = cards?.find((c) => c.card === "maxFlow");
  const max = cards && !run ? maxCardOf(store, station, today, now) : null;
  // 季節の始まり（12/28 渡辺さん「3つとも作る」）：昨日が当たる日だけ、いちばん上に出す（Worker の札選びで、寒い側・暖かい側のどちらか 1 枚）。
  const first = cards?.find(isFirst);
  // 1978 年からの順位（同じく 12/28）：昨日が 3 番目までの日だけ。
  const since = cards?.find(isSince);
  // 昨日の雨の降り方（12/29 渡辺さん「この形と条件で作る」）：10mm 以上で、強まった時間を言える日だけ。
  const shape = cards?.find((c) => c.card === "rainShape");
  // いつもと違う時間に出た日（12/29 渡辺さん「2℃以上違う日だけ出す」）：昨日の最高が日中の外、最低が朝の外で出た日だけ。
  const edge = cards?.find(isEdge);
  // 夜の冷え方（12/29 渡辺さん「前の30日でいちばん下がった朝だけ」）：昨日の夕方から今朝までの下がりが、前の 30 夜のどれよりも大きい日だけ。
  const night = cards?.find((c) => c.card === "nightFall");
  // 寒暖差・日照・湿りの端の日（12/29 渡辺さん「どの日よりも上か下の日だけ出す」）：最近 5 年のこの時季のどの日よりも上か下の日だけ。3 つのうち 1 枚。
  const spread = cards?.find(isSpread);
  const min = minCardOf(store, station, today);
  const sun = sunCardOf(station, today);
  const month = monthRainCardOf(store, station, today);
  // 今月の雨の札に添える 1 行（12/28）：雨の日の数の、1978 年からの順位。札が出ない日は出さない。
  const rank = cards?.find((c) => c.card === "monthRainRank");
  // 季節の中の最高気温（12/19 渡辺さん T4）：今日の最高は今日のページの最高の札と同じ行の同じ主張（dayValueClaim、STP-09）。
  const season = seasonCardOf(today, station, store.getDay(station, today).row ?? null, normals);
  // 去年のこの時期と比べる（12/19）：今日の最高は同じ行の同じ主張。去年の窓の 31 日がそろったときだけ。
  const lastYear = lastYearCardOf(store, station, today);
  if (!first && !since && !edge && !night && !spread && !shape && !rainShown && !month && !run && !max && !season && !lastYear && !min && !sun) return null;
  return (
    <section className="near-words" aria-label="前後の日と比べて">
      <p className="ta-head">前後の日と比べて</p>
      <div className="nw-tiles">
        {first && <FirstTile card={first} />}
        {since && <SinceTile card={since} />}
        {edge && <EdgeTile card={edge} />}
        {night && <NightFallTile card={night} />}
        {spread && <SpreadTile card={spread} />}
        {shape && <RainShapeTile card={shape} />}
        {rainShown && <RainTile input={rainShown.input} say={rainShown.say} last={rainShown.last} />}
        {month && <MonthRainTile input={month.input} result={month.result} words={month.words} {...(rank ? { rank } : {})} />}
        {run && <RunTile card={run} />}
        {max && (
          <div className="nw-tile" data-key="max">
            <FactCard
              wide
              tone={DATA.hot}
              label="最高気温"
              tag={<span className="nw-src"><SaidText said={max.source} /></span>}
              answer={<Say text={max.say} />}
              {...(max.points ? { figure: <WarmthFlow color={DATA.hot} label="昨日・今日・明日の最高気温" points={max.points} /> } : {})}
              {...(max.basis.length ? { basis: <Lines lines={max.basis} /> } : {})}
            />
          </div>
        )}
        {season && <SeasonTile c={season.c} result={season.result} past={seasonPastOf(today, station, (d) => store.getDay(station, d).row ?? null)} />}
        {lastYear && <LastYearTile c={lastYear.c} result={lastYear.result} />}
        {min && (
          <div className="nw-tile" data-key="min">
            <FactCard
              wide
              tone={DATA.cold}
              label="最低気温"
              tag={<span className="nw-src">観測</span>}
              answer={<Say text={min.say} />}
              {...(min.line ? { figure: <WinterLow color={DATA.cold} label="今冬の毎日の最低気温" {...min.line} /> } : {})}
            />
          </div>
        )}
        {sun && <SunTile {...sun} />}
      </div>
    </section>
  );
}

/** 今月の雨の日（12/19 渡辺さん S1）：組の差の入力が言葉の層の条件を通ったときだけ。雨の続きの札の下に並べる（MR-11：別の問い）。 */
function monthRainCardOf(store: WeatherStore, station: string, today: string) {
  const input = monthRainInputOf(store, station, today); // 時計は月の概要と同じ（now を渡さない、MR-05）
  if (!input || input === "loading") return null;
  const weighed = { ...input, weight: monthRainWeightOf(input) };
  const result = sayOneOf(MONTH_RAIN_MAIN, MONTH_RAIN_BY_ID, weighed, { baseDate: today });
  const words = monthRainCardSaid(weighed);
  return result.kind === "accepted" && words ? { input, result, words } : null;
}

/** 朝と夕方の折り返し（冬至のころ、12/19 渡辺さん）：計算の主張から、期間の中の日だけ。文と図の字は言葉の層から。 */
function sunCardOf(station: string, today: string) {
  const c = solsticeClaimOf(today, station);
  if (c.kind !== "ok") return null;
  const r = sayOneOf(SOLSTICE_MAIN, SOLSTICE_WORDS_BY_ID, c, { baseDate: today });
  const words = sunSaid(c);
  if (r.kind !== "accepted" || !c.now || !words) return null;
  const days = c.series.filter((d) => d.date >= c.marks.figureFrom && d.date <= c.marks.figureTo);
  return { c, stage: c.now.stage, say: r.text, words, days };
}

/**
 * 空の読みもの「冬至」への入口（12/21）：記事が読めて（下書きの間は開発の画面だけ）、記事の問いに重なる 3 つの段のときだけ。
 * 記事は地点によらない仕組みの話（地点の時刻を持たない）なので、どの地点の札にも出す（S 段の書き直し）。
 */
export const readingEntryShown = (stage: SolsticeStage) => ReadingSheet != null && TOJI_ENTRY_STAGES.includes(stage);

function SunTile({ c, stage, say, words, days }: NonNullable<ReturnType<typeof sunCardOf>>) {
  const [reading, setReading] = useState(false);
  // 公開済み（catalog の TOJI_PUBLISHED）。下書きに戻すときは import.meta.env.DEV && … の字に戻す。
  const entry = readingEntryShown(stage);
  return (
    <div className="nw-tile" data-key="sun">
      <FactCard
        wide
        tone={DATA.sun}
        label="日の長さ"
        tag={<span className="nw-src">計算</span>}
        answer={
          <span className="nw-sun-say">
            <Say text={say} />
            <span className="nw-note">
              <SaidText said={words.note} />
            </span>
          </span>
        }
        figure={
          <span className="nw-sun-fig">
            <SunTurn days={days} today={c.today.date} solstice={c.solstice.date} setTurn={c.setTurn.date} riseTurn={c.riseTurn.date} riseFlat={c.turns.riseFlat} said={words.figure} color={DATA.sun} label="日の入りと日の出の時刻の流れ" />
            <SunSplit lead={words.lead} cells={words.cells} />
            <span className="sr-only">
              <SaidText said={words.speech} />
            </span>
          </span>
        }
        basis={
          <span className="nw-lines">
            <span>
              <SaidText said={words.basis} />
            </span>
          </span>
        }
      >
        {entry && (
          <Button kind="quiet" className="nw-read" aria-haspopup="dialog" onClick={() => setReading(true)}>
            <img className="nw-read-thumb" src={tojiThumb} alt="" width={64} height={64} loading="lazy" decoding="async" />
            <span className="nw-read-text">
              <span className="nw-read-kicker">空の読みもの　冬至</span>
              <span className="nw-read-title">{TOJI_TITLE}</span>
              <span className="nw-read-meta">約 {TOJI_MINUTES} 分の読みもの</span>
            </span>
            <span className="nw-read-go" aria-hidden>
              ›
            </span>
          </Button>
        )}
      </FactCard>
      {entry && reading && ReadingSheet && <ReadingSheet onClose={() => setReading(false)} />}
    </div>
  );
}

const md = (d: string) => `${+d.slice(5, 7)}/${+d.slice(8, 10)}`;

function Lines({ lines }: { lines: readonly string[] }) {
  return (
    <span className="nw-lines">
      {lines.map((l) => (
        <span key={l}>{l}</span>
      ))}
    </span>
  );
}

interface MinCard {
  say: string;
  line: Omit<Parameters<typeof WinterLow>[0], "color" | "label"> | null;
}
/**
 * 最低気温の札（12/19 渡辺さん「伝えたいことが主役」）：伝えたいことは今冬いちばんの冷え込みに近い・並んだ・下回った。
 * 今日ここまでを先に、言えなければ昨日。札に出すかは重さの線（minLow.card、あと 2℃ 以内）。図は今冬の線と記録の横線。
 */
function minCardOf(store: WeatherStore, station: string, today: string): MinCard | null {
  for (const [d, name] of [[today, "今日ここまで"], [addDays(today, -1), "昨日"]] as const) {
    const i = minLowInputOf(store, station, d);
    if (!i || i === "loading") continue;
    const r = sayOneOf(MIN_LOW_IDS, MIN_LOW_BY_ID, i, { baseDate: today });
    if (r.kind !== "accepted" || !minLowWeightOf(i).card) continue;
    const { record } = i.now;
    const figure = minLowFigureSaid(i);
    const values = winterLineOf(store, station, d, i);
    const from = minLowDates(d)[0];
    const recordI = record && from ? daysBetween(from, record.date).length - 1 : -1;
    const line =
      values && record && figure.record && from && recordI >= 0
        ? { values, record: { i: recordI, v: record.v, said: figure.record }, target: { i: values.length - 1, name }, gap: figure.gap, startLabel: md(from) }
        : null;
    return { say: r.text, line };
  }
  return null;
}

/** 数珠の粒：最後の 1 mm 以上の日（左端）から昨日まで。端の字は左端の日付と「昨日」。 */
const beadsOf = (days: readonly RainDay[]): Bead[] =>
  days.map((d, i) => ({ role: d.role, ...(i === 0 ? { label: md(d.date) } : i === days.length - 1 ? { label: "昨日" } : {}) }));

/**
 * 雨の続きの札（12/19 渡辺さん「伝えたいことが主役」）：伝えたいことは「しばらく雨が降っていない」。一言は台帳の続きの言葉、図は数珠、
 * 根拠は最後の雨の日の言葉。「数えた日を見る」で日ごとの量と扱い（12/18 渡辺さん「正しくカウントされてるか確認したい」）。
 */
function RainTile({ input, say, last }: { input: StreakInput; say: string; last: string | null }) {
  const [open, setOpen] = useState(false);
  const list = rainDaysSaid(input);
  return (
    <div className="nw-tile" data-key="rain">
      <FactCard
        wide
        tone={DATA.rain}
        label="雨"
        tag={<span className="nw-src">昨日までの観測</span>}
        answer={<Say text={say} />}
        figure={<RainBeads beads={beadsOf(input.now.days)} color={DATA.rain} label="最後の雨の日から昨日まで" />}
        {...(last ? { basis: last } : {})}
      >
        <div className="nw-check">
          <Button size="sm" kind="quiet" aria-expanded={open} onClick={() => setOpen(!open)}>
            <Glyph name={open ? "up" : "down"} size="12px" />
            {open ? "数えた日を閉じる" : "数えた日を見る"}
          </Button>
          {open && (
            <>
              <ol className="nw-days" aria-label="数えた日">
                {list.days.map(({ day: d, mm, tag }) => (
                  <li key={d.date} className="nw-day" data-role={d.role}>
                    <span className="nw-date">{md(d.date)}</span>
                    <span className="nw-mm">{mm && <SaidText said={mm} />}</span>
                    <span className="nw-tag">
                      <SaidText said={tag} />
                    </span>
                  </li>
                ))}
              </ol>
              <p className="nw-legend">
                <SaidText said={list.legend} />
              </p>
            </>
          )}
        </div>
      </FactCard>
    </div>
  );
}
