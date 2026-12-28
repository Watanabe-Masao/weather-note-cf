// 統計の面：前の日との差を、日付の順に並べた棒（12/20 渡辺さん「前の日からの変わり幅」の確かめの図、見本 5 の A）。
// 0 から上＝前の日より上がった、下＝下がった（差なので棒でよい。気温そのものは棒にしない＝図の辞書）。
// 見ている日の棒だけ濃く、数を添える。棒に触れると、その日の天気の絵・日付・値・前の日からの差が吹き出しに出る
// （12/20 渡辺さん「グラフを触ると詳細が出るように」。吹き出しは基本部品の FloatNote）。もう一度同じ棒か、外を押すと閉じる。
// ここは描くだけ：差の列（days）と棒の端にあたる大きさ（reach）は、呼ぶ側が正本（WPE の演算）から受け取って渡す。
import { useState } from "react";
import { formatNumber } from "../../shared/numbers";
import type { WeatherRow } from "../../shared/types";
import { FIGURE } from "../design/figure";
import { dateLabel, monthDay, UNIT } from "../design/format";
import { TYPE_SIZE } from "../design/tokens";
import { FloatNote } from "./figures/FloatNote";
import { Frame, share, tickWidth } from "./figures/figures";
import { DayWeatherIcon } from "./WeatherIcon";

/** 1 日ぶん：前の日との差（作れない日は null）、その日の値、その日の行（吹き出しの天気の絵）。 */
export type ChangeDay = { date: string; d: number | null; v: number | null; row: WeatherRow | null };

/** 差の書き方：向きの印と大きさ（0 は ±0）。 */
export const signed = (d: number) => (d === 0 ? "±0" : `${d > 0 ? "+" : "−"}${formatNumber(d < 0 ? -d : d, 1)}`);

/** 目盛りの書き方：向きの印と整数（0 は ±0）。 */
export const signedTick = (t: number) => (t === 0 ? "±0" : `${t > 0 ? "+" : "−"}${formatNumber(t < 0 ? -t : t, 0)}`);

export function ChangeBars({
  days,
  self,
  reach,
  name,
  selfName,
  station,
  upColor,
  downColor,
  label,
}: {
  days: ChangeDay[];
  /** 見ている日（棒を濃くして数を添える）。 */
  self: string;
  /** 棒の端にあたる差の大きさ（上下とも）。 */
  reach: number;
  /** 値の名前（最高・最低・平均）。 */
  name: string;
  /** 右端の字（今日・この日）。 */
  selfName: string;
  station: string | null;
  upColor: string;
  downColor: string;
  label: string;
}) {
  const D = FIGURE.changeBars;
  const [pick, setPick] = useState<{ date: string; at: Element } | null>(null);
  const picked = pick ? (days.find((x) => x.date === pick.date) ?? null) : null;
  if (!days.length) return null;
  return (
    <>
      <Frame size="m" label={label} kind="change-bars" height={D.height}>
        {(g) => {
          const step = (g.x1 - g.x0) / days.length;
          const bw = step * FIGURE.bars.share;
          const half = (D.height - D.axis) / 2 - D.pad;
          const zero = D.pad + half;
          const len = (d: number) => share(d < 0 ? -d : d, { lo: 0, hi: reach }) * half;
          // この日の数は棒の先に、右をそろえて書く。字が左の日の棒にもかかるので、字の幅に入る棒のうち、いちばん長い棒の先に置く（12/28：12/5 の「+1.3」が隣の棒に重なった）。
          const tip = (i: number, d: number) => {
            const wide = tickWidth(signed(d), TYPE_SIZE.base);
            return Math.max(...days.slice(0, i + 1).map((x, k) => (x.d != null && (x.d > 0) === (d > 0) && (i - k) * step < wide ? len(x.d) : 0)));
          };
          return (
            <>
              <line data-base x1={g.x0} x2={g.x1} y1={zero} y2={zero} className="fig-track" />
              {days.map((x, i) => {
                const left = g.x0 + i * step;
                const on = x.date === self;
                const open = x.date === pick?.date;
                const h = x.d == null ? 0 : len(x.d);
                const up = x.d != null && x.d > 0;
                return (
                  <g key={x.date} data-day={x.date}>
                    {open && <rect data-picked x={left} y={0} width={step} height={D.height - D.axis} rx={FIGURE.cell.radius} fill={up ? upColor : downColor} fillOpacity={FIGURE.changeBars.dim / 3} />}
                    {x.d == null ? (
                      <line data-none x1={left + (step - bw) / 2} x2={left + (step + bw) / 2} y1={zero} y2={zero} className="fig-none" strokeDasharray={FIGURE.dash.pending} />
                    ) : (
                      <rect data-change={up ? "up" : "down"} data-self={on || undefined} x={left + (step - bw) / 2} y={up ? zero - h : zero} width={bw} height={h} rx={FIGURE.cell.radius / 2} fill={up ? upColor : downColor} fillOpacity={on || open ? undefined : D.dim} />
                    )}
                    {on && x.d != null && !pick && (
                      <text data-self-v x={left + step} y={up ? zero - tip(i, x.d) - D.pad / 4 : zero + tip(i, x.d) + D.pad - 2} textAnchor="end" className="day-curve-num" fill={up ? upColor : downColor}>
                        {signed(x.d)}
                      </text>
                    )}
                    <rect
                      className="fig-hit"
                      role="button"
                      tabIndex={0}
                      aria-label={dateLabel(x.date)}
                      x={left}
                      y={0}
                      width={step}
                      height={D.height - D.axis}
                      onClick={(e) => setPick(open ? null : { date: x.date, at: e.currentTarget })}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") setPick(open ? null : { date: x.date, at: e.currentTarget });
                      }}
                    />
                  </g>
                );
              })}
              <text x={g.x0} y={g.base} className="chart-tick">
                {monthDay(days[0].date)}
              </text>
              <text x={g.x1} y={g.base} textAnchor="end" className="chart-tick stand-name">
                {selfName}
              </text>
            </>
          );
        }}
      </Frame>
      <FloatNote anchor={pick?.at ?? null} open={!!picked} onClose={() => setPick(null)} title={picked ? dateLabel(picked.date) : null}>
        {picked && (
          <span className="change-note">
            <DayWeatherIcon row={picked.row} station={station} size={D.icon} />
            <span className="change-note-v">
              <span>
                <small>{name}</small>
                <b>{picked.v == null ? null : formatNumber(picked.v, 1)}</b>
                <small>{picked.v == null ? "値なし" : UNIT.temp}</small>
              </span>
              <span>
                <small>前の日から</small>
                <b style={{ color: picked.d == null ? undefined : picked.d > 0 ? upColor : picked.d < 0 ? downColor : undefined }}>{picked.d == null ? null : signed(picked.d)}</b>
                <small>{picked.d == null ? "比べられません" : UNIT.temp}</small>
              </span>
            </span>
          </span>
        )}
      </FloatNote>
    </>
  );
}
