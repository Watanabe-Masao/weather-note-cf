// 前後の日との言葉（12/18 渡辺さん「今日の画面においてください」）：言葉の層（shared/words）の言葉を「今日」のページに出す。
// 言葉は台帳の条件を通ったものだけ（成り立たない・分からないときは、その行を出さない）。文は台帳の言い方そのまま（ここで言い換えない）。
// 3 つ：今日ここまでの最高と昨日の同じ時刻まで（X1 の比べ、ひと目の差の棒と同じ材料）・明日の最高の予報と今日・1 mm 以上の雨が無い日の続き（昨日まで）。
// 置き場所は概要の札の下（あとから出ても上の札が動かない）。面は作らない（比べの要約の面の中、面を 3 重にしない design-system 4.13）。
// 文字の大きさ・色は今日の答えの 1 行（.ta-ahead）と同じ。数だけ太く（まとめの文と同じ、InsightList）。
// 雨の続きは「数えた日を見る」で、数えた日を 1 日ずつ並べる（12/18 渡辺さん「正しくカウントされてるか確認したい」）。並べるのは
// 演算が実際に使った値（Finding.evidence）と外した日とわけ（Finding.excluded）、確定前の日（入口の facts）だけで、ここで数え直さない。
import { useEffect, useState } from "react";
import { addDays } from "../../../shared/dates";
import { formatNumber } from "../../../shared/numbers";
import { RAIN_DRY_BY_ID, type StreakInput } from "../../../shared/words/rainDry";
import { MAX_NEAR_BY_ID } from "../../../shared/words/maxNear";
import { sayOneOf, sayWord, type WordResult } from "../../../shared/words/rule";
import { aggregateOf } from "../../../shared/wpe/publicPeriod";
import { nearAll } from "../../../shared/x1/near";
import { aggDayOf } from "../../bandRow";
import { Priority } from "../../data/plan";
import type { WeatherStore } from "../../data/store";
import { useX1Hours, x1InputOf } from "../../data/x1/input";
import { Button, Glyph } from "../kit";
import { useNearTime } from "../nearBars/nearPick";
import { rainDaysOf } from "./rainDays";
import "./todayAnswer.css";

/** 雨の続きを数える日の数（昨日までの 30 日。頭まで続けば「少なくとも 30 日」）。 */
export const RAIN_DAYS = 30;
const OWNER = "today-words";
const TODAY_VS_YESTERDAY = ["temp.max.todayVsYesterday.higher", "temp.max.todayVsYesterday.lower", "temp.max.todayVsYesterday.same"];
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
  const need = Array.from({ length: RAIN_DAYS }, (_, i) => addDays(today, i - RAIN_DAYS)).join(",");
  useEffect(() => {
    if (!store) return;
    store.prefetch(station, need.split(","), OWNER, Priority.Prefetch);
    return () => store.prefetch(station, [], OWNER);
  }, [store, station, need]);
  if (!store) return null;
  const ctx = { baseDate: today };
  const all = nearAll(x1InputOf(store, station, today, today, now), today, today);
  const rain = rainInputOf(store, station, today);
  const rainSaid = rain && rain !== "loading" ? sayWord("rain.dry.streak.fixed", RAIN_DRY_BY_ID, rain, ctx) : null;
  const lines = [
    { key: "max", text: said(sayOneOf(TODAY_VS_YESTERDAY, MAX_NEAR_BY_ID, { compared: all[1]! }, ctx)) },
    { key: "max", text: said(sayOneOf(TOMORROW_VS_TODAY, MAX_NEAR_BY_ID, { compared: all[2]! }, ctx)) },
    { key: "rain", text: rainSaid ? said(rainSaid) : null },
  ].filter((l): l is { key: string; text: string } => l.text != null);
  if (!lines.length) return null;
  return (
    <section className="near-words" aria-label="前後の日と比べて">
      <p className="ta-head">前後の日と比べて</p>
      <ul className="nw-list">
        {lines.map((l) => (
          <li key={l.text} className="nw-line" data-key={l.key}>
            {emph(l.text)}
            {l.key === "rain" && rain && rain !== "loading" && <RainDays input={rain} />}
          </li>
        ))}
      </ul>
    </section>
  );
}

const WHY: Record<string, string> = { pending: "予報", doubtful: "疑問値", insufficient: "資料不足", absent: "記録なし", missing: "記録なし" };
const md = (d: string) => `${+d.slice(5, 7)}/${+d.slice(8, 10)}`;

function RainDays({ input }: { input: StreakInput }) {
  const [open, setOpen] = useState(false);
  const days = rainDaysOf(input);
  return (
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
  );
}
