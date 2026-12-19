// 発表と実績の主役の図（12/19 渡辺さんの札「予報が実績へ近づく線」、作り直し）：伝えたいこと＝予報は日が近づくにつれてどう動き、
// 実績とどれだけ合ったか。それだけを描く：最高・最低の予報（点線の階段、発表ごと）、実績（実線）、間の面（ずれ）、
// 数は 始めの予報・いちばん新しい予報・実績 だけ。上に、発表した日ごとの天気の絵と降水確率。
// 発表を選ぶ・細かい値（6時間ごとの降水確率、予測範囲）は下の階段のグラフ（StepChart）に任せる。
// 実績は発表の種類ごとに同じ範囲の値（府県＝日中の最高・朝の最低、週間＝日の最高・最低。actual.ts rangedTemps）。種類が変わる所で線を切る。
import { leadLabel, type Slot } from "../../../shared/forecastHistoryModel";
import { formatNumber } from "../../../shared/numbers";
import { FIGURE } from "../../design/figure";
import { UNIT } from "../../design/format";
import { DATA, lineLook, STROKE } from "../../design/tokens";
import { Frame, share } from "../figures/figures";
import { axisOf } from "../todayAnswer/tiles";
import { vNum, Wx } from "./parts";

type K = "max" | "min";
type Actual = (kind: Slot["kind"]) => { max: number | null; min: number | null };
const mix = (color: string, pct: number) => `color-mix(in srgb, ${color} ${pct}%, var(--surface-inset))`;
const COLOR = { max: DATA.hot, min: DATA.cold } as const;
const f1 = (v: number) => formatNumber(v, 1);

/** その発表の降水確率：週間は日の値、府県は残っている 6 時間ごとの値のいちばん大きいもの（下の階段のグラフの「最大」と同じ）。 */
const popOf = (s: Slot): number | null => (s.kind === "VPFW50" ? vNum(s.values?.popDay) : (axisOf((s.values?.pop6 ?? []).map((q) => vNum(q)), 0)?.hi ?? null));

export function IssueCurve({ slots, actual, rain = null, label }: {
  slots: Slot[];
  actual?: Actual;
  /** その日の雨の量の実績（mm、過ぎた日だけ）。降水確率の線の右に書く。 */
  rain?: number | null;
  label: string;
}) {
  const cols = slots.filter((s) => s.state === "ok" && s.values);
  const D = FIGURE.issueCurve;
  const all = cols.flatMap((s) => (["max", "min"] as const).flatMap((k) => [vNum(s.values?.[k]), actual ? actual(s.kind)[k] : null]));
  const span = axisOf(all, 1);
  if (!cols.length || !span) return null;
  return (
    <Frame size="l" label={label} kind="issue-curve" height={D.height}>
      {(g) => {
        const xR = g.x1 - D.gutter;
        const step = (xR - g.x0) / cols.length;
        const xa = (i: number) => g.x0 + step * i;
        const yOf = (v: number) => D.bottom - share(v, span) * (D.bottom - D.top);
        // 値が続き、種類が同じ間は 1 本（種類が変わる所は別の値なので切る）。
        const runsOf = (k: K) => {
          const runs: { kind: Slot["kind"]; pts: { i: number; v: number }[] }[] = [];
          cols.forEach((s, i) => {
            const v = vNum(s.values?.[k]);
            if (v == null) return;
            const last = runs[runs.length - 1];
            if (last && last.kind === s.kind && last.pts[last.pts.length - 1].i === i - 1) last.pts.push({ i, v });
            else runs.push({ kind: s.kind, pts: [{ i, v }] });
          });
          return runs;
        };
        const stairs = (pts: { i: number; v: number }[]) => pts.map((p, j) => `${j ? "L" : "M"}${xa(p.i)},${yOf(p.v)}L${xa(p.i + 1)},${yOf(p.v)}`).join("");
        const look = lineLook("target", DATA.hot);
        // 発表した日ごと（何日前か）のまとまり：天気の絵と降水確率は、その日のいちばん新しい発表のもの。
        const days: { lead: number; from: number; to: number; s: Slot }[] = [];
        cols.forEach((s, i) => {
          const last = days[days.length - 1];
          if (last && last.lead === s.lead) Object.assign(last, { to: i, s });
          else days.push({ lead: s.lead, from: i, to: i, s });
        });
        const mid = (d: { from: number; to: number }) => (xa(d.from) + xa(d.to + 1)) / 2;
        const py = (v: number) => D.popBottom - share(v, { lo: 0, hi: 100 }) * (D.popBottom - D.popTop);
        const popRuns: { kind: Slot["kind"]; pts: { i: number; v: number }[] }[] = [];
        cols.forEach((s, i) => {
          const v = popOf(s);
          if (v == null) return;
          const last = popRuns[popRuns.length - 1];
          if (last && last.kind === s.kind && last.pts[last.pts.length - 1].i === i - 1) last.pts.push({ i, v });
          else popRuns.push({ kind: s.kind, pts: [{ i, v }] });
        });
        // 数を書く所：始め・値が変わった所・いちばん新しい発表。字が重なる近さ（D.popGap）なら、新しい方を残す。
        const popPts = popRuns.flatMap((r) => r.pts);
        const popMarks: { i: number; v: number }[] = [];
        popPts.forEach((p, j) => {
          const edge = j === 0 || j === popPts.length - 1;
          if (!edge && p.v === popPts[j - 1].v) return;
          const prev = popMarks[popMarks.length - 1];
          if (prev && p.v === prev.v && !edge) return;
          if (prev && popMarks.length > 1 && xa(p.i) - xa(prev.i) < D.popGap) popMarks.pop();
          else if (prev && popMarks.length === 1 && xa(p.i) - xa(prev.i) < D.popGap) return;
          popMarks.push(p);
        });
        const popStairs = (pts: { i: number; v: number }[]) => pts.map((p, j) => `${j ? "L" : "M"}${xa(p.i)},${py(p.v)}L${xa(p.i + 1)},${py(p.v)}`).join("");
        return (
          <>
            {days.map((d) => {
              return (
                <foreignObject key={d.lead} data-day={d.lead} x={mid(d) - D.icon / 2} y={0} width={D.icon} height={D.icon}>
                  <Wx s={d.s} size={D.icon} />
                </foreignObject>
              );
            })}
            {/* 降水確率の変化：発表ごとの階段（0〜100%）。種類が変わる所で切る（週間＝1 日全体、府県＝残りの時間帯の最大）。数は始め・変わった所・いちばん新しい発表。 */}
            {popRuns.map((r) => (
              <g key={r.pts[0].i} data-pop-run={r.kind}>
                <path d={`${popStairs(r.pts)}L${xa(r.pts[r.pts.length - 1].i + 1)},${D.popBottom}L${xa(r.pts[0].i)},${D.popBottom}Z`} fill={mix(DATA.rain, FIGURE.miss)} />
                <path d={popStairs(r.pts)} fill="none" stroke={DATA.rain} strokeWidth={look.strokeWidth} strokeDasharray={FIGURE.dash.none} strokeLinecap="round" strokeLinejoin="round" />
              </g>
            ))}
            {popMarks.map((m, j) => (
              <text key={m.i} data-pop={m.i} x={j === 0 ? xa(m.i) : xa(m.i) + step / 2} y={py(m.v) - D.lift} textAnchor={j === 0 ? "start" : "middle"} className="day-curve-rain issue-num" fill={DATA.rain}>
                {formatNumber(m.v, 0)}
                {j === 0 || j === popMarks.length - 1 ? UNIT.percent : null}
              </text>
            ))}
            <line x1={g.x0} x2={xR} y1={D.popBottom} y2={D.popBottom} className="fig-track" />
            {rain != null && (
              <text data-rain-actual x={g.x1} y={D.popBottom} textAnchor="end" className="day-curve-rain" fill={DATA.rain}>
                {f1(rain)}
                {UNIT.rain}
              </text>
            )}
            {(["max", "min"] as const).map((k) => {
              const runs = runsOf(k);
              const color = COLOR[k];
              const up = k === "max";
              const first = runs[0]?.pts[0];
              const lastRun = runs[runs.length - 1];
              const last = lastRun?.pts[lastRun.pts.length - 1];
              const av = lastRun && actual ? actual(lastRun.kind)[k] : null;
              return (
                <g key={k} data-series={k}>
                  {runs.map((r) => {
                    const a = actual ? actual(r.kind)[k] : null;
                    const x0 = xa(r.pts[0].i);
                    const x1 = xa(r.pts[r.pts.length - 1].i + 1);
                    return (
                      <g key={r.pts[0].i}>
                        {a != null && <path data-miss={k} d={`${stairs(r.pts)}L${x1},${yOf(a)}L${x0},${yOf(a)}Z`} fill={mix(color, FIGURE.miss)} />}
                        {a != null && <line data-actual={k} x1={x0} x2={r === lastRun ? g.x1 : x1} y1={yOf(a)} y2={yOf(a)} stroke={color} strokeWidth={STROKE.select} />}
                        <path data-forecast={k} d={stairs(r.pts)} fill="none" stroke={color} strokeWidth={look.strokeWidth} strokeDasharray={FIGURE.dash.none} strokeLinecap="round" strokeLinejoin="round" />
                      </g>
                    );
                  })}
                  {first && (
                    <text data-first={k} x={xa(first.i)} y={yOf(first.v) + (up ? -D.lift : D.drop)} textAnchor="start" className="day-curve-num" fill={color}>
                      {f1(first.v)}
                    </text>
                  )}
                  {last && last !== first && (
                    <>
                      <circle cx={xa(last.i + 1)} cy={yOf(last.v)} r={FIGURE.dayCurve.now - 1} className="fig-hollow" stroke={color} strokeWidth={STROKE.focus} />
                      <text data-last={k} x={xa(last.i + 1) + D.lift} y={yOf(last.v) + (up ? -D.lift - 2 : D.drop + 2)} textAnchor="end" className="day-curve-num issue-num" fill={color}>
                        {f1(last.v)}
                      </text>
                    </>
                  )}
                  {av != null && (
                    <text data-actual-v={k} x={g.x1} y={yOf(av) + (up ? D.drop : -D.lift)} textAnchor="end" className="day-curve-num" fill={color}>
                      {f1(av)}
                    </text>
                  )}
                </g>
              );
            })}
            {actual && (
              <text x={g.x1} y={D.top - D.lift} textAnchor="end" className="chart-tick">
                実績
              </text>
            )}
            {days.map((d, j) => (
              <text key={d.lead} x={mid(d)} y={g.base} textAnchor="middle" className="chart-tick">
                {j === 0 || d.lead <= 1 ? leadLabel(d.lead) : d.lead}
              </text>
            ))}
          </>
        );
      }}
    </Frame>
  );
}
