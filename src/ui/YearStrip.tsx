// 年の並び（季節の歩みの中、12/11 渡辺さん 見本 v6 で OK）：1978 年からの各年を、今年と同じ日々の「平年との差の平均」で 1 列に並べる。
// 今年は色の大きな点、比べている年は輪。点を押すと、その年が比べる年になる。順位の言葉は出さない（位置だけ）。
// 並べるのは、同じ日々が全部そろった年だけ（欠け・資料不足のある年は外して数を添える。箱をそろえる：shared/seasonWalk.ts）。
import { formatNumber } from "../../shared/numbers";
import { INS_BIT, type SeasonHistoryResponse } from "../../shared/seasonHistory";
import { dateIn, type SeasonDay, yearStats } from "../../shared/seasonWalk";
import { NORMAL_SPREAD } from "../../shared/normalSpread";
import { r1, spreadRefAt } from "./tempStanding";
import type { Normals } from "../data/normals";

type TempKey = "max" | "min" | "temp";
const W = 340;
const H = 96;
const L = 10;
const R = 10;
const md = (s: string) => `${+s.slice(0, 2)}/${+s.slice(3)}`;
const sg = (v: number) => `${v >= 0 ? "+" : "−"}${formatNumber(Math.abs(v), 1)}℃`;

export function YearStrip({
  history,
  loading,
  station,
  tk,
  grid,
  endIdx,
  startMonth,
  baseYear,
  baseGap,
  cmpYear,
  color,
  normals,
  onPick,
}: {
  history: SeasonHistoryResponse | null;
  loading: boolean;
  station: string;
  tk: TempKey;
  grid: string[];
  endIdx: number;
  startMonth: 12 | 3 | 6 | 9;
  baseYear: number;
  baseGap: number | null;
  cmpYear: number;
  color: string;
  normals: Normals;
  onPick: (year: number) => void;
}) {
  if (!history?.supported || !history.years?.length) {
    return <p className="sw-foot">年の並び：{loading ? "読み込んでいます" : "1978 年からの記録をサーバーにそろえているところです（数日かかります）"}</p>;
  }
  const bit = INS_BIT[tk];
  const col = tk === "max" ? 1 : tk === "min" ? 2 : 3;
  const mds = grid.slice(0, endIdx + 1);
  const points: { year: number; gap: number }[] = [];
  let skipped = 0;
  for (const y of history.years) {
    if (y.year >= baseYear) continue;
    const by = new Map(y.days.map((d) => [d[0], d]));
    const days: SeasonDay[] = [];
    let need = 0;
    for (const md of mds) {
      const date = dateIn(y.year, startMonth, md);
      if (!date) continue; // その年に無い 2/29
      need++;
      const d = by.get(md);
      const v = d ? (d[col] as number | null) : null;
      const n = normals.days.get(md)?.[tk];
      days.push({ md, v: v == null ? null : r1(v), n: n == null ? null : r1(n), p: spreadRefAt(NORMAL_SPREAD, station, tk, date)?.p ?? null, ins: d ? (d[4] & bit) !== 0 || undefined : undefined });
    }
    const s = yearStats(days);
    if (s.gap == null || s.days < need) {
      skipped++;
      continue;
    }
    points.push({ year: y.year, gap: s.gap });
  }
  const all = [...points.map((p) => p.gap), ...(baseGap != null ? [baseGap] : [])];
  const span = Math.max(2, Math.ceil(Math.max(...all.map(Math.abs), 0)));
  const x = (v: number) => L + ((W - L - R) * (v + span)) / (2 * span);
  const bins = new Map<number, number>();
  const stacked = points.map((p) => {
    const b = Math.round(p.gap / 0.25);
    const k = bins.get(b) ?? 0;
    bins.set(b, k + 1);
    return { ...p, k };
  });
  // 積み上げが「今年」の字（上端）に届くときは、点の間を詰める
  const maxK = Math.max(0, ...stacked.map((p) => p.k));
  const step = maxK > 0 ? Math.min(7, 44 / maxK) : 7;
  const placed = stacked.map((p) => ({ ...p, cy: 70 - p.k * step }));
  const sel = points.find((p) => p.year === cmpYear);
  const ticks: number[] = [];
  for (let v = -span; v <= span; v++) ticks.push(v);
  const first = points.length ? Math.min(...points.map((p) => p.year)) : null;
  return (
    <figure className="sw-fig" style={{ ["--c" as string]: color }}>
      <figcaption>
        <b>年の並び</b>{" "}
        <small>
          同じ {md(grid[0])}〜{md(grid[endIdx])} の平年との差。点を押すとその年と比べる
        </small>
      </figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${first ?? ""}年からの各年の、同じ日々の平年との差の並び`}>
        <line className="sw-normal" x1={x(0)} x2={x(0)} y1={6} y2={74} />
        {ticks.map((v) => (
          <text key={v} className="sw-ax" x={x(v)} y={90} textAnchor="middle">
            {v > 0 ? `+${v}` : v < 0 ? `−${-v}` : "0"}
          </text>
        ))}
        {placed.map((p) => (
          <circle key={`hit${p.year}`} className="sw-yr-hit" cx={x(p.gap)} cy={p.cy} r={7} onClick={() => onPick(p.year)} />
        ))}
        {placed.map((p) => (
          <circle
            key={p.year}
            className={p.year === cmpYear ? "sw-yr on" : "sw-yr"}
            cx={x(p.gap)}
            cy={p.cy}
            r={p.year === cmpYear ? 4.2 : 2.8}
            onClick={() => onPick(p.year)}
          >
            <title>{`${p.year}年 ${sg(p.gap)}`}</title>
          </circle>
        ))}
        {baseGap != null && (
          <g>
            <circle className="sw-dot" cx={x(baseGap)} cy={14} r={5} />
            <line className="sw-today" x1={x(baseGap)} x2={x(baseGap)} y1={19} y2={74} />
            <text className="sw-ax" x={x(baseGap) + (baseGap > 0 ? -8 : 8)} y={17} textAnchor={baseGap > 0 ? "end" : "start"}>
              今年 {sg(baseGap)}
            </text>
          </g>
        )}
      </svg>
      <p className="sw-foot">
        {sel ? `比べている年：${sel.year}年 ${sg(sel.gap)}。` : ""}
        {points.length}年（{first}年〜）{skipped > 0 ? `。同じ日々に欠け・資料不足のある ${skipped} 年は並べていない` : ""}
      </p>
    </figure>
  );
}
