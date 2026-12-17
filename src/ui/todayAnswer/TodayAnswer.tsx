// 今日の答え（段3 の 1 つ目、案 A）：最初の画面のいちばん上に、今日を前年の同じ日付と比べた最高・最低・降水を 1 か所で言う。
// 1 日の画面・比較の画面のどちらでも同じ所（見出しと表の間）。ほかの日を見ているときも出す（今日の答えは見ている日によらない。
// 日を送るたびに出たり消えたりすると、表が上下に動き、押している矢印の位置がずれる：12/17 e2e H、360 幅）。
// 文は src/todayAnswer.ts（日のグラフ・比べのまとめと同じ関数）。面はカードの決まり（沈んだ面・角 md）、線・文字・余白はトークン。
import { useEffect } from "react";
import { Priority } from "../../data/plan";
import type { WeatherStore } from "../../data/store";
import { todayAnswer, todayPartner } from "../../todayAnswer";
import { restTempFor } from "../restTemp";
import "./todayAnswer.css";

export function TodayAnswer({ store, station, today }: { store: WeatherStore | null; station: string; today: string }) {
  const prev = todayPartner(today);
  // 前年の同じ日がまだ無いときだけ、手の空いたときに取りに行く（Priority.Prefetch）。今日は表の 7 日に入っている。比較の画面で前年の
  // 同じ日付と比べているときは、比べる表がもう取っている。いつも頼むと、日を送った直後の矢印の Enter が効かないことがあった
  // （12/17 e2e H、360・390 幅。頼んだ日が届く時刻が操作と重なった。原因は詰めていない。PR に書いた）。
  const need = !!store && !!prev && store.getDay(station, prev).state === "empty";
  useEffect(() => {
    if (!store || !need || !prev) return;
    store.prefetch(station, [prev], "today-answer", Priority.Prefetch);
    return () => store.prefetch(station, [], "today-answer");
  }, [store, station, prev, need]);
  if (!store) return null;
  const a = store.getDay(station, today);
  const b = prev ? store.getDay(station, prev) : null;
  const ans = todayAnswer(today, station, a, b, restTempFor(store, station, today, today));
  return (
    <section className="today-answer" aria-label="今日の答え" aria-busy={ans.loading ? true : undefined}>
      <p className="ta-head">今日を{ans.head}</p>
      {ans.loading ? (
        <ul className="ta-lines ta-wait" />
      ) : ans.none ? (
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
