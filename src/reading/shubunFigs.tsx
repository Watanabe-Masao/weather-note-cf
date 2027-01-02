// 秋分の読みもの：触って動かす 2 つの図。日付だけを動かす（冬至の playFigs と同じ約束）。
//   1 春分の帯から、秋分の帯へ：帯は延びて、縮んで、同じくらいの長さに戻る。戻ったとき、帯ごと十五分ほど早い方にいる。
//     全体の帯では十五分が小さいので、朝・真昼・夕方を、同じ幅（60 分）の窓で大きくする。真昼は帯のまん中からでなく、南中の計算から描く。
//   2 真昼の一年：太い線が実際の真昼、細い 2 本がそれを動かす分（進む速さの分・自転軸の傾きの分）。上が遅い（均時差の正負とは逆）。
import { useMemo, useState } from "react";
import { formatNumber } from "../../shared/numbers";
import { solarNoon, solarTimes, stationLatLon } from "../../shared/sunTimes";
import { RADIUS } from "../design/tokens";
import { Chip } from "../ui/kit";
import { dayLength } from "./figWords";
import { addDays, md, Says, Scrub, Table, T } from "./playFigs";
import { SHUBUN_DAYS as D } from "./shubun";
import { YEAR_NORMALS } from "./yearNormals";

const span = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);
/** 0 時からの分を、時刻の字に。丸めるのはここだけ。 */
export const clockWords = (min: number) => {
  const m = Math.round(min);
  return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`;
};
/** 春分とくらべた時刻の差。丸める前の差で、1 分に届かなければそう言う。 */
export const shiftWords = (gap: number) => (Math.abs(gap) < 1 ? "差は1分未満" : `${Math.round(Math.abs(gap))}分${gap < 0 ? "早い" : "遅い"}`);
/** 春分とくらべた昼の長さ。1 分半より小さい差は「同じくらい」。 */
export const lengthWords = (gap: number) => (Math.abs(gap) < 1.5 ? "同じくらい" : `${Math.round(Math.abs(gap))}分${gap < 0 ? "短い" : "長い"}`);

// ---- 図 1 ----

/** 春分から秋分までの毎日の、日の出・真昼（南中）・日の入り（0 時からの分、丸めない）。 */
export function bandSeries(at: { lat: number; lon: number }) {
  return Array.from({ length: span(D.shunbun, D.shubun) + 1 }, (_, k) => {
    const date = addDays(D.shunbun, k);
    const { rise, set } = solarTimes(date, at.lat, at.lon);
    return { date, ends: [rise, solarNoon(date, at.lon), set] as const };
  });
}
const placeOf = (town: string) => stationLatLon(YEAR_NORMALS.find((x) => x.town === town)!.blockNo)!;
/** 1 つの窓が見せる幅（分）。3 つとも同じ。 */
export const WINDOW_MIN = 60;

export function BandShiftFig() {
  const [town, setTown] = useState("高知");
  const s = useMemo(() => bandSeries(placeOf(town)), [town]);
  const last = s.length - 1;
  const summer = span(D.shunbun, D.geshi);
  const [i, setI] = useState(last);
  const a = s[0]!.ends, c = s[i]!.ends;
  const X0 = 10, X1 = 310, W = 94, GAP = 9, WY = 122, WH = 62;
  /** 一日の帯：3 時から 20 時まで。 */
  const xOf = (m: number) => X0 + ((X1 - X0) * (m - 180)) / 1020;
  const len = c[2] - c[0], gap = len - (a[2] - a[0]);
  const name = i === 0 ? "春分" : i === summer ? "夏至" : i === last ? "秋分" : "";
    return (
    <div className="rd-play">
      <div className="rd-picks" role="group" aria-label="町を選ぶ">
        {YEAR_NORMALS.map((x) => (
          <Chip key={x.town} size="sm" on={x.town === town} onClick={() => setTown(x.town)}>
            {x.town}
          </Chip>
        ))}
      </div>
      <svg viewBox="0 0 320 226" role="img" aria-label={`${town}、${md(s[i]!.date)}。日の出から日の入りまでの帯を、春分の帯とくらべる。日の出${clockWords(c[0])}、真昼${clockWords(c[1])}、日の入り${clockWords(c[2])}`}>
        {[6, 12, 18].map((h) => (
          <g key={h}>
            <line className="rd-dr-base" x1={xOf(h * 60)} y1="20" x2={xOf(h * 60)} y2="74" />
            <T x={xOf(h * 60)} y={90} k="rd-dt-faint">
              {`${h}時`}
            </T>
          </g>
        ))}
        <rect className="rd-dr-before rd-band-before" x={xOf(a[0])} y="28" width={xOf(a[2]) - xOf(a[0])} height="12" rx={RADIUS.xs} />
        <T x={xOf(a[2]) + 7} y={38} k="rd-dt-faint" a="start">
          春分
        </T>
        <line className="rd-dr-main rd-band-now" x1={xOf(c[0])} y1="58" x2={xOf(c[2])} y2="58" />
        {(["日の出", "真昼", "日の入り"] as const).map((w, k) => {
          const x = X0 + k * (W + GAP);
          const from = a[k]! - WINDOW_MIN / 2 - 7.5; // 春分と、15 分早い所の中ほどを、窓のまん中に
          const px = (m: number) => x + (W * (m - from)) / WINDOW_MIN;
          const now = px(c[k]!);
          const out = now < x + 3 ? -1 : now > x + W - 3 ? 1 : 0;
          const ticks = Array.from({ length: 5 }, (_, n) => (Math.ceil(from / 15) + n) * 15).filter((m) => m <= from + WINDOW_MIN);
          return (
            <g key={w}>
              <T x={x + W / 2} y={WY - 8} k="rd-dt-strong">
                {w}
              </T>
              <rect className="rd-dr-shade" x={x} y={WY} width={W} height={WH} rx={RADIUS.xs} />
              {ticks.map((m) => (
                <line key={m} className="rd-dr-base" x1={px(m)} y1={WY + WH - 7} x2={px(m)} y2={WY + WH} />
              ))}
              <line className="rd-dr-before" x1={px(a[k]!)} y1={WY + 20} x2={px(a[k]!)} y2={WY + WH - (out > 0 ? 28 : 9)} />
              <T x={px(a[k]!)} y={WY + 14} k="rd-dt-faint">
                春分
              </T>
              {out ? (
                <T x={out < 0 ? x + 5 : x + W - 5} y={WY + WH - 13} k="rd-dt-key" a={out < 0 ? "start" : "end"}>
                  {out < 0 ? "← 窓の外" : "窓の外 →"}
                </T>
              ) : (
                <line className="rd-dr-main" x1={now} y1={WY + 20} x2={now} y2={WY + WH - 9} />
              )}
              <T x={x + W / 2} y={WY + WH + 18} k="rd-dt-key">
                {clockWords(c[k]!)}
              </T>
              <T x={x + W / 2} y={WY + WH + 35}>
                {i === 0 ? "春分の日" : shiftWords(c[k]! - a[k]!)}
              </T>
            </g>
          );
        })}
      </svg>
      <Scrub count={s.length} value={i} set={setI} label={(k) => md(s[k]!.date)} ticks={[0, summer, last]} name="春分から秋分まで" />
      <Says
        date={`${town}、${md(s[i]!.date)}${name && `、${name}`}`}
        cells={[
          ["昼の長さ", dayLength(len - 720)],
          ["春分とくらべた昼", i === 0 ? "同じ" : lengthWords(gap)],
          ["くらべた夕方", i === 0 ? "同じ" : shiftWords(c[2] - a[2])],
        ]}
      />
    </div>
  );
}

// ---- 図 2 ----

const RAD = Math.PI / 180;
/**
 * 真昼を動かす二つの分（分、＋は遅い）。式は shared/sunTimes.ts と同じもと（NOAA、Meeus）を、分けて数えたもの。
 *   speed＝進む速さの分：近い所で速く、遠い所で遅く進むことのずれ（中心差）。
 *   tilt＝自転軸の傾きの分：通り道に沿って測った位置と、赤道に沿って測った位置のずれ。
 * 和が実際の真昼（solarNoon）と 3 秒までで合うことを、test/data/shubun-facts.test.ts が見る。
 */
export function noonParts(date: string) {
  const t = (Date.parse(`${date}T12:00:00+09:00`) / 86_400_000 + 2440587.5 - 2451545) / 36525;
  const mean = 280.46646 + t * (36000.76983 + t * 0.0003032);
  const m = (357.52911 + t * (35999.05029 - 0.0001537 * t)) * RAD;
  const center = Math.sin(m) * (1.914602 - t * (0.004817 + 0.000014 * t)) + Math.sin(2 * m) * (0.019993 - 0.000101 * t) + Math.sin(3 * m) * 0.000289;
  const path = (mean + center) * RAD;
  const equator = Math.atan2(Math.cos(23.4393 * RAD) * Math.sin(path), Math.cos(path));
  const turn = (equator - path) / RAD;
  return { speed: center * 4, tilt: (turn - 360 * Math.round(turn / 360)) * 4 };
}
/** 2027 年の毎日：noon＝実際の真昼（東経 135 度の 12 時からの分。一年の平均は 0 とみなせる）、と二つの分。 */
export function noonSeries() {
  const year = D.shubun.slice(0, 4);
  return Array.from({ length: span(`${year}-01-01`, `${year}-12-31`) + 1 }, (_, k) => {
    const date = addDays(`${year}-01-01`, k);
    return { date, noon: solarNoon(date, 135) - 720, ...noonParts(date) };
  });
}
/** 升の字：平均より何分。 */
export const offWords = (v: number) => (Math.abs(v) < 0.05 ? "0.1分未満" : `${formatNumber(Math.abs(v), 1)}分${v > 0 ? "遅い" : "早い"}`);
const dayOf = (date: string) => span(`${date.slice(0, 4)}-01-01`, date);
export const NOON_MARKS = [["春分", dayOf(D.shunbun)], ["夏至", dayOf(D.geshi)], ["秋分", dayOf(D.shubun)], ["冬至", dayOf(D.toji)]] as const;

export function NoonYearFig() {
  const s = useMemo(noonSeries, []);
  const SP = NOON_MARKS[0][1], AU = NOON_MARKS[2][1];
  const [i, setI] = useState<number>(AU);
  const X0 = 32, X1 = 308, TOP = 44, BOTTOM = 214, n = s.length;
  const xOf = (k: number) => X0 + ((X1 - X0) * k) / (n - 1);
  const yOf = (v: number) => TOP + ((BOTTOM - TOP) * (16 - v)) / 34;
  const path = (key: "noon" | "speed" | "tilt", from = 0, to = n - 1) => Array.from({ length: to - from + 1 }, (_, k) => `${k ? "L" : "M"}${xOf(from + k).toFixed(1)} ${yOf(s[from + k]![key]).toFixed(1)}`).join("");
  const d = s[i]!;
  const gap = d.noon - s[SP]!.noon;
  const name = NOON_MARKS.find(([, k]) => k === i)?.[0];
  const against = i === SP ? "春分の日" : Math.abs(gap) < 1 ? "春分との差は1分未満" : `春分より${shiftWords(gap)}`;
  return (
    <div className="rd-play rd-ny">
      <svg viewBox="0 0 320 262" role="img" aria-label={`一年の真昼の時刻の線。春分は平均より${offWords(s[SP]!.noon)}側、秋分は${offWords(s[AU]!.noon)}側。いまは${md(d.date)}、${against}`}>
        <T x={2} y={12} k="rd-dt-faint" a="start">
          ↑ 遅い（分）
        </T>
        <T x={2} y={BOTTOM - 12} k="rd-dt-faint" a="start">
          ↓ 早い
        </T>
        <T x={X1 + 8} y={12} k="rd-dt-key" a="end">
          {against}
        </T>
        {NOON_MARKS.map(([w, k]) => (
          <g key={w}>
            <line className="rd-dr-before" x1={xOf(k)} y1="36" x2={xOf(k)} y2={BOTTOM} />
            <T x={xOf(k)} y={31} k={k === i ? "rd-dt-key" : ""}>
              {w}
            </T>
          </g>
        ))}
        {[10, 0, -10].map((v) => (
          <g key={v}>
            <line className="rd-dr-base" x1={v ? X0 - 4 : X0} y1={yOf(v)} x2={v ? X0 : X1} y2={yOf(v)} />
            <T x={X0 - 6} y={yOf(v) + 4} k="rd-dt-faint" a="end">
              {v ? Math.abs(v) : "平均"}
            </T>
          </g>
        ))}
        {s.flatMap((x, k) => (x.date.endsWith("-01") ? [<g key={k}><line className="rd-dr-base" x1={xOf(k)} y1={BOTTOM} x2={xOf(k)} y2={BOTTOM + 5} />{Number(x.date.slice(5, 7)) % 2 === 1 && <T x={xOf(k) + 2} y={BOTTOM + 18} k="rd-dt-faint" a="start">{`${Number(x.date.slice(5, 7))}月`}</T>}</g>] : []))}
        <path className="rd-dr-thin" d={path("speed")} />
        <path className="rd-dr-thin rd-dr-dash" d={path("tilt")} />
        <path className="rd-dr-year" d={path("noon")} />
        {i > SP && <path className="rd-dr-main" d={path("noon", SP, i)} />}
        {[SP, AU].map((k) => (
          <circle key={k} className="rd-dr-ring rd-dr-ring-key rd-dr-ring-fill" cx={xOf(k)} cy={yOf(s[k]!.noon)} r="5" />
        ))}
        <T x={xOf(SP) + 8} y={yOf(s[SP]!.noon) - 8} k="rd-dt-key" a="start">
          {offWords(s[SP]!.noon)}
        </T>
        <T x={xOf(AU) - 8} y={yOf(s[AU]!.noon) + 18} k="rd-dt-key" a="end">
          {offWords(s[AU]!.noon)}
        </T>
        <line className="rd-dr-now" x1={xOf(i)} y1="36" x2={xOf(i)} y2={BOTTOM} />
        <circle className="rd-dr-sun" cx={xOf(i)} cy={yOf(d.noon)} r="4.5" />
        {([["rd-dr-year", "真昼", 32], ["rd-dr-thin", "進む速さの分", 92], ["rd-dr-thin rd-dr-dash", "自転軸の傾きの分", 200]] as const).map(([c, w, x]) => (
          <g key={w}>
            <line className={c} x1={x} y1="250" x2={x + 18} y2="250" />
            <T x={x + 23} y={254} a="start">
              {w}
            </T>
          </g>
        ))}
      </svg>
      <Scrub count={n} value={i} set={setI} label={(k) => md(s[k]!.date)} ticks={NOON_MARKS.map(([, k]) => k)} name="真昼の一年" />
      <Says
        date={`${md(d.date)}${name ? `、${name}` : ""}`}
        cells={[
          ["真昼は、平均より", offWords(d.noon)],
          ["進む速さの分", offWords(d.speed)],
          ["自転軸の傾きの分", offWords(d.tilt)],
        ]}
        more={i === SP ? "" : `真昼は、${against}。`}
      />
    </div>
  );
}

/** 補足の表：高知の、春分と秋分の日の入りと真昼。差は、丸める前の時刻の差を分に丸める。 */
export function shubunTable() {
  const s = bandSeries(placeOf("高知"));
  const a = s[0]!.ends, b = s[s.length - 1]!.ends;
  return ([["日の入り", 2], ["真昼", 1]] as const).map(([w, k]) => [w, clockWords(a[k]), clockWords(b[k]), `${Math.round(a[k] - b[k])}分`]);
}
export function ShubunTables() {
  const rows = useMemo(shubunTable, []);
  return (
    <div className="rd-tables">
      <Table head={["高知", "春分（3/21）", "秋分（9/23）", "差"]} rows={rows}>
        <p>2027 年、アプリの計算。ほかの 6 つの町は図 1 で選べます。時刻は四捨五入。差は、丸める前の時刻の差を分に丸めたもので、表の時刻どうしを引いた数とは 1 分ちがうことがあります</p>
      </Table>
    </div>
  );
}
