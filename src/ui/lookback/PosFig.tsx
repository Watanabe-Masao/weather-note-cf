// 「この日の位置の一行」に添える、根拠の図と表（12/26 渡辺さん「グラフと表を添えましょう」）。
// 図は 3 つ：日ごとの値の線（series）、比べた日を多い順に並べた棒（rank）、この時季の幅の上の点（ruler）。
// 図の中の数は、記事が持つ値をそのまま出す（ここで数え直さない）。座標だけをここで決める。
// 日ごとの値は折れ線のまま（なめらかにすると無い山ができる。季節の中の最高気温の札と同じ決まり）。
import type { LookbackPosFig, LookbackPosGraph } from "../../../shared/lookback";
import { formatNumber } from "../../../shared/numbers";
import { FIGURE } from "../../design/figure";
import { FactCard } from "../figures/FactCard";
import { tickWidth } from "../figures/figures";
import { midWithin, wordBox, wordsAt } from "../figures/scale";
import { LookbackTable } from "./FindFig";
import { figNumber } from "./figNumber";
import { LOOKBACK_WORDS as W } from "./words";

type Series = Extract<LookbackPosGraph, { kind: "series" }>;
type Rank = Extract<LookbackPosGraph, { kind: "rank" }>;
type Ruler = Extract<LookbackPosGraph, { kind: "ruler" }>;
const PW = 320;
const PAD = 8;
/** 順位の図の、この日の棒の太さの下限。 */
const ME = 3;

/** 印の日の字。隣り合う日が続くときは 1 つの字にまとめる（1 日の間が字の幅よりずっと狭く、日ごとには並ばない。日ごとの値は下の表にある）。 */
function markGroups(g: Series): { ids: number[]; text: string }[] {
  const groups: number[][] = [];
  for (const i of [...g.marks].sort((a, b) => a - b)) {
    const last = groups[groups.length - 1];
    if (last && i - last[last.length - 1]! === 1) last.push(i);
    else groups.push([i]);
  }
  return groups.map((ids) => {
    const ps = ids.map((i) => g.s[i]!);
    const lo = figNumber(Math.min(...ps.map((p) => p.v)), g.unit), hi = figNumber(Math.max(...ps.map((p) => p.v)), g.unit);
    const days = ps.length > 1 ? `${ps[0]!.d}〜${ps[ps.length - 1]!.d}` : ps[0]!.d;
    return { ids, text: `${days} ${lo === hi ? hi : `${lo}〜${hi}`}${g.unit}` };
  });
}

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
  const tone = g.tone ?? "plain";
  // 印の字は、線・線の名前・端の日付・ほかの印の字に重ならない所へ（低い値は点の下、ほかは点の上から探す）。
  const words = ends.map((i) => wordBox(i === 0 ? x(0) : x(i) - tickWidth(g.s[i]!.d), tickWidth(g.s[i]!.d), H - 6));
  const lines = [g.s.map((p, i) => ({ x: x(i), y: y(p.v) }))];
  // 線の名前は、線のまん中のすぐ上。日ごとの線がそこを通る日は、横か下へよける。
  const nameWidth = g.line ? tickWidth(g.line.label) : 0;
  const [name] = g.line ? wordsAt([{ x: PW / 2, y: y(g.line.v) + FIGURE.wordAt.above - 4, width: nameWidth }], lines, words, { x0: 0, x1: PW, y0: 0, y1: H }) : [];
  if (name) words.push(wordBox(name.x - nameWidth / 2, nameWidth, name.y));
  if (g.line) lines.push([{ x: PAD, y: y(g.line.v) }, { x: PW - PAD, y: y(g.line.v) }]);
  const groups = markGroups(g);
  const low = g.tone === "cold";
  const spots = wordsAt(
    groups.map(({ ids, text }) => {
      const ys = ids.map((i) => y(g.s[i]!.v));
      return { x: (x(ids[0]!) + x(ids[ids.length - 1]!)) / 2, y: low ? Math.max(...ys) : Math.min(...ys), width: tickWidth(text), low };
    }),
    lines,
    words,
    { x0: 0, x1: PW, y0: 0, y1: H },
  );
  return (
    <svg className="lb-fig" viewBox={`0 0 ${PW} ${H}`} role="img" aria-label={label}>
      {g.line && name && (
        <>
          <line className="lb-pos-line" x1={PAD} x2={PW - PAD} y1={y(g.line.v)} y2={y(g.line.v)} />
          <text className="lb-axis" x={name.x} y={name.y} textAnchor="middle">
            {g.line.label}
          </text>
        </>
      )}
      <path className={`lb-pos-path ${tone}`} d={d} />
      <line className="lb-base" x1={PAD} x2={PW - PAD} y1={H - B} y2={H - B} />
      {g.marks.map((i) => (
        <circle key={i} className={`lb-pos-dot ${tone}`} cx={x(i)} cy={y(g.s[i]!.v)} r={4} />
      ))}
      {groups.map(({ text }, k) => (
        <text key={text} className={`lb-num ${tone} over`} x={spots[k]!.x} y={spots[k]!.y} textAnchor="middle">
          {text}
        </text>
      ))}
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
  // 棒の間はふだん 2。本数が多い日（最近5年のこの時季は 156 本）は、棒が消えないように間も細くする。この日の棒だけは、見える太さを残す。
  const gap = Math.min(2, bw * (1 - FIGURE.bars.share));
  const thin = bw - gap < ME;
  const h = (v: number) => Math.max(2, ((H - T - B) * Math.min(v, top)) / top);
  const over = all.findIndex((v) => v > top);
  const here = `${W.posHere} ${figNumber(g.v, g.unit)}${g.unit}`;
  // この日の字は棒の右。右に入りきらない（少ない方の端の）日は、棒の上に右端でそろえる。
  const hx = PAD / 2 + bw * (g.at + 1) + 3;
  const inside = hx + tickWidth(here) <= PW;
  const under = all.filter((_, i) => PAD / 2 + bw * (i + 1) > PW - tickWidth(here));
  const meX = PAD / 2 + bw * (g.at + 0.5);
  const hereY = inside ? H - B - h(g.v) + 4 : H - B - Math.max(...under.map(h)) - 5;
  return (
    <svg className="lb-fig" viewBox={`0 0 ${PW} ${H}`} role="img" aria-label={label}>
      {all.map((v, i) => i !== g.at && <rect key={i} className="lb-pos-bar" x={PAD / 2 + bw * i + gap / 2} y={H - B - h(v)} width={bw - gap} height={h(v)} />)}
      <rect className="lb-pos-bar me" x={thin ? meX - ME / 2 : meX - (bw - gap) / 2} y={H - B - h(g.v)} width={thin ? ME : bw - gap} height={h(g.v)} />
      {thin && !inside && <line className="lb-pos-lead" x1={meX} x2={meX} y1={H - B - h(g.v) - 2} y2={hereY + 4} />}
      {over >= 0 && (
        <text className="lb-axis" x={PAD / 2 + bw * (over + 1) + 2} y={T - 10}>
          {`${figNumber(all[over]!, g.unit)}${g.unit}（${W.posOver}）`}
        </text>
      )}
      <text className="lb-num rain" x={inside ? hx : PW} y={hereY} textAnchor={inside ? "start" : "end"}>
        {here}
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
  const L = 14;
  const x = (v: number) => L + ((PW - L * 2) * (v - g.axis[0])) / (g.axis[1] - g.axis[0]);
  const band = `${W.posBand} ${figNumber(g.band[0], g.unit)}〜${figNumber(g.band[1], g.unit)}${g.unit}`, here = `${W.posHere} ${figNumber(g.v, g.unit)}${g.unit}`;
  const bandX = midWithin((x(g.band[0]) + x(g.band[1])) / 2, tickWidth(band), 0, PW), hereX = midWithin(x(g.v), tickWidth(here), 0, PW);
  // 2 つの字が横に並ばないときは、帯の字を 1 段上に（この日の字は、点のすぐ上のまま）。
  const lift = Math.abs(bandX - hereX) < (tickWidth(band) + tickWidth(here)) / 2 + 4 ? 15 : 0;
  const Y = 34 + lift;
  const ticks = Array.from({ length: 5 }, (_, i) => g.axis[0] + ((g.axis[1] - g.axis[0]) * i) / 4);
  return (
    <svg className="lb-fig" viewBox={`0 0 ${PW} ${Y + 32}`} role="img" aria-label={label}>
      <line className="lb-base" x1={L} x2={PW - L} y1={Y} y2={Y} />
      <rect className="lb-pos-band" x={x(g.band[0])} y={Y - 7} width={x(g.band[1]) - x(g.band[0])} height={14} />
      <text className="lb-axis" x={bandX} y={Y - 13 - lift} textAnchor="middle">
        {band}
      </text>
      <circle className="lb-pos-dot here" cx={x(g.v)} cy={Y} r={5} />
      <text className="lb-num here" x={hereX} y={Y - 13} textAnchor="middle">
        {here}
      </text>
      {ticks.map((v, i) => {
        const text = `${formatNumber(v, Number.isInteger(v) ? 0 : 1)}${g.unit}`;
        return (
          <text key={i} className="lb-axis" x={midWithin(x(v), tickWidth(text), 0, PW)} y={Y + 18} textAnchor="middle">
            {text}
          </text>
        );
      })}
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
