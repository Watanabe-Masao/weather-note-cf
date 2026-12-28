// 統計の面：日々の流れ（12/20 渡辺さん、見本 8）。言うことは 1 つ：この期間の流れと、その中のこの日。
// 線＝日付の順の気温（気温は棒にしない＝図の辞書）、下を薄い面で満たす。帯＝「ふつう」（最近 5 年のこの時季に半分の日が入る範囲、
// shared/usual.ts の 1 か所から。平年は使わない、12/20 渡辺さん）。季節に沿って日ごとに傾く。帯の中の点線＝その日の中心。
// 縦の目盛り。数は この日・いちばん高い日・低い日 だけ。線に触れると、その日の天気の絵・日付・値・ふつうの段が吹き出しに（ChangeBars と同じ）。
// 線は観測の日が 1 日ずつ続く所だけを結ぶ（値の無い日・資料不足の日で切る）。資料不足の日は点線の丸（DS-10）。先の日（予報）は白抜きの点線の丸。
// ここは描くだけ：値と物差しは呼ぶ側が渡す（days）。
import { useId, useState } from "react";
import { formatNumber } from "../../shared/numbers";
import type { WeatherRow } from "../../shared/types";
import type { UsualScale, UsualWord } from "../../shared/usual";
import { FIGURE } from "../design/figure";
import { dateLabel, monthDay, UNIT } from "../design/format";
import { STROKE, TYPE_SIZE } from "../design/tokens";
import { FloatNote } from "./figures/FloatNote";
import { Frame, share, tickWidth, YRuler } from "./figures/figures";
import { type Box, curvePoints, linePath, niceScale, wordBox, wordsAt } from "./figures/scale";
import { axisOf } from "./todayAnswer/tiles";
import { DayWeatherIcon } from "./WeatherIcon";

/** 1 日ぶん：その日の値（0.1℃）、資料不足か、先の日（予報）か、その日の物差しと段の名前（無ければ null）、天気の絵の行。 */
export type FlowDay = { date: string; v: number | null; ins: boolean; ahead: boolean; scale: UsualScale | null; word: UsualWord | null; row: WeatherRow | null };

/** 帯の名前。 */
const BAND_NAME = "ふつう（最近5年のこの時季）";
const mix = (color: string, pct: number) => `color-mix(in srgb, ${color} ${pct}%, var(--surface-inset))`;

export function StandFlow({ days, self, selfName, name, station, color, label }: { days: FlowDay[]; self: string; selfName: string; name: string; station: string | null; color: string; label: string }) {
  const D = FIGURE.standFlow;
  const area = useId();
  const [pick, setPick] = useState<{ date: string; at: Element } | null>(null);
  const picked = pick ? (days.find((x) => x.date === pick.date) ?? null) : null;
  const span = axisOf(days.flatMap((x) => [x.v, x.scale?.usual[0] ?? null, x.scale?.usual[1] ?? null]), 0.5);
  if (!days.length || !span) return null;
  const { scale, ticks } = niceScale(span.lo, span.hi, 4);
  const yOf = (v: number) => D.top + (1 - share(v, scale)) * (D.bottom - D.top);
  // いちばん高い日・低い日（数える日だけ。同じ値なら新しい日）。この日には別に大きな字があるので書かない。
  let top: FlowDay | null = null;
  let low: FlowDay | null = null;
  for (const x of days) {
    if (x.v == null || x.ins || x.ahead) continue;
    if (!top || x.v >= top.v!) top = x;
    if (!low || x.v <= low.v!) low = x;
  }
  return (
    <>
      <Frame size="l" label={label} kind="stand-flow" height={D.height} left={FIGURE.yAxis.width}>
        {(g) => {
          const step = (g.x1 - g.x0) / days.length;
          const xOf = (i: number) => g.x0 + (i + 0.5) * step;
          const banded = days.map((x, i) => ({ i, s: x.scale })).filter((p): p is { i: number; s: UsualScale } => p.s != null);
          const band = banded.length > 1 ? `${banded.map((p, k) => `${k ? "L" : "M"}${xOf(p.i)},${yOf(p.s.usual[1])}`).join("")}${[...banded].reverse().map((p) => `L${xOf(p.i)},${yOf(p.s.usual[0])}`).join("")}Z` : null;
          // 結ぶ区間：観測の日が 1 日ずつ続く所。
          const runs: { x: number; y: number }[][] = [];
          days.forEach((x, i) => {
            if (x.v == null || x.ins || x.ahead) return void runs.push([]);
            (runs[runs.length - 1] ?? runs[runs.push([]) - 1]).push({ x: xOf(i), y: yOf(x.v) });
          });
          const lines = runs.filter((r) => r.length > 1);
          const drawn = lines.map(curvePoints); // 描く曲線。数はこれを避ける
          const selfAt = days.findIndex((x) => x.date === self);
          const selfDay = selfAt < 0 ? null : days[selfAt];
          // 書く数：この日・いちばん高い日・低い日（この順に場所を取る）。線にも、縦の目盛りの字にも重ねない（12/28：12/13 の「13.4℃」に線がかかり、12/5 の「24.4」が目盛りの「25」に重なった）。
          const said = [
            ...(selfDay?.v != null ? [{ day: selfDay, text: `${formatNumber(selfDay.v, 1)}${UNIT.temp}`, size: TYPE_SIZE.base, low: false, off: D.self / 2 }] : []),
            ...(top && top !== selfDay ? [{ day: top, text: formatNumber(top.v!, 1), size: TYPE_SIZE.xs, low: false, off: 0 }] : []),
            ...(low && low !== selfDay && low !== top ? [{ day: low, text: formatNumber(low.v!, 1), size: TYPE_SIZE.xs, low: true, off: 0 }] : []),
          ].map((s) => ({ ...s, width: tickWidth(s.text, s.size) }));
          const numbersIn = (words: Box[]) => wordsAt(said.map((s) => ({ x: xOf(days.indexOf(s.day)), y: yOf(s.day.v!), width: s.width, low: s.low, off: s.off })), drawn, words, { x0: g.x0, x1: g.x1, y0: 0, y1: D.bottom + D.text });
          const nums = numbersIn([]).map((at, i) => wordBox(at.x - said[i].width / 2, said[i].width, at.y));
          // 帯の名前の置き場：帯のすぐ上か下で、線・数にいちばん触れない所（左から順に試す）。線の上に描き、字のふちは面の色で抜く。
          const dots = days.flatMap((x, i) => (x.v == null ? [] : [{ x: xOf(i), y: yOf(x.v) }]));
          const spots = banded.flatMap((p) => [yOf(p.s.usual[1]) - 5, yOf(p.s.usual[0]) + D.text].map((y) => ({ x: xOf(p.i) + 4, y }))).filter((s) => s.x + D.bandName <= g.x1 && s.y > D.top && s.y < D.bottom);
          const hits = (s: { x: number; y: number }) => {
            const inside = (q: { x: number; y: number }) => q.x > s.x && q.x < s.x + D.bandName && q.y > s.y - D.text && q.y < s.y + 4;
            return dots.filter((q) => inside(q)).length + nums.filter((b) => b.l < s.x + D.bandName && b.r > s.x && b.t < s.y + 4 && b.b > s.y - D.text).length * days.length;
          };
          const nameAt = spots.map((s) => ({ ...s, n: hits(s) })).sort((a, b) => a.n - b.n)[0] ?? { x: g.x0 + 4, y: D.top };
          // 狭い幅では、帯の名前がどこに置いても数に触れることがある。そのときは数の側がよける（触れていなければ、場所は変わらない）。
          const places = numbersIn(band ? [wordBox(nameAt.x, tickWidth(BAND_NAME), nameAt.y)] : []);
          return (
            <>
              <YRuler g={g} ticks={ticks} yOf={yOf} />
              <defs>
                <linearGradient id={area} x1="0" x2="0" y1="0" y2="1">
                  <stop offset="0" stopColor={mix(color, D.area[0])} />
                  <stop offset="1" stopColor={mix(color, D.area[1])} />
                </linearGradient>
              </defs>
              {band && <path data-usual d={band} className="fig-band" />}
              {banded.length > 1 && <path data-mid d={linePath(banded.map((p) => ({ x: xOf(p.i), y: yOf(p.s.mid) })))} fill="none" className="fig-tick" strokeDasharray={FIGURE.dash.none} />}
              {lines.map((r) => <path key={`a${r[0].x}`} d={`${linePath(r)}L${r[r.length - 1].x},${D.bottom}L${r[0].x},${D.bottom}Z`} fill={`url(#${area})`} />)}
              {lines.map((r) => <path key={`l${r[0].x}`} data-line d={linePath(r)} fill="none" stroke={color} strokeWidth={STROKE.select} strokeLinejoin="round" strokeLinecap="round" />)}
              {days.map((x, i) => {
                if (x.v == null) return null;
                const lone = !x.ins && !x.ahead && !lines.some((r) => r.some((p) => p.x === xOf(i)));
                if (x.ins || x.ahead) return <circle key={x.date} data-pt={x.ins ? "ins" : "ahead"} cx={xOf(i)} cy={yOf(x.v)} r={D.dot + 1} fill="none" stroke={x.ins ? "var(--status-warning)" : color} strokeWidth={STROKE.hair} strokeDasharray={FIGURE.dash.pending} />;
                return lone ? <circle key={x.date} data-pt="lone" cx={xOf(i)} cy={yOf(x.v)} r={D.dot} fill={color} /> : null;
              })}
              {band && (
                <text data-band-name x={nameAt.x} y={nameAt.y} className="chart-tick stand-band-name">
                  {BAND_NAME}
                </text>
              )}
              {picked && picked.v != null && <circle data-picked cx={xOf(days.indexOf(picked))} cy={yOf(picked.v)} r={D.self - 1} fill={color} stroke="var(--ink-primary)" strokeWidth={STROKE.hair} />}
              {selfDay && selfDay.v != null && (
                  <circle data-self cx={xOf(selfAt)} cy={yOf(selfDay.v)} r={D.self} fill={selfDay.ahead ? "var(--surface-inset)" : color} stroke={selfDay.ahead ? color : "var(--surface-inset)"} strokeWidth={STROKE.select} strokeDasharray={selfDay.ahead ? FIGURE.dash.pending : undefined} />
              )}
              {!pick && said.map((s, i) => {
                const own = s.day === selfDay;
                return (
                  <text key={s.day.date} {...(own ? { "data-self-v": true } : { "data-end": s.day.date })} x={places[i].x} y={places[i].y} textAnchor="middle" className={own ? "day-curve-num" : "chart-tick"} fill={own ? color : "var(--ink-secondary)"}>
                    {s.text}
                  </text>
                );
              })}
              {days.map((x, i) => (
                <rect key={x.date} className="fig-hit" role="button" tabIndex={0} aria-label={dateLabel(x.date)} x={g.x0 + i * step} y={0} width={step} height={D.bottom} onClick={(e) => setPick(pick?.date === x.date ? null : { date: x.date, at: e.currentTarget })} onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && setPick(pick?.date === x.date ? null : { date: x.date, at: e.currentTarget })} />
              ))}
              <text x={g.x0} y={g.base} className="chart-tick">
                {monthDay(days[0].date)}
              </text>
              {selfAt >= 0 && (
                <text x={g.x1} y={g.base} textAnchor="end" className="chart-tick stand-name">
                  {selfName}
                </text>
              )}
            </>
          );
        }}
      </Frame>
      <FloatNote anchor={pick?.at ?? null} open={!!picked} onClose={() => setPick(null)} title={picked ? dateLabel(picked.date) : null}>
        {picked && (
          <span className="change-note">
            <DayWeatherIcon row={picked.row} station={station} size={FIGURE.changeBars.icon} />
            <span className="change-note-v">
              <span>
                <small>{name}</small>
                <b style={{ color }}>{picked.v == null ? null : formatNumber(picked.v, 1)}</b>
                <small>{picked.v == null ? "値なし" : UNIT.temp}</small>
              </span>
              <span>
                <small>{picked.ahead ? "予報の値なら" : picked.ins ? "資料不足" : ""}</small>
                <b>{picked.v == null || picked.ins ? null : picked.word}</b>
              </span>
            </span>
          </span>
        )}
      </FloatNote>
    </>
  );
}
