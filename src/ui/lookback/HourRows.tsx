// 1 時間ごとの記録（きのうの振り返り、docs/lookback.md 9 章「説明と図をつなぐ」）：本文が主役にした要素を、同じ時刻の軸で
// 縦に並べる。いちばん上は空の帯（上の図と同じ）。段は記事ごとに選んだ物だけ（shared/lookback.ts の day.rows）。
// 線の段（露点・湿度・気圧）は、いちばん高い値と低い値だけに数を置く。棒の段（日照・風）は、いちばん大きい値だけ。
// 風の向きは 3 時間ごと（2 時・5 時 … 23 時）に書く（字が重ならない間隔）。
import type { LookbackArticle, LookbackRow, LookbackRowKey } from "../../../shared/lookback";
import { LOOKBACK_WORDS as W } from "./words";

const WIDTH = 320;
const CELL = WIDTH / 24;
const BAND = 12;
const TITLE = 14;
const PLOT = 26;
const NUM = 12;
const GAP = 14;
const DIR = 13;

const BARS: readonly LookbackRowKey[] = ["sun", "wind"];
const DIGITS: Record<LookbackRowKey, number> = { sun: 1, dew: 1, hum: 0, wind: 1, pres: 1 };
const x = (i: number) => i * CELL + CELL / 2;
const edge = (i: number) => (i < 2 ? "start" : i > 21 ? "end" : "middle");

/** 段 1 つの高さ（題・数の余白・図・風の向きの行）。 */
function heightOf(r: LookbackRow): number {
  // 棒の段で、どの時刻も 0 の日（日照が無い日など）は、題と「0.0」だけの 1 行にする。
  if (BARS.includes(r.key) && !r.v.some((v) => v != null && v > 0)) return TITLE;
  return TITLE + NUM + PLOT + (BARS.includes(r.key) ? 0 : NUM) + (r.key === "wind" && r.dir ? DIR : 0);
}

function Row({ row, top }: { row: LookbackRow; top: number }) {
  const vals = row.v.filter((v): v is number => v != null);
  if (vals.length === 0) return null;
  const hi = Math.max(...vals);
  const lo = Math.min(...vals);
  const iHi = row.v.indexOf(hi);
  const iLo = row.v.lastIndexOf(lo);
  const plotTop = top + TITLE + NUM;
  const say = (v: number) => v.toFixed(DIGITS[row.key]);
  const bars = BARS.includes(row.key);
  if (bars && hi <= 0)
    return (
      <g className={`lb-row ${row.key}`}>
        <text className="lb-axis" x={0} y={top + TITLE - 4}>
          {W.rowName[row.key]}
        </text>
        <text className="lb-num" x={WIDTH} y={top + TITLE - 4} textAnchor="end">
          {say(0)}
        </text>
      </g>
    );
  const full = Math.max(hi, 0) || 1;
  const span = Math.max(hi - lo, 0) || 1;
  const y = (v: number) => (bars ? plotTop + PLOT - (Math.max(v, 0) / full) * PLOT : plotTop + PLOT - ((v - lo) / span) * PLOT);
  const lines: string[] = [];
  let cur: string[] = [];
  if (!bars) {
    row.v.forEach((v, i) => {
      if (v == null) {
        if (cur.length > 1) lines.push(cur.join(" "));
        cur = [];
      } else cur.push(`${x(i).toFixed(1)},${y(v).toFixed(1)}`);
    });
    if (cur.length > 1) lines.push(cur.join(" "));
  }
  return (
    <g className={`lb-row ${row.key}`}>
      <text className="lb-axis" x={0} y={top + TITLE - 4}>
        {W.rowName[row.key]}
      </text>
      {bars
        ? row.v.map((v, i) => (v != null && v > 0 ? <rect key={i} className="lb-bar" x={i * CELL + 2} y={y(v)} width={CELL - 4} height={plotTop + PLOT - y(v)} /> : null))
        : lines.map((p, i) => <polyline key={i} className="lb-line" points={p} />)}
      {(!bars || hi > 0) && <text className="lb-num" x={x(iHi)} y={y(hi) - 4} textAnchor={edge(iHi)}>{say(hi)}</text>}
      {!bars && iLo !== iHi && lo !== hi && <text className="lb-num" x={x(iLo)} y={y(lo) + NUM} textAnchor={edge(iLo)}>{say(lo)}</text>}
      {bars && <line className="lb-base" x1={0} x2={WIDTH} y1={plotTop + PLOT + 0.5} y2={plotTop + PLOT + 0.5} />}
      {row.key === "wind" &&
        row.dir &&
        row.dir.map((d, i) =>
          d != null && i % 3 === 1 ? (
            <text key={i} className="lb-axis" x={x(i)} y={plotTop + PLOT + DIR - 1} textAnchor="middle">
              {d}
            </text>
          ) : null,
        )}
    </g>
  );
}

export function HourRows({ day }: { day: LookbackArticle["day"] }) {
  const rows = (day.rows ?? []).filter((r) => r.v.some((v) => v != null));
  if (rows.length === 0) return null;
  let top = BAND + GAP;
  const tops = rows.map((r) => {
    const at = top;
    top += heightOf(r) + GAP;
    return at;
  });
  const H = top + 2;
  const label = `${W.rows}：${rows
    .map((r) => {
      const vals = r.v.filter((v): v is number => v != null);
      return `${W.rowName[r.key]} ${Math.min(...vals).toFixed(DIGITS[r.key])}から${Math.max(...vals).toFixed(DIGITS[r.key])}`;
    })
    .join("、")}`;
  return (
    <svg className="lb-fig lb-rows" viewBox={`0 0 ${WIDTH} ${H}`} role="img" aria-label={label}>
      {day.sky.map((s, i) =>
        s == null ? (
          <rect key={i} className="lb-sky none" x={i * CELL + 1} y={0} width={CELL - 2} height={BAND} />
        ) : (
          <rect key={i} className={`lb-sky ${s}${s === "clear" && (i < 6 || i >= 18) ? " night" : ""}`} x={i * CELL + 1} y={0} width={CELL - 2} height={BAND} />
        ),
      )}
      {rows.map((r, i) => (
        <Row key={r.key} row={r} top={tops[i] ?? 0} />
      ))}
      <text className="lb-axis" x={0} y={H - 2}>
        1時
      </text>
      <text className="lb-axis" x={WIDTH / 2} y={H - 2} textAnchor="middle">
        12時
      </text>
      <text className="lb-axis" x={WIDTH} y={H - 2} textAnchor="end">
        24時
      </text>
    </svg>
  );
}
