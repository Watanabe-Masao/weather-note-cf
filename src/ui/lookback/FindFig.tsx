// この日の発見に付ける図（きのうの振り返り、docs/lookback.md 3 章）：記事ごとに、書く役が 1 つ選ぶ。
// table＝表、split＝全体を 2〜3 つに分けた量（時間の長さと並べる）、points＝同じ物差しの上の 2 点。
// 雨の split で一日（24 時間）を分けたときは、時間の帯を「1 時間ごとの雨の強さ」のますにする：
// 弱い雨は灰の濃淡、3mm 以上は雨の色（2026-12-26 渡辺さん「弱い雨の部分はグレースケールで色分けを」）。
import type { CSSProperties } from "react";
import type { LookbackArticle, LookbackFig } from "../../../shared/lookback";
import { figNumber } from "./figNumber";
import { LOOKBACK_WORDS as W } from "./words";

type Split = Extract<LookbackFig, { kind: "split" }>;
type Points = Extract<LookbackFig, { kind: "points" }>;

const share = (v: number, total: number) => (total > 0 ? Math.round((v / total) * 100) : 0);
const widthOf = (v: number, total: number): CSSProperties => ({ ["--lb-w" as string]: `${total > 0 ? (v / total) * 100 : 0}%` });

/** 1 時間の雨の段：0＝降っていない、1＝0.5mm に届かない、2＝1mm 未満、3＝3mm 未満、4＝5mm 未満、5＝5mm 以上。 */
export function rainClass(mm: number | null, trace: boolean): number {
  if (mm == null || mm <= 0) return trace ? 1 : 0;
  return mm < 1 ? 2 : mm < 3 ? 3 : mm < 5 ? 4 : 5;
}

function Bar({ cap, parts, total, text }: { cap: string; parts: number[]; total: number; text: (i: number) => string }) {
  return (
    <div className="lb-bar">
      <div className="lb-bar-cap">{cap}</div>
      <div className="lb-bar-track">
        {parts.map((v, i) => (
          <span key={i} className={`lb-part p${i}`} style={widthOf(v, total)} />
        ))}
      </div>
      <div className="lb-bar-nums">
        {parts.map((_, i) => (
          <span key={i}>{text(i)}</span>
        ))}
      </div>
    </div>
  );
}

function SplitFig({ fig, day }: { fig: Split; day: LookbackArticle["day"] }) {
  const total = fig.parts.reduce((s, p) => s + p.v, 0);
  const hours = fig.parts.reduce((s, p) => s + (p.hours ?? 0), 0);
  const amount = <Bar cap={W.splitAmount} parts={fig.parts.map((p) => p.v)} total={total} text={(i) => `${figNumber(fig.parts[i].v, fig.unit)}${fig.unit}（${share(fig.parts[i].v, total)}%）`} />;
  const hourText = (i: number) => `${fig.parts[i].hours}時間（${share(fig.parts[i].hours ?? 0, hours)}%）`;
  // 一日を 2 つに分けた雨：時間の帯を、1 時間ごとの雨の強さのますに。
  if (fig.unit === "mm" && hours === 24 && fig.parts.length === 2) {
    const cut = fig.parts[0].hours ?? 0;
    const cls = day.rain.map((v, i) => rainClass(v, day.trace[i]));
    const used = [...new Set(cls)].sort();
    return (
      <div className="lb-split rain">
        <div className="lb-bar">
          <div className="lb-bar-cap">{W.splitCells}</div>
          <div className="lb-cells">
            {cls.map((c, i) => (
              <span key={i} className={i === cut ? "cut" : undefined}>
                <i className={`lb-cell c${c}`} />
              </span>
            ))}
          </div>
          <div className="lb-bar-nums">
            {fig.parts.map((_, i) => (
              <span key={i}>{hourText(i)}</span>
            ))}
          </div>
        </div>
        {amount}
        <div className="lb-key">
          {used.map((c) => (
            <span key={c}>
              <i className={`lb-cell c${c}`} aria-hidden />
              {W.rainClass[c]}
            </span>
          ))}
        </div>
        <p className="lb-fig-note">{W.cutNote(cut, fig.parts[0].label, fig.parts[1].label)}</p>
      </div>
    );
  }
  return (
    <div className="lb-split">
      {hours > 0 && <Bar cap={W.splitHours} parts={fig.parts.map((p) => p.hours ?? 0)} total={hours} text={hourText} />}
      {amount}
      <div className="lb-key">
        {fig.parts.map((p, i) => (
          <span key={i}>
            <i className={`lb-part p${i}`} aria-hidden />
            {p.label}
          </span>
        ))}
      </div>
    </div>
  );
}

const PW = 320;
const P0 = 96;
const P1 = 288;

function PointsFig({ fig }: { fig: Points }) {
  const all = fig.items.flatMap((i) => [i.from, i.to]);
  const lo = Math.floor(Math.min(...all) - 2);
  const hi = Math.ceil(Math.max(...all) + 2);
  const X = (v: number) => P0 + ((v - lo) / (hi - lo)) * (P1 - P0);
  return (
    <div className="lb-points">
      {fig.items.map((it, i) => {
        // 字が重ならないよう、左の点の字は右寄せ、右の点の字は左寄せ。
        const left = it.from <= it.to ? "from" : "to";
        const anchor = (k: "from" | "to") => (k === left ? "end" : "start");
        const dx = (k: "from" | "to") => (k === left ? -2 : 2);
        return (
          <div key={i}>
            <div className="lb-bar-cap">{it.label}</div>
            <svg className="lb-fig" viewBox={`0 0 ${PW} 58`} role="img" aria-label={`${it.label}：${it.fromLabel} ${figNumber(it.from, fig.unit)}${fig.unit}、${it.toLabel} ${figNumber(it.to, fig.unit)}${fig.unit}`}>
              <line className="lb-base" x1={16} x2={PW - 16} y1={30} y2={30} />
              <line className="lb-pt-span" x1={X(it.from)} x2={X(it.to)} y1={30} y2={30} />
              <circle className="lb-pt-from" cx={X(it.from)} cy={30} r={5} />
              <circle className="lb-pt-to" cx={X(it.to)} cy={30} r={6} />
              <text className="lb-num" x={X(it.from) + dx("from")} y={16} textAnchor={anchor("from")}>{`${figNumber(it.from, fig.unit)}${fig.unit}`}</text>
              <text className="lb-num hot" x={X(it.to) + dx("to")} y={16} textAnchor={anchor("to")}>{`${figNumber(it.to, fig.unit)}${fig.unit}`}</text>
              <text className="lb-axis" x={X(it.from) - dx("from") * 2} y={50} textAnchor={anchor("from")}>
                {it.fromLabel}
              </text>
              <text className="lb-axis" x={X(it.to) - dx("to") * 2} y={50} textAnchor={anchor("to")}>
                {it.toLabel}
              </text>
            </svg>
          </div>
        );
      })}
    </div>
  );
}

/** 表。幅が足りないときは、表だけを横に送れる。1 列目は行の見出し。 */
export function LookbackTable({ cols, rows, label }: { cols: readonly string[]; rows: readonly (readonly string[])[]; label: string }) {
  return (
    <div className="lb-table">
      <div className="lb-table-scroll" tabIndex={0} role="group" aria-label={label}>
        <table>
          <thead>
            <tr>
              {cols.map((c, i) => (
                <th key={i} scope="col">
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i}>
                {r.map((c, j) => (j === 0 ? <th key={j} scope="row">{c}</th> : <td key={j}>{c}</td>))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function FindFig({ fig, day, label }: { fig: LookbackFig; day: LookbackArticle["day"]; label: string }) {
  if (fig.kind === "table") return <LookbackTable cols={fig.cols} rows={fig.rows} label={label} />;
  if (fig.kind === "split") return <SplitFig fig={fig} day={day} />;
  if (fig.kind === "points") return <PointsFig fig={fig} />;
  return null;
}
