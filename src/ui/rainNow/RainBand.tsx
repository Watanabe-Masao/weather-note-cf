// 今から先の雨の帯：5 分ごとの強さ（mm/h）と、その先の 1 時間の量（mm）を、点線の境で分けて 1 本に並べる。高さは段（グラフと同じ色）。
// 予報の無い時間は底の点線、読めないこまは点線の枠で、雨なし（空白）と分ける。
import { useId, useRef } from "react";
import { clockOf, levelHex } from "../../../shared/rainNow";
import type { RainBandData } from "../../rainRadar";
import { ForecastHatch } from "../kit";
import { SaidText } from "../SaidText";
import { useDrawnWidth } from "../useDrawnWidth";

const H = 100;
const PAD = 4;
const TOP = 24;
const BASE = 80;
/** 時刻の字どうしの間（字が重ならない幅）と、棒の上の字が入る幅。 */
const TICK_GAP = 44;
const LABEL_W = 40;
/** 量の字は、棒より少しはみ出してもよい（隣の棒は段が違うので、字の高さも違う）。 */
const AMOUNT_W = 32;
/** 間の時刻の刻み（分）。 */
const STEPS = [60, 120, 180, 360];

/** labelledBy は、図の名前にする大きな一言の id。 */
export function RainBand({ data: { now, line, to, stopAt, amounts, dry, nowSaid }, labelledBy }: { data: RainBandData; labelledBy: string }) {
  const id = useId();
  // 幅を測って等倍で描く（縮めると字が 11px より小さくなる）。
  const ref = useRef<HTMLDivElement>(null);
  const W = useDrawnWidth(ref, [], 300);
  const x = (m: number) => PAD + (Math.min(m, to) / to) * (W - PAD * 2);
  const slots = line.slots.filter((s) => s.from < to && s.to > s.from);
  // 段の高さ：弱い雨だけの日も低く見えるように 4 段ぶんは取り、それより強い段が来たら上の端をそこに合わせる。
  const top = Math.max(4, ...slots.map((s) => (s.level ?? 0) + 1));
  const y = (l: number) => BASE - ((l + 1) / top) * (BASE - TOP);
  // 時刻：境と上がる所を先に置き、空いた所に正時を足す。
  const marks = [line.split, stopAt ?? to].filter((m, i, a) => m > 0 && a.indexOf(m) === i);
  const minute = +clockOf(now, 0).split(":")[1]!;
  const step = STEPS.find((s) => x(s) - x(0) >= TICK_GAP) ?? 360;
  // 字の真ん中：右の端では、はみ出さないように端にそろえる。
  const mid = (m: number) => Math.min(x(m), W - PAD - TICK_GAP / 2);
  const free = (m: number) => [0, ...marks].every((k) => Math.abs(mid(k) - mid(m)) >= TICK_GAP);
  for (let m = 60 - minute; m < to; m += 60) if ((+clockOf(now, m).split(":")[0]! * 60) % step === 0 && free(m)) marks.push(m);
  const splitClash = x(line.split) - x(0) < TICK_GAP * 0.7;
  return (
    <div ref={ref} className="rn-band">
      <svg width={W} height={H} role="img" aria-labelledby={labelledBy}>
        <defs>
          <ForecastHatch id={id} />
        </defs>
        <rect x={PAD} y={TOP - 16} width={W - PAD * 2} height={BASE - TOP + 16} fill={`url(#${id})`} />
        {slots.map((s) => {
          const pad = s.source === "five" ? 0.3 : 1;
          const box = { x: x(s.from) + pad, width: Math.max(0.6, x(s.to) - x(s.from) - pad * 2) };
          if (s.level === null) return <rect key={s.from} {...box} y={TOP} height={BASE - TOP} className="rn-missbox" />;
          return s.level < 0 ? null : <rect key={s.from} data-level={s.level} {...box} y={y(s.level)} height={BASE - y(s.level)} style={{ fill: levelHex(s.level) }} />;
        })}
        <line x1={PAD} x2={W - PAD} y1={BASE} y2={BASE} className="rn-axis" />
        {line.holes
          .filter((h) => h.from < to)
          .map((h) => (
            <line key={h.from} data-hole={h.from} x1={x(h.from)} x2={x(h.to)} y1={BASE} y2={BASE} className="rn-gap" />
          ))}
        {line.split > 0 && line.split < to && <line x1={x(line.split)} x2={x(line.split)} y1={TOP - 16} y2={BASE} className="rn-split" />}
        {amounts.map((a) =>
          x(a.to) - x(a.from) >= AMOUNT_W ? (
            <text key={a.from} x={a.from <= line.split ? Math.max((x(a.from) + x(a.to)) / 2, x(line.split) + LABEL_W * 0.7) : (x(a.from) + x(a.to)) / 2} y={y(a.level) - 5} textAnchor="middle" className="rn-tick now">
              <SaidText said={a.said} />
            </text>
          ) : null,
        )}
        {stopAt !== null && x(to) - x(stopAt) >= LABEL_W && (
          <text x={(x(stopAt) + x(to)) / 2} y={BASE - 8} textAnchor="middle" className="rn-none">
            <SaidText said={dry} />
          </text>
        )}
        <text x={PAD} y={BASE + 15} className="rn-tick now">
          <SaidText said={nowSaid} />
        </text>
        {marks
          .filter((m) => m !== line.split || !splitClash)
          .map((m) => (
            <text key={m} x={mid(m)} y={BASE + 15} textAnchor="middle" className="rn-tick">
              {clockOf(now, m)}
            </text>
          ))}
      </svg>
    </div>
  );
}
