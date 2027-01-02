// 共通ページ「季節の、ものさし」の図（計算は ./monoSky.ts）。どの図も同じ芯（shared/sunTimes.ts）から描き、2027 年、初めの町は高知。昔の年の図だけ、自転軸の傾きの式で描く。
// 章の見方に要る物だけを動かす。昔の年の図には、月日と時計の時刻を出さない（節気と、真昼からの時間で見せる）。
import { useMemo, useState, type ReactNode } from "react";
import { formatNumber } from "../../shared/numbers";
import { RADIUS } from "../design/tokens";
import { Chip } from "../ui/kit";
import { angleWord, clockWords, dayLength, degWords, gapWords, hoursTick, noonHeight, signedWords } from "./figWords";
import { md, Says, Scrub, T } from "./playFigs";
import { ago, AGO_MAX, AGO_STEP, AGO_SURE, dateAt, dayBy, DAYS, heightAt, LIFT, MARK, pathHeight, peakOf, setAltitude, shadowOf, spotOf, spreadOf, SUN_R, termAt, tiltOf, twinOf, yearDays, type Count } from "./monoSky";
import { noonParts } from "./noonParts";
import { YEAR_NORMALS } from "./yearNormals";

const KOCHI = spotOf("高知");
const TERMS4 = ["春分", "夏至", "秋分", "冬至"] as const;
const line = (n: number, x: (k: number) => number, y: (k: number) => number) => Array.from({ length: n }, (_, k) => `${k ? "L" : "M"}${x(k).toFixed(1)} ${y(k).toFixed(1)}`).join("");
const dayName = (i: number) => `${md(dateAt(i))}${termAt(i) && `、${termAt(i)}`}`;
const MONTHS = Array.from({ length: DAYS }, (_, k) => k).filter((k) => dateAt(k).endsWith("-01"));
const Picks = ({ label, items, on, set }: { label: string; items: readonly string[]; on: string; set: (w: string) => void }) => (
  <div className="rd-picks" role="group" aria-label={label}>
    {items.map((w) => (
      <Chip key={w} size="sm" on={w === on} onClick={() => set(w)}>
        {w}
      </Chip>
    ))}
  </div>
);
const DayScrub = ({ i, set, name }: { i: number; set: (v: number) => void; name: string }) => <Scrub count={DAYS} value={i} set={set} label={(k) => md(dateAt(k))} ticks={TERMS4.map((w) => MARK[w])} name={name} />;
/** 一年を横に置く図の、月の目盛り（奇数の月に字）。 */
const MonthAxis = ({ x, y }: { x: (k: number) => number; y: number }) => (
  <>
    {MONTHS.map((k, m) => (
      <g key={k}>
        <line className="rd-dr-base" x1={x(k)} y1={y} x2={x(k)} y2={y + 4} />
        {m % 2 === 0 && <T x={x(k) + 2} y={y + 17} k="rd-dt-faint" a="start">{`${m + 1}月`}</T>}
      </g>
    ))}
  </>
);

// ---- 一章：一年の帯 ----

export function YearBandFig() {
  const s = useMemo(() => yearDays(KOCHI), []);
  const [i, setI] = useState<number>(MARK["夏至"]);
  const d = s[i]!;
  const X0 = 42, X1 = 312, TOP = 24, BOTTOM = 264;
  const x = (min: number) => X0 + ((X1 - X0) * (min - 270)) / 900; // 4 時半から 19 時半まで
  const y = (k: number) => TOP + ((BOTTOM - TOP) * k) / (DAYS - 1);
  const side = (f: (k: number) => number) => line(DAYS, (k) => x(f(k)), y);
  const day = `${side((k) => s[k]!.rise)}L${Array.from({ length: DAYS }, (_, k) => DAYS - 1 - k).map((k) => `${x(s[k]!.set).toFixed(1)} ${y(k).toFixed(1)}`).join("L")}Z`;
  return (
    <div className="rd-play">
      <svg viewBox="0 0 320 284" role="img" aria-label="横が時刻、縦が日付。色の付いた所が昼。昼の面は夏至のころにいちばん広く、冬至のころにいちばん狭い。まん中の空の真昼の線は、時計の正午の線の右と左へ、ゆるく曲がる">
        <path className="rd-dr-wash" d={day} />
        {[6, 9, 12, 15, 18].map((h) => (
          <g key={h}>
            <line className={h === 12 ? "rd-dr-ring" : "rd-dr-before"} x1={x(h * 60)} y1={TOP} x2={x(h * 60)} y2={BOTTOM} />
            <T x={x(h * 60)} y={BOTTOM + 16} k="rd-dt-faint">{`${h}時`}</T>
          </g>
        ))}
        {MONTHS.map((k, m) => m % 2 === 0 && <T key={k} x={4} y={y(k) + 10} k="rd-dt-faint" a="start">{`${m + 1}月`}</T>)}
        <path className="rd-dr-trail" d={side((k) => s[k]!.noon)} />
        <T x={x(720) - 6} y={15} k="rd-dt-faint" a="end">時計の正午</T>
        <T x={x(720) + 8} y={15} k="rd-dt-key" a="start">空の真昼</T>
        <line className="rd-dr-main rd-mo-band" x1={x(d.rise)} y1={y(i)} x2={x(d.set)} y2={y(i)} />
        <circle className="rd-dr-ring rd-dr-ring-fill" cx={x(d.noon)} cy={y(i)} r="4" />
      </svg>
      <DayScrub i={i} set={setI} name="一年の帯" />
      <Says date={`高知、${dayName(i)}`} cells={[["日の出", clockWords(d.rise)], ["昼の長さ", dayLength(d.len - 720)], ["日の入り", clockWords(d.set)]]} more={`空の真昼は${clockWords(d.noon)}。`} />
    </div>
  );
}

// ---- 二章：地平線の太陽 ----

const EDGES = ["上の縁で数える", "まん中で数える"] as const;
const AIRS = ["空気がある", "空気が無い"] as const;

/** 太陽のまん中が、地平線の何度下か。 */
const depthWords = (d: number) => (d === 0 ? "地平線に重なる" : `${angleWord(d, 2)}下`);

export function HorizonFig() {
  const [edge, setEdge] = useState<string>(EDGES[0]);
  const [air, setAir] = useState<string>(AIRS[0]);
  const c: Count = { edge: edge === EDGES[0], air: air === AIRS[0] };
  const date = dateAt(MARK["春分"]);
  const len = dayBy(date, KOCHI, c);
  const more = len - dayBy(date, KOCHI, { edge: false, air: false });
  const H = 66, K = 96; // 地平線の高さと、1 度の大きさ
  const real = H - setAltitude(c) * K, seen = real - (c.air ? LIFT * K : 0), r = SUN_R * K;
  const X = 160;
  return (
    <div className="rd-play">
      <Picks label="太陽のどこで数えるか" items={EDGES} on={edge} set={setEdge} />
      <Picks label="空気があるか" items={AIRS} on={air} set={setAir} />
      <svg viewBox="0 0 320 184" role="img" aria-label={`日の入りのときの太陽と地平線。${edge}、${air}とき。見えている太陽は、${c.edge ? "上の縁が地平線に重なる" : "まん中が地平線に重なる"}。${c.air ? "ほんとうの場所は、それより低い" : "ほんとうの場所と同じ"}`}>
        <rect className="rd-dr-shade" x="8" y={H} width="304" height={180 - H} />
        <line className="rd-dr-tick" x1="8" y1={H} x2="312" y2={H} />
        <T x={10} y={H - 7} a="start">地平線</T>
        <circle className="rd-dr-wash rd-mo-seen" cx={X} cy={seen} r={r} />
        <circle className="rd-dr-ring rd-dr-ring-key" cx={X} cy={seen} r={r} />
        {c.air && (
          <>
            <circle className="rd-dr-before" cx={X} cy={real} r={r} />
            <path className="rd-dr-arrow" d={`M${X - 44} ${real}V${seen}m-4 6l4 -6l4 6`} />
            <T x={X - 52} y={(real + seen) / 2 + 4} k="rd-dt-key" a="end">浮き上がる幅</T>
            <T x={X + r + 8} y={real + 8} k="rd-dt-faint" a="start">ほんとうの場所</T>
          </>
        )}
        <circle className="rd-dr-sun" cx={X} cy={c.edge ? seen - r : seen} r="3.5" />
        <T x={X + r + 8} y={c.edge ? H + 16 : H - 7} k="rd-dt-key" a="start">見えている太陽</T>
      </svg>
      <Says date={`高知、春分の日。${edge}、${air}とき`} cells={[["ほんとうの太陽", depthWords(-setAltitude(c))], ["春分の日の昼", dayLength(len - 720)], ["昼の延び", more < 0.05 ? "なし" : `${formatNumber(more, 1)}分`]]} />
    </div>
  );
}

// ---- 三章：真昼の一年 ----

const PARTS = [["足したもの", "noon"], ["速さの分", "speed"], ["傾きの分", "tilt"]] as const;
export type PartKey = (typeof PARTS)[number][1];
/** 高知の真昼の、平均太陽の真昼とのずれ（分、＋が遅い）と、二つの分。終わりに次の年の 1 日を足す。一年の平均は 0 とみなせる。 */
export const noonYear = () => yearDays(KOCHI).map((d) => ({ date: d.date, clock: d.noon, noon: d.noon - (720 + (135 - KOCHI.lon) * 4), ...noonParts(d.date) }));
/** ずれの字。 */
export const slipWords = (v: number) => (Math.abs(v) < 0.05 ? "ほぼ0分" : `${formatNumber(Math.abs(v), 1)}分${v > 0 ? "遅い" : "早い"}`);
/** 次の日までの働きの字。 */
export const pushWords = (min: number) => {
  const sec = Math.round(min * 60);
  return sec ? `${Math.abs(sec)}秒${sec > 0 ? "遅らせる" : "早める"}` : "なし";
};

export function NoonSplitFig() {
  const s = useMemo(noonYear, []);
  const turns = useMemo(() => {
    const noon = s.slice(0, DAYS).map((d) => d.noon);
    return { late: noon.indexOf(Math.max(...noon)), early: noon.indexOf(Math.min(...noon)) };
  }, [s]);
  const [part, setPart] = useState<string>(PARTS[0][0]);
  const [i, setI] = useState(turns.late);
  const key = PARTS.find(([w]) => w === part)![1];
  const X0 = 34, X1 = 310, TOP = 30, BOTTOM = 206;
  const x = (k: number) => X0 + ((X1 - X0) * k) / (DAYS - 1);
  const y = (v: number) => TOP + ((BOTTOM - TOP) * (16 - v)) / 34;
  const d = s[i]!;
  /** 選んだ線は太い差し色。ほかは細く、足したものは実線、二つの分は刻みのちがう破線で見分ける。 */
  const lineOf = (k: PartKey) => (k === key ? "rd-dr-main" : k === "noon" ? "rd-mo-thin" : `rd-mo-thin ${k === "tilt" ? "rd-mo-dash" : "rd-mo-dash-long"}`);
  return (
    <div className="rd-play">
      <Picks label="見る線を選ぶ" items={PARTS.map(([w]) => w)} on={part} set={setPart} />
      <svg viewBox="0 0 320 254" role="img" aria-label="一年の空の真昼のずれ。速さの分は、一年にひと山の波。傾きの分は、ふた山の波。足したものは、二月の半ばにいちばん遅く、十一月の初めにいちばん早い">
        <T x={2} y={14} k="rd-dt-faint" a="start">↑ 遅い（分）</T>
        <T x={2} y={BOTTOM - 2} k="rd-dt-faint" a="start">↓ 早い</T>
        {[10, 0, -10].map((v) => (
          <g key={v}>
            <line className={v ? "rd-dr-before" : "rd-dr-base"} x1={X0} y1={y(v)} x2={X1} y2={y(v)} />
            <T x={X0 - 6} y={y(v) + 4} k="rd-dt-faint" a="end">{v ? Math.abs(v) : "0"}</T>
          </g>
        ))}
        <MonthAxis x={x} y={BOTTOM} />
        {[...PARTS].sort(([, a], [, b]) => Number(a === key) - Number(b === key)).map(([, k]) => (
          <path key={k} className={lineOf(k)} data-part={k} d={line(DAYS, x, (n) => y(s[n]![k]))} />
        ))}
        {key === "noon" && (
          <>
            <T x={x(turns.late) + 2} y={y(s[turns.late]!.noon) - 9} k="rd-dt-key">いちばん遅い</T>
            <T x={x(turns.early) - 16} y={y(s[turns.early]!.noon) + 5} k="rd-dt-key" a="end">いちばん早い</T>
          </>
        )}
        {PARTS.map(([w, k], n) => (
          <g key={k}>
            <line className={lineOf(k)} data-legend={k} x1={24 + n * 104} y1="244" x2={42 + n * 104} y2="244" />
            <T x={47 + n * 104} y={248} a="start">{w}</T>
          </g>
        ))}
        <line className="rd-dr-now" x1={x(i)} y1={TOP} x2={x(i)} y2={BOTTOM} />
        <circle className="rd-dr-sun" cx={x(i)} cy={y(d[key])} r="4.5" />
      </svg>
      <Scrub count={DAYS} value={i} set={setI} label={(k) => md(dateAt(k))} ticks={[turns.late, turns.early]} name="真昼の一年" />
      <Says date={`${dayName(i)}。${part}`} cells={[["積もったずれ", slipWords(d[key])], ["次の日までの働き", pushWords(s[i + 1]![key] - d[key])], ["高知の空の真昼", clockWords(d.clock)]]} />
    </div>
  );
}

// ---- 四章：一日の太陽の道すじと、棒の影 ----

const FROM = 240, STEP = 5, TIMES = (1200 - FROM) / STEP + 1; // 4 時から 20 時まで、5 分きざみ
/** 影の長さの字。 */
export const shadowWords = (m: number | null) => {
  if (m === null) return "なし";
  const cm = Math.round(m * 100);
  if (cm >= 10_000) return "100メートル以上";
  if (cm >= 1000) return `約${Math.round(m)}メートル`;
  return cm < 100 ? `${cm}センチ` : `${Math.floor(cm / 100)}メートル${cm % 100 ? `${cm % 100}センチ` : ""}`;
};
export const heightWords = (a: number) => (a <= 0 ? "地平線の下" : a < 1 ? "1度未満" : angleWord(a));
/** 絵に描く影の長さの終わり（メートル）。これより長い影は途中で止める。 */
export const SHADOW_END = 4;

export function SunDayFig() {
  const [i, setI] = useState<number>(MARK["春分"]);
  const [t, setT] = useState((870 - FROM) / STEP);
  const min = FROM + t * STEP;
  const X0 = 30, X1 = 310, GROUND = 152;
  const x = (m: number) => X0 + ((X1 - X0) * (m - FROM)) / (1200 - FROM);
  const y = (a: number) => GROUND - a * 1.5;
  const curve = (k: number) => {
    const pts = Array.from({ length: 481 }, (_, n) => FROM + n * 2).map((m) => [m, heightAt(dateAt(k), m, KOCHI)] as const).filter(([, a]) => a >= 0);
    return line(pts.length, (n) => x(pts[n]![0]), (n) => y(pts[n]![1]));
  };
  const back = useMemo(() => (["夏至", "冬至"] as const).map((w) => [w, curve(MARK[w]), noonHeight(dateAt(MARK[w]), KOCHI)] as const), []);
  const now = useMemo(() => curve(i), [i]);
  const date = dateAt(i), a = heightAt(date, min, KOCHI), shade = shadowOf(a), noon = yearDaysNoon(i);
  const S = 52, FOOT = 232, SX = 46; // 1 メートルの大きさと、棒の根もと
  const end = shade === null ? 0 : Math.min(shade, SHADOW_END);
  return (
    <div className="rd-play rd-mo-two">
      <svg viewBox="0 0 320 252" role="img" aria-label={`上は、時刻と太陽の高さの線。下は、1メートルの棒の影。${md(date)}の${clockWords(min)}、太陽の高さは${heightWords(a)}、影は${shadowWords(shade)}`}>
        {[30, 60, 90].map((v) => (
          <g key={v}>
            <line className="rd-dr-before" x1={X0} y1={y(v)} x2={X1} y2={y(v)} />
            <T x={X0 - 4} y={y(v) + 4} k="rd-dt-faint" a="end">{v}</T>
          </g>
        ))}
        <T x={2} y={y(0) + 4} k="rd-dt-faint" a="start">0度</T>
        <line className="rd-dr-tick" x1={X0} y1={GROUND} x2={X1} y2={GROUND} />
        {[6, 9, 12, 15, 18].map((h) => <T key={h} x={x(h * 60)} y={GROUND + 15} k="rd-dt-faint">{`${h}時`}</T>)}
        {back.map(([w, p, top]) => (
          <g key={w}>
            <path className="rd-mo-thin" d={p} />
            <T x={x(728) + (w === "夏至" ? 46 : 0)} y={y(top) + (w === "夏至" ? 2 : 16)} k="rd-dt-faint" a={w === "夏至" ? "start" : "middle"}>{w}</T>
          </g>
        ))}
        <path className="rd-dr-main" d={now} />
        {a > 0 ? <circle className="rd-dr-sun" cx={x(min)} cy={y(a)} r="6" /> : <circle className="rd-dr-before" cx={x(min)} cy={GROUND} r="5" />}
        <line className="rd-dr-base" x1="8" y1={FOOT} x2="312" y2={FOOT} />
        {shade !== null && <line className="rd-mo-shadow" x1={SX} y1={FOOT} x2={SX + end * S} y2={FOOT} />}
        {shade !== null && shade > SHADOW_END && <T x={312} y={FOOT - 8} k="rd-dt-faint" a="end">まだ先へ →</T>}
        <line className="rd-mo-stick" x1={SX} y1={FOOT} x2={SX} y2={FOOT - S} />
        <T x={SX - 8} y={FOOT - S / 2} k="rd-dt-faint" a="end">1ｍ</T>
        <T x={SX + 12} y={FOOT + 17} a="start">{shade === null ? "太陽のまん中が、地平線の下" : `影　${shadowWords(shade)}`}</T>
      </svg>
      <Scrub count={TIMES} value={t} set={setT} label={(k) => clockWords(FROM + k * STEP)} ticks={[6, 12, 18].map((h) => (h * 60 - FROM) / STEP)} name="一日" unit="時刻" />
      <DayScrub i={i} set={setI} name="一年" />
      <Says date={`高知、${dayName(i)}、${clockWords(min)}`} cells={[["太陽の高さ", heightWords(a)], ["1メートルの棒の影", shadowWords(shade)], ["この日の空の真昼", clockWords(noon)]]} />
    </div>
  );
}
const NOONS = new Map<number, number>();
/** 高知の、その日の空の真昼（0 時からの分）。 */
function yearDaysNoon(i: number): number {
  if (!NOONS.size) yearDays(KOCHI).forEach((d, k) => NOONS.set(k, d.noon));
  return NOONS.get(i)!;
}

// ---- 五章：光の束 ----

export function BeamsFig() {
  const G = 122, W = 42;
  const beams = (["夏至", "春分", "冬至"] as const).map((w, k) => ({ w, a: noonHeight(dateAt(MARK[w]), KOCHI), x: [30, 118, 232][k]! }));
  return (
    <svg viewBox="0 0 320 186" role="img" aria-label="同じ幅の三本の光の束が、真昼の高さの角度で地面に届く。地面に広がる幅は、夏至がほぼ束の幅のまま、春分が少し広く、冬至がいちばん広い">
      <line className="rd-dr-tick" x1="8" y1={G} x2="312" y2={G} />
      {beams.map(({ w, a, x }) => {
        const r = (a * Math.PI) / 180, wide = W * spreadOf(a);
        const up = { x: -Math.cos(r) * 104, y: -Math.sin(r) * 104 };
        // 束を横切る線：左の縁の途中から、束に直角に右の縁まで
        const at = { x: x + up.x * 0.3 + Math.sin(r) * W, y: G + up.y * 0.3 - Math.cos(r) * W };
        return (
          <g key={w}>
            <path className="rd-dr-wash" d={`M${x} ${G}l${up.x} ${up.y}h${wide}L${x + wide} ${G}Z`} />
            <path className="rd-dr-mid" d={`M${x} ${G}l${up.x} ${up.y}M${x + wide} ${G}l${up.x} ${up.y}`} />
            <line className="rd-dr-tick rd-mo-across" x1={x + up.x * 0.3} y1={G + up.y * 0.3} x2={at.x} y2={at.y} />
            <line className="rd-dr-main rd-mo-ground" x1={x} y1={G + 5} x2={x + wide} y2={G + 5} />
            <T x={x + wide / 2} y={G + 24} k="rd-dt-key">{`${formatNumber(spreadOf(a), 2)}倍`}</T>
            <T x={x + wide / 2} y={G + 41}>{w}</T>
            <T x={x + wide / 2} y={G + 57} k="rd-dt-faint">{`高さ${angleWord(a)}`}</T>
          </g>
        );
      })}
    </svg>
  );
}

// ---- 六章：昼の長さの線 ----

export const wayWords = (i: number) => (i === MARK["夏至"] || i === MARK["冬至"] ? "折り返し" : i > MARK["夏至"] && i < MARK["冬至"] ? "短くなる途中" : "長くなる途中");

export function DayLineFig() {
  const s = useMemo(() => yearDays(KOCHI), []);
  const lens = useMemo(() => s.slice(0, DAYS).map((d) => d.len), [s]);
  const [i, setI] = useState<number>(MARK["春分"]);
  const X0 = 38, X1 = 310, B = 170;
  const x = (k: number) => X0 + ((X1 - X0) * k) / (DAYS - 1);
  const y = (min: number) => B - ((min - 570) * 138) / 330;
  const twin = twinOf(lens, i);
  const step = s[i + 1]!.len - s[i]!.len;
  return (
    <div className="rd-play">
      <svg viewBox="0 0 320 196" role="img" aria-label={`一年の昼の長さの線。夏至で折り返し、冬至で折り返す。${md(dateAt(i))}は${wayWords(i)}${twin === null ? "" : `。同じくらいの長さの昼が、反対の側の${md(dateAt(twin))}にもある`}`}>
        {[10, 12, 14].map((h) => (
          <g key={h}>
            <line className="rd-dr-before" x1={X0} y1={y(h * 60)} x2={X1} y2={y(h * 60)} />
            <T x={2} y={y(h * 60) + 4} k="rd-dt-faint" a="start">{hoursTick(h)}</T>
          </g>
        ))}
        <MonthAxis x={x} y={B} />
        <path className="rd-mo-year" d={line(DAYS, x, (k) => y(lens[k]!))} />
        {twin !== null && (
          <>
            <line className="rd-dr-mid rd-mo-dash" x1={x(Math.min(i, twin))} y1={y(lens[i]!)} x2={x(Math.max(i, twin))} y2={y(lens[i]!)} />
            <circle className="rd-dr-ring rd-dr-ring-key rd-dr-ring-fill" cx={x(twin)} cy={y(lens[twin]!)} r="5" />
          </>
        )}
        <T x={(X0 + X1) / 2} y={16} k="rd-dt-key">{twin === null ? `${termAt(i)}は、折り返しの日` : `同じくらいの昼が、${md(dateAt(twin))}にも`}</T>
        <circle className="rd-dr-sun" cx={x(i)} cy={y(lens[i]!)} r="5" />
      </svg>
      <DayScrub i={i} set={setI} name="昼の長さ" />
      <Says date={`高知、${dayName(i)}`} cells={[["昼の長さ", dayLength(lens[i]! - 720)], ["向き", wayWords(i)], ["次の日まで", gapWords(step)]]} more={twin === null ? "" : `同じくらいの長さの昼は、${md(dateAt(twin))}にも。`} />
    </div>
  );
}

// ---- 七章：昼の長さと、平年の気温 ----

/** 山（谷）から、平年の気温の頂（底）までの日数の字。同じ値が続く町は幅で。谷から底は、年をまたぐ。 */
export const lagWords = (from: number, [a, b]: readonly [number, number]) => {
  const n = (k: number) => (k - from + DAYS) % DAYS;
  return n(a) === n(b) ? `${n(a)}日あと` : `${n(a)}〜${n(b)}日あと`;
};

export function LightHeatFig() {
  const [town, setTown] = useState("高知");
  const [i, setI] = useState<number>(MARK["夏至"]);
  const s = useMemo(() => yearDays(spotOf(town)).slice(0, DAYS), [town]);
  const t = YEAR_NORMALS.find((p) => p.town === town)!.t;
  const X0 = 38, X1 = 310;
  const x = (k: number) => X0 + ((X1 - X0) * k) / (DAYS - 1);
  const yl = (min: number) => 108 - ((min - 530) * 78) / 400; // 網走の冬至から夏至まで入る
  const yt = (v: number) => 222 - ((v + 70) * 84) / 370; // −7℃ から 30℃ まで
  const hot = peakOf(t, 1), cold = peakOf(t, -1);
  return (
    <div className="rd-play">
      <Picks label="町を選ぶ" items={YEAR_NORMALS.map((p) => p.town)} on={town} set={setTown} />
      <svg viewBox="0 0 320 250" role="img" aria-label={`${town}の一年。上が昼の長さ、下が平年の気温。暑さの頂は夏至の${lagWords(MARK["夏至"], hot)}、寒さの底は冬至の${lagWords(MARK["冬至"], cold)}`}>
        {[10, 15].map((h) => <g key={h}><line className="rd-dr-before" x1={X0} y1={yl(h * 60)} x2={X1} y2={yl(h * 60)} /><T x={2} y={yl(h * 60) + 4} k="rd-dt-faint" a="start">{hoursTick(h)}</T></g>)}
        {[0, 20].map((v) => <g key={v}><line className="rd-dr-before" x1={X0} y1={yt(v * 10)} x2={X1} y2={yt(v * 10)} /><T x={X0 - 5} y={yt(v * 10) + 4} k="rd-dt-faint" a="end">{angleWord(v)}</T></g>)}
        {[hot, cold].map(([a, b]) => <rect key={a} className="rd-dr-zone" x={x(a) - 1} y="126" width={x(b) - x(a) + 2} height="96" />)}
        {(["夏至", "冬至"] as const).map((w) => <line key={w} className="rd-dr-mid rd-mo-dash" x1={x(MARK[w])} y1="22" x2={x(MARK[w])} y2="222" />)}
        <T x={x(MARK["夏至"])} y={15} k="rd-dt-key">夏至</T>
        <T x={x(MARK["冬至"])} y={15} k="rd-dt-key">冬至</T>
        <T x={X0 + 4} y={20} a="start">昼の長さ</T>
        <T x={x(hot[1]) + 5} y={121} a="start">暑さの頂</T>
        <T x={x(cold[1]) + 5} y={121} a="start">寒さの底</T>
        <MonthAxis x={x} y={222} />
        <path className="rd-dr-main" d={line(DAYS, x, (k) => yl(s[k]!.len))} />
        <path className="rd-mo-year" d={line(DAYS, x, (k) => yt(t[k]!))} />
        <line className="rd-dr-now" x1={x(i)} y1="22" x2={x(i)} y2="222" />
        <circle className="rd-dr-sun" cx={x(i)} cy={yl(s[i]!.len)} r="4.5" />
        <circle className="rd-dr-ring rd-dr-ring-fill" cx={x(i)} cy={yt(t[i]!)} r="4.5" />
      </svg>
      <DayScrub i={i} set={setI} name="光と気温" />
      <Says date={`${town}、${dayName(i)}`} cells={[["昼の長さ", dayLength(s[i]!.len - 720)], ["平年の気温", degWords(t[i]!)], ["夏至から頂まで", lagWords(MARK["夏至"], hot).replace("あと", "")]]} more={`頂は、平年の暑さの頂。寒さの底は、冬至の${lagWords(MARK["冬至"], cold)}。`} />
    </div>
  );
}

// ---- 八章：二つの町の帯 ----

export function TwoTownsFig() {
  const [town, setTown] = useState("札幌");
  const [i, setI] = useState<number>(MARK["夏至"]);
  const here = useMemo(() => yearDays(KOCHI), []);
  const there = useMemo(() => yearDays(spotOf(town)), [town]);
  const x = (m: number) => 12 + (296 * (m - 210)) / 1020; // 3 時半から 20 時半まで
  const rows = [["高知", here[i]!, KOCHI, 62], [town, there[i]!, spotOf(town), 142]] as const;
  const high = noonHeight(dateAt(i), spotOf(town));
  return (
    <div className="rd-play">
      <Picks label="高知とくらべる町を選ぶ" items={YEAR_NORMALS.map((p) => p.town).filter((w) => w !== "高知")} on={town} set={setTown} />
      <svg viewBox="0 0 320 196" role="img" aria-label={`${md(dateAt(i))}の、高知と${town}の昼の帯。${rows.map(([w, d]) => `${w}は${clockWords(d.rise)}から${clockWords(d.set)}まで`).join("、")}`}>
        {[6, 12, 18].map((h) => (
          <g key={h}>
            {/* 線は帯のところと下の目盛りだけ（字に重ねない） */}
            <path className={h === 12 ? "rd-dr-ring" : "rd-dr-base"} d={`M${x(h * 60)} 48v20m0 60v20m0 20v6`} />
            <T x={x(h * 60)} y={188} k="rd-dt-faint">{`${h}時`}</T>
          </g>
        ))}
        {rows.map(([w, d, at, y]) => (
          <g key={w}>
            <T x={12} y={y - 22} k="rd-dt-strong" a="start">{w}</T>
            <T x={308} y={y - 22} k="rd-dt-faint" a="end">{`真昼の高さ${angleWord(noonHeight(dateAt(i), at))}`}</T>
            <line className={`rd-mo-band ${w === "高知" ? "rd-mo-band-sub" : "rd-dr-main"}`} x1={x(d.rise)} y1={y} x2={x(d.set)} y2={y} />
            <circle className="rd-dr-ring rd-dr-ring-fill" cx={x(d.noon)} cy={y} r="4.5" />
            <T x={x(d.rise)} y={y + 20} a="start">{clockWords(d.rise)}</T>
            <T x={x(d.noon)} y={y + 20} k="rd-dt-key">{clockWords(d.noon)}</T>
            <T x={x(d.set)} y={y + 20} a="end">{clockWords(d.set)}</T>
          </g>
        ))}
      </svg>
      <DayScrub i={i} set={setI} name="二つの町" />
      <Says date={`${town}、${dayName(i)}`} cells={[["昼の長さ", dayLength(there[i]!.len - 720)], ["高知との昼の差", gapWords(there[i]!.len - here[i]!.len)], ["空の真昼", clockWords(there[i]!.noon)]]} more={`真昼の高さは${angleWord(high)}。`} />
    </div>
  );
}

// ---- 九章：年を動かす ----

const ZOOM = 30;
const SHIFTS = AGO_MAX / AGO_STEP;
const JUMPS = [["千年前", 1000], ["二千年前", 2000], ["一万年前", 10_000]] as const;
/** 何年前の字。三千年より前は目安。 */
export const agoWords = (n: number) => (n === 0 ? "今" : `${n}年前${n > AGO_SURE ? "（目安）" : ""}`);
export function YearsFig() {
  const [i, setI] = useState(SHIFTS - 10); // 右の端が今。初めは千年前
  const years = (SHIFTS - i) * AGO_STEP;
  const g = ago(years, KOCHI.lat);
  const now = tiltOf(2027);
  const G = 150;
  const x = (h: number) => 160 + h * 18.5, y = (a: number) => G - a * 1.5;
  const arc = (decl: number) => {
    const pts = Array.from({ length: 321 }, (_, k) => -8 + k * 0.05).map((h) => [h, pathHeight(decl, h, KOCHI.lat)] as const).filter(([, a]) => a >= 0);
    return line(pts.length, (k) => x(pts[k]![0]), (k) => y(pts[k]![1]));
  };
  // 夏至の真昼のまわりを大きくした窓：横は前後 30 分、縦は 1 度が ZOOM
  const Z = { x: 12, y: 186, w: 176, h: 92 } as const;
  const zoom = (decl: number) => {
    const pts = Array.from({ length: 121 }, (_, k) => [Z.x + (Z.w * k) / 120, Z.y + Z.h - 12 - (pathHeight(decl, (k - 60) / 120, KOCHI.lat) - 78.5) * ZOOM] as const).filter(([, v]) => v <= Z.y + Z.h);
    return line(pts.length, (k) => pts[k]![0], (k) => pts[k]![1]);
  };
  return (
    <div className="rd-play">
      <Picks label="年を選ぶ" items={JUMPS.map(([w]) => w)} on={JUMPS.find(([, n]) => n === years)?.[0] ?? ""} set={(w) => setI(SHIFTS - JUMPS.find(([k]) => k === w)![1] / AGO_STEP)} />
      <svg viewBox="0 0 320 288" role="img" aria-label={`${years ? `今の太陽の道すじに、${agoWords(years)}の道すじを重ねた図。${years > AGO_SURE ? "夏至は今より少し高く、冬至は少し低い。春分と秋分は重なる" : "夏至、春分と秋分、冬至の三本は、どれもほとんど重なる"}` : "今の太陽の道すじ。夏至、春分と秋分、冬至の三本"}。下は、夏至の真昼のあたりを大きくした図`}>
        {[30, 60, 90].map((v) => (
          <g key={v}>
            <line className="rd-dr-before" x1="26" y1={y(v)} x2="312" y2={y(v)} />
            <T x={22} y={y(v) + 4} k="rd-dt-faint" a="end">{v}</T>
          </g>
        ))}
        <T x={2} y={G + 4} k="rd-dt-faint" a="start">0度</T>
        <line className="rd-dr-tick" x1="26" y1={G} x2="312" y2={G} />
        {([[-6, "6時間前"], [0, "真昼"], [6, "6時間あと"]] as const).map(([h, w]) => <T key={h} x={x(h)} y={G + 16} k="rd-dt-faint">{w}</T>)}
        {([[1, "夏至"], [0, "春分・秋分"], [-1, "冬至"]] as const).map(([s, w]) => (
          <g key={w}>
            <path className="rd-mo-year" data-arc={w} d={arc(s * now)} />
            {years > 0 && <path className="rd-dr-main rd-mo-old" data-old={w} d={arc(s * g.old)} />}
            <T x={160} y={y(pathHeight(s * now, 0, KOCHI.lat)) + 18}>{w}</T>
          </g>
        ))}
        <rect className="rd-dr-base rd-mo-window" x={Z.x} y={Z.y} width={Z.w} height={Z.h} rx={RADIUS.xs} />
        <path className="rd-mo-year" data-zoom="now" d={zoom(now)} />
        {years > 0 && <path className="rd-dr-main rd-mo-old" data-zoom="old" d={zoom(g.old)} />}
        <circle className="rd-dr-ring" cx={Z.x + Z.w / 2} cy={Z.y + Z.h - 18} r={SUN_R * ZOOM} />
        <T x={200} y={Z.y + 12} a="start">夏至の真昼を</T>
        <T x={200} y={Z.y + 28} a="start">大きくした図</T>
        <line className="rd-mo-year" x1="200" y1={Z.y + 45} x2="216" y2={Z.y + 45} />
        <T x={222} y={Z.y + 49} a="start">今</T>
        <line className="rd-dr-main" x1="200" y1={Z.y + 62} x2="216" y2={Z.y + 62} />
        <T x={222} y={Z.y + 66} a="start">{years ? `${years}年前` : "今と同じ"}</T>
        {years > AGO_SURE && <T x={222} y={Z.y + 82} k="rd-dt-faint" a="start">（目安）</T>}

      </svg>
      <Scrub count={SHIFTS + 1} value={i} set={setI} label={(k) => (k === SHIFTS ? "今" : `${(SHIFTS - k) * AGO_STEP}年前`)} ticks={[0, SHIFTS - 20, SHIFTS - 10, SHIFTS]} name="昔の空" unit="年" />
      <Says
        date={`高知と同じ緯度、${agoWords(years)}。今とくらべて`}
        cells={[["夏至の真昼の高さ", signedWords(g.summerHigh, 2, "度")], ["夏至の昼の長さ", signedWords(g.summerDay, 1, "分")], ["冬至の昼の長さ", signedWords(g.winterDay, 1, "分")]]}
        more="春分と秋分は、高さも昼の長さも変わらない。"
      />
    </div>
  );
}

export const MONO_FIGS = {
  yearBand: { fig: <YearBandFig />, caption: "横が時刻、縦が日付。色の付いた所が昼です。太い帯が、その日の昼。帯の上の丸が、太陽が真南に来るころです（高知、2027年）" },
  horizon: { fig: <HorizonFig />, caption: "日の入りとなるときの、太陽と地平線。太陽の大きさと、空気が浮き上がらせる幅は、同じ縮尺です。「ほんとうの太陽」は、太陽のまん中が地平線の何度下か。昼の延びは、まん中で数え、空気も無いとしたときとの差です（高知、2027年）" },
  noonYear: { fig: <NoonSplitFig />, caption: "真昼のずれを、二つの分と、足したものに分けて見ます。0の線は、時計の正午ではなく、一年をならした真昼です（高知では12時6分ごろ）。線が上り坂のころは遅らせるほうへ、下り坂のころは早めるほうへ働いています（2027年）" },
  sunDay: { fig: <SunDayFig />, caption: "上の目盛りで時刻、下の目盛りで日付を動かします。影は長さだけを描き、長い影は途中で止めています。太陽の高さは、まん中の高さで、空気が浮き上がらせる分を入れていません。日の出のすぐあとは、まん中がまだ地平線の下です（高知、2027年）" },
  beams: { fig: <BeamsFig />, caption: "同じ幅の光の束が、真昼の地面に広がる幅（高知）。束を横切る線は、三つとも同じ長さです。太陽から来る光の強さが同じとしたときの、形だけのくらべで、空気や雲は入れていません" },
  dayLine: { fig: <DayLineFig />, caption: "一章の帯の長さを、線にしたもの。塗った丸がその日、白い丸が、反対の側にある、同じくらいの長さの日です（高知、2027年）" },
  lightHeat: { fig: <LightHeatFig />, caption: "上が昼の長さ（2027年）、下が平年の気温（1991〜2020年をならした日平均気温）。縦の点線が夏至と冬至、薄い帯が、いちばん暑いころと寒いころです" },
  twoTowns: { fig: <TwoTownsFig />, caption: "高知の帯と、選んだ町の帯。帯の上の丸が空の真昼、まん中の縦の線が時計の正午です（2027年）" },
  years: {
    fig: <YearsFig />,
    caption: "高知と同じ緯度で、同じ節気の日どうしをくらべています。下の小さな丸は、太陽の見かけの大きさ（縦の目盛りで）。計算しているのは、太陽と地球の動きだけで、自転軸の傾きの変化を入れています。土地の動き、海面、空気や雲、気温や天気、自転の速さの変化、太陽との距離は、入れていません。日の出と日の入りの数え方は、昔も今と同じとしています",
  },
} as const satisfies Record<string, { fig: ReactNode; caption: string }>;
