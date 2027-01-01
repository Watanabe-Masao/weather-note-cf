// 並べるの日別の図（src/ui/Chart.tsx）だけが使う部品：1 日ずつの地、対象日の値を横に通す帯か線、列の下の日付と年。
import { dayTone, weekdayOf } from "../../../shared/holidays";
import { lineLook, RADIUS } from "../../design/tokens";
import type { Slot } from "../../lineup";

/** 1 日ずつ離した地。並ぶのは続きの日でないので、列の間を空けて、流れに見えないようにする。 */
export function DayTiles({ slots, xOf, step, top, bottom }: { slots: (Slot | null)[]; xOf: (i: number) => number; step: number; top: number; bottom: number }) {
  return (
    <g className="chart-day-tiles" aria-hidden>
      {slots.map((s, i) => s && <rect key={s.id} x={xOf(i) - step / 2 + 2} y={top - 4} width={step - 4} height={bottom - top + 4} rx={RADIUS.md} />)}
    </g>
  );
}

/** 対象日の値：どの列とも見比べられるように、横いっぱいに通す。幅のある項目は最高から最低までの帯、ほかは線。数は上の読み取りの表にあるので書かない。 */
export function TargetLines({ band, items, yOf, left, right }: { band?: [number | null, number | null] | null; items: { key: string; v: number | null; color: string }[]; yOf: (v: number) => number; left: number; right: number }) {
  return (
    <g className="chart-target-lines" aria-hidden>
      {band?.[0] != null && band[1] != null && <rect x={left} width={right - left} y={yOf(band[0])} height={yOf(band[1]) - yOf(band[0])} />}
      {items.map(({ key, v, color }) => v != null && <line key={key} x1={left} x2={right} y1={yOf(v)} y2={yOf(v)} stroke={color} opacity={lineLook("compare", color).opacity} />)}
    </g>
  );
}

/** 列の下の 2 段：日付と、年（年をまたがない並びでは曜日）。対象日そのものの列は太く。 */
export function LineDates({ slots, target, xOf, y }: { slots: (Slot | null)[]; target: string; xOf: (i: number) => number; y: number }) {
  const years = new Set(slots.flatMap((s) => (s ? [s.year] : []))).size > 1;
  return (
    <>
      {slots.map((s, i) => s && (
        <g key={s.id} className={s.date === target ? "chart-line-day on" : "chart-line-day"}>
          <text x={xOf(i)} y={y - 24} textAnchor="middle" className={s.date ? `chart-x tone-${dayTone(s.date)}` : "chart-x"}>
            {s.date ? `${+s.date.slice(5, 7)}/${+s.date.slice(8)}` : "なし"}
          </text>
          <text x={xOf(i)} y={y - 9} textAnchor="middle" className={s.date === target ? "chart-x" : "chart-x partner"}>
            {years ? `’${String(s.year).slice(2)}` : s.date && weekdayOf(s.date)}
          </text>
        </g>
      ))}
    </>
  );
}
