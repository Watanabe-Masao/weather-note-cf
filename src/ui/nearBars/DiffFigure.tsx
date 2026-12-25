// ひと目の気温の差の棒の図（12/18 渡辺さん 案A「差の棒にそろえる」）：最高（NearBars、X1）と最低・平均（DayDiffBars、日の値）が同じ形で描く。
// 真ん中の線が見ている日（線の上に名前と値）。相手ごとに 1 行：左に名前と何の値か、差は「その日 − 見ている日」で、右に伸びれば高い日・左は低い日。
// 差は言葉 1 つ（主語はその日：「1.9℃高い」。符号で言わない、V09）。色は向き（高い＝DATA.hot、低い＝DATA.cold）、予報は斜線。
import { type ReactNode, useId } from "react";
import type { Said } from "../../../shared/said";
import { DATA } from "../../design/tokens";
import { joined } from "../DiffText";
import { SaidText } from "../SaidText";

export interface DiffRow {
  key: string;
  /** 相手の名前（「昨日」など。「（予報）」は付けない：何の値かは sub で言う）。 */
  name: string;
  /** 何の値か（「14時まで 18.2」「予報 8.0」など）。 */
  sub: Said;
  /** その日 − 見ている日（見せる桁に丸めた値どうしの差）。出せないときは null。 */
  d: number | null;
  /** 差の言葉（d が null のときは出せないわけ）。 */
  word: ReactNode;
  /** 予報（斜線）。 */
  fc: boolean;
}

const W = 340;
const ROW_H = 36;
/** 真ん中の線（左は名前の欄）と、差の棒のいちばん長い長さ（両側に差の数の文字の場所を残す）。 */
const MID = 212;
const MAX_LEN = 44;
/** 棒のいちばん長い長さに当たる差。いちばん大きい差が端に収まるよう縮める（3℃ より小さい差は 3℃ の幅で描く）。描くための値で、文には出さない。 */
const span = (rows: DiffRow[]) => rows.reduce((m, r) => (Math.abs(r.d ?? 0) > m ? Math.abs(r.d!) : m), 3);

/** label は読み上げの名前（読点でつなぐ）。文を描く部品（SaidText）で書くので、隠した要素に置いて指す。 */
export function DiffFigure({ id, caption, here, hereValue, rows, label, children }: { id: string; caption: ReactNode; here: Said; hereValue: Said | null; rows: DiffRow[]; label: readonly ReactNode[]; children?: ReactNode }) {
  const labelId = useId();
  const k = MAX_LEN / span(rows);
  // 線の上は名前と値の 2 行（値が無ければ名前だけ）。
  const top = hereValue ? 30 : 18;
  const H = top + ROW_H * rows.length + 14;
  return (
    <figure className="nb">
      <figcaption className="ds-note">{caption}</figcaption>
      <span id={labelId} hidden>
        {joined(label, "、")}
      </span>
      <svg viewBox={`0 0 ${W} ${H}`} className="dg-chart" role="img" aria-labelledby={labelId}>
        <defs>
          <pattern id={`nb-hatch-${id}`} width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <line x1="0" y1="0" x2="0" y2="5" stroke={DATA.hot} className="dg-hatch" />
          </pattern>
        </defs>
        <line x1={MID} x2={MID} y1={top - 6} y2={H - 10} className="nb-mid" />
        <text x={MID} y={hereValue ? top - 20 : top - 8} textAnchor="middle" className="chart-tick nb-here">
          <SaidText said={here} />
        </text>
        {hereValue && (
          <text x={MID} y={top - 8} textAnchor="middle" className="chart-tick nb-here nb-here-v">
            <SaidText said={hereValue} />
          </text>
        )}
        {rows.map((r, i) => {
          const y = top + i * ROW_H;
          const d = r.d;
          const color = d == null ? undefined : d > 0 ? DATA.hot : d < 0 ? DATA.cold : undefined;
          const len = d == null ? 0 : Math.abs(d) * k;
          const x0 = d != null && d < 0 ? MID - len : MID;
          return (
            <g key={r.key} data-who={r.key} data-fc={r.fc ? "1" : undefined}>
              <text x={4} y={y + 10} className="nb-who">
                {r.name}
              </text>
              <text x={4} y={y + 22} className="chart-tick">
                <SaidText said={r.sub} />
              </text>
              {d != null && len > 0 && <rect x={x0} y={y + 2} width={len} height={18} fill={r.fc ? `url(#nb-hatch-${id})` : color} stroke={color} className="nb-bar" />}
              {/* 予報の行は 2 段目（「予報 9.0（今日の予報 18）」）が長いので、左に出る差の数は名前の段に置く（重なりをさける）。 */}
              <text x={d == null ? MID + 8 : d > 0 ? MID + len + 6 : d < 0 ? MID - len - 6 : MID + 8} y={y + (r.fc && d != null && d < 0 ? 10 : 15)} textAnchor={d != null && d < 0 ? "end" : "start"} className={d == null ? "chart-tick" : "nb-d"} style={color ? { fill: color } : undefined}>
                {r.word}
              </text>
            </g>
          );
        })}
      </svg>
      {children}
    </figure>
  );
}
