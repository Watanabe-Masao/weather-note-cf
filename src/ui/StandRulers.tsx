// 統計の面の主役（12/20 渡辺さん「統計の在り方から見直し」「良いと思います」）：この日の値は、どのくらいふつうで、どのくらい珍しいか。
// 同じ日を、いくつかのものさしで測って縦に並べる：この1週間・1か月・3か月（範囲の日の値）と、ふつう（最近 5 年のこの時季）。目盛りは共通、縦の線＝この日。
// 右の言葉の前に「N日の中で」（比べた日の数。名前の横に数だけ置くと何の数か分からない、12/20 渡辺さん）。
// 行ごとに 端＝いちばん低い・高い値、帯＝半分の日が入る幅（四分位）、縦の印＝真ん中（中央値）。右の言葉は「何番目」「どの段」だけ（気づきの一言は言わない）。
// ふつうの行は、帯＝最近 5 年のこの時季に半分の日が入る範囲（ふつう）、端＝8 割の日が入る範囲（ややまで）、縦の印＝中心（shared/usual.ts の 1 か所。
// 平年は使わない、12/20 渡辺さん）。点線の枠で、範囲の行と作りが違うことを示す。
// 計算は下の立ち位置の図と同じ（TempStanding.tsx standOf、DS-11）。先の日は予報の値を白抜きの点で置き、「予報の値なら」と添える。
import { addDays } from "../../shared/dates";
import { isInsufficient } from "../../shared/availability";
import { formatNumber } from "../../shared/numbers";
import { usualOf, usualScaleAt } from "../../shared/usual";
import type { WeatherRow } from "../../shared/types";
import { FIGURE } from "../design/figure";
import { num, UNIT } from "../design/format";
import { STROKE, TYPE_SIZE } from "../design/tokens";
import { Frame, share, tickWidth } from "./figures/figures";
import { clearTexts, lineAround, niceScale, wordBox } from "./figures/scale";
import { standOf } from "./TempStanding";
import { placeWord, r1 } from "./tempStanding";
import { axisOf } from "./todayAnswer/tiles";

type TempKey = "max" | "min" | "temp";
const SPANS = [
  [7, "この1週間"],
  [30, "この1か月"],
  [90, "この3か月"],
] as const;

export type RulerRow = { key: string; name: string; count: string; lo: number; q1: number; median: number; q3: number; hi: number; say: string | null; normal?: boolean };

/** ものさしの行（範囲の 3 本と、ふつう）。値のそろわない行は置かない。 */
export function rulerRows({ tk, station, date, today, rowOf }: { tk: TempKey; station: string; date: string; today: string; rowOf: (d: string) => WeatherRow | null }): { rows: RulerRow[]; v: number | null; forecast: boolean } {
  const end = date > today ? today : date;
  const raw = num(rowOf(date)?.[tk]);
  const forecast = date > today;
  const v = raw == null || (!forecast && isInsufficient(rowOf(date), tk)) ? null : r1(raw);
  const rows: RulerRow[] = [];
  for (const [n, name] of SPANS) {
    const dates = Array.from({ length: n }, (_, i) => addDays(end, i - n + 1));
    const { values, stats } = standOf(tk, dates, rowOf);
    if (!stats || stats.n < 2) continue;
    const place = v == null ? null : placeWord(values, v);
    rows.push({ key: String(n), name, count: `${stats.n}日の中で`, lo: stats.lo, q1: stats.q1, median: stats.median, q3: stats.q3, hi: stats.hi, say: place && forecast ? `予報の値なら${place}` : place });
  }
  const s = usualScaleAt(station, tk, date);
  if (s) rows.push({ key: "normal", name: "ふつう", count: "最近5年のこの時季", lo: s.slight[0], q1: s.usual[0], median: s.mid, q3: s.usual[1], hi: s.slight[1], say: v == null ? null : usualOf(station, tk, date, v)?.word ?? null, normal: true });
  return { rows, v, forecast };
}

/**
 * 差のものさしにするときの足し（前の日からの変わり幅）：目盛りは 0 を真ん中に左右同じ幅、0 に点線（変わらない）、
 * この日の数の書き方（self）、目盛りの書き方（tick）、軸の下の左右の言葉（ends：下がった・上がった）。
 */
export type RulerAround = { self: string; tick: (t: number) => string; ends: { low: string; high: string; lowColor: string; highColor: string } };

export function StandRulers({ rows, v, forecast, color, label, around }: { rows: RulerRow[]; v: number | null; forecast: boolean; color: string; label: string; around?: RulerAround }) {
  const D = FIGURE.standRulers;
  const span = axisOf([v, ...rows.flatMap((r) => [r.lo, r.hi])], 0);
  if (!rows.length || !span) return null;
  const reach = -span.lo > span.hi ? -span.lo : span.hi;
  const ruled = around ? niceScale(-reach, reach, 4) : niceScale(span.lo, span.hi, 5);
  const bottom = D.top + D.row * rows.length;
  return (
    <Frame size="l" label={label} kind="stand-rulers" height={bottom + D.axis + (around ? D.ends : 0)}>
      {(g) => {
        const x = (t: number) => g.x0 + share(t, ruled.scale) * (g.x1 - g.x0);
        const last = ruled.ticks.length - 1;
        const marks = ruled.ticks.map((t, i) => ({ t, anchor: i === 0 ? ("start" as const) : i === last ? ("end" as const) : ("middle" as const), text: `${around ? around.tick(t) : formatNumber(t, 0)}${i === last ? UNIT.temp : ""}` }));
        const written = clearTexts(marks.map((m) => ({ x: x(m.t), anchor: m.anchor, width: tickWidth(m.text) })));
        // 縦の線は、行の名前・日の数・言葉をまたぐ所だけ切る（12/28：寒い日は「この1週間」に、差が小さい日は「上がった方から4番目」に線がかかった）。
        const words = rows.flatMap((r, i) => {
          const y = D.top + D.row * i;
          const right = (text: string, size: number, at: number) => wordBox(g.x1 - tickWidth(text, size), tickWidth(text, size), y + at);
          return [wordBox(g.x0, tickWidth(r.name, TYPE_SIZE.sm), y + D.name), ...(r.say && r.count ? [right(r.count, TYPE_SIZE.xs, D.name)] : []), ...(r.say ? [right(r.say, TYPE_SIZE.sm, D.say)] : [])];
        });
        return (
          <>
            {around && lineAround(x(0), D.top, bottom, words).map(([a, b]) => <line key={a} data-zero x1={x(0)} x2={x(0)} y1={a} y2={b} className="fig-none" strokeDasharray={FIGURE.dash.none} />)}
            {v != null && lineAround(x(v), D.top - D.gap, bottom, words).map(([a, b]) => <line key={a} data-self-line x1={x(v)} x2={x(v)} y1={a} y2={b} stroke={color} strokeWidth={STROKE.select} />)}
            {rows.map((r, i) => {
              const y = D.top + D.row * i + D.bar;
              return (
                <g key={r.key} data-ruler={r.key}>
                  {i > 0 && <line x1={g.x0} x2={g.x1} y1={D.top + D.row * i} y2={D.top + D.row * i} className="fig-tick" strokeDasharray={r.normal ? FIGURE.dash.none : undefined} />}
                  <text x={g.x0} y={D.top + D.row * i + D.name} className="stand-name">
                    {r.name}
                  </text>
                  {r.say && r.count && (
                    <text data-count x={g.x1} y={D.top + D.row * i + D.name} textAnchor="end" className="stand-n">
                      {r.count}
                    </text>
                  )}
                  {r.say && (
                    <text data-say x={g.x1} y={D.top + D.row * i + D.say} textAnchor="end" className="stand-say" fill={color}>
                      {r.say}
                    </text>
                  )}
                  <line x1={x(r.lo)} x2={x(r.hi)} y1={y} y2={y} className="stand-whisker" />
                  <line x1={x(r.lo)} x2={x(r.lo)} y1={y - D.cap} y2={y + D.cap} className="stand-whisker" />
                  <line x1={x(r.hi)} x2={x(r.hi)} y1={y - D.cap} y2={y + D.cap} className="stand-whisker" />
                  <rect data-box x={x(r.q1)} y={y - D.box} width={x(r.q3) - x(r.q1)} height={D.box * 2} rx={FIGURE.cell.radius * 2} className={r.normal ? "stand-box-normal" : "fig-band"} strokeDasharray={r.normal ? FIGURE.dash.none : undefined} />
                  <line x1={x(r.median)} x2={x(r.median)} y1={y - D.box} y2={y + D.box} className="fig-median" />
                  {v != null && <circle data-self cx={x(v)} cy={y} r={D.dot} className={forecast ? "fig-hollow" : "stand-self"} fill={forecast ? undefined : color} stroke={forecast ? color : undefined} strokeWidth={STROKE.focus} strokeDasharray={forecast ? FIGURE.dash.pending : undefined} />}
                </g>
              );
            })}
            {v != null && (
              <text data-self-v x={Math.min(g.x1 - D.edge, Math.max(g.x0 + D.edge, x(v)))} y={D.top - D.gap * 2} textAnchor="middle" className="day-curve-num" fill={color}>
                {around ? around.self : formatNumber(v, 1)}
                {around ? null : UNIT.temp}
              </text>
            )}
            {marks.map(({ t, anchor, text }, i) => (
              <g key={t}>
                <line x1={x(t)} x2={x(t)} y1={bottom + D.gap} y2={bottom + D.gap + D.cap} className="fig-track" />
                {written[i] && (
                  <text x={x(t)} y={g.base - (around ? D.ends : 0)} textAnchor={anchor} className="chart-tick">
                    {text}
                  </text>
                )}
              </g>
            ))}
            {around && (
              <>
                <text data-end="low" x={(g.x0 + x(0)) / 2} y={g.base} textAnchor="middle" className="chart-tick" style={{ fill: around.ends.lowColor }}>
                  {around.ends.low}
                </text>
                <text data-end="high" x={(x(0) + g.x1) / 2} y={g.base} textAnchor="middle" className="chart-tick" style={{ fill: around.ends.highColor }}>
                  {around.ends.high}
                </text>
              </>
            )}
          </>
        );
      }}
    </Frame>
  );
}
