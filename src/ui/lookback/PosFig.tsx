// 「この日の位置の一行」に添える、根拠の図と表（12/26 渡辺さん「グラフと表を添えましょう」）。
// 図は 3 つ：日ごとの値の線（series）、比べた日を多い順に並べた棒（rank）、この時季の幅の上の点（ruler）。
// 図の中の数は、記事が持つ値をそのまま出す（ここで数え直さない）。座標だけをここで決める。
// 日ごとの値は折れ線のまま（なめらかにすると無い山ができる。季節の中の最高気温の札と同じ決まり）。
import type { LookbackPosFig, LookbackPosGraph } from "../../../shared/lookback";
import { formatNumber } from "../../../shared/numbers";
import { FactCard } from "../figures/FactCard";
import { LookbackTable } from "./FindFig";
import { LOOKBACK_WORDS as W } from "./words";

type Series = Extract<LookbackPosGraph, { kind: "series" }>;
type Rank = Extract<LookbackPosGraph, { kind: "rank" }>;
type Ruler = Extract<LookbackPosGraph, { kind: "ruler" }>;
const f1 = (v: number) => formatNumber(v, 1);
const PW = 320;
const PAD = 8;

function SeriesGraph({ g, label }: { g: Series; label: string }) {
  const H = 124, T = 22, B = 22;
  const n = g.s.length;
  const all = g.s.map((p) => p.v).concat(g.line ? [g.line.v] : []);
  const lo = Math.floor(Math.min(...all) - 1);
  const hi = Math.ceil(Math.max(...all) + 1);
  const x = (i: number) => PAD + ((PW - PAD * 2) * i) / (n - 1);
  const y = (v: number) => T + (H - T - B) * (1 - (v - lo) / (hi - lo));
  const d = g.s.map((p, i) => `${i ? "L" : "M"}${formatNumber(x(i), 1)} ${formatNumber(y(p.v), 1)}`).join("");
  // 下の端の日付：両端。印が端にあり、字が点の下に来る図（低い値）では、その端の日付は印の字に任せる。
  const ends = [0, n - 1].filter((i) => !(g.tone === "cold" && g.marks.includes(i)));
  return (
    <svg className="lb-fig" viewBox={`0 0 ${PW} ${H}`} role="img" aria-label={label}>
      {g.line && (
        <>
          <line className="lb-pos-line" x1={PAD} x2={PW - PAD} y1={y(g.line.v)} y2={y(g.line.v)} />
          <text className="lb-axis" x={PW / 2} y={y(g.line.v) - 4} textAnchor="middle">
            {g.line.label}
          </text>
        </>
      )}
      <path className={`lb-pos-path ${g.tone}`} d={d} />
      <line className="lb-base" x1={PAD} x2={PW - PAD} y1={H - B} y2={H - B} />
      {g.marks.map((i) => {
        const p = g.s[i]!;
        const anchor = i > n * 0.8 ? "end" : i < n * 0.2 ? "start" : "middle";
        return (
          <g key={i}>
            <circle className={`lb-pos-dot ${g.tone}`} cx={x(i)} cy={y(p.v)} r={4} />
            <text className={`lb-num ${g.tone}`} x={x(i) + (anchor === "end" ? 4 : 0)} y={g.tone === "cold" ? y(p.v) + 15 : y(p.v) - 8} textAnchor={anchor}>
              {`${p.d} ${f1(p.v)}${g.unit}`}
            </text>
          </g>
        );
      })}
      {ends.map((i) => (
        <text key={i} className="lb-axis" x={x(i)} y={H - 6} textAnchor={i === 0 ? "start" : "end"}>
          {g.s[i]!.d}
        </text>
      ))}
    </svg>
  );
}

function RankGraph({ g, label }: { g: Rank; label: string }) {
  const H = 120, T = 22, B = 18;
  const all = [...g.vals.slice(0, g.at), g.v, ...g.vals.slice(g.at)];
  const top = g.clip ?? Math.max(...all);
  const bw = (PW - PAD) / all.length;
  const h = (v: number) => Math.max(2, ((H - T - B) * Math.min(v, top)) / top);
  const over = all.findIndex((v) => v > top);
  return (
    <svg className="lb-fig" viewBox={`0 0 ${PW} ${H}`} role="img" aria-label={label}>
      {all.map((v, i) => (
        <rect key={i} className={i === g.at ? "lb-pos-bar me" : "lb-pos-bar"} x={PAD / 2 + bw * i + 1} y={H - B - h(v)} width={bw - 2} height={h(v)} />
      ))}
      {over >= 0 && (
        <text className="lb-axis" x={PAD / 2 + bw * (over + 1) + 2} y={T - 10}>
          {`${f1(all[over]!)}${g.unit}（${W.posOver}）`}
        </text>
      )}
      <text className="lb-num rain" x={PAD / 2 + bw * (g.at + 1) + 3} y={H - B - h(g.v) + 4}>
        {`${W.posHere} ${f1(g.v)}${g.unit}`}
      </text>
      <line className="lb-base" x1={PAD / 2} x2={PW - PAD / 2} y1={H - B} y2={H - B} />
      <text className="lb-axis" x={PAD / 2} y={H - 4}>
        {W.posMany}
      </text>
      <text className="lb-axis" x={PW - PAD / 2} y={H - 4} textAnchor="end">
        {W.posFew}
      </text>
    </svg>
  );
}

function RulerGraph({ g, label }: { g: Ruler; label: string }) {
  const Y = 34, L = 14;
  const x = (v: number) => L + ((PW - L * 2) * (v - g.axis[0])) / (g.axis[1] - g.axis[0]);
  const ticks = Array.from({ length: 5 }, (_, i) => g.axis[0] + ((g.axis[1] - g.axis[0]) * i) / 4);
  return (
    <svg className="lb-fig" viewBox={`0 0 ${PW} 66`} role="img" aria-label={label}>
      <line className="lb-base" x1={L} x2={PW - L} y1={Y} y2={Y} />
      <rect className="lb-pos-band" x={x(g.band[0])} y={Y - 7} width={x(g.band[1]) - x(g.band[0])} height={14} />
      <text className="lb-axis" x={(x(g.band[0]) + x(g.band[1])) / 2} y={Y - 13} textAnchor="middle">
        {`${W.posBand} ${f1(g.band[0])}〜${f1(g.band[1])}${g.unit}`}
      </text>
      <circle className="lb-pos-dot here" cx={x(g.v)} cy={Y} r={5} />
      <text className="lb-num here" x={x(g.v)} y={Y - 13} textAnchor="middle">
        {`${W.posHere} ${f1(g.v)}${g.unit}`}
      </text>
      {ticks.map((v, i) => (
        <text key={i} className="lb-axis" x={x(v)} y={Y + 18} textAnchor="middle">
          {`${formatNumber(v, Number.isInteger(v) ? 0 : 1)}${g.unit}`}
        </text>
      ))}
    </svg>
  );
}

export function PosFig({ fig }: { fig: LookbackPosFig }) {
  const g = fig.graph;
  const graph = g.kind === "series" ? <SeriesGraph g={g} label={fig.cap} /> : g.kind === "rank" ? <RankGraph g={g} label={fig.cap} /> : <RulerGraph g={g} label={fig.cap} />;
  const notes = [fig.note, fig.counted ? W.posCounted + fig.counted : null].filter((t): t is string => !!t);
  return (
    <FactCard wide label={W.posLabel} answer={null}>
      <p className="lb-bar-cap">{fig.cap}</p>
      {graph}
      <LookbackTable cols={fig.cols} rows={fig.rows} label={fig.cap} />
      {notes.map((t, i) => (
        <p key={i} className="lb-fig-note">
          {t}
        </p>
      ))}
    </FactCard>
  );
}
