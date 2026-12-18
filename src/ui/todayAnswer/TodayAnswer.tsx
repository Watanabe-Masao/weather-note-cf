// 今日の答え（段3 の 1 つ目、案 A）：今日を比べ方の相手（はじめは前年の同じ日付。12/18 渡辺さん「比べ方に合わせてください」）と比べた最高・最低・降水。
// 置き場所は「今日」のページ（src/ui/TodayPage.tsx、アプリの入り口。12/18 渡辺さん「比較、1日とは別ページにしてそこを入り口に」）。1日・比較の画面には載せない。
// 文は src/todayAnswer.ts（日のグラフ・比べのまとめと同じ関数）。見た目は矢印の 3 枠（12/18 渡辺さん 案 B、./tiles.ts が文から作る。読み上げは文のまま）。下に 1 行、この先 3 日の答え（段3 の 2 つ目、12/17 案 A、src/aheadAnswer.ts）。面はカードの決まり（沈んだ面・角 md）、線・文字・余白はトークン。
import { useEffect } from "react";
import { Priority } from "../../data/plan";
import type { WeatherStore } from "../../data/store";
import { aheadAnswer, aheadPairs } from "../../aheadAnswer";
import { sameDateBack } from "../../../shared/prevYear";
import type { CompareMode } from "../../compare";
import { aheadVsName, todayAnswer, todayVs } from "../../todayAnswer";
import { restTempFor } from "../restTemp";
import { aheadDays, answerTile } from "./tiles";
import "./todayAnswer.css";

/**
 * mode は比べ方（表と連動していないときは "custom"）、partnerOf は比べ方の画面と同じ相手の決め方（App の partner）。
 * 渡さないときは前年の同じ日付（試験の入口）。
 */
export function TodayAnswer({ store, station, today, mode = "sameDate", partnerOf = sameDateBack }: { store: WeatherStore | null; station: string; today: string; mode?: CompareMode; partnerOf?: (d: string) => string | null }) {
  const prev = partnerOf(today);
  const vs = todayVs(today, mode, prev);
  // 前年の同じ日がまだ無いときだけ、手の空いたときに取りに行く（Priority.Prefetch）。今日は表の 7 日に入っている。比較の画面で前年の
  // 同じ日付と比べているときは、比べる表がもう取っている。いつも頼むと、日を送った直後の矢印の Enter が効かないことがあった
  // （12/17 e2e H、360・390 幅。頼んだ日が届く時刻が操作と重なった。原因は詰めていない。PR に書いた）。
  // この先 3 日（明日から）とその前年の同じ日付も、まだ無い日だけ同じように取りに行く（表の 7 日に入っていない日を見ているとき）。
  const pairs = aheadPairs(today, partnerOf);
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
  const ans = todayAnswer(today, station, a, b, restTempFor(store, station, today, today), vs);
  const aheadName = aheadVsName(today, mode, prev);
  const ahead = aheadAnswer(pairs.map((p) => ({ a: store.getDay(station, p.day), b: p.partner ? store.getDay(station, p.partner) : null })), aheadName);
  return (
    <section className="today-answer" aria-label="今日の答え" aria-busy={ans.loading ? true : undefined}>
      <p className="ta-head">{ans.head}</p>
      {ans.loading ? (
        <ul className="ta-tiles ta-wait" />
      ) : ans.none ? (
        <p className="ta-none">{ans.none}</p>
      ) : (
        <ul className="ta-tiles">
          {ans.lines.map((t) => (
            <AnswerTile key={t} say={t} />
          ))}
        </ul>
      )}
      {/* 読み込み中も 1 行の場所を取っておく（あとから出て表が下に動かないように） */}
      <AheadLine line={ahead.line} dirs={ahead.dirs} vsName={aheadName} loading={!!ahead.loading} />
    </section>
  );
}

/**
 * 項目ごとの札：1日の概要と同じ沈んだ面の札（.dg-tile、12/18 渡辺さん「デザインはちゃんと揃えてください」）。
 * 項目名（項目の色）・矢印と数・言葉・添え書き。読み上げは文（sr-only）、見える部品は読み上げない。
 */
function AnswerTile({ say }: { say: string }) {
  const t = answerTile(say);
  if (!t) return <li className="ta-tile ta-plain">{say}</li>;
  return (
    <li className="ta-tile dg-tile" data-key={t.key ?? undefined}>
      <span className="sr-only ta-say">{say}</span>
      <div aria-hidden="true" className="btn quiet dg-tile-btn static">
        <TileHead label={t.label} />
        <b className={t.strong ? "dg-v ta-v ta-strong" : "dg-v ta-v"}>
          {t.arrow && <span className="ta-arrow">{t.arrow}</span>}
          {t.value}
          {t.unit && <i>{t.unit}</i>}
        </b>
        <small className="dg-s">{subOf(t.label, t.sub)}</small>
        {t.note && <small className="dg-s">{t.note}</small>}
      </div>
    </li>
  );
}

/**
 * 札の見出しは項目名だけ。「今日ここまでの最低」は 390 幅で右が切れて「最低」が読めなかった（12/18 初見の予行）ので、
 * 見出しは「最低」、数の下の言葉を「ここまで低い」にする（見出しの上に「今日」とあるので短く。言うことは文と同じ）。
 */
function TileHead({ label }: { label: string }) {
  return (
    <span className="dg-tile-head">
      <span className="ta-lab">{label.replace(/^今日ここまでの/, "")}</span>
    </span>
  );
}

const subOf = (label: string, sub: string) => (/^今日ここまでの/.test(label) && /^(高い|低い|多い|少ない|どちらも)/.test(sub) ? `ここまで${sub}` : sub);

/**
 * この先 3 日：明日・あさって・しあさってを並べ、それぞれ相手より高い・低いを矢印で（文と同じ判定の dirs から）。
 * 見出しに相手の名前（12/18 初見の予行：何と比べたかが分からなかった）。日の数は言わない（並びで見える）。印にできないときは文のまま。
 */
function AheadLine({ line, dirs, vsName, loading }: { line: string | null; dirs: readonly (1 | 0 | -1 | null)[] | undefined; vsName: string; loading: boolean }) {
  const days = line ? aheadDays(dirs) : null;
  if (!days) {
    return (
      <p className="ta-ahead" aria-busy={loading ? true : undefined}>
        {line}
      </p>
    );
  }
  return (
    <div className="ta-ahead ta-days">
      <span className="sr-only ta-say">{line}</span>
      <p aria-hidden="true" className="ta-ahead-lead">
        この先の最高の見込み（{vsName}と比べて）
      </p>
      <div aria-hidden="true" className="ta-day-row">
        {days.map((d) => (
          <span key={d.name} className="ta-day" data-dir={d.arrow || "none"}>
            <span className="ta-day-name">{d.name}</span>
            <span className="ta-day-v">
              {d.arrow && <span className="ta-arrow">{d.arrow}</span>}
              {d.word}
            </span>
          </span>
        ))}
      </div>
    </div>
  );
}
