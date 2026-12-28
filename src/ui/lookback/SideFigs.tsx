// 支える図（きのうの振り返り、docs/lookback.md 3 章）：図の役が、決まった型から選んで差し込む図。
// 予報と記録を同じ軸に（ForecastAxisFig）：3 時間ごとの予報の天気と気温を、1 時間ごとの記録と同じ時間の軸に並べる。
// 前の日との比べ（PrevFig）：前の日の最高と、この日の最低から最高までの幅を、同じ物差しに置く。
// 図の中の数は、記事が持つ値をそのまま出す（ここで数え直さない）。ここで決めるのは座標と、最高の差の引き算 1 つだけ。
import type { LookbackArticle, LookbackForecast, LookbackPrev } from "../../../shared/lookback";
import { formatNumber } from "../../../shared/numbers";
import { FIGURE } from "../../design/figure";
import { tickWidth } from "../figures/figures";
import { midWithin, pairAt, wordBox, wordsAt } from "../figures/scale";
import { LOOKBACK_WORDS as W } from "./words";

const WIDTH = 320;
/** 気温の目盛りの字を置く、右の空き。線は 24 時までこの手前で終わるので、字と重ならない（2026-12-28）。 */
const RIGHT = FIGURE.yAxis.width;
const PLOT = WIDTH - RIGHT;
const CELL = PLOT / 24;
const BAND = 12;
const f1 = (v: number) => formatNumber(v, 1);

/** 雨の記録はあるが、量（0.5mm）にならなかった時刻。本降りと同じ色にしない。 */
const faintRain = (day: LookbackArticle["day"], i: number) => day.sky[i] === "rain" && day.trace[i] === true && !((day.rain[i] ?? 0) > 0);

export function ForecastAxisFig({ fc, day }: { fc: LookbackForecast; day: LookbackArticle["day"] }) {
  const ROW2 = 34, TEMP_TOP = 100, TEMP_H = 64;
  const pts = fc.three.filter((t): t is LookbackForecast["three"][number] & { temp: number } => t.temp !== undefined);
  // 記録は 0 時から：予報の線も 0 時から始まる。0 時の値（前の日の 24 時）が無い記事では、1 時から（2026-12-28）。
  const temps = [day.temp0 ?? null, ...day.temp];
  const obs = temps.filter((v): v is number => v != null);
  const all = obs.concat(pts.map((t) => t.temp));
  const lo = Math.min(...all), hi = Math.max(...all);
  const span = Math.max(hi - lo, 1);
  const X = (t: number) => t * CELL;
  const y = (v: number) => TEMP_TOP + TEMP_H - ((v - lo) / span) * TEMP_H;
  // 記録の気温は「その時刻まで」の値なので、時刻の線の上に置く。値の無い時刻で線を切る。
  const lines: string[] = [];
  let cur: string[] = [];
  temps.forEach((v, i) => {
    if (v == null) {
      if (cur.length > 1) lines.push(cur.join(" "));
      cur = [];
    } else cur.push(`${formatNumber(X(i), 1)},${formatNumber(y(v), 1)}`);
  });
  if (cur.length > 1) lines.push(cur.join(" "));
  const top = pts.reduce((a, b) => (b.temp > a.temp ? b : a), pts[0]!);
  const obsHi = obs.length ? Math.max(...obs) : null;
  const hHi = obsHi == null ? -1 : temps.indexOf(obsHi);
  const H = TEMP_TOP + TEMP_H + 28;
  // 縦の目盛り：5℃ごとの線（図の座標）。
  const marks: number[] = [];
  for (let t = Math.ceil(lo / 5) * 5; t <= hi; t += 5) marks.push(t);
  // 予報と記録のいちばん高い所の字：2 本の線・互いの字・目盛りの字のすぐ左に重ならない所へ（予報は点の上、記録は点の下から探す）。
  const HEAD = TEMP_TOP - 26;
  const words = [wordBox(0, tickWidth(W.figTemp), HEAD), ...marks.map((t) => wordBox(PLOT - 8, RIGHT + 8, y(t) + 4))];
  const fcText = W.axisFcTop(top.h, top.temp), obsText = obsHi == null ? null : W.axisObsTop(hHi, obsHi);
  const curves = [pts.map((t) => ({ x: X(t.h), y: y(t.temp) })), temps.flatMap((v, i) => (v == null ? [] : [{ x: X(i), y: y(v) }]))];
  const [fcAt, obsAt] = wordsAt(
    [{ x: X(top.h), y: y(top.temp), width: tickWidth(fcText) }, ...(obsHi == null || obsText == null ? [] : [{ x: X(hHi), y: y(obsHi), width: tickWidth(obsText), low: true }])],
    curves,
    words,
    { x0: 0, x1: PLOT, y0: ROW2 + 14 + BAND + 6, y1: TEMP_TOP + TEMP_H + 14 },
  );
  return (
    <svg className="lb-fig" viewBox={`0 0 ${WIDTH} ${H}`} role="img" aria-label={W.axisLabel(top.h, top.temp, hHi, obsHi)}>
      <text className="lb-axis" x={0} y={9}>
        {W.axisFc}
      </text>
      {fc.three.map((t) => {
        const s = t.as ?? null;
        return <rect key={t.h} className={`lb-sky ${s ?? "none"}${s === "clear" && (t.h < 6 || t.h >= 18) ? " night" : ""}`} x={X(t.h) + 1} y={14} width={CELL * 3 - 2} height={BAND} />;
      })}
      <text className="lb-axis" x={0} y={ROW2 + 9}>
        {W.axisObs}
      </text>
      {day.sky.map((s, i) => (
        <rect key={i} className={`lb-sky ${s ?? "none"}${s === "clear" && (i < 6 || i >= 18) ? " night" : ""}${faintRain(day, i) ? " faint" : ""}`} x={X(i) + 1} y={ROW2 + 14} width={CELL - 2} height={BAND} />
      ))}
      <text className="lb-axis" x={0} y={HEAD}>
        {W.figTemp}
      </text>
      {marks.map((t) => (
        <line key={t} className="lb-base" x1={0} x2={PLOT} y1={y(t)} y2={y(t)} />
      ))}
      {lines.map((p, i) => (
        <polyline key={i} className="lb-temp" points={p} />
      ))}
      <polyline className="lb-fc-line" points={pts.map((t) => `${formatNumber(X(t.h), 1)},${formatNumber(y(t.temp), 1)}`).join(" ")} />
      {pts.map((t) => (
        <circle key={t.h} className="lb-fc-dot" cx={X(t.h)} cy={y(t.temp)} r={3} />
      ))}
      {marks.map((t) => (
        <text key={t} className="lb-axis" x={WIDTH} y={y(t) + 4} textAnchor="end">{`${t}℃`}</text>
      ))}
      <text className="lb-num fc over" x={fcAt!.x} y={fcAt!.y} textAnchor="middle">
        {fcText}
      </text>
      {obsAt && (
        <text className="lb-num hot over" x={obsAt.x} y={obsAt.y} textAnchor="middle">
          {obsText}
        </text>
      )}
      <line className="lb-base" x1={0} x2={PLOT} y1={H - 14.5} y2={H - 14.5} />
      {[0, 6, 12, 18, 24].map((t) => (
        <text key={t} className="lb-axis" x={X(t)} y={H - 2} textAnchor={t === 0 ? "start" : t === 24 ? "end" : "middle"}>{`${t}時`}</text>
      ))}
    </svg>
  );
}

/** 同じ軸の図の印の説明。 */
export function AxisKey({ fc, day }: { fc: LookbackForecast; day: LookbackArticle["day"] }) {
  const night = day.sky.some((s, i) => s === "clear" && (i < 6 || i >= 18)) || fc.three.some((t) => t.as === "clear" && (t.h < 6 || t.h >= 18));
  return (
    <span className="lb-key">
      {night && (
        <span>
          <i className="lb-sky clear night" aria-hidden />
          {W.nightClear}
        </span>
      )}
      {day.sky.some((_, i) => faintRain(day, i)) && (
        <span>
          <i className="lb-sky rain faint" aria-hidden />
          {W.trace}
        </span>
      )}
      <span>
        <i className="lb-fc-mark" aria-hidden />
        {W.axisKeyFc}
      </span>
      <span>
        <i className="lb-obs-mark" aria-hidden />
        {W.axisKeyObs}
      </span>
    </span>
  );
}

export function PrevFig({ prev, max, min }: { prev: LookbackPrev; max: number; min: number }) {
  const PAD = 14, STEP = 5, H = 140;
  const vs = [prev.max, max, min, ...(prev.band ?? [])];
  const lo = Math.floor((Math.min(...vs) - 2) / STEP) * STEP;
  const hi = Math.ceil((Math.max(...vs) + 2) / STEP) * STEP;
  const X = (v: number) => PAD + ((WIDTH - PAD * 2) * (v - lo)) / (hi - lo);
  const ticks: number[] = [];
  for (let t = lo; t <= hi; t += STEP) ticks.push(t);
  const diff = max - prev.max;
  // 最低と最高の字は同じ段：寒暖差が小さい日も重ならないよう、近いときは左右へ離す。
  const [minX, maxX] = pairAt({ x: X(min), width: tickWidth(W.prevMinNum(min)) }, { x: X(max), width: tickWidth(W.prevMaxNum(max)) }, { x0: 0, x1: WIDTH });
  // 前の日の数は点の左。左に入りきらない日は右に。
  const prevText = `${f1(prev.max)}℃`, prevLeft = X(prev.max) - 8 >= tickWidth(prevText);
  const mid = (a: number, b: number, text: string) => midWithin((X(a) + X(b)) / 2, tickWidth(text), 0, WIDTH);
  return (
    <svg className="lb-fig" viewBox={`0 0 ${WIDTH} ${H}`} role="img" aria-label={W.prevLabel(prev.date, prev.max, min, max)}>
      {ticks.map((t) => (
        <g key={t}>
          <line className="lb-base" x1={X(t)} x2={X(t)} y1={14} y2={110} />
          <text className="lb-axis" x={mid(t, t, `${t}℃`)} y={9} textAnchor="middle">{`${t}℃`}</text>
        </g>
      ))}
      {prev.band && (
        <>
          <rect className="lb-prev-band" x={X(prev.band[0])} y={30} width={X(prev.band[1]) - X(prev.band[0])} height={80} />
          <text className="lb-axis" x={mid(prev.band[0], prev.band[1], W.prevBandCap)} y={25} textAnchor="middle">
            {W.prevBandCap}
          </text>
        </>
      )}
      <text className="lb-axis" x={PAD} y={44}>
        {W.prevMax(prev.date)}
      </text>
      <circle className="lb-prev-dot" cx={X(prev.max)} cy={56} r={4.5} />
      <text className="lb-num prev" x={X(prev.max) + (prevLeft ? -8 : 8)} y={60} textAnchor={prevLeft ? "end" : "start"}>{prevText}</text>
      <text className="lb-axis" x={PAD} y={78}>
        {W.prevDay}
      </text>
      <line className="lb-prev-bar" x1={X(min)} x2={X(max)} y1={90} y2={90} />
      <circle className="lb-prev-min" cx={X(min)} cy={90} r={4} />
      <circle className="lb-pos-dot hot" cx={X(max)} cy={90} r={4.5} />
      <text className="lb-num cold" x={minX} y={107} textAnchor="middle">{W.prevMinNum(min)}</text>
      <text className="lb-num hot" x={maxX} y={107} textAnchor="middle">{W.prevMaxNum(max)}</text>
      <path className="lb-prev-gap" d={`M${formatNumber(X(prev.max), 1)} 114V120H${formatNumber(X(max), 1)}V114`} />
      <text className="lb-num prev" x={mid(prev.max, max, W.prevDiff(diff))} y={135} textAnchor="middle">
        {W.prevDiff(diff)}
      </text>
    </svg>
  );
}
