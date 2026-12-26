// きのうの振り返りの記事の面（2026-12-26 渡辺さん：見本の形で）。順は docs/lookback.md 3 章：題 → 2 つの数 → 一日の空と気温 →
// 一文 → 一日を時刻で追う → 予報との関係 → こう考えると、つじつまが合う → あとから足した一行。文は記事のまま出す。
import type { LookbackArticle, LookbackSection, LookbackTable } from "../../../shared/lookback";
import { ModalSheet } from "../ModalSheet";
import { FactCard } from "../figures/FactCard";
import { DaySkyFigure, SkyKey } from "./DaySkyFigure";
import { HourRows } from "./HourRows";
import { LOOKBACK_WORDS as W } from "./words";
import "./lookback.css";

/** 節に付ける表。幅が足りないときは、表だけを横に送れる。1 列目は行の見出し。 */
const Table = ({ t }: { t: LookbackTable }) => (
  <figure className="lb-table">
    <figcaption>{t.h}</figcaption>
    <div className="lb-table-scroll" tabIndex={0} role="group" aria-label={t.h}>
      <table>
        <thead>
          <tr>
            {t.cols.map((c, i) => (
              <th key={i} scope="col">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {t.rows.map((r, i) => (
            <tr key={i}>
              {r.map((c, j) => (j === 0 ? <th key={j} scope="row">{c}</th> : <td key={j}>{c}</td>))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
    {t.note && <p className="lb-table-note">{t.note}</p>}
  </figure>
);

/** 節。fold のときは、見出しだけを出して、押すと本文が開く（予報との関係：見出しが結論、本文はくわしい数）。 */
const Sections = ({ items, fold = false }: { items: LookbackSection[]; fold?: boolean }) => (
  <>
    {items.map((s, i) => {
      const body = (
        <>
          {s.p.map((t, j) => (
            <p key={j}>{t}</p>
          ))}
          {s.table && <Table t={s.table} />}
        </>
      );
      return fold ? (
        <details key={i} className="lb-fold">
          <summary>{s.h}</summary>
          {body}
        </details>
      ) : (
        <div key={i}>
          <h4>{s.h}</h4>
          {body}
        </div>
      );
    })}
  </>
);

export function LookbackSheet({ article: a, dateLabel, onClose }: { article: LookbackArticle; dateLabel: string; onClose: () => void }) {
  return (
    <ModalSheet title={`${dateLabel}${W.sheetTitle}`} label={`${dateLabel}${W.sheetTitle}`} onClose={onClose} className="lb-sheet">
      <p className="lb-head">
        {a.title.map((t, i) => (
          <span key={i}>
            {i > 0 && <br />}
            {t}
          </span>
        ))}
      </p>
      {a.pair.length > 0 && (
        <div className="lb-pairs">
          {a.pair.map(([k, v, sub], i) => (
            <div key={i} className="dg-tile">
              <div className="lb-k">{k}</div>
              <div className="lb-v">{v}</div>
              <div className="lb-sub">{sub}</div>
            </div>
          ))}
        </div>
      )}
      <FactCard wide label={W.figure} answer={null} figure={<DaySkyFigure day={a.day} />} basis={<SkyKey sky={a.day.sky} />} note={W.figureNote} />
      <p className="lb-lead">{a.line}</p>
      {a.sections.length > 0 && (
        <FactCard wide label={W.byHour} answer={null}>
          <div className="lb-sec">
            <Sections items={a.sections} />
          </div>
        </FactCard>
      )}
      {a.day.rows && a.day.rows.length > 0 && <FactCard wide label={W.rows} answer={null} figure={<HourRows day={a.day} />} note={W.rowsNote} />}
      {a.forecast && (
        <FactCard wide label={W.forecast} answer={null}>
          <div className="lb-sec">
            <p>{a.forecast.lead}</p>
            <Sections items={a.forecast.sections} fold />
          </div>
        </FactCard>
      )}
      {a.thinking && a.thinking.length > 0 && (
        <FactCard wide label={W.thinking} answer={null} note={W.thinkingNote}>
          <div className="lb-sec">
            {a.thinking.map((t, i) => (
              <p key={i}>{t}</p>
            ))}
          </div>
        </FactCard>
      )}
      {a.after && <p className="lb-after">{a.after}</p>}
      <p className="lb-note">{W.source}</p>
    </ModalSheet>
  );
}
