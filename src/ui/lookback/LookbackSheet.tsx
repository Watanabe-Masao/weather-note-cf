// きのうの振り返りの記事の面（2026-12-26 渡辺さん：新しい構成）。順は docs/lookback.md 3 章：
// 題と書き出し → 4 つの数とこの日の位置 → 一日の空 → この日の発見 → 一日の流れ → 前の日の予報と比べると →
// 考えられること（仮説）→ これからへ → あとから足した一行 → 根拠の控え・見た記録（畳む）→ 出典と、作った AI。
// 文は記事のまま出す。数と図は、送る道具が材料から移した値で描く（ここでは計算し直さない。比べるだけ）。
import type { ReactNode } from "react";
import type { LookbackArticle } from "../../../shared/lookback";
import { formatNumber, NO_VALUE } from "../../../shared/numbers";
import { ModalSheet } from "../ModalSheet";
import { FactCard } from "../figures/FactCard";
import { DaySkyFigure, SkyKey } from "./DaySkyFigure";
import { ArticleData } from "./ArticleData";
import { PosFig } from "./PosFig";
import { FindFig, LookbackTable } from "./FindFig";
import { AxisKey, ForecastAxisFig, PrevFig } from "./SideFigs";
import { SketchFig } from "./SketchFig";
import { seaNotePlace } from "./seaNote";
import { SKY_WORD, LOOKBACK_WORDS as W } from "./words";
import "./lookback.css";

const f1 = (v: number | null) => (v == null ? NO_VALUE : formatNumber(v, 1));
const deg = (v: number | null, digits = 1) => (v == null ? NO_VALUE : `${formatNumber(v, digits)}${W.unit.temp}`);
/** 一日の最高・最低が、1 時間ごとの記録の端から、これ以上離れた日に一行を出す（℃）。 */
const GAP = 0.5;

const Num = ({ k, v, unit, tone }: { k: string; v: string; unit?: string; tone?: "hot" | "cold" }) => (
  <div className="dg-tile">
    <div className="lb-k">{k}</div>
    <div className={`lb-v${tone ? ` ${tone}` : ""}`}>
      {v}
      {unit && <small>{unit}</small>}
    </div>
  </div>
);

const Fold = ({ title, children }: { title: string; children: ReactNode }) => (
  <details className="lb-fold">
    <summary>{title}</summary>
    {children}
  </details>
);

const SeaNote = () => (
  <Fold title={W.seaNoteTitle}>
    {W.seaNote.map((t, i) => (
      <p key={i} className="lb-fig-note">
        {t}
      </p>
    ))}
  </Fold>
);

export function LookbackSheet({ article: a, dateLabel, onClose }: { article: LookbackArticle; dateLabel: string; onClose: () => void }) {
  const temps = a.day.temp.filter((v): v is number => v != null);
  const hourMax = temps.length ? Math.max(...temps) : null;
  const hourMin = temps.length ? Math.min(...temps) : null;
  const gaps = [
    a.nums.max != null && hourMax != null && a.nums.max - hourMax >= GAP ? W.gapMax(a.nums.max, hourMax) : null,
    a.nums.min != null && hourMin != null && hourMin - a.nums.min >= GAP ? W.gapMin(a.nums.min, hourMin) : null,
  ].filter((x): x is string => x != null);
  const fc = a.forecast;
  const th = a.thinking;
  const sea = seaNotePlace(a);
  return (
    <ModalSheet title={`${dateLabel}${W.sheetTitle}`} label={`${dateLabel}${W.sheetTitle}`} onClose={onClose} className="lb-sheet">
      <p className="lb-head">{a.title}</p>
      <p className="lb-lead">{a.lead}</p>
      <div className="lb-nums">
        <Num k={W.nums.max} v={f1(a.nums.max)} unit={W.unit.temp} tone="hot" />
        <Num k={W.nums.min} v={f1(a.nums.min)} unit={W.unit.temp} tone="cold" />
        <Num k={W.nums.sun} v={f1(a.nums.sun)} unit={W.unit.sun} />
        {a.nums.dry ? <Num k={W.nums.rain} v={W.dry} /> : <Num k={W.nums.rain} v={f1(a.nums.rain)} unit={W.unit.rain} />}
      </div>
      {gaps.length > 0 && <p className="lb-gap">{gaps.join("")}</p>}
      {a.pos && <p className="lb-pos">{a.pos}</p>}
      {sea === "top" && <SeaNote />}
      {a.posFig && <PosFig fig={a.posFig} />}
      <FactCard wide label={W.figure} answer={null} figure={<DaySkyFigure day={a.day} />} basis={<SkyKey day={a.day} full />} note={W.figureNote} />
      <FactCard wide label={W.find} answer={null}>
        <div className="lb-sec">
          <h4>{a.find.h}</h4>
          {a.find.p.map((t, i) => (
            <p key={i}>{t}</p>
          ))}
          <FindFig fig={a.find.fig} day={a.day} label={a.find.h} />
          {a.find.note && <p className="lb-fig-note">{a.find.note}</p>}
          {sea === "find" && <SeaNote />}
        </div>
      </FactCard>
      <FactCard wide label={W.flow} answer={null}>
        <div className="lb-sec">
          {a.flow.map((s, i) => (
            <div key={i}>
              <h4>{s.h}</h4>
              <p>{s.p}</p>
            </div>
          ))}
          {sea === "flow" && <SeaNote />}
        </div>
      </FactCard>
      {a.prev && a.nums.max != null && a.nums.min != null && (
        <FactCard wide label={W.prevTitle} answer={null} figure={<PrevFig prev={a.prev} max={a.nums.max} min={a.nums.min} />} basis={`${a.prev.band ? W.prevBand(a.prev.band[0], a.prev.band[1]) : ""}${W.prevNote(a.prev.minAt, a.prev.maxAt)}`} />
      )}
      {fc && (
        <FactCard wide label={W.forecast} answer={null}>
          <div className="lb-sec">
            <blockquote className="lb-quote">
              <span>{W.forecastQuote(fc.issued)}</span>
              {fc.text}
            </blockquote>
            <p>{fc.p}</p>
            {sea === "forecast" && <SeaNote />}
            {fc.axis && (
              <>
                <ForecastAxisFig fc={fc} day={a.day} />
                <SkyKey day={a.day} fc={fc} />
                <AxisKey fc={fc} day={a.day} />
                <p className="lb-fig-note">{a.day.temp0 === undefined ? W.axisNote : W.axisNote + W.axisNote0}</p>
              </>
            )}
            <LookbackTable
              label={W.forecast}
              cols={["", W.cmp.fc, W.cmp.day, W.cmp.same]}
              rows={[
                [W.cmp.max, deg(fc.max, 0), deg(a.nums.max), deg(fc.sameMax)],
                [W.cmp.min, deg(fc.min, 0), deg(a.nums.min), deg(fc.sameMin)],
              ]}
            />
            {fc.three.length > 0 && (
              <Fold title={W.three}>
                <LookbackTable
                  label={W.three}
                  cols={W.threeCols}
                  rows={fc.three.map((t) => [
                    `${t.h}〜${t.h + 3}時`,
                    t.sky,
                    a.day.sky
                      .slice(t.h, t.h + 3)
                      .map((s) => (s ? SKY_WORD[s] : NO_VALUE))
                      .join("・"),
                    t.wind,
                  ])}
                />
              </Fold>
            )}
          </div>
        </FactCard>
      )}
      {th && (
        <FactCard wide label={W.thinking} tag={<span className="lb-kind">{W.thinkingTag}</span>} answer={null}>
          <div className="lb-sec lb-think">
            <h4>{th.q}</h4>
            {th.sketch && <SketchFig sketch={th.sketch} />}
            <dl>
              <dt>{W.idea}</dt>
              <dd>{th.idea}</dd>
              <dt>{W.against}</dt>
              <dd>{th.against}</dd>
              <dt>{W.unknown}</dt>
              <dd>{th.unknown}</dd>
            </dl>
            {sea === "thinking" && <SeaNote />}
          </div>
        </FactCard>
      )}
      {a.ahead && (
        <FactCard wide label={W.ahead} tag={<span className="lb-kind">{W.aheadWrote(a.ahead.wrote)}</span>} answer={null}>
          <div className="lb-sec lb-ahead">
            <dl>
              {a.ahead.facts.map((f, i) => (
                <div key={i}>
                  <dt>{f.k}</dt>
                  <dd>
                    <b>{f.w}</b>
                    {f.p}
                  </dd>
                </div>
              ))}
            </dl>
            <div className="lb-ahead-note">
              <h4>
                {W.aheadNote}
                <span className="lb-kind">{W.aheadNoteTag}</span>
              </h4>
              <p>{a.ahead.note}</p>
            </div>
            {sea === "ahead" && <SeaNote />}
            {a.ahead.fc && (
              <>
                <p>{W.aheadFc(a.ahead.fc.issued, a.ahead.fc.text)}</p>
                <p className="lb-fig-note">{W.aheadSrc}</p>
              </>
            )}
          </div>
        </FactCard>
      )}
      {a.after && (
        <p className="lb-after">
          <span>{W.after}</span>
          {a.after}
        </p>
      )}
      {a.memo.length > 0 && (
        <Fold title={W.memo}>
          <ul className="lb-list">
            {a.memo.map((t, i) => (
              <li key={i}>{t}</li>
            ))}
          </ul>
        </Fold>
      )}
      {a.data && <ArticleData data={a.data} />}
      <p className="lb-note">{W.source}</p>
      {a.by && (
        <dl className="lb-by" aria-label={W.by}>
          <dt>{W.by}</dt>
          <dd>
            <span>{W.byWrite}</span>
            {a.by.write}
          </dd>
          <dd>
            <span>{W.byReview}</span>
            {a.by.review}
          </dd>
          {a.by.read && (
            <dd>
              <span>{W.byRead}</span>
              {a.by.read}
            </dd>
          )}
        </dl>
      )}
    </ModalSheet>
  );
}
