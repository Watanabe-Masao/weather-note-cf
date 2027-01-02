// 一日の空（きのうの振り返り、docs/lookback.md 3 章・9 章）：1 時間ごとの天気の帯、気温の線、日差しの強さ（日射量）、雨。
// 伝えることは「空がどう移り変わったか」。数は、1 時間ごとの記録のいちばん高い値・低い値と、日差しと雨のいちばん大きい値だけ。
// 日差しの棒は、どの日も同じ目盛り（上の端が 1,000W/㎡）：日どうしを見比べられる。色は CSS の項目の色（lookback.css）。
import { LOOKBACK_SKIES, type LookbackArticle, type LookbackForecast, type LookbackSky } from "../../../shared/lookback";
import { formatNumber } from "../../../shared/numbers";
import { tickWidth } from "../figures/figures";
import { midWithin, wordBox, wordsAt } from "../figures/scale";
import { SKY_WORD, LOOKBACK_WORDS as W } from "./words";

const WIDTH = 320;
const CELL = WIDTH / 24;
const BAND = 12;
const LABEL = 12;
const TEMP_TOP = 38;
const TEMP_H = 44;
const RAD_FULL = 1000;
const RAD_H = 40;
const RAIN_H = 26;

/** 帯の読み上げ：同じ天気が続く時間をまとめる（「1時から6時 くもり、7時から12時 雨」）。 */
export function skyRuns(sky: readonly (LookbackSky | null)[]): { from: number; to: number; sky: LookbackSky }[] {
  const out: { from: number; to: number; sky: LookbackSky }[] = [];
  sky.forEach((s, i) => {
    const last = out[out.length - 1];
    if (s == null) return;
    if (last && last.sky === s && last.to === i) last.to = i + 1;
    else out.push({ from: i + 1, to: i + 1, sky: s });
  });
  return out;
}

const x = (i: number) => i * CELL + CELL / 2;

/** いちばん高い棒が図の名前（「雨（1時間）」など）の下に来る日は、棒を 1 行ぶん下げて、数を棒のすぐ上に置く（12/14 の「4.0mm」が棒に重なった）。 */
const roomUnder = (name: string, i: number, text: string) => (midWithin(x(i), tickWidth(text), 0, WIDTH) - tickWidth(text) / 2 < tickWidth(name) ? LABEL : 0);

export function DaySkyFigure({ day, compact = false }: { day: LookbackArticle["day"]; compact?: boolean }) {
  const temps = day.temp.filter((v): v is number => v != null);
  const lo = temps.length ? Math.min(...temps) : 0;
  const hi = temps.length ? Math.max(...temps) : 1;
  const span = Math.max(hi - lo, 1);
  const y = (v: number) => TEMP_TOP + TEMP_H - ((v - lo) / span) * TEMP_H;
  // 値の無い時刻で線を切る。
  const lines: string[] = [];
  let cur: string[] = [];
  day.temp.forEach((v, i) => {
    if (v == null) {
      if (cur.length > 1) lines.push(cur.join(" "));
      cur = [];
    } else cur.push(`${x(i).toFixed(1)},${y(v).toFixed(1)}`);
  });
  if (cur.length > 1) lines.push(cur.join(" "));
  const iHi = day.temp.indexOf(hi);
  const iLo = day.temp.lastIndexOf(lo);

  const hasRad = !compact && day.rad.some((v) => v != null);
  const radTop = TEMP_TOP + TEMP_H + 30;
  const rads = day.rad.map((v) => v ?? 0);
  const iRad = rads.indexOf(Math.max(...rads));
  const radText = `${iRad + 1}時 ${formatNumber(rads[iRad]!, 0)}W/㎡`;
  const radBase = radTop + LABEL + RAD_H + (rads[iRad]! > 0 ? roomUnder(W.figRad, iRad, radText) : 0);
  const firstSun = day.rad.findIndex((v) => v != null && v > 0);

  const rains = day.rain.map((v) => v ?? 0);
  const rainMax = Math.max(...rains, 1);
  const iRain = rains.indexOf(Math.max(...rains));
  const hasRain = !compact && (rains[iRain] > 0 || day.trace.some(Boolean));
  const rainTop = (hasRad ? radBase : TEMP_TOP + TEMP_H + 14) + 16;
  const rainText = `${formatNumber(rains[iRain]!, 1)}mm`;
  const rainBase = rainTop + LABEL + RAIN_H + (rains[iRain]! > 0 ? roomUnder(W.figRain, iRain, rainText) : 0);
  const base = hasRain ? rainBase : hasRad ? radBase : TEMP_TOP + TEMP_H + 18;
  const H = base + 14;

  // 数の字は点・棒のすぐ上（最低は下）。図の名前（「気温」など）や「7時までは0」と重なる日だけ、横か上へよける。
  const clock = (i: number) => (compact ? "" : `${i + 1}時 `);
  const at = (i: number, top: number, text: string, words: [number, string, number][], low = false) => {
    const [spot] = wordsAt([{ x: x(i), y: top, width: tickWidth(text), low }], [], words.map(([left, t, y]) => wordBox(left, tickWidth(t), y)), { x0: 0, x1: WIDTH, y0: BAND, y1: H });
    return { x: spot!.x, y: spot!.y, textAnchor: "middle" as const };
  };
  const heads: [number, string, number][] = compact ? [] : [[0, W.figTemp, BAND + 14]];
  const hiText = `${clock(iHi)}${formatNumber(hi, 1)}℃`, loText = `${clock(iLo)}${formatNumber(lo, 1)}℃`;
  const zeroText = firstSun > 0 && day.rad[firstSun - 1] === 0 ? W.radZeroUntil(firstSun) : null;
  // 夏（高知は 4 月下旬〜8 月下旬）は 5 時まで 0 で、棒の左に字の幅が無い。左の端で止める。
  const zeroX = Math.max((firstSun - 1) * CELL - 2, zeroText ? tickWidth(zeroText) : 0);
  const radHeads: [number, string, number][] = [[0, W.figRad, radTop], ...(zeroText ? [[zeroX - tickWidth(zeroText), zeroText, radBase - 5] as [number, string, number]] : [])];

  const runs = skyRuns(day.sky);
  const label = `1時間ごとの天気：${runs.map((r) => `${r.from === r.to ? `${r.from}時` : `${r.from}時から${r.to}時`} ${SKY_WORD[r.sky]}`).join("、")}。${temps.length ? `1時間ごとの気温は${lo}℃から${hi}℃。` : ""}`;
  return (
    <svg className="lb-fig" viewBox={`0 0 ${WIDTH} ${H}`} role="img" aria-label={label}>
      {day.sky.map((s, i) =>
        s == null ? (
          <rect key={i} className="lb-sky none" x={i * CELL + 1} y={0} width={CELL - 2} height={BAND} />
        ) : (
          <rect key={i} className={`lb-sky ${s}${s === "clear" && (i < 6 || i >= 18) ? " night" : ""}`} x={i * CELL + 1} y={0} width={CELL - 2} height={BAND} />
        ),
      )}
      {!compact && (
        <text className="lb-axis" x={0} y={BAND + 14}>
          {W.figTemp}
        </text>
      )}
      {lines.map((p, i) => (
        <polyline key={i} className="lb-temp" points={p} />
      ))}
      {temps.length > 0 && (
        <>
          <text className="lb-num hot" {...at(iHi, y(hi) + 3, hiText, heads)}>{hiText}</text>
          {iLo !== iHi && <text className="lb-num cold" {...at(iLo, y(lo) - 5, loText, [], true)}>{loText}</text>}
        </>
      )}
      {hasRad && (
        <>
          <text className="lb-axis" x={0} y={radTop}>
            {W.figRad}
          </text>
          {day.rad.map((v, i) => {
            if (v == null) return null;
            if (v <= 0) return <rect key={i} className="lb-rad zero" x={i * CELL + 2} y={radBase - 1.5} width={CELL - 4} height={1.5} />;
            const h = Math.max(1.5, (Math.min(v, RAD_FULL) / RAD_FULL) * RAD_H);
            return <rect key={i} className="lb-rad" x={i * CELL + 2} y={radBase - h} width={CELL - 4} height={h} />;
          })}
          {rads[iRad] > 0 && <text className="lb-num sun" {...at(iRad, radBase - (Math.min(rads[iRad], RAD_FULL) / RAD_FULL) * RAD_H + 4, radText, radHeads)}>{radText}</text>}
          {zeroText && (
            <text className="lb-axis" x={zeroX} y={radBase - 5} textAnchor="end">
              {zeroText}
            </text>
          )}
          <line className="lb-base" x1={0} x2={WIDTH} y1={radBase + 0.5} y2={radBase + 0.5} />
        </>
      )}
      {hasRain && (
        <>
          <text className="lb-axis" x={0} y={rainTop}>
            {W.figRain}
          </text>
          {day.rain.map((v, i) => {
            if (v != null && v > 0) {
              const h = Math.max(2, (v / rainMax) * RAIN_H);
              return <rect key={i} className="lb-rain" x={i * CELL + 2} y={rainBase - h} width={CELL - 4} height={h} />;
            }
            return day.trace[i] ? <circle key={i} className="lb-rain" cx={x(i)} cy={rainBase - 3} r={1.6} /> : null;
          })}
          {rains[iRain] > 0 && <text className="lb-num rain" {...at(iRain, rainBase - Math.max(2, (rains[iRain] / rainMax) * RAIN_H) + 4, rainText, [[0, W.figRain, rainTop]])}>{rainText}</text>}
        </>
      )}
      <line className="lb-base" x1={0} x2={WIDTH} y1={base + 0.5} y2={base + 0.5} />
      {[0, 6, 12, 18, 24].map((t) => (
        <text key={t} className="lb-axis" x={t * CELL} y={H - 2} textAnchor={t === 0 ? "start" : t === 24 ? "end" : "middle"}>{`${t}時`}</text>
      ))}
    </svg>
  );
}

/** 帯の色の説明（その日に出た天気だけ）。full のときは、夜の晴れと、0.5mm に届かない雨の印も。 */
export function SkyKey({ day, fc, full = false }: { day: LookbackArticle["day"]; /** 予報の帯も並べる図では、予報にだけ出た天気も説明する。 */ fc?: LookbackForecast; full?: boolean }) {
  const seen = LOOKBACK_SKIES.filter((s) => day.sky.includes(s) || fc?.three.some((t) => t.as === s));
  const night = full && day.sky.some((s, i) => s === "clear" && (i < 6 || i >= 18));
  return (
    <span className="lb-key">
      {seen.map((s) => (
        <span key={s}>
          <i className={`lb-sky ${s}`} aria-hidden />
          {SKY_WORD[s]}
        </span>
      ))}
      {night && (
        <span>
          <i className="lb-sky clear night" aria-hidden />
          {W.nightClear}
        </span>
      )}
      {full && day.trace.some(Boolean) && (
        <span>
          <i className="lb-dot" aria-hidden />
          {W.trace}
        </span>
      )}
    </span>
  );
}
