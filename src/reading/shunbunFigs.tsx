// 春分の読みもの：触って動かす 2 つの図（冬至の playFigs・立春の risshunFigs と同じ約束）。
//   1 最後のひとかけら：動かすのは時刻だけ。見えている太陽と、空気が無いときの太陽が、同じ斜めの道を下る。位置も升の言葉も、下の 3 つの定数から出す。
//   2 十二時間に届く日：今の数え方と、まん中で数え空気も無いときの、昼の長さの 2 本の線。いちばん近い日は丸める前の長さで選ぶ。
import { useMemo, useState } from "react";
import { altitudeCrossing, solarTimes, stationLatLon } from "../../shared/sunTimes";
import { formatNumber } from "../../shared/numbers";
import { Chip } from "../ui/kit";
import { addDays, md, Says, Scrub, T } from "./playFigs";
import { SHUNBUN_DAYS as D } from "./shunbun";

/** 太陽の半径と、地平線での浮き上がり（度）。合わせて 0.833 度＝アプリの日の出・日の入りの定義（shared/sunTimes.ts の solarTimes）。 */
export const SUN_R = 0.267;
export const LIFT = 0.566;

/** 図 2 の町（地点の番号は shared/stations.json）。はじめは高知。 */
export const SHUNBUN_TOWNS = [
  { town: "稚内", blockNo: "47401" },
  { town: "札幌", blockNo: "47412" },
  { town: "東京", blockNo: "47662" },
  { town: "大阪", blockNo: "47772" },
  { town: "高知", blockNo: "47893" },
  { town: "那覇", blockNo: "47936" },
  { town: "石垣島", blockNo: "47918" },
] as const;
const KOCHI = stationLatLon("47893")!;

// ---- 図 1 ----

/** 日の入りの 8 分前から 2 分あとまで、0.01 分きざみ。 */
export const SLIVER = { from: -800, count: 1001 } as const;
const minuteOf = (i: number) => (SLIVER.from + i) / 100;
/** 1 分に沈む角度と、横へ動く角度（春分のころ。太陽は天の赤道の上を 1 分に 0.25 度動く）。 */
export const SINK = 0.25 * Math.cos((KOCHI.lat * Math.PI) / 180);
const SIDE = 0.25 * Math.sin((KOCHI.lat * Math.PI) / 180);

/** 日の入りから t 分の、太陽のまん中の高さ（度）。real＝空気が無いとき、seen＝見えている太陽。 */
export function sliverAt(t: number) {
  const real = -(SUN_R + LIFT) - SINK * t;
  return { real, seen: real + LIFT, x: SIDE * t };
}

/** 升の言葉。丸めて 0.0 になる所を「ちょうど」と言わない（0 分だけ）。 */
export function sliverWords(t: number) {
  const { real, seen } = sliverAt(t);
  const abs = formatNumber(Math.abs(t), 1);
  const when = t === 0 ? "ちょうど" : Math.abs(t) < 0.05 ? (t < 0 ? "まもなく" : "すぐあと") : `${abs}分${t < 0 ? "前" : "あと"}`;
  const part = (h: number) => (Math.abs(h) < 0.015 ? "まん中が地平線" : h > 0 ? "下が欠けている" : "半分より小さい");
  const top = seen + SUN_R;
  return {
    when,
    seen: top <= 0.001 ? "沈んだ" : seen - SUN_R >= 0 ? "丸ごと見える" : top < 0.09 ? "ひとかけら" : part(seen),
    real: real + SUN_R <= 0 ? "もう丸ごと下" : real - SUN_R >= 0 ? "まだ丸ごと上" : part(real),
  };
}

/** 目印の 3 つの時刻（きざみの番号）。計算した時刻をきざみへ寄せる。 */
const stepOf = (t: number) => Math.round(t * 100) - SLIVER.from;
export const SLIVER_MARKS = [
  { at: stepOf(-(SUN_R + LIFT) / SINK), name: "空気が無いときの、まん中が地平線" },
  { at: stepOf(-SUN_R / SINK), name: "見えている太陽の、まん中が地平線" },
  { at: stepOf(0), name: "上の縁が消える（今の日の入り）" },
] as const;

export function LastSliverFig() {
  const [i, setI] = useState<number>(stepOf(-0.4));
  const t = minuteOf(i);
  const s = sliverAt(t);
  const w = sliverWords(t);
  // 1 度を 76 に。地平線は y=136。
  const K = 76, HY = 136, X0 = 148, H = 258;
  const px = (d: number) => X0 + d * K;
  const py = (h: number) => HY - h * K;
  const first = sliverAt(minuteOf(0));
  const last = sliverAt(minuteOf(SLIVER.count - 1));
  const r = SUN_R * K;
  const nameX = px(s.x) + r + 7;
  /** 名前は丸の横。地平線の線に字がかかる所だけ、線の上か下へよける。 */
  const nameY = (h: number) => {
    const y = py(h) + 4;
    return y > HY - 5 && y < HY + 12 ? (h > 0 ? HY - 6 : HY + 14) : y;
  };
  return (
    <div className="rd-play rd-sb">
      <svg viewBox={`0 0 320 ${H}`} role="img" aria-label="模式図：春分の日の夕方、西の地平線へ斜めに沈む太陽。見えている太陽は、空気が無いときの太陽より少し上にある。見えている太陽の上の縁が消えるとき、空気が無いときの太陽は、もう丸ごと地平線の下にある">
        <defs>
          <clipPath id="rd-sb-sky">
            <rect x="0" y="0" width="320" height={HY} />
          </clipPath>
        </defs>
        <rect className="rd-dr-shade" x="0" y={HY} width="320" height={H - HY} />
        <line className="rd-dr-base rd-dr-dash" x1={px(first.x)} y1={py(first.seen)} x2={px(last.x)} y2={py(last.seen)} clipPath="url(#rd-sb-sky)" />
        <circle className="rd-dr-sun" cx={px(s.x)} cy={py(s.seen)} r={r} clipPath="url(#rd-sb-sky)" />
        <line className="rd-dr-tick" x1="0" y1={HY} x2="320" y2={HY} />
        <circle className="rd-dr-ring rd-dr-dash" cx={px(s.x)} cy={py(s.real)} r={r} />
        <T x={8} y={HY - 6} k="rd-dt-faint" a="start">
          地平線
        </T>
        {w.seen !== "沈んだ" && (
          <T x={nameX} y={Math.min(nameY(s.seen), HY - 6)} k="rd-dt-key" a="start">
            見えている太陽
          </T>
        )}
        <T x={nameX} y={nameY(s.real)} a="start">
          空気が無いときの太陽
        </T>
      </svg>
      <Scrub count={SLIVER.count} value={i} set={setI} label={(k) => sliverWords(minuteOf(k)).when} ticks={SLIVER_MARKS.map((m) => m.at)} name="日の入り" unit="時刻" per={5} />
      <div className="rd-sb-picks" role="group" aria-label="目印の時刻へ動かす">
        {SLIVER_MARKS.map((m) => (
          <Chip key={m.name} size="sm" on={m.at === i} onClick={() => setI(m.at)}>
            {m.name}
          </Chip>
        ))}
      </div>
      <Says
        date="春分の日の夕方"
        cells={[
          ["日の入りから", w.when],
          ["見えている太陽", w.seen],
          ["空気が無ければ", w.real],
        ]}
      />
    </div>
  );
}

// ---- 図 2 ----

/** 3 月 8 日から 27 日までの、昼の長さと十二時間との差（分、丸めない）。now＝今の数え方、mid＝太陽のまん中で数え、空気も無いとき。 */
export function twelveSeries(at: { lat: number; lon: number }) {
  const list = Array.from({ length: 20 }, (_, k) => {
    const date = addDays(`${D.shunbun.slice(0, 4)}-03-08`, k);
    const { rise, set } = solarTimes(date, at.lat, at.lon);
    return { date, now: set - rise - 720, mid: altitudeCrossing(date, 0, false, at.lat, at.lon)! - altitudeCrossing(date, 0, true, at.lat, at.lon)! - 720 };
  });
  const idx = (d: string) => list.findIndex((x) => x.date === d);
  return { list, higan: idx(D.higan), shunbun: idx(D.shunbun), near: list.reduce((b, x, k) => (Math.abs(x.now) < Math.abs(list[b]!.now) ? k : b), 0) };
}

/** 昼の長さ：丸める前の長さを、分に丸めて書く。 */
export const dayLength = (gap: number) => {
  const m = Math.round(720 + gap);
  return `${Math.floor(m / 60)}時間${m % 60}分`;
};
/** 十二時間との差：秒に丸めて書く。 */
export const gapWords = (gap: number) => {
  const s = Math.round(Math.abs(gap) * 60);
  const m = Math.floor(s / 60);
  return `${s === 0 ? "" : gap < 0 ? "−" : "＋"}${m ? `${m}分` : ""}${s % 60}秒`;
};
const slash = (date: string) => `${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))}`;

export function TwelveHoursFig() {
  const [town, setTown] = useState<string>("高知");
  const s = useMemo(() => twelveSeries(stationLatLon(SHUNBUN_TOWNS.find((x) => x.town === town)!.blockNo)!), [town]);
  const [i, setI] = useState(s.shunbun);
  const n = s.list.length;
  // 町を替えても縦の目盛りは同じ（−45〜35 分）。
  const X0 = 32, X1 = 312, TOP = 8, BOTTOM = 200;
  const xOf = (k: number) => X0 + ((X1 - X0) * k) / (n - 1);
  const yOf = (v: number) => TOP + ((BOTTOM - TOP) * (35 - v)) / 80;
  const path = (key: "now" | "mid") => s.list.map((x, k) => `${k ? "L" : "M"}${xOf(k).toFixed(1)} ${yOf(x[key]).toFixed(1)}`).join("");
  const d = s.list[i]!;
  const near = s.list[s.near]!;
  return (
    <div className="rd-play rd-sb">
      <div className="rd-sb-picks" role="group" aria-label="町を選ぶ">
        {SHUNBUN_TOWNS.map((x) => (
          <Chip key={x.town} on={x.town === town} onClick={() => setTown(x.town)}>
            {x.town}
          </Chip>
        ))}
      </div>
      <svg viewBox="0 0 320 222" role="img" aria-label={`${town}、2027 年の計算。昼が十二時間にいちばん近い日は${md(near.date)}。春分の日、${md(D.shunbun)}の昼は${dayLength(s.list[s.shunbun]!.now)}。太陽のまん中で数え、空気も無いときは${dayLength(s.list[s.shunbun]!.mid)}`}>
        {[30, 15, -15, -30].map((v) => (
          <g key={v}>
            <line className="rd-dr-base rd-sb-grid" x1={X0} y1={yOf(v)} x2={X1} y2={yOf(v)} />
            <T x={X0 - 5} y={yOf(v) + 4} k="rd-dt-faint" a="end">
              {v > 0 ? `+${v}` : `−${-v}`}
            </T>
          </g>
        ))}
        <line className="rd-dr-tick" x1={X0} y1={yOf(0)} x2={X1} y2={yOf(0)} />
        <T x={X1} y={yOf(0) + 15} k="rd-dt-faint" a="end">
          12時間
        </T>
        <line className="rd-dr-before" x1={xOf(s.higan)} y1={yOf(13)} x2={xOf(s.higan)} y2={BOTTOM} />
        <line className="rd-dr-before" x1={xOf(s.shunbun)} y1={yOf(13)} x2={xOf(s.shunbun)} y2={BOTTOM} />
        <T x={X0} y={BOTTOM + 15} k="rd-dt-faint" a="start">
          {slash(s.list[0]!.date)}
        </T>
        <T x={xOf(s.higan) + 5} y={BOTTOM + 15} a="end">
          彼岸の入り {slash(D.higan)}
        </T>
        <T x={xOf(s.shunbun) - 9} y={BOTTOM + 15} a="start">
          春分 {slash(D.shunbun)}
        </T>
        <T x={X1} y={BOTTOM + 15} k="rd-dt-faint" a="end">
          {slash(s.list[n - 1]!.date)}
        </T>
        <path className="rd-dr-sub" d={path("mid")} />
        <path className="rd-dr-main" d={path("now")} />
        <line className="rd-dr-main" x1={X0 + 6} y1="12" x2={X0 + 24} y2="12" />
        <T x={X0 + 30} y={16} a="start">
          今の数え方
        </T>
        <line className="rd-dr-sub" x1={X0 + 6} y1="32" x2={X0 + 24} y2="32" />
        <T x={X0 + 30} y={36} a="start">
          まん中で数え、空気も無いとき
        </T>
        <circle className="rd-dr-ring rd-dr-ring-key" cx={xOf(s.near)} cy={yOf(near.now)} r="8.5" />
        <T x={xOf(s.near) - 9} y={yOf(near.now) - 11} k="rd-dt-key" a="end">
          いちばん近い日 {slash(near.date)}
        </T>
        <line className="rd-dr-now" x1={xOf(i)} y1={yOf(13)} x2={xOf(i)} y2={BOTTOM} />
        <circle className="rd-dr-ring rd-dr-ring-fill" cx={xOf(i)} cy={yOf(d.mid)} r="4" />
        <circle className="rd-dr-sun" cx={xOf(i)} cy={yOf(d.now)} r="4.5" />
      </svg>
      <Scrub count={n} value={i} set={setI} label={(k) => md(s.list[k]!.date)} ticks={[s.near, s.higan, s.shunbun]} name="昼の長さ" />
      <Says
        date={`${town}、${md(d.date)}`}
        cells={[
          ["昼の長さ", dayLength(d.now)],
          ["十二時間との差", gapWords(d.now)],
          ["まん中で数えると", dayLength(d.mid)],
        ]}
      />
    </div>
  );
}
