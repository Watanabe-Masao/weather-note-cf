// 読みものの〔こよみ〕の段で使い回す図：太陽の一年の通り道（渡辺さん 2027-01-02「図で解説」。立夏・春分の段への一言）。
//   上：地球のまわりの空。地球の赤道を空まで広げた線と、それに 23.4 度傾いた太陽の通り道の、2 つの輪。手前の交わる所が春分。
//   下：同じ通り道を、横に開いた線。横は通り道の場所（度）、縦は赤道の線からの北・南。その話の節気がいつもまん中に来る。
// 動かすのは通り道の場所だけで、日付ではない（節気は場所で決まる、が伝えること。日時は本文にある）。上と下は同じ場所を指す。
import { useState } from "react";
import { SOLAR_TERMS, type SolarTermId } from "../../shared/solarTerms";
import { RADIUS } from "../design/tokens";
import { Says, Scrub, T } from "./playFigs";

/** 通り道と赤道の傾き（度）。 */
export const TILT = 23.44;
const rad = (d: number) => (d * Math.PI) / 180;
const turn = (d: number) => ((d % 360) + 360) % 360;
/** 通り道の場所（度）から、赤道の線より北へ何度か（南は負）。 */
export const northOf = (lon: number) => (Math.asin(Math.sin(rad(TILT)) * Math.sin(rad(lon))) * 180) / Math.PI;

/** その場所の節気の名前。節気は 15 度ごと。あいだの場所は「立夏と小満の間」。 */
export function placeName(lon: number): string {
  const name = (d: number) => SOLAR_TERMS.find((t) => t.lon === turn(d))!.ja;
  const back = Math.floor(turn(lon) / 15) * 15;
  return back === turn(lon) ? name(back) : `${name(back)}と${name(back + 15)}の間`;
}
/** 赤道の線から見た向きの言葉。線の上と言うのは、春分と秋分の場所だけ。 */
export function sideWords(lon: number): string {
  if (turn(lon) % 180 === 0) return "線の上";
  const n = northOf(lon);
  const d = Math.round(Math.abs(n));
  return d ? `${n > 0 ? "北" : "南"}へ${d}度` : `線のすぐ${n > 0 ? "北" : "南"}`;
}

/** 空を見る角度（上から 20 度）と、空の輪の置き場所。 */
const LOOK = rad(20), R = 72, CX = 172, CY = 84;
/** 空の上の点（x＝春分の向き、z＝北）を、画面に置く。near が正なら手前。 */
function onSky(x: number, y: number, z: number) {
  return { x: CX + R * y, y: CY - R * (z * Math.cos(LOOK) - x * Math.sin(LOOK)), near: x * Math.cos(LOOK) + z * Math.sin(LOOK) };
}
const onPath = (lon: number) => onSky(Math.cos(rad(lon)), Math.sin(rad(lon)) * Math.cos(rad(TILT)), Math.sin(rad(lon)) * Math.sin(rad(TILT)));
const onEquator = (a: number) => onSky(Math.cos(rad(a)), Math.sin(rad(a)), 0);
/** 輪を、手前の半分と奥の半分の線に分ける。 */
function halves(at: (d: number) => ReturnType<typeof onSky>) {
  const line = (from: number) => Array.from({ length: 61 }, (_, k) => at(from + k * 3)).map((p, k) => `${k ? "L" : "M"}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join("");
  const start = Array.from({ length: 360 }, (_, d) => d).find((d) => at(d - 1).near < 0 && at(d).near >= 0)!;
  return { near: line(start), far: line(start + 180) };
}
const PATH = halves(onPath), EQUATOR = halves(onEquator);

const X0 = 16, X1 = 304, MID = 222;
const yOf = (lon: number) => MID - northOf(lon) * 1.35;

export function SunPathFig({ term }: { term: SolarTermId }) {
  const own = SOLAR_TERMS.find((t) => t.id === term)!;
  const [i, setI] = useState(180); // はじめは、その話の節気の場所
  const first = own.lon - 180;
  const lon = first + i;
  const xOf = (d: number) => X0 + ((X1 - X0) * (d - first)) / 360;
  const marks = Array.from({ length: 9 }, (_, k) => Math.ceil(first / 45) * 45 + k * 45).filter((d) => d <= first + 360);
  const sky = onPath(lon);
  /** 春分・夏至・秋分・冬至の間の節気（立春・立夏・立秋・立冬）は、両どなりまでの 45 度ずつを測って見せる。 */
  const between = own.lon % 90 === 45;
  /** 測る帯の上の端：赤道の線をはさんで、通り道の反対の側。 */
  const SPAN = northOf(own.lon) > 0 ? MID + 12 : MID - 42;
  const words = `${placeName(lon)}、${turn(lon)}度`;
  return (
    <div className="rd-play">
      <svg viewBox={`0 0 320 ${MID + 56}`} role="img" aria-label={`模式図：上は地球のまわりの空で、地球の赤道を空まで広げた線と、それに傾いた太陽の一年の通り道。下は、通り道を横に開いた線。いまの場所は${words}`}>
        <circle className="rd-dr-base" cx={CX} cy={CY} r={R} />
        <ellipse className="rd-dr-shade" cx={CX} cy={CY} rx={R} ry={R * Math.sin(LOOK)} />
        <path className="rd-dr-before" d={EQUATOR.far} />
        <path className="rd-dr-main rd-dr-dash" d={PATH.far} />
        {sky.near < 0 && <circle className="rd-dr-sun" cx={sky.x} cy={sky.y} r="5" />}
        <circle className="rd-dr-ring rd-dr-ring-fill" cx={CX} cy={CY} r="12" />
        <path className="rd-dr-ring" d={`M${CX - 12} ${CY}A12 ${12 * Math.sin(LOOK)} 0 0 0 ${CX + 12} ${CY}`} />
        <path className="rd-dr-tick" d={EQUATOR.near} />
        <path className="rd-dr-main" d={PATH.near} />
        {([0, 90, 180, 270] as const).map((d) => {
          const p = onPath(d);
          const [dx, dy, a] = d === 0 ? ([0, 17, "middle"] as const) : d === 90 ? ([11, 2, "start"] as const) : d === 180 ? ([0, -9, "middle"] as const) : ([-9, 8, "end"] as const);
          return (
            <g key={d}>
              <circle className="rd-dr-ring rd-dr-ring-fill" cx={p.x} cy={p.y} r="3" />
              <T x={p.x + dx} y={p.y + dy} k={d === own.lon ? "rd-dt-key" : ""} a={a}>
                {placeName(d)}
              </T>
            </g>
          );
        })}
        {sky.near >= 0 && <circle className="rd-dr-sun" cx={sky.x} cy={sky.y} r="6" />}
        <T x={4} y={CY - 18} k="rd-dt-faint" a="start">
          地球の赤道を
        </T>
        <T x={4} y={CY - 3} k="rd-dt-faint" a="start">
          空まで広げた線
        </T>
        <T x={316} y={CY + 30} k="rd-dt-key" a="end">
          太陽の
        </T>
        <T x={316} y={CY + 45} k="rd-dt-key" a="end">
          通り道
        </T>

        <line className="rd-dr-tick" x1={X0 - 8} y1={MID} x2={X1 + 8} y2={MID} />
        <path className="rd-dr-main" d={Array.from({ length: 121 }, (_, k) => `${k ? "L" : "M"}${xOf(first + k * 3).toFixed(1)} ${yOf(first + k * 3).toFixed(1)}`).join("")} />
        {between && [-45, 0, 45].map((d) => <line key={d} className="rd-dr-before" x1={xOf(own.lon + d)} y1={yOf(own.lon + d)} x2={xOf(own.lon + d)} y2={SPAN + (SPAN > MID ? 15 : 0)} />)}
        {marks.map((d) => {
          // 春分から秋分の手前までは、名前を線の上に。測る帯があるときの春分・秋分は、帯の反対の側に
          const up = between && d % 180 === 0 ? SPAN > MID : turn(d) < 180;
          return (
            <g key={d}>
              <circle className="rd-dr-ring rd-dr-ring-fill" cx={xOf(d)} cy={yOf(d)} r="3" />
              <T x={xOf(d)} y={yOf(d) + (up ? -10 : 18)} k={d === own.lon ? "rd-dt-key" : "rd-dt-faint"}>
                {placeName(d)}
              </T>
            </g>
          );
        })}
        {between &&
          [-45, 0].map((d) => (
            <g key={d}>
              <rect className="rd-dr-shade" x={xOf(own.lon + d) + 1} y={SPAN} width={xOf(45) - xOf(0) - 2} height="15" rx={RADIUS.xs} />
              <T x={xOf(own.lon + d + 22.5)} y={SPAN + 11.5}>
                45度
              </T>
            </g>
          ))}
        <circle className="rd-dr-sun" cx={xOf(lon)} cy={yOf(lon)} r="6" />
      </svg>
      <Scrub count={361} value={i} set={setI} label={(k) => `${turn(first + k)}度`} ticks={[180]} name="太陽の通り道" unit="場所" per={2} />
      <Says
        date={words}
        cells={[
          ["通り道の場所", `${turn(lon)}度`],
          ["節気", placeName(lon)],
          ["赤道の線から", sideWords(lon)],
        ]}
      />
    </div>
  );
}
/** 図の下の言葉。どの話も同じ。 */
export const SUN_PATH_CAPTION = "地球から見た、太陽の一年の通り道の模式図です。下は、上の通り道を横に開いた図。まっすぐな線は、地球の赤道を空まで広げた線です。春分を 0 度として、一年で 360 度をひとまわりします";
