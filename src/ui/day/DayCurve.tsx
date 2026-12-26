// 1 日の流れの図（12/19 渡辺さん「見た目もパッとしない」「見せ方が違う気がする」→ 見本 2）：気温の線の下を色で満たし、いちばん高い時・
// 低い時・いまに数を置く（目が止まる所）。日照は線の下の黄の帯、雨は時間ごとの 0 からの棒。予報の時間は網かけ、線は点線。
// 値は呼ぶ側が渡す（ここでは作らない）。位置は丸めない（画面の位置）。色は面の色に項目の色を混ぜて作る（透かしで弱めない、2.0b）。
import { useId } from "react";
import { formatNumber } from "../../../shared/numbers";
import { UNIT } from "../../design/format";
import { FIGURE } from "../../design/figure";
import { type EndPoint, type NowPoint, withNow } from "../../nowPoint";
import { DATA, STROKE, lineLook } from "../../design/tokens";
import { ForecastHatch } from "../kit";
import { Frame, Ruler, share, type FigureScale } from "../figures/figures";
import { linePath } from "../figures/scale";
import { BASIS } from "../../partText";

type V = number | null;
const mix = (color: string, pct: number) => `color-mix(in srgb, ${color} ${pct}%, var(--surface-inset))`;
const f1 = (v: number) => formatNumber(v, 1);

export function DayCurve({ scale, temp, sun, rain, rainTop, peak, trough, rainPeak, now: latest = null, forecastFrom = null, label }: {
  /** 気温の縦の範囲（呼ぶ側が決める）。 */
  scale: FigureScale;
  /** 1〜24 時の気温・日照（時間）・雨（mm）。null は値が無い。 */
  temp: V[];
  sun: V[];
  rain: V[];
  /** 雨の棒がいちばん高くなる量（呼ぶ側が、その日のいちばん多い 1 時間以上にする）。 */
  rainTop: number;
  /** いちばん高い時・低い時・雨のいちばん多い時の番号（0 から）。"now" は「いま」の点、EndPoint は正時の間の山と谷。無ければ数を置かない。 */
  peak: number | "now" | EndPoint | null;
  trough: number | "now" | EndPoint | null;
  rainPeak: number | null;
  /** 最新の観測（src/nowPoint.ts）。1 時の前は、この図（1 時から）には置かない。 */
  now?: NowPoint | null;
  forecastFrom?: number | null;
  label: string;
}) {
  const hatch = useId();
  const area = useId();
  const D = FIGURE.dayCurve;
  const look = lineLook("target", DATA.hot);
  const now = latest && latest.t >= 1 ? latest : null;
  return (
    <Frame size="l" label={label} kind="day-curve" height={D.height}>
      {(g) => {
        const n = temp.length;
        const step = (g.x1 - g.x0) / n;
        const xOf = (i: number) => g.x0 + step * (i + 0.5);
        const dot = (hour: number, v: number) => ({ hour, x: Math.max(g.x0, xOf(hour - 1)), y: yOf(v), v }); // 0:30 より前の山・谷は左の端に（図の外へ出さない）
        const yOf = (v: number) => D.floor - share(v, scale) * (D.floor - D.top);
        // 値が続く所だけ線でつなぐ（無い時間はつながない）。予報の時間は点線。
        const runs: { fc: boolean; pts: ReturnType<typeof dot>[] }[] = [];
        let joined = false;
        for (const p of withNow(temp.map((v, i) => ({ hour: i + 1, v, forecast: forecastFrom != null && i >= forecastFrom })), now)) {
          if (p.v != null) {
            const last = joined ? runs[runs.length - 1] : null;
            if (last?.fc === p.forecast) last.pts.push(dot(p.hour, p.v));
            else runs.push({ fc: p.forecast, pts: [...(last ? last.pts.slice(-1) : []), dot(p.hour, p.v)] });
          }
          joined = p.v != null;
        }
        const anchor = (i: number) => (i < 2 ? "start" : i > n - 3 ? "end" : "middle");
        const spot = (i: number | "now" | EndPoint | null) => {
          if (i === "now") return nowP;
          if (i != null && typeof i === "object") return dot(i.t, i.v);
          const v = i == null ? null : temp[i];
          return i == null || v == null ? null : dot(i + 1, v);
        };
        const mark = (i: number | "now" | EndPoint | null, color: string, below: boolean) => {
          const p = spot(i);
          if (!p) return null;
          const here = p.hour === nowP?.hour;
          // いまの線のすぐ横の数は、線をまたがないよう反対の側へ寄せる（いまの数とも重ならない）。
          const near = nowP && !here && Math.abs(p.x - nowP.x) < D.markHalf;
          const side = near ? (p.x < nowP.x ? "end" : "start") : anchor(p.hour - 1);
          return (
            <g data-mark={below ? "trough" : "peak"}>
              <circle cx={p.x} cy={p.y} r={D.dot} fill={color} />
              <text x={here ? p.x + (nowLeft ? D.now + 3 : -D.now - 3) : p.x} y={below ? p.y + D.text + 3 : p.y - 8} textAnchor={here ? (nowLeft ? "start" : "end") : side} className="day-curve-num" fill={color}>
                {f1(p.v)}
                {UNIT.temp}
              </text>
            </g>
          );
        };
        // 網かけは「いま」から（いまが無い日は、予報の始まりの 1 つ前の時刻から）。
        const fcX = forecastFrom == null ? g.x1 : now ? xOf(now.t - 1) : forecastFrom > 0 ? xOf(forecastFrom - 1) : g.x0;
        // いまの数は、いちばん高い時・低い時と同じ時なら書かない（同じ数を 2 度書かない）。字は高い時の数と反対の側へ。
        // 左に置く場所が無い朝は右へ（図の外へ出さない）。
        const nowP = now?.v == null ? null : dot(now.t, now.v);
        const peakP = spot(peak);
        const nowSame = nowP != null && [peakP, spot(trough)].some((p) => p?.hour === nowP.hour);
        const nowLeft = nowP != null && nowP.x - D.nowText >= g.x0 && ((peakP != null && peakP.hour > nowP.hour) || nowP.hour > n - 5);
        const rainH = (v: number) => share(v, { lo: 0, hi: rainTop }) * D.rain;
        const rp = rainPeak == null ? null : rain[rainPeak];
        return (
          <>
            <defs>
              <ForecastHatch id={hatch} />
              <linearGradient id={area} x1="0" x2="0" y1="0" y2="1">
                <stop offset="0" stopColor={mix(DATA.hot, D.area[0])} />
                <stop offset="1" stopColor={mix(DATA.hot, D.area[1])} />
              </linearGradient>
            </defs>
            {runs.map(({ pts: r }) => r.length > 1 && <path key={`a${r[0].hour}-${r[r.length - 1].hour}`} d={`${linePath(r)}L${r[r.length - 1].x},${D.bottom}L${r[0].x},${D.bottom}Z`} fill={`url(#${area})`} />)}
            {forecastFrom != null && forecastFrom < n && <rect data-hatch="forecast" x={fcX} y={0} width={g.x1 - fcX} height={D.rainBase} fill={`url(#${hatch})`} />}
            {sun.map((v, i) => v != null && v > 0 && <rect key={i} data-sun x={xOf(i) - step / 2 + STROKE.hair} y={D.bottom + D.sunGap} width={step - STROKE.hair * 2} height={D.sun} rx={D.sun / 2} fill={mix(DATA.sun, FIGURE.heat[5][0] + share(v, { lo: 0, hi: 1 }) * (FIGURE.heat[5][4] - FIGURE.heat[5][0]))} />)}
            {runs.map(({ fc, pts: r }) => {
              return r.length > 1 ? (
                <path key={`l${r[0].hour}-${r[r.length - 1].hour}`} data-line={fc ? "forecast" : "observed"} d={linePath(r)} fill="none" stroke={DATA.hot} strokeWidth={look.strokeWidth} strokeDasharray={fc ? FIGURE.dash.none : undefined} strokeLinecap="round" />
              ) : (
                <circle key={`p${r[0].hour}`} cx={r[0].x} cy={r[0].y} r={look.strokeWidth} fill={DATA.hot} />
              );
            })}
            {mark(peak, DATA.hot, false)}
            {mark(trough, DATA.cold, true)}
            {nowP && (
              <g data-now>
                <line x1={nowP.x} x2={nowP.x} y1={0} y2={D.rainBase} className="day-curve-now" />
                <circle cx={nowP.x} cy={nowP.y} r={D.now} className="fig-hollow day-curve-now" />
                <text x={nowP.x + (nowLeft ? -D.now : D.now)} y={D.text - 2} textAnchor={nowLeft ? "end" : "start"} className="day-curve-rain day-curve-nowv">
                  {BASIS.now}
                  {!nowSame && ` ${f1(nowP.v)}${UNIT.temp}`}
                </text>
              </g>
            )}
            {rain.map((v, i) => v != null && v > 0 && <rect key={i} data-rain x={xOf(i) - step / 2 + 1} y={D.rainBase - rainH(v)} width={step - 2} height={rainH(v)} rx={FIGURE.cell.radius} fill={DATA.rain} />)}
            {rainPeak != null && rp != null && rp > 0 && (
              <text x={xOf(rainPeak)} y={D.rainBase - rainH(rp) - 5} textAnchor={anchor(rainPeak)} className="day-curve-rain" fill={DATA.rain}>
                {f1(rp)}
                {UNIT.rain}
              </text>
            )}
            <line x1={g.x0} x2={g.x1} y1={D.rainBase} y2={D.rainBase} className="fig-track" />
            <Ruler g={g} start="1時" mid="12時" midX={xOf(11)} end="24時" />
          </>
        );
      }}
    </Frame>
  );
}
