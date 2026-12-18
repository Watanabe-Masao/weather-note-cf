// 前後の日との言葉（12/18 渡辺さん「今日の画面においてください」）：言葉の層（shared/words）の言葉を「今日」のページに出す。
// 言葉は台帳の条件を通ったものだけ（成り立たない・分からないときは、その行を出さない）。文は台帳の言い方そのまま（ここで言い換えない）。
// 3 つ：今日ここまでの最高と昨日の同じ時刻まで（X1 の比べ、ひと目の差の棒と同じ材料）・明日の最高の予報と今日・1 mm 以上の雨が無い日の続き（昨日まで）。
// 4 つ目（R4 の順 8）：最低気温と今冬のいちばん低い最低気温（今日ここまで・昨日。冬の間だけ、10.4 の言葉）。
// 置き場所は概要の札の下（あとから出ても上の札が動かない）。面は作らない（比べの要約の面の中、面を 3 重にしない design-system 4.13）。
// 文字の大きさ・色は今日の答えの 1 行（.ta-ahead）と同じ。数だけ太く（まとめの文と同じ、InsightList）。
// 雨の続きは「数えた日を見る」で、数えた日を 1 日ずつ並べる（12/18 渡辺さん「正しくカウントされてるか確認したい」）。並べるのは
// 演算が実際に使った値（Finding.evidence）と外した日とわけ（Finding.excluded）、確定前の日（入口の facts）だけで、ここで数え直さない。
import { useEffect, useState } from "react";
import { addDays, daysBetween } from "../../../shared/dates";
import { formatNumber } from "../../../shared/numbers";
import { RAIN_DRY_BY_ID, RAIN_DRY_LAST, RAIN_DRY_STREAK, type StreakInput } from "../../../shared/words/rainDry";
import { MAX_NEAR_BY_ID } from "../../../shared/words/maxNear";
import { MIN_LOW, MIN_LOW_BY_ID } from "../../../shared/words/minLow";
import { sayOneOf, type WordResult } from "../../../shared/words/rule";
import { aggregateOf } from "../../../shared/wpe/publicPeriod";
import { nearAll } from "../../../shared/x1/near";
import { aggDayOf } from "../../bandRow";
import { Priority } from "../../data/plan";
import type { WeatherStore } from "../../data/store";
import { useX1Hours, x1InputOf } from "../../data/x1/input";
import { Button, Glyph } from "../kit";
import { useNearTime } from "../nearBars/nearPick";
import { minLowInputOf, minLowNeed } from "./minLowInput";
import { type RainDay, rainDaysOf } from "./rainDays";
import "./todayAnswer.css";

/** 雨の続きを数える日の数（昨日までの 30 日。頭まで続けば「少なくとも 30 日」）。 */
export const RAIN_DAYS = 30;
const OWNER = "today-words";
const TODAY_VS_YESTERDAY = ["temp.max.todayVsYesterday.higher", "temp.max.todayVsYesterday.lower", "temp.max.todayVsYesterday.same"];
const MIN_LOW_IDS = MIN_LOW.map((r) => r.id);
const TOMORROW_VS_TODAY = ["temp.max.tomorrowVsToday.higher", "temp.max.tomorrowVsToday.lower", "temp.max.tomorrowVsToday.same"];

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

const said = (r: WordResult) => (r.kind === "accepted" ? r.text : null);
/** 数（と単位）を太く。 */
const emph = (t: string) => t.split(/(\d+(?:\.\d+)?(?:〜\d+)?(?:℃| 日| 時))/).map((p, n) => (n % 2 ? <b key={n}>{p}</b> : p));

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
  const all = nearAll(x1InputOf(store, station, today, today, now), today, today);
  const rain = rainInputOf(store, station, today);
  const rainIn = rain && rain !== "loading" ? rain : null;
  const streak = rainIn ? said(sayOneOf(RAIN_DRY_STREAK, RAIN_DRY_BY_ID, rainIn, ctx)) : null;
  // 最後の雨の日の言葉は、続きの言葉が出たときだけ添える（同じ主張から。頭まで続けば「確かめられていません」に縮む）。
  const last = rainIn && streak ? said(sayOneOf(RAIN_DRY_LAST, RAIN_DRY_BY_ID, rainIn, ctx)) : null;
  const maxLines = [said(sayOneOf(TODAY_VS_YESTERDAY, MAX_NEAR_BY_ID, { compared: all[1]! }, ctx)), said(sayOneOf(TOMORROW_VS_TODAY, MAX_NEAR_BY_ID, { compared: all[2]! }, ctx))].filter((t): t is string => t != null);
  // 今冬の最低：今日ここまでの言葉と、昨日の言葉（どちらも成り立つときだけ。冬でなければ条件が止める）。
  const minLine = (d: string) => {
    const i = minLowInputOf(store, station, d);
    return i && i !== "loading" ? said(sayOneOf(MIN_LOW_IDS, MIN_LOW_BY_ID, i, ctx)) : null;
  };
  const minLines = [minLine(today), minLine(addDays(today, -1))].filter((t): t is string => t != null);
  if (!streak && !maxLines.length && !minLines.length) return null;
  return (
    <section className="near-words" aria-label="前後の日と比べて">
      <p className="ta-head">前後の日と比べて</p>
      <div className="nw-tiles">
        {streak && rainIn && <RainTile input={rainIn} today={today} streak={streak} last={last} />}
        {maxLines.length > 0 && (
          <div className="dg-tile wide nw-tile" data-key="max">
            <div className="btn quiet dg-tile-btn static">
              <span className="dg-tile-head">
                <span className="nw-lab">最高気温</span>
                <span>昨日・明日と</span>
              </span>
              {maxLines.map((t) => (
                <p key={t} className="nw-say">
                  {emph(t)}
                </p>
              ))}
            </div>
          </div>
        )}
        {minLines.length > 0 && (
          <div className="dg-tile wide nw-tile" data-key="min">
            <div className="btn quiet dg-tile-btn static">
              <span className="dg-tile-head">
                <span className="nw-lab">最低気温</span>
                <span>今冬と</span>
              </span>
              {minLines.map((t) => (
                <p key={t} className="nw-say">
                  {emph(t)}
                </p>
              ))}
            </div>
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
function RainTile({ input, today, streak, last }: { input: StreakInput; today: string; streak: string; last: string | null }) {
  const [open, setOpen] = useState(false);
  const days = rainDaysOf(input);
  return (
    <div className="dg-tile wide nw-tile" data-key="rain">
      <div className="btn quiet dg-tile-btn static">
        <span className="dg-tile-head">
          <span className="nw-lab">雨</span>
          <span>昨日までの観測</span>
        </span>
        <RainStrip days={days} today={today} />
        <p className="nw-say nw-lead">{emph(streak)}</p>
        {last && <p className="dg-s">{last}</p>}
        <p className="dg-s">日の降水量 1 mm 以上を「雨の日」として数えます。</p>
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
      </div>
    </div>
  );
}
