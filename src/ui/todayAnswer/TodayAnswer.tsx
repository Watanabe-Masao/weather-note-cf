// 今日の答え（段3 の 1 つ目、案 A）：最初の画面のいちばん上に、今日を前年の同じ日付と比べた最高・最低・降水を 1 か所で言う。
// 1 日の画面・比較の画面のどちらでも同じ所（見出しと表の間）。今日を見ているときだけ（ほかの日を見ているときは、その日の表と比べが答える）。
// 文は src/todayAnswer.ts（日のグラフ・比べのまとめと同じ関数）。面はカードの決まり（沈んだ面・角 md）、線・文字・余白はトークン。
import { useEffect } from "react";
import { Priority } from "../../data/plan";
import type { WeatherStore } from "../../data/store";
import { todayAnswer, todayPartner } from "../../todayAnswer";
import { restTempFor } from "../restTemp";
import "./todayAnswer.css";

export function TodayAnswer({ store, station, today, target }: { store: WeatherStore | null; station: string; today: string; target: string }) {
  const prev = todayPartner(today);
  const on = target === today;
  useEffect(() => {
    if (!store || !on) return;
    store.prefetch(station, prev ? [today, prev] : [today], "today-answer", Priority.Visible);
    return () => store.prefetch(station, [], "today-answer");
  }, [store, station, today, prev, on]);
  if (!store || !on) return null;
  const a = store.getDay(station, today);
  const b = prev ? store.getDay(station, prev) : null;
  const ans = todayAnswer(today, station, a, b, restTempFor(store, station, today, today));
  if (!ans) return null;
  return (
    <section className="today-answer" aria-label="今日の答え">
      <p className="ta-head">今日を{ans.head}</p>
      {ans.none ? (
        <p className="ta-none">{ans.none}</p>
      ) : (
        <ul className="ta-lines">
          {ans.lines.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
      )}
    </section>
  );
}
