// 一日の空と気温（きのうの振り返り、docs/lookback.md 0 章・9 章）：1 時間ごとの天気の帯、気温の線、雨があれば雨の棒。
// 伝えることは「空がどう移り変わったか」。数は線の上のいちばん高い値と低い値だけ。色は CSS の項目の色（lookback.css）。
import type { LookbackArticle, LookbackSky } from "../../../shared/lookback";

const W = 320;
const CELL = W / 24;
const BAND = 12;
const TEMP_TOP = 26;
const TEMP_H = 40;
const RAIN_H = 30;

const SKY_WORD: Record<LookbackSky, string> = { clear: "晴れ", cloud: "くもり", rain: "雨", snow: "雪", thunder: "雷" };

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

export function DaySkyFigure({ day, compact = false }: { day: LookbackArticle["day"]; compact?: boolean }) {
  const temps = day.temp.filter((v): v is number => v != null);
  const rains = day.rain.filter((v): v is number => v != null);
  const hasRain = !compact && rains.some((v) => v > 0);
  const lo = temps.length ? Math.min(...temps) : 0;
  const hi = temps.length ? Math.max(...temps) : 1;
  const span = Math.max(hi - lo, 1);
  const y = (v: number) => TEMP_TOP + TEMP_H - ((v - lo) / span) * TEMP_H;
  const x = (i: number) => i * CELL + CELL / 2;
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
  const rainTop = TEMP_TOP + TEMP_H + 34;
  const rainMax = Math.max(...rains, 1);
  const base = hasRain ? rainTop + RAIN_H : TEMP_TOP + TEMP_H + 18;
  const H = base + 14;
  const edge = (i: number) => (i < 2 ? "start" : i > 21 ? "end" : "middle");
  const runs = skyRuns(day.sky);
  const label = `1時間ごとの天気：${runs.map((r) => `${r.from === r.to ? `${r.from}時` : `${r.from}時から${r.to}時`} ${SKY_WORD[r.sky]}`).join("、")}。${temps.length ? `気温は${lo}℃から${hi}℃。` : ""}`;
  return (
    <svg className="lb-fig" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
      {day.sky.map((s, i) =>
        s == null ? (
          <rect key={i} className="lb-sky none" x={i * CELL + 1} y={0} width={CELL - 2} height={BAND} />
        ) : (
          <rect key={i} className={`lb-sky ${s}${s === "clear" && (i < 6 || i >= 18) ? " night" : ""}`} x={i * CELL + 1} y={0} width={CELL - 2} height={BAND} />
        ),
      )}
      {lines.map((p, i) => (
        <polyline key={i} className="lb-temp" points={p} />
      ))}
      {temps.length > 0 && (
        <>
          <text className="lb-num hot" x={x(iHi)} y={y(hi) - 5} textAnchor={edge(iHi)}>{`${hi.toFixed(1)}℃`}</text>
          {iLo !== iHi && <text className="lb-num cold" x={x(iLo)} y={y(lo) + 12} textAnchor={edge(iLo)}>{`${lo.toFixed(1)}℃`}</text>}
        </>
      )}
      {hasRain && (
        <>
          <text className="lb-axis" x={0} y={rainTop - 6}>
            雨（mm）
          </text>
          {day.rain.map((v, i) => (v != null && v > 0 ? <rect key={i} className="lb-rain" x={i * CELL + 2} y={base - (v / rainMax) * RAIN_H} width={CELL - 4} height={(v / rainMax) * RAIN_H} /> : null))}
          <text className="lb-axis" x={W} y={rainTop - 6} textAnchor="end">{`いちばん多い1時間 ${rainMax.toFixed(1)}mm`}</text>
        </>
      )}
      <line className="lb-base" x1={0} x2={W} y1={base + 0.5} y2={base + 0.5} />
      <text className="lb-axis" x={0} y={H - 2}>
        1時
      </text>
      <text className="lb-axis" x={W / 2} y={H - 2} textAnchor="middle">
        12時
      </text>
      <text className="lb-axis" x={W} y={H - 2} textAnchor="end">
        24時
      </text>
    </svg>
  );
}

/** 帯の色の説明（その日に出た天気だけ）。 */
export function SkyKey({ sky }: { sky: readonly (LookbackSky | null)[] }) {
  const seen = (["clear", "cloud", "rain", "snow", "thunder"] as const).filter((s) => sky.includes(s));
  return (
    <span className="lb-key">
      {seen.map((s) => (
        <span key={s}>
          <i className={`lb-sky ${s}`} aria-hidden />
          {SKY_WORD[s]}
        </span>
      ))}
    </span>
  );
}
