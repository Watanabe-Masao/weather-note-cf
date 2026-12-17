// 今日の答え（段3 の 1 つ目、案 A）：最初の画面のいちばん上に、今日を前年の同じ日付と比べた最高・最低・降水を 1 か所で言う。
// 1 日の画面・比較の画面のどちらでも同じ所（見出しと表の間）。ほかの日を見ているときも出す（今日の答えは見ている日によらない。
// 日を送るたびに出たり消えたりすると、表が上下に動き、押している矢印の位置がずれる：12/17 e2e H、360 幅）。
// 文は src/todayAnswer.ts（日のグラフ・比べのまとめと同じ関数）。下に 1 行、この先 3 日の答え（段3 の 2 つ目、12/17 案 A、src/aheadAnswer.ts）。面はカードの決まり（沈んだ面・角 md）、線・文字・余白はトークン。
import { useEffect } from "react";
import { Priority } from "../../data/plan";
import type { WeatherStore } from "../../data/store";
import { aheadAnswer, aheadPairs } from "../../aheadAnswer";
import { todayAnswer, todayPartner } from "../../todayAnswer";
import { restTempFor } from "../restTemp";
import "./todayAnswer.css";

export function TodayAnswer({ store, station, today }: { store: WeatherStore | null; station: string; today: string }) {
  const prev = todayPartner(today);
  // 前年の同じ日がまだ無いときだけ、手の空いたときに取りに行く（Priority.Prefetch）。今日は表の 7 日に入っている。比較の画面で前年の
  // 同じ日付と比べているときは、比べる表がもう取っている。いつも頼むと、日を送った直後の矢印の Enter が効かないことがあった
  // （12/17 e2e H、360・390 幅。頼んだ日が届く時刻が操作と重なった。原因は詰めていない。PR に書いた）。
  // この先 3 日（明日から）とその前年の同じ日付も、まだ無い日だけ同じように取りに行く（表の 7 日に入っていない日を見ているとき）。
  const pairs = aheadPairs(today);
  const wanted = [prev, ...pairs.flatMap((p) => [p.day, p.partner])].filter((d): d is string => d != null);
  const missing = store ? wanted.filter((d) => store.getDay(station, d).state === "empty") : [];
  const need = missing.join(",");
  useEffect(() => {
    if (!store || !need) return;
    store.prefetch(station, need.split(","), "today-answer", Priority.Prefetch);
    return () => store.prefetch(station, [], "today-answer");
  }, [store, station, need]);
  if (!store) return null;
  const a = store.getDay(station, today);
  const b = prev ? store.getDay(station, prev) : null;
  const ans = todayAnswer(today, station, a, b, restTempFor(store, station, today, today));
  const ahead = aheadAnswer(pairs.map((p) => ({ a: store.getDay(station, p.day), b: p.partner ? store.getDay(station, p.partner) : null })));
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
      {/* 読み込み中も 1 行の場所を取っておく（あとから出て表が下に動かないように） */}
      <p className="ta-ahead" aria-busy={ahead.loading ? true : undefined}>
        {ahead.line}
      </p>
    </section>
  );
}
