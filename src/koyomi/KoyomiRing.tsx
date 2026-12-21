// 決まり：docs/koyomi.md（1 章の芯：開きたくなる・今その季節の中にいることが楽しくなる）。
// 一年の輪と今日の太陽（12/21 渡辺さん「一日、一日が過ぎて季節が変わっていく…今その中にいることが楽しくなるように」）。
// 輪は太陽の一年の通り道（視黄経）。下が冬至（太陽がいちばん低い）、左が春分、上が夏至、右が秋分で、時計回りに進む。
// 二十四節気は 15° ごとの目盛り、七十二候は 5° ごとの小さな点。今日の太陽の点は 1 日に約 1° 進む。
// 輪をなぞると季節を行き来でき、離すと今日へ戻る。輪の中は、その日の節気と候（暦の言葉）。下は、その日の昼の長さと前の日との違い（天文の計算。天気ではない）。
import type { CSSProperties, PointerEvent } from "react";
import { useMemo, useRef, useState } from "react";
import { addDays } from "../../shared/dates";
import { latLonOf, type Where } from "../../shared/dayParts";
import { koyomiSeasonOf } from "../../shared/koyomiSeason";
import { calendarDays, SOLAR_TERMS } from "../../shared/solarTerms";
import { solarTimes } from "../../shared/sunTimes";
import { SEASON_VAR } from "./KoyomiFigures";
import { kouOf, sunLongitude } from "./kou";
import { koyomiNow } from "./koyomiNow";

const R = { size: 320, r: 128, tick: 6, major: 12, label: 152 } as const;
const C = R.size / 2;
// 視黄経 L → 画面の角（度、右が 0、下が 90）：冬至 270° が下、春分 0° が左。
const phi = (L: number) => ((L - 180) * Math.PI) / 180;
const pt = (L: number, r: number) => [C + r * Math.cos(phi(L)), C + r * Math.sin(phi(L))] as const;
function arc(L1: number, L2: number, r: number) {
  const span = (((L2 - L1) % 360) + 360) % 360;
  const [x1, y1] = pt(L1, r);
  const [x2, y2] = pt(L1 + span, r);
  return `M${x1} ${y1} A${r} ${r} 0 ${span > 180 ? 1 : 0} 1 ${x2} ${y2}`;
}
const SEASON_ARCS = [
  { s: "春", from: 315, to: 45 },
  { s: "夏", from: 45, to: 135 },
  { s: "秋", from: 135, to: 225 },
  { s: "冬", from: 225, to: 315 },
] as const;
const MAJOR = SOLAR_TERMS.filter((t) => t.lon % 45 === 0);
const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;
const wd = (d: string) => "日月火水木金土"[new Date(`${d}T00:00:00Z`).getUTCDay()];
const dayLen = (d: string, w: Where) => {
  const { lat, lon } = latLonOf(w);
  const t = solarTimes(d, lat, lon);
  return t.set - t.rise; // 分（小数）
};

const secText = (s: number) => (s < 60 ? `${s} 秒` : `${Math.floor(s / 60)} 分 ${s % 60} 秒`);

export function KoyomiRing({ today, station, placeName }: { today: string; station: Where; placeName: string }) {
  const [view, setView] = useState<string | null>(null);
  const drag = useRef(false);
  const day = view ?? today;
  const L0 = useMemo(() => sunLongitude(today), [today]);
  const L = useMemo(() => sunLongitude(day), [day]);
  const kou = useMemo(() => kouOf(day), [day]);
  const now = useMemo(() => koyomiNow(day), [day]);
  const season = koyomiSeasonOf(day);
  const termStart = SOLAR_TERMS.find((t) => t.ja === kou.term)?.lon ?? L;
  const len = dayLen(day, station);
  const diffSec = Math.round((len - dayLen(addDays(day, -1), station)) * 60);
  const shift = calendarDays(today, day);

  const move = (e: PointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - box.left) / box.width) * R.size - C;
    const y = ((e.clientY - box.top) / box.height) * R.size - C;
    const Lp = (Math.atan2(y, x) * 180) / Math.PI + 180;
    const off = ((((Lp - L0 + 540) % 360) + 360) % 360) - 180; // 今日から −180〜+180°
    setView(addDays(today, Math.round(off / 0.9856)));
  };
  const end = () => {
    drag.current = false;
    setView(null);
  };
  const tone = season.kind === "ok" ? SEASON_VAR[season.season] : "var(--ink-secondary)";
  const next = now.kind === "ok" ? now.next : null;
  const untilNext = next?.date ? calendarDays(day, next.date) : null;

  return (
    <section className="koyomi-ring" aria-label="一年の輪と今日の太陽" style={{ "--koyomi-tone": tone } as CSSProperties} data-moving={view ? "" : undefined}>
      <div className="koyomi-ring-stage">
        <svg
          viewBox={`0 0 ${R.size} ${R.size}`}
          role="img"
          aria-label={`太陽の一年の通り道。今日の太陽は${kou.term}の${kou.part}。輪をなぞると、ほかの日へ動かせる`}
          onPointerDown={(e) => {
            drag.current = true;
            e.currentTarget.setPointerCapture(e.pointerId);
            move(e);
          }}
          onPointerMove={(e) => drag.current && move(e)}
          onPointerUp={end}
          onPointerCancel={end}
        >
          <defs>
            <radialGradient id="koyomi-sun-glow">
              <stop offset="0" stopColor="var(--season-light)" stopOpacity="0.9" />
              <stop offset="1" stopColor="var(--season-light)" stopOpacity="0" />
            </radialGradient>
          </defs>
          {SEASON_ARCS.map((a) => (
            <path key={a.s} d={arc(a.from, a.to, R.r)} className="koyomi-ring-season" stroke={SEASON_VAR[a.s]} />
          ))}
          <path d={arc(termStart, L, R.r)} className="koyomi-ring-now" />
          {Array.from({ length: 72 }, (_, i) => {
            const Lk = i * 5;
            const big = Lk % 45 === 0;
            const term = Lk % 15 === 0;
            const [x1, y1] = pt(Lk, R.r - (big ? R.major : term ? R.tick : 1));
            const [x2, y2] = pt(Lk, R.r + (big ? R.major : term ? R.tick : 1));
            return <line key={Lk} x1={x1} y1={y1} x2={x2} y2={y2} className={big ? "koyomi-ring-major" : term ? "koyomi-ring-term" : "koyomi-ring-kou"} />;
          })}
          {MAJOR.map((t) => {
            const [x, y] = pt(t.lon, R.label);
            return (
              <text key={t.id} x={x} y={y} className={t.ja === kou.term || t.ja === next?.ja ? "koyomi-ring-label is-near" : "koyomi-ring-label"} textAnchor="middle" dominantBaseline="middle">
                {t.ja}
              </text>
            );
          })}
          <g className="koyomi-ring-sun" style={{ transform: `rotate(${L - L0}deg)` }}>
            <circle cx={pt(L0, R.r)[0]} cy={pt(L0, R.r)[1]} r={22} fill="url(#koyomi-sun-glow)" />
            <circle cx={pt(L0, R.r)[0]} cy={pt(L0, R.r)[1]} r={8} className="koyomi-ring-sun-disc" />
          </g>
        </svg>
        <div className="koyomi-ring-center" aria-live="polite">
          <p className="koyomi-ring-date">
            {md(day)}（{wd(day)}）{shift !== 0 && <span>{shift > 0 ? `${shift} 日後` : `${-shift} 日前`}</span>}
          </p>
          <p className="koyomi-ring-kind">二十四節気</p>
          <p className="koyomi-ring-term">{kou.term}</p>
          <p className="koyomi-ring-kou">
            <span>{kou.part}</span>
            {kou.name}
          </p>
          <p className="koyomi-ring-yomi">{kou.yomi}</p>
          {next && untilNext != null && <p className="koyomi-ring-next">{untilNext === 1 ? `明日は${next.ja}` : now.kind === "ok" && now.onDay ? `今日から${kou.term}` : `あと ${untilNext} 日で${next.ja}`}</p>}
        </div>
      </div>
      <p className="koyomi-ring-light">
        <span>{placeName}の昼の長さ</span>
        <b>
          {Math.floor(len / 60)}時間{Math.floor(len % 60)}分
        </b>
        <small>{diffSec === 0 ? "前の日とほぼ同じ" : `前の日より ${secText(Math.abs(diffSec))}${diffSec > 0 ? "長い" : "短い"}`}</small>
      </p>
    </section>
  );
}
