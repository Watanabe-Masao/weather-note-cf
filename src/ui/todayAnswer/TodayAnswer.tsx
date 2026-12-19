// 今日の答え（段3 の 1 つ目、案 A）：今日を比べ方の相手（はじめは前年の同じ日付。12/18 渡辺さん「比べ方に合わせてください」）と比べた最高・最低・降水。
// 置き場所は「今日」のページ（src/ui/TodayPage.tsx、アプリの入り口。12/18 渡辺さん「比較、1日とは別ページにしてそこを入り口に」）。1日・比較の画面には載せない。
// 文は src/todayAnswer.ts（日のグラフ・比べのまとめと同じ関数）。見た目は矢印の 3 枠（12/18 渡辺さん 案 B、./tiles.ts が文から作る。読み上げは文のまま）。下に 1 行、この先 3 日の答え（段3 の 2 つ目、12/17 案 A、src/aheadAnswer.ts）。
// 12/18 夜（渡辺さんの参考の質感、見本2 を選んだ）：上に大きな一言、札の中に今年と相手の点（間の線＝差）、この先も日ごとに点、下に凡例 1 行。図は答えと同じ問い（今年と相手）だけ。面はカードの決まり（沈んだ面・角 md）、線・文字・余白はトークン。
import { useEffect } from "react";
import { formatNumber } from "../../../shared/numbers";
import { num } from "../../design/format";
import { Priority } from "../../data/plan";
import type { WeatherStore } from "../../data/store";
import { aheadAnswer, aheadPairs } from "../../aheadAnswer";
import { sameDateBack } from "../../../shared/prevYear";
import type { CompareMode } from "../../compare";
import { aheadVsName, todayAnswer, todayVs } from "../../todayAnswer";
import { restTempFor } from "../restTemp";
import { aheadDays, answerTile, axisOf, headlineOf, pairLayout, tileValue, type Tile } from "./tiles";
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
  const headline = ans.loading || ans.none ? null : headlineOf(ans.lines);
  const tiles = ans.loading || ans.none ? [] : ans.lines.map((say) => ({ say, t: answerTile(say) }));
  const partnerVal = (t: Tile | null) => (t?.key ? num(b?.row?.[t.key]) : null);
  const aheadVals = pairs.map((p) => ({ a: num(store.getDay(station, p.day).row?.max), b: p.partner ? num(store.getDay(station, p.partner).row?.max) : null }));
  // 気温の札（最高・最低）は同じ目盛り：点の離れ具合で、どちらの差が大きいかも見て比べられるように。
  const tempScale = axisOf(tiles.flatMap(({ t }) => (t && (t.key === "max" || t.key === "min") ? [tileValue(t, partnerVal(t)), partnerVal(t)] : [])), 2);
  return (
    <section className="today-answer" aria-label="今日の答え" aria-busy={ans.loading ? true : undefined}>
      <p className="ta-head">{ans.head}</p>
      {headline && (
        <p className="ta-headline" aria-hidden="true">
          {/* 折り返しは読点のところで（「ここま／で低い」と切れないように、句ごとに折らない塊にする） */}
          {headline.split(/(?<=、)/).map((part) => (
            <span key={part} className="ta-headline-part">
              {part}
            </span>
          ))}
        </p>
      )}
      {ans.loading ? (
        <ul className="ta-tiles ta-wait" />
      ) : ans.none ? (
        <p className="ta-none">{ans.none}</p>
      ) : (
        <ul className="ta-tiles">
          {tiles.map(({ say, t }) => (
            <AnswerTile key={say} say={say} t={t} partner={partnerVal(t)} scale={t?.key === "rain" ? null : tempScale} />
          ))}
        </ul>
      )}
      {/* 読み込み中も 1 行の場所を取っておく（あとから出て表が下に動かないように） */}
      <AheadLine line={ahead.line} dirs={ahead.dirs} vals={aheadVals} vsName={aheadName} loading={!!ahead.loading} />
      {!ans.loading && !ans.none && (
        <p className="ta-legend" aria-hidden="true">
          <span>
            <i className="ta-key ta-key-a" />
            今年
          </span>
          <span>
            <i className="ta-key ta-key-b" />
            {aheadName}
          </span>
        </p>
      )}
    </section>
  );
}

/**
 * 項目ごとの札：1日の概要と同じ沈んだ面の札（.dg-tile、12/18 渡辺さん「デザインはちゃんと揃えてください」）。
 * 項目名（項目の色）・矢印と数・言葉・添え書き。読み上げは文（sr-only）、見える部品は読み上げない。
 */
function AnswerTile({ say, t, partner, scale }: { say: string; t: Tile | null; partner: number | null; scale: { lo: number; hi: number } | null }) {
  if (!t) return <li className="ta-tile ta-plain">{say}</li>;
  const a = tileValue(t, partner);
  // 降水は 0 からの目盛り（量なので、0 の位置に意味がある）。
  const sc = t.key === "rain" ? (a != null && partner != null ? axisOf([a, partner], 0.15, true) : null) : scale;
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
        {a != null && partner != null && sc && <PairBar a={a} b={partner} lo={sc.lo} hi={sc.hi} />}
        <small className="dg-s">{subOf(t.label, t.sub)}</small>
        {t.note && <small className="dg-s">{t.note}</small>}
      </div>
    </li>
  );
}

/** 札の中の 1 本の目盛り：今年（項目の色の点）と相手（白抜きの点）。間の線の長さが差（差には色を付けない、design-system 2.1）。数は点の下。 */
export function PairBar({ a, b, lo, hi }: { a: number; b: number; lo: number; hi: number }) {
  const { pa, pb, la, lb, gapLeft, gapWidth } = pairLayout(a, b, lo, hi);
  return (
    <span className="ta-pair">
      <span className="ta-pair-track" />
      <span className="ta-pair-gap" style={{ left: `${gapLeft}%`, width: `${gapWidth}%` }} />
      <span className="ta-pair-dot ta-key-b" style={{ left: `${pb}%` }} />
      <span className="ta-pair-dot ta-key-a" style={{ left: `${pa}%` }} />
      <span className="ta-pair-n ta-pair-nb" style={{ left: `${lb}%` }}>
        {formatNumber(b, 1)}
      </span>
      <span className="ta-pair-n ta-pair-na" style={{ left: `${la}%` }}>
        {formatNumber(a, 1)}
      </span>
    </span>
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
 * 日ごとに今年と相手の最高の点を縦に（3 日で同じ目盛り、間の線＝差。12/18 夜 見本2）。
 */
function AheadLine({ line, dirs, vals, vsName, loading }: { line: string | null; dirs: readonly (1 | 0 | -1 | null)[] | undefined; vals: { a: number | null; b: number | null }[]; vsName: string; loading: boolean }) {
  const days = line ? aheadDays(dirs) : null;
  if (!days) {
    return (
      <p className="ta-ahead" aria-busy={loading ? true : undefined}>
        {line}
      </p>
    );
  }
  const { lo, hi } = axisOf(vals.flatMap((q) => [q.a, q.b]), 1) ?? { lo: 0, hi: 1 };
  const H = 46;
  const y = (v: number) => 6 + (1 - (v - lo) / (hi - lo || 1)) * (H - 12);
  return (
    <div className="ta-ahead ta-days">
      <span className="sr-only ta-say">{line}</span>
      <p aria-hidden="true" className="ta-ahead-lead">
        この先の最高（{vsName}と比べて）
      </p>
      <div aria-hidden="true" className="ta-day-row">
        {days.map((d, i) => {
          const q = vals[i];
          return (
            <span key={d.name} className="ta-day" data-dir={d.arrow || "none"}>
              <span className="ta-day-name">{d.name}</span>
              {q?.a != null && q.b != null && (
                <svg viewBox={`0 0 40 ${H}`} className="ta-day-fig">
                  <line x1="20" x2="20" y1={y(q.a)} y2={y(q.b)} className="ta-fig-gap" />
                  <circle cx="20" cy={y(q.b)} r="3.6" className="ta-fig-b" />
                  <circle cx="20" cy={y(q.a)} r="4" className="ta-fig-a" />
                </svg>
              )}
              <span className="ta-day-v">
                {d.arrow && <span className="ta-arrow">{d.arrow}</span>}
                {d.word}
              </span>
            </span>
          );
        })}
      </div>
    </div>
  );
}
