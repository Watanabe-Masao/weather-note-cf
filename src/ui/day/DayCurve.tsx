// 1 日の流れの図（12/19 渡辺さん「見た目もパッとしない」「見せ方が違う気がする」→ 見本 2）：気温の線の下を色で満たし、いちばん高い時・
// 低い時・いまに数を置く（目が止まる所）。日照は線の下の黄の帯、雨は時間ごとの 0 からの棒。予報の時間は網かけ、線は点線。
// 値は呼ぶ側が渡す（ここでは作らない）。位置は丸めない（画面の位置）。色は面の色に項目の色を混ぜて作る（透かしで弱めない、2.0b）。
import { useId } from "react";
import { formatNumber } from "../../../shared/numbers";
import { UNIT } from "../../design/format";
import { FIGURE } from "../../design/figure";
import { DATA, STROKE, lineLook } from "../../design/tokens";
import { ForecastHatch } from "../kit";
import { Frame, Ruler, share, type FigureScale } from "../figures/figures";
import { linePath } from "../figures/scale";

type V = number | null;
const mix = (color: string, pct: number) => `color-mix(in srgb, ${color} ${pct}%, var(--surface-inset))`;
const f1 = (v: number) => formatNumber(v, 1);

export function DayCurve({ scale, temp, sun, rain, rainTop, peak, trough, rainPeak, now = null, forecastFrom = null, label }: {
  /** 気温の縦の範囲（呼ぶ側が決める）。 */
  scale: FigureScale;
  /** 1〜24 時の気温・日照（時間）・雨（mm）。null は値が無い。 */
  temp: V[];
  sun: V[];
  rain: V[];
  /** 雨の棒がいちばん高くなる量（超える棒は上端で止まる）。 */
  rainTop: number;
  /** いちばん高い時・低い時・雨のいちばん多い時の番号（0 から）。無ければ数を置かない。 */
  peak: number | null;
  trough: number | null;
  rainPeak: number | null;
  now?: number | null;
  forecastFrom?: number | null;
  label: string;
}) {
  const hatch = useId();
  const area = useId();
  const D = FIGURE.dayCurve;
  const look = lineLook("target", DATA.hot);
  return (
    <Frame size="l" label={label} kind="day-curve" height={D.height}>
      {(g) => {
        const n = temp.length;
        const step = (g.x1 - g.x0) / n;
        const xOf = (i: number) => g.x0 + step * (i + 0.5);
        const yOf = (v: number) => D.floor - share(v, scale) * (D.floor - D.top);
        const pts = temp.map((v, i) => (v == null ? null : { i, x: xOf(i), y: yOf(v) }));
        // 値が続く所だけ線でつなぐ（無い時間はつながない）。予報の時間は点線。
        const runs: { x: number; y: number; i: number }[][] = [];
        pts.forEach((p, i) => {
          if (!p) return;
          const last = runs[runs.length - 1];
          if (last && last[last.length - 1].i === i - 1 && (forecastFrom == null || i !== forecastFrom)) last.push(p);
          else runs.push(last && last[last.length - 1].i === i - 1 ? [last[last.length - 1], p] : [p]);
        });
        const anchor = (i: number) => (i < 2 ? "start" : i > n - 3 ? "end" : "middle");
        const mark = (i: number | null, color: string, below: boolean) => {
          const p = i == null ? null : pts[i];
          const v = i == null ? null : temp[i];
          if (!p || v == null) return null;
          return (
            <g data-mark={below ? "trough" : "peak"}>
              <circle cx={p.x} cy={p.y} r={D.dot} fill={color} />
              <text x={i === now ? p.x + (nowLeft ? D.now + 3 : -D.now - 3) : p.x} y={below ? p.y + D.text + 3 : p.y - 8} textAnchor={i === now ? (nowLeft ? "start" : "end") : anchor(p.i)} className="day-curve-num" fill={color}>
                {f1(v)}
                {UNIT.temp}
              </text>
            </g>
          );
        };
        const fcX = forecastFrom == null ? g.x1 : forecastFrom > 0 ? xOf(forecastFrom - 1) : g.x0;
        // いまの数は、いちばん高い時・低い時と同じ時なら書かない（同じ数を 2 度書かない）。字は高い時の数と反対の側へ。
        const nowSame = now != null && (now === peak || now === trough);
        const nowLeft = now != null && (peak != null && peak > now ? true : now > n - 6);
        const nowP = now == null ? null : pts[now];
        const nowV = now == null ? null : temp[now];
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
            {runs.map((r) => r.length > 1 && <path key={`a${r[0].i}-${r[r.length - 1].i}`} d={`${linePath(r)}L${r[r.length - 1].x},${D.bottom}L${r[0].x},${D.bottom}Z`} fill={`url(#${area})`} />)}
            {forecastFrom != null && forecastFrom < n && <rect data-hatch="forecast" x={fcX} y={0} width={g.x1 - fcX} height={D.rainBase} fill={`url(#${hatch})`} />}
            {sun.map((v, i) => v != null && v > 0 && <rect key={i} data-sun x={xOf(i) - step / 2 + STROKE.hair} y={D.bottom + D.sunGap} width={step - STROKE.hair * 2} height={D.sun} rx={D.sun / 2} fill={mix(DATA.sun, FIGURE.heat[5][0] + share(v, { lo: 0, hi: 1 }) * (FIGURE.heat[5][4] - FIGURE.heat[5][0]))} />)}
            {runs.map((r) => {
              const fc = forecastFrom != null && r[r.length - 1].i >= forecastFrom;
              return r.length > 1 ? (
                <path key={`l${r[0].i}-${r[r.length - 1].i}`} data-line={fc ? "forecast" : "observed"} d={linePath(r)} fill="none" stroke={DATA.hot} strokeWidth={look.strokeWidth} strokeDasharray={fc ? FIGURE.dash.none : undefined} strokeLinecap="round" />
              ) : (
                <circle key={`p${r[0].i}`} cx={r[0].x} cy={r[0].y} r={look.strokeWidth} fill={DATA.hot} />
              );
            })}
            {mark(peak, DATA.hot, false)}
            {mark(trough, DATA.cold, true)}
            {nowP && (
              <g data-now>
                <line x1={nowP.x} x2={nowP.x} y1={0} y2={D.rainBase} className="day-curve-now" />
                <circle cx={nowP.x} cy={nowP.y} r={D.now} className="fig-hollow day-curve-now" />
                <text x={nowP.x + (nowLeft ? -D.now : D.now)} y={D.text - 2} textAnchor={nowLeft ? "end" : "start"} className="day-curve-rain day-curve-nowv">
                  いま
                  {nowV != null && !nowSame && ` ${f1(nowV)}${UNIT.temp}`}
                </text>
              </g>
            )}
            {rain.map((v, i) => v != null && v > 0 && <rect key={i} data-rain x={xOf(i) - step / 2 + 1} y={D.rainBase - rainH(v)} width={step - 2} height={rainH(v)} rx={FIGURE.cell.radius} fill={DATA.rain} />)}
            {/* 上の端を超えた時間は「上に続く」印（同じ高さの棒が同じ雨に見えないように。MiniDayChart と同じ）。 */}
            {rain.map((v, i) => v != null && v > rainTop && <path key={`over${i}`} data-rain-over={i + 1} d={`M${xOf(i) - step / 4},${D.rainBase - rainH(v) - 3}l${step / 4},-4l${step / 4},4`} fill="none" stroke={DATA.rain} strokeWidth={lineLook("target", DATA.rain, { weight: "minor" }).strokeWidth} strokeLinecap="round" strokeLinejoin="round" />)}
            {rainPeak != null && rp != null && rp > 0 && (
              <text x={xOf(rainPeak)} y={D.rainBase - rainH(rp) - (rp > rainTop ? 9 : 5)} textAnchor={anchor(rainPeak)} className="day-curve-rain" fill={DATA.rain}>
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
