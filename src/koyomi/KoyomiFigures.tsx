// 暦のカレンダーの 2 つの図（src/koyomi/KoyomiSheet.tsx から）：1 年のあらまし（帯 2 本）と 365 日のます。
// 季節の差し色（season.*）は季節の名前を表すこの塗りだけ（docs/design-system.md 2 章）。今日の印はアクセントの緑にしない。
import type { KeyboardEvent } from "react";
import { useMemo, useRef } from "react";
import type { SeasonName } from "../../shared/seasonCalendar";
import { RADIUS, STROKE } from "../design/tokens";
import { type KoyomiDay, koyomiYear, seasonStarts } from "./koyomiNow";

const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;

export const SEASON_VAR: Record<SeasonName, string> = {
  春: "var(--season-spring)",
  夏: "var(--season-summer)",
  秋: "var(--season-autumn)",
  冬: "var(--season-winter)",
};
const SEASONS: SeasonName[] = ["春", "夏", "秋", "冬"];

// 1 年のあらまし（viewBox の単位はほぼ px。390 幅のシートで約 350px に伸びる）。
const BAND = { w: 360, left: 30, h: 8, label: 12 } as const;
const BAND_GAP = BAND.h / 2;

export function YearBand({ year, today }: { year: number; today: string }) {
  const grid = useMemo(() => koyomiYear(year), [year]);
  if (!grid) return null;
  const days = grid.flat();
  const dw = (BAND.w - BAND.left) / days.length;
  const x = (i: number) => BAND.left + i * dw;
  const idx = (d: string) => days.findIndex((k) => k.date === d);
  // 同じ季節が続く所を 1 本の帯に。
  const runs = (key: "koyomi" | "meteo") => {
    const out: { from: number; to: number; s: SeasonName }[] = [];
    days.forEach((d, i) => {
      const last = out[out.length - 1];
      if (last && last.s === d[key]) last.to = i + 1;
      else out.push({ from: i, to: i + 1, s: d[key] });
    });
    return out;
  };
  const starts = seasonStarts(year) ?? [];
  const lo = Math.min(...starts.map((x) => x.ahead));
  const hi = Math.max(...starts.map((x) => x.ahead));
  const ti = idx(today);
  const y2 = BAND.h * 2 + BAND_GAP;
  const H = y2 + BAND.label + 4;
  // 答え：早さはどの年も 3〜4 週間（21〜28 日）に収まる（2024〜2027 で 23〜27 日、test/koyomi-now.test.ts）。外れたら日数のまま言う。
  const answer = lo >= 21 && hi <= 28 ? "暦のほうが、3〜4 週間早く次の季節に入ります" : `暦のほうが、${lo}〜${hi} 日早く次の季節に入ります`;
  return (
    <figure className="koyomi-band">
      <p className="koyomi-answer">{answer}</p>
      <svg viewBox={`0 0 ${BAND.w} ${H}`} role="img" aria-label={`${year} 年の暦の季節と気象の季節。暦では ${lo}〜${hi} 日早く次の季節が始まる`}>
        <text x={0} y={BAND.h - 0.5} className="koyomi-band-label">暦</text>
        <text x={0} y={y2 - 0.5} className="koyomi-band-label">気象</text>
        {runs("koyomi").map((r) => (
          <rect key={`k${r.from}`} x={x(r.from)} y={0} width={(r.to - r.from) * dw} height={BAND.h} fill={SEASON_VAR[r.s]} />
        ))}
        {runs("meteo").map((r) => (
          <rect key={`m${r.from}`} x={x(r.from)} y={BAND.h + BAND_GAP} width={(r.to - r.from) * dw} height={BAND.h} fill={SEASON_VAR[r.s]} />
        ))}
        {grid.map((m, mi) => {
          const i = idx(m[0].date);
          return (
            <text key={mi} x={x(i) + 1} y={H - 2} className="koyomi-band-month">
              {mi + 1}
            </text>
          );
        })}
        {ti >= 0 && <line x1={x(ti) + dw / 2} x2={x(ti) + dw / 2} y1={-1} y2={y2 + 1} className="koyomi-band-today" />}
      </svg>
      <figcaption>
        <span className="koyomi-legend">
          {SEASONS.map((s) => (
            <span key={s}>
              <i style={{ background: SEASON_VAR[s] }} />
              {s}
            </span>
          ))}
        </span>
        <span>上＝暦（立春・立夏・立秋・立冬から）、下＝気象（気象庁、3 か月ずつ）</span>
      </figcaption>
      {/* 数は答えの根拠として小さく（docs/koyomi.md 4 章 #14）。 */}
      <table className="koyomi-ahead" aria-label="季節ごとの始まりの日">
        <thead>
          <tr>
            <th scope="col">季節</th>
            <th scope="col">暦</th>
            <th scope="col">気象</th>
            <th scope="col">早さ</th>
          </tr>
        </thead>
        <tbody>
          {starts.map((x) => (
            <tr key={x.season}>
              <th scope="row">
                <i style={{ background: SEASON_VAR[x.season] }} />
                {x.season}
              </th>
              <td>
                {md(x.koyomi)} {x.term}
              </td>
              <td>{md(x.meteo)}</td>
              <td className="koyomi-ahead-n">{x.ahead} 日</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="koyomi-note-why">暦の季節は冬至・春分・夏至・秋分を真ん中に置いて区切り、気象の季節は月で 3 か月ずつ区切ります。物差しが違うので、始まる日も違います。</p>
    </figure>
  );
}

// 365 日のます（12/19 の見本の形）：1 行が 1 か月、1 ますが 1 日。上の半分が暦の季節、下の半分が気象の季節。
// 暦の季節が先に来ている日は濃く縁取り、節気の日に点と名前、今日に輪。ますは小さいので、行のどこを押しても近い日を選ぶ（押せる範囲は 1 行の高さ）。
const G = { left: 30, w: 10, gap: STROKE.hair, half: 8, name: 11, rowGap: 6 } as const;
const G_ROW = G.name + G.half * 2 + G.rowGap;
const G_W = G.left + 31 * (G.w + G.gap);

export function YearGrid({ year, today, picked, onPick }: { year: number; today: string; picked: string | null; onPick: (el: Element, d: KoyomiDay) => void }) {
  const grid = useMemo(() => koyomiYear(year), [year]);
  const last = useRef<string | null>(null);
  const drag = useRef(false);
  if (!grid) return null;
  // 押した所・なぞっている所の日（12/21 渡辺さん「スワイプでも発火するように」）：行と列を指の位置から決める。
  // 横になぞると日が替わり、縦の動きはシートのスクロールに任せる（touch-action: pan-y）。
  const at = (svg: SVGSVGElement, clientX: number, clientY: number) => {
    const box = svg.getBoundingClientRect();
    const ux = ((clientX - box.left) / box.width) * G_W;
    const uy = ((clientY - box.top) / box.height) * G_ROW * 12;
    const mi = Math.max(0, Math.min(11, Math.floor(uy / G_ROW)));
    const days = grid[mi];
    const i = Math.max(0, Math.min(days.length - 1, Math.floor((ux - G.left) / (G.w + G.gap))));
    const el = svg.querySelector(`[data-date="${days[i].date}"]`);
    if (el && days[i].date !== last.current) {
      last.current = days[i].date;
      onPick(el, days[i]);
    }
  };
  const key = (e: KeyboardEvent<SVGGElement>, days: KoyomiDay[]) => {
    const i = days.findIndex((x) => x.date === picked);
    let d: KoyomiDay | undefined;
    if ((e.key === "ArrowRight" || e.key === "ArrowLeft") && i >= 0) d = days[Math.max(0, Math.min(days.length - 1, i + (e.key === "ArrowRight" ? 1 : -1)))];
    else if (e.key === "Enter" || e.key === " ") d = days.find((x) => x.date === today) ?? days.find((x) => x.term) ?? days[0];
    if (!d) return;
    e.preventDefault();
    const el = e.currentTarget.querySelector(`[data-date="${d.date}"]`);
    if (el) onPick(el, d);
  };
  return (
    <svg
      className="koyomi-grid"
      viewBox={`0 0 ${G_W} ${G_ROW * 12}`}
      aria-label={`${year} 年の ${grid.flat().length} 日の暦の季節と気象の季節`}
      onPointerDown={(e) => {
        drag.current = true;
        last.current = null;
        at(e.currentTarget, e.clientX, e.clientY);
      }}
      onPointerMove={(e) => drag.current && at(e.currentTarget, e.clientX, e.clientY)}
      onPointerUp={() => (drag.current = false)}
      onPointerCancel={() => (drag.current = false)}
      onPointerLeave={() => (drag.current = false)}
    >
      {grid.map((days, mi) => {
        const y0 = mi * G_ROW;
        const top = y0 + G.name;
        return (
          <g
            key={mi}
            role="button"
            tabIndex={0}
            aria-label={`${mi + 1}月。押すと、その日の暦の季節と気象の季節。左右の矢印で日を移る`}
            className="koyomi-grid-row"
            onKeyDown={(e) => key(e, days)}
          >
            <rect x={G.left} y={y0} width={G_W - G.left} height={G_ROW} className="koyomi-hit" />
            <text x={0} y={top + G.half + STROKE.focus * 2} className="koyomi-grid-month">{mi + 1}月</text>
            {days.map((d, di) => {
              const x = G.left + di * (G.w + G.gap);
              const off = d.koyomi !== d.meteo;
              const mark = d.date === today || d.date === picked;
              return (
                <g key={d.date} data-date={d.date} data-differ={off || undefined} data-today={d.date === today || undefined}>
                  <rect x={x} y={top} width={G.w} height={G.half} fill={SEASON_VAR[d.koyomi]} className={off ? undefined : "koyomi-same"} />
                  <rect x={x} y={top + G.half} width={G.w} height={G.half} fill={SEASON_VAR[d.meteo]} className={off ? "koyomi-meteo" : "koyomi-same koyomi-meteo"} />
                  {off && <rect x={x} y={top} width={G.w} height={G.half * 2} rx={RADIUS.tick} className="koyomi-differ" />}
                  {mark && <rect x={x - STROKE.select} y={top - STROKE.select} width={G.w + STROKE.select * 2} height={G.half * 2 + STROKE.select * 2} rx={RADIUS.tick} className={d.date === today ? "koyomi-today" : "koyomi-picked"} />}
                  {d.term && (
                    <>
                      <circle cx={x + G.w / 2} cy={top + G.half} r={STROKE.focus} className="koyomi-dot" />
                      <text x={x + G.w / 2} y={top - STROKE.focus} className="koyomi-grid-term" textAnchor="middle">{d.term}</text>
                    </>
                  )}
                </g>
              );
            })}
          </g>
        );
      })}
    </svg>
  );
}
