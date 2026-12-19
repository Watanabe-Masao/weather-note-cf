// 前後の日との言葉（12/18 渡辺さん「今日の画面においてください」）：言葉の層（shared/words）の言葉を「今日」のページに出す。
// 言葉は台帳の条件を通ったものだけ（成り立たない・分からないときは、その行を出さない）。文は台帳の言い方そのまま（ここで言い換えない）。
// 3 つ：今日ここまでの最高と昨日の同じ時刻まで（X1 の比べ、ひと目の差の棒と同じ材料）・明日の最高の予報と今日・1 mm 以上の雨が無い日の続き（昨日まで）。
// 4 つ目（R4 の順 8）：最低気温と今冬のいちばん低い最低気温（今日ここまで・昨日。冬の間だけ、10.4 の言葉）。
// 置き場所は概要の札の下（あとから出ても上の札が動かない）。面は作らない（比べの要約の面の中、面を 3 重にしない design-system 4.13）。
// 文字の大きさ・色は今日の答えの 1 行（.ta-ahead）と同じ。数だけ太く（まとめの文と同じ、InsightList）。
// 雨の続きは「数えた日を見る」で、数えた日を 1 日ずつ並べる（12/18 渡辺さん「正しくカウントされてるか確認したい」）。並べるのは
// 演算が実際に使った値（Finding.evidence）と外した日とわけ（Finding.excluded）、確定前の日（入口の facts）だけで、ここで数え直さない。
import { type ReactNode, useEffect, useState } from "react";
import { addDays, daysBetween } from "../../../shared/dates";
import { formatNumber } from "../../../shared/numbers";
import { RAIN_DRY_BY_ID, RAIN_DRY_LAST, RAIN_DRY_STREAK, type StreakInput } from "../../../shared/words/rainDry";
import { MIN_LOW, MIN_LOW_BY_ID } from "../../../shared/words/minLow";
import { sayOneOf, type WordResult } from "../../../shared/words/rule";
import { aggregateOf } from "../../../shared/wpe/publicPeriod";
import { aggDayOf } from "../../bandRow";
import { Priority } from "../../data/plan";
import type { WeatherStore } from "../../data/store";
import { useX1Hours } from "../../data/x1/input";
import { DATA } from "../../design/tokens";
import { FactCard } from "../figures/FactCard";
import { Button, Glyph } from "../kit";
import { useNearTime } from "../nearBars/nearPick";
import { type MaxCell, maxCellsOf } from "./maxLines";
import { PairBar } from "./TodayAnswer";
import { axisOf } from "./tiles";
import { minLowInputOf, minLowNeed } from "./minLowInput";
import { type RainDay, rainDaysOf } from "./rainDays";
import "./todayAnswer.css";

/** 雨の続きを数える日の数（昨日までの 30 日。頭まで続けば「少なくとも 30 日」）。 */
export const RAIN_DAYS = 30;
const OWNER = "today-words";
const MIN_LOW_IDS = MIN_LOW.map((r) => r.id);

/** 雨の続きの言葉の入力（入口 aggregateOf の答えと呼んだ引数）。読み込み中・作れないときは null。 */
export function rainInputOf(store: WeatherStore, station: string, today: string): StreakInput | "loading" | null {
  const dates = Array.from({ length: RAIN_DAYS }, (_, i) => addDays(today, i - RAIN_DAYS));
  if (dates.some((d) => store.getDay(station, d).state === "empty")) return "loading";
  const frame = { from: dates[0]!, to: today };
  const a = aggregateOf("streak.dryDays", station, dates.map((d) => aggDayOf(store, station, d, store.getDay(station, d).row ?? null)), frame);
  const finding = a.result && "finding" in a.result ? a.result.finding : undefined;
  if (!a.answer.ok || !finding || !a.facts) return null;
  return { finding, meaning: "streak.dryDays", where: station, frame, provisional: a.facts.provisional };
}

/** 根拠の段の小さな文（言葉の文のまま。読み上げは答えの段の sr-only）。 */
function Small({ lines }: { lines: readonly string[] }) {
  return (
    <span className="nw-small" aria-hidden="true">
      {lines.map((t) => (
        <span key={t}>{t}</span>
      ))}
    </span>
  );
}

/** こま：名前、向きと差（大きく）、2 つの点（塗り＝その日、枠＝相手。今日の答えの札と同じ PairBar）。 */
function Cell({ name, arrow, x, note, a, b, scale, say }: { name: string; arrow: string; x: ReactNode; note?: string; a: number | null; b: number | null; scale: { lo: number; hi: number } | null; say: string }) {
  return (
    <li className="nw-cell">
      <span className="sr-only ta-say">{say}</span>
      <span aria-hidden="true" className="nw-cell-in">
        <span className="nw-cell-name">
          {name}
          {note && <small>{note}</small>}
        </span>
        <b className="nw-cell-v">
          {arrow && <span className="ta-arrow">{arrow}</span>}
          {x}
        </b>
        {a != null && b != null && scale && <PairBar a={a} b={b} lo={scale.lo} hi={scale.hi} />}
      </span>
    </li>
  );
}
const deg = (x: string) => (
  <>
    {x}
    <i>℃</i>
  </>
);

function MaxCells({ cells }: { cells: readonly (MaxCell | null)[] }) {
  // 3 こまの目盛りは同じ範囲（同じ ℃ なので、点の離れ具合を見比べられる）。
  const scale = axisOf(cells.flatMap((c) => (c && c.target != null && c.partner != null ? [c.target, c.partner] : [])), 2);
  return (
    <ul className="nw-cells" data-n="3">
      {cells.map((c, i) =>
        c ? <Cell key={c.name} name={c.name} arrow={c.arrow} x={c.arrow === "＝" ? "同じ" : deg(c.x)} {...(c.provisional ? { note: "速報値" } : {})} a={c.target} b={c.partner} scale={scale} say={c.text} /> : <li key={i} className="nw-cell nw-empty" />,
      )}
    </ul>
  );
}

interface MinCell {
  name: string;
  text: string;
  id: string;
  x: string;
  target: number | null;
  low: number | null;
}
/** 最低の答え：言葉の ID から（あと x℃・並んだ・下回った・少なくとも x℃・確かめた日の中でいちばん低い）。 */
const minAnswer = (c: MinCell): { arrow: string; x: ReactNode } =>
  c.id.endsWith(".toRecord")
    ? { arrow: "", x: <>あと {deg(c.x)}</> }
    : c.id.endsWith(".toRecord.atLeast")
      ? { arrow: "", x: <>あと {deg(c.x)} 以上</> }
      : c.id.endsWith(".tie")
        ? { arrow: "＝", x: "並んだ" }
        : { arrow: "↓", x: c.id.endsWith(".lowestOfChecked") ? "確かめた日で最も低い" : "いちばん低い" };

function MinCells({ cells }: { cells: readonly (MinCell | null)[] }) {
  const scale = axisOf(cells.flatMap((c) => (c && c.target != null && c.low != null ? [c.target, c.low] : [])), 2);
  return (
    <ul className="nw-cells" data-n="2">
      {cells.map((c, i) => {
        if (!c) return <li key={i} className="nw-cell nw-empty" />;
        const a = minAnswer(c);
        return <Cell key={c.name} name={c.name} arrow={a.arrow} x={a.x} a={c.target} b={c.low} scale={scale} say={c.text} />;
      })}
    </ul>
  );
}

const said = (r: WordResult) => (r.kind === "accepted" ? r.text : null);

export function NearWords({ store, station, today }: { store: WeatherStore | null; station: string; today: string }) {
  const { nowT, now } = useNearTime(station, today, today);
  useX1Hours(store, "today", station, today, today, nowT);
  const need = [...new Set([...Array.from({ length: RAIN_DAYS }, (_, i) => addDays(today, i - RAIN_DAYS)), ...minLowNeed(today)])].sort().join(",");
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
  const streak = streakR ? said(streakR) : null;
  // 最後の雨の日の言葉は、続きの言葉が出たときだけ添える（同じ主張から。頭まで続けば「確かめられていません」に縮む）。
  const last = rainIn && streak ? said(sayOneOf(RAIN_DRY_LAST, RAIN_DRY_BY_ID, rainIn, ctx)) : null;
  // 最高気温：昨日・今日・明日の 3 こま（日の順。成り立たないこまは場所を空けたまま）。
  const maxCells = maxCellsOf(store, station, today, now);
  // 今冬の最低：昨日と、今日ここまで（どちらも成り立つときだけ。冬でなければ条件が止める）。
  const minCell = (d: string, name: string): MinCell | null => {
    const i = minLowInputOf(store, station, d);
    if (!i || i === "loading") return null;
    const r = sayOneOf(MIN_LOW_IDS, MIN_LOW_BY_ID, i, ctx);
    if (r.kind !== "accepted") return null;
    const c = i.claim.conds;
    return { name, text: r.text, id: r.wordId, x: String(r.bindings.x ?? ""), target: c.pairA ?? null, low: c.pairB ?? null };
  };
  const minCells = [minCell(addDays(today, -1), "昨日"), minCell(today, "今日ここまで")];
  const anyMax = maxCells.some((c) => c != null);
  const anyMin = minCells.some((c) => c != null);
  if (!streak && !anyMax && !anyMin) return null;
  return (
    <section className="near-words" aria-label="前後の日と比べて">
      <p className="ta-head">前後の日と比べて</p>
      <div className="nw-tiles">
        {streak && rainIn && streakR?.kind === "accepted" && <RainTile input={rainIn} today={today} streak={streak} streakR={streakR} last={last} />}
        {anyMax && (
          <div className="nw-tile" data-key="max">
            <FactCard wide tone={DATA.hot} label="最高気温" answer={<MaxCells cells={maxCells} />} basis={<Small lines={maxCells.flatMap((c) => (c ? [c.text] : []))} />} />
          </div>
        )}
        {anyMin && (
          <div className="nw-tile" data-key="min">
            <FactCard wide tone={DATA.cold} label="最低気温" tag={<span className="nw-src">今冬のいちばん低い値と</span>} answer={<MinCells cells={minCells} />} basis={<Small lines={minCells.flatMap((c) => (c ? [c.text] : []))} />} />
          </div>
        )}
      </div>
    </section>
  );
}

const WHY: Record<string, string> = { pending: "予報", doubtful: "疑問値", insufficient: "資料不足", absent: "記録なし", missing: "記録なし" };
const md = (d: string) => `${+d.slice(5, 7)}/${+d.slice(8, 10)}`;

/** 昨日を 1 とした何日前（暦の日数。左端の札）。 */
const agoOf = (d: string, today: string) => daysBetween(d, today).length - 1;

/**
 * 数えた日の箱の並び（12/18 渡辺さんの見本「12日前 … 昨日」）：1 日 1 箱、左端は最後の 1 mm 以上の日（雨の色で塗る）か期間の頭、右端は昨日。
 * 数えた日は沈んだ面の箱、分からない日は点線の箱。箱は 7 列より細くしない（日が少なくても大きくならない）。端の札は箱の列にそろえる。
 */
function RainStrip({ days, today }: { days: readonly RainDay[]; today: string }) {
  const first = days[0];
  if (!first) return null;
  const n = days.length;
  const cols = { gridTemplateColumns: `repeat(${Math.max(n, 7)}, minmax(0, 1fr))` };
  const from = agoOf(first.date, today) === 1 ? "昨日" : `${agoOf(first.date, today)}日前`;
  return (
    <div className="nw-strip" aria-hidden="true">
      <span className="nw-ends" style={cols}>
        {n >= 4 ? (
          <>
            <span>{from}</span>
            <span className="nw-end-last" style={{ gridColumn: n }}>
              昨日
            </span>
          </>
        ) : (
          <span className="nw-end-all">{n > 1 ? `${from} 〜 昨日` : from}</span>
        )}
      </span>
      <span className="nw-boxes" style={cols}>
        {days.map((d) => (
          <span key={d.date} className="nw-box" data-role={d.role} data-prov={d.provisional || undefined} />
        ))}
      </span>
    </div>
  );
}

/**
 * 雨の続きの札（1日の概要と同じ沈んだ面の札 .dg-tile、横いっぱい）：上に項目名（降水の色）と「昨日までの観測」、箱の並び、言葉（数だけ大きく）、
 * 最後の雨の日の言葉、数え方の一言。「数えた日を見る」で日ごとの量と扱い。
 */
function RainTile({ input, today, streak, streakR, last }: { input: StreakInput; today: string; streak: string; streakR: Extract<WordResult, { kind: "accepted" }>; last: string | null }) {
  const [open, setOpen] = useState(false);
  const days = rainDaysOf(input);
  return (
    <div className="nw-tile" data-key="rain">
      <FactCard
        wide
        tone={DATA.rain}
        label="雨"
        tag={<span className="nw-src">昨日までの観測</span>}
        answer={
          <>
            <span className="sr-only ta-say">{last ? `${streak}。${last}` : streak}</span>
            <span aria-hidden="true" className="nw-rain-v">
              {streakR.wordId.endsWith(".atLeast") && <small>少なくとも</small>}
              {streakR.bindings.n}
              {streakR.wordId.endsWith(".range") && <>〜{streakR.bindings.most}</>}
              <i>日</i>
              <small>{streakR.form.endsWith("Provisional") ? "雨が無い日が続いている（速報値を含む）" : "雨が無い日が続いている"}</small>
            </span>
          </>
        }
        figure={<RainStrip days={days} today={today} />}
        basis={<Small lines={[...(last ? [last] : []), "日の降水量 1 mm 以上を「雨の日」として数えます。"]} />}
      >
        <div className="nw-check">
          <Button size="sm" kind="quiet" aria-expanded={open} onClick={() => setOpen(!open)}>
            <Glyph name={open ? "up" : "down"} size="12px" />
            {open ? "数えた日を閉じる" : "数えた日を見る"}
          </Button>
          {open && (
            <>
              <ol className="nw-days" aria-label="数えた日">
                {days.map((d) => (
                  <li key={d.date} className="nw-day" data-role={d.role}>
                    <span className="nw-date">{md(d.date)}</span>
                    <span className="nw-mm">{d.mm == null ? (WHY[d.why ?? ""] ?? "") : formatNumber(d.mm, 1)}</span>
                    <span className="nw-tag">{d.role === "edge" ? "雨の日" : d.role === "unknown" ? "分からない" : d.provisional ? "速報" : "数えた"}</span>
                  </li>
                ))}
              </ol>
              <p className="nw-legend">
                単位は mm。枠のある日が「1 mm 以上の雨が無い日」として数えた日（{days.filter((d) => d.role === "counted").length} 日）。
                {days.some((d) => d.role === "edge") ? "左端はその前の 1 mm 以上の日。" : `${md(input.frame.from)} より前は数えていない。`}
              </p>
            </>
          )}
        </div>
      </FactCard>
    </div>
  );
}
