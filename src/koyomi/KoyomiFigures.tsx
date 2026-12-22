// 暦のカレンダーの図（src/koyomi/KoyomiSheet.tsx から）：1 年のあらまし（帯 2 本を斜めの帯でつなぐ）。
// 帯をなぞると日が選べ、その日の 2 つの季節は図のすぐ下にいつも出る（12/22 渡辺さん「A」。365 日のますはやめた）。
// 季節の差し色（season.*）は季節の名前を表すこの塗りだけ（docs/design-system.md 2 章）。今日の印はアクセントの緑にしない。
import type { KeyboardEvent, PointerEvent, ReactNode } from "react";
import { useMemo, useRef } from "react";
import type { SeasonName } from "../../shared/seasonCalendar";
import { SEASON_VAR } from "./seasonColor";
import { type KoyomiDay, koyomiYear, seasonStarts } from "./koyomiNow";

const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;


// 1 年のあらまし：暦の季節の帯（上）と気象の季節の帯（下）を、同じ季節どうし斜めの帯でつなぐ（12/22 渡辺さん決定「試し C」。
// 表と凡例はやめ、始まる日は帯の端に、遅れて始まる日数は斜めの線の横に書く）。viewBox の単位はほぼ px（390 幅のシートで約 360px）。
const BAND_H = 12;
// 斜めの帯の高さは帯の 2.5 本分（斜めの線が見分けられ、日数の字が間に入る）
const BAND = { w: 360, left: 30, h: BAND_H, gap: BAND_H * 2.5, top: 16, label: 12 } as const;

export function YearBand({ year, today, picked, onPick, children }: { year: number; today: string; picked: string; onPick: (d: KoyomiDay) => void; children?: ReactNode }) {
  const grid = useMemo(() => koyomiYear(year), [year]);
  const drag = useRef(false);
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
  const top = runs("koyomi");
  const bottom = runs("meteo");
  const starts = seasonStarts(year) ?? [];
  const lo = Math.min(...starts.map((x) => x.ahead));
  const hi = Math.max(...starts.map((x) => x.ahead));
  const ti = idx(today);
  const y1 = BAND.top + BAND.h; // 上の帯の下の端
  const y2 = y1 + BAND.gap; // 下の帯の上の端
  const H = y2 + BAND.h + BAND.label + 4;
  // 答え：早さはどの年も 3〜4 週間（21〜28 日）に収まる（2024〜2027 で 23〜27 日、test/koyomi-now.test.ts）。外れたら日数のまま言う。
  const answer = lo >= 21 && hi <= 28 ? "暦のほうが、3〜4 週間早く次の季節に入ります" : `暦のほうが、${lo}〜${hi} 日早く次の季節に入ります`;
  const pi = idx(picked);
  // なぞった所の日：指の横の位置から（縦の動きはシートのスクロールに任せる、touch-action: pan-y）。
  const at = (e: PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const ux = ((e.clientX - box.left) / box.width) * BAND.w;
    const i = Math.max(0, Math.min(days.length - 1, Math.floor((ux - BAND.left) / dw)));
    if (days[i].date !== picked) onPick(days[i]);
  };
  const key = (e: KeyboardEvent<SVGSVGElement>) => {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : e.key === "PageDown" ? 7 : e.key === "PageUp" ? -7 : 0;
    if (!step) return;
    e.preventDefault();
    onPick(days[Math.max(0, Math.min(days.length - 1, (pi < 0 ? 0 : pi) + step))]);
  };
  return (
    <figure className="koyomi-band">
      <p className="koyomi-answer">{answer}</p>
      <svg
        viewBox={`0 0 ${BAND.w} ${H}`}
        role="slider"
        tabIndex={0}
        aria-valuemin={1}
        aria-valuemax={days.length}
        aria-valuenow={pi + 1}
        aria-valuetext={md(picked)}
        onPointerDown={(e) => {
          drag.current = true;
          at(e);
        }}
        onPointerMove={(e) => drag.current && at(e)}
        onPointerUp={() => (drag.current = false)}
        onPointerCancel={() => (drag.current = false)}
        onPointerLeave={() => (drag.current = false)}
        onKeyDown={key}
        aria-label={`帯をなぞると日を選べる。${year} 年の暦の季節と気象の季節を、季節ごとの斜めの帯でつないだ図。${starts.map((x) => `${x.season}は暦 ${md(x.koyomi)} ${x.term}、気象 ${md(x.meteo)}、${x.ahead} 日`).join("。")}`}>
        <text x={0} y={y1 - 2} className="koyomi-band-label">暦</text>
        <text x={0} y={y2 + BAND.h - 2} className="koyomi-band-label">気象</text>
        {top.map((r) => (
          <rect key={`k${r.from}`} x={x(r.from)} y={BAND.top} width={(r.to - r.from) * dw} height={BAND.h} fill={SEASON_VAR[r.s]} />
        ))}
        {bottom.map((r) => (
          <rect key={`m${r.from}`} x={x(r.from)} y={y2} width={(r.to - r.from) * dw} height={BAND.h} fill={SEASON_VAR[r.s]} />
        ))}
        {/* 同じ季節どうし（上の n 本目と下の n 本目）を斜めの帯で */}
        {top.map((r, i) => {
          const m = bottom[i];
          if (!m || m.s !== r.s) return null;
          return <polygon key={`j${r.from}`} className="koyomi-band-join" points={`${x(r.from)},${y1} ${x(r.to)},${y1} ${x(m.to)},${y2} ${x(m.from)},${y2}`} fill={SEASON_VAR[r.s]} />;
        })}
        {starts.map((s) => {
          const a = x(idx(s.koyomi));
          const b = x(idx(s.meteo));
          return (
            <g key={s.season}>
              <line x1={a} y1={y1} x2={b} y2={y2} className="koyomi-band-edge" />
              <text x={a + (b - a) * 0.6 + 4} y={y1 + BAND.gap * 0.6 + 4} className="koyomi-band-days">
                {s.ahead}日
              </text>
              <text x={a} y={BAND.top - 6} className="koyomi-band-date" textAnchor={a > BAND.w - 40 ? "end" : "middle"}>
                {md(s.koyomi)} {s.term}
              </text>
              <text x={b} y={y2 + BAND.h + BAND.label} className="koyomi-band-date" textAnchor="middle">
                {md(s.meteo)}
              </text>
            </g>
          );
        })}
        {ti >= 0 && <line x1={x(ti) + dw / 2} x2={x(ti) + dw / 2} y1={BAND.top - 3} y2={y2 + BAND.h + 3} className="koyomi-band-today" />}
        {pi >= 0 && pi !== ti && (
          <g className="koyomi-band-pick">
            <line x1={x(pi) + dw / 2} x2={x(pi) + dw / 2} y1={BAND.top} y2={y2 + BAND.h} />
            <circle cx={x(pi) + dw / 2} cy={BAND.top} r={BAND.h / 3} />
          </g>
        )}
      </svg>
      <figcaption>同じ季節を、上（暦）から下（気象）へ斜めにつないだ図。数は気象の季節が遅れて始まる日数</figcaption>
      {children}
      <p className="koyomi-note-why">暦の季節は冬至・春分・夏至・秋分を真ん中に置いて区切り、気象の季節は月で 3 か月ずつ区切ります。物差しが違うので、始まる日も違います。</p>
    </figure>
  );
}
