// 立秋の読みもの：触って動かす 2 つの図。日付だけを動かす（冬至の playFigs と同じ約束）。
//   1 てっぺんから、横へ：日数は半分来たのに、縮んだ昼は三分の一。左の輪（観覧車のたとえ、模式）と右の柱（計算）は別の量なので、線でつながない。
//   2 下りはじめた昼、頂にいる暑さ：昼の頂は夏至、平年の気温の頂は立秋のころ（那覇・石垣島は 7 月）。
import { useMemo, useState } from "react";
import { solarTimes, stationLatLon } from "../../shared/sunTimes";
import { RADIUS } from "../design/tokens";
import { Chip } from "../ui/kit";
import { dayLength, deg1, sizeWords } from "./figWords";
import { addDays, ARC_MODEL, md, Says, Scrub, Table, T } from "./playFigs";
import { RISSHU_DAYS as D } from "./risshu";
import { YEAR_NORMALS } from "./yearNormals";

const span = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);
const lenAt = (date: string, at: { lat: number; lon: number }) => {
  const { rise, set } = solarTimes(date, at.lat, at.lon);
  return set - rise;
};

/** 夏至から秋分まで（と次の日）の昼の長さ（分、丸めない）。日本の中ほどで計算する。 */
export function halfSeries() {
  const n = span(D.geshi, D.shubun); // 夏至から秋分までの日数
  const len = Array.from({ length: n + 2 }, (_, k) => lenAt(addDays(D.geshi, k), ARC_MODEL));
  return { n, risshu: span(D.geshi, D.risshu), len, all: len[0]! - len[n]! };
}
/** 升：過ぎた日数の割合、縮んだ昼の割合、次の日までの縮み。丸めるのはここだけ。 */
export function halfWords(s: ReturnType<typeof halfSeries>, i: number) {
  const done = s.len[0]! - s.len[i]!;
  const cut = s.len[i]! - s.len[i + 1]!;
  const size = sizeWords(cut);
  return [
    ["過ぎた日数", `${Math.round((100 * i) / s.n)}%\n（${i}／${s.n}日）`],
    ["縮んだ昼", `${Math.round((100 * done) / s.all)}%\n（${Math.round(done)}／${Math.round(s.all)}分）`],
    ["一日に縮む長さ", `次の日まで\n${size === "0秒" ? "1秒未満" : size}`],
  ] as const;
}

/** 輪の上の角度：節気の日のあいだを等分に進める（模式）。てっぺんが夏至、横が秋分、立秋がそのまん中。 */
export const wheelAngle = (s: { risshu: number; n: number }, k: number) => (k <= s.risshu ? (45 * k) / s.risshu : 45 + (45 * (k - s.risshu)) / (s.n - s.risshu));

export function HalfWayFig() {
  const s = useMemo(halfSeries, []);
  const [i, setI] = useState(s.risshu);
  const CX = 100, CY = 112, R = 80;
  const on = (deg: number) => ({ x: CX + R * Math.sin((deg * Math.PI) / 180), y: CY - R * Math.cos((deg * Math.PI) / 180) });
  const p = on(wheelAngle(s, i));
  const TOP = 42, H = 120, BX = 226, BW = 26;
  const yAt = (part: number) => TOP + H * part;
  const part = (s.len[0]! - s.len[i]!) / s.all;
  const name = i === 0 ? "夏至" : i === s.risshu ? "立秋" : i === s.n ? "秋分" : "";
  return (
    <div className="rd-play rd-ra">
      <svg viewBox="0 0 320 212" role="img" aria-label={`左は模式図：観覧車の輪。夏至がてっぺん、秋分が横、立秋はそのまん中。右は計算：夏至の昼から秋分の昼までの柱。立秋までに縮んだのは、半分ではなく三分の一ほど。いまは${md(addDays(D.geshi, i))}`}>
        <circle className="rd-dr-base" cx={CX} cy={CY} r={R} />
        {[0, 45, 90, 135].map((d) => (
          <line key={d} className="rd-dr-before" x1={on(d).x} y1={on(d).y} x2={on(d + 180).x} y2={on(d + 180).y} />
        ))}
        {i > 0 && <path className="rd-dr-main" d={`M${CX} ${CY - R}A${R} ${R} 0 0 1 ${p.x.toFixed(1)} ${p.y.toFixed(1)}`} />}
        {[0, 45, 90].map((d) => (
          <circle key={d} className="rd-dr-ring rd-dr-ring-fill" cx={on(d).x} cy={on(d).y} r="4" />
        ))}
        <circle className="rd-dr-sun" cx={p.x} cy={p.y} r="7" />
        <T x={CX} y={CY - R - 13} k={name === "夏至" ? "rd-dt-key" : ""}>
          夏至
        </T>
        <T x={on(45).x + 9} y={on(45).y - 8} k={name === "立秋" ? "rd-dt-key" : ""} a="start">
          立秋
        </T>
        <T x={CX + R - 11} y={CY + 18} k={name === "秋分" ? "rd-dt-key" : ""} a="end">
          秋分
        </T>

        <T x={BX + BW / 2} y={TOP - 23} k="rd-dt-faint">
          夏至の昼
        </T>
        <rect className="rd-dr-shade" x={BX} y={TOP} width={BW} height={H} rx={RADIUS.xs} />
        {part < 1 && <rect className="rd-ra-bar rd-door-glow" x={BX} y={yAt(part)} width={BW} height={H * (1 - part)} />}
        <line className="rd-dr-base" x1={BX - 6} y1={TOP} x2={BX + BW + 6} y2={TOP} />
        <line className="rd-dr-base" x1={BX - 6} y1={TOP + H} x2={BX + BW + 6} y2={TOP + H} />
        {([[1 / 3, "三分の一"], [1 / 2, "半分"]] as const).map(([f, w]) => (
          <g key={w}>
            <line className="rd-dr-before" x1={BX - 6} y1={yAt(f)} x2={BX + BW + 6} y2={yAt(f)} />
            <T x={BX + BW + 10} y={yAt(f) + 4} k="rd-dt-faint" a="start">
              {w}
            </T>
          </g>
        ))}
        <line className="rd-dr-main" x1={BX - 6} y1={yAt(part)} x2={BX + BW + 6} y2={yAt(part)} />
        <T x={BX + BW / 2} y={TOP + H + 18} k="rd-dt-faint">
          秋分の昼
        </T>
        <T x={BX + BW / 2} y={TOP + H + 38} k="rd-dt-key">
          {dayLength(s.len[i]! - 720)}
        </T>
      </svg>
      <Scrub count={s.n + 1} value={i} set={setI} label={(k) => md(addDays(D.geshi, k))} ticks={[0, s.risshu, s.n]} name="夏至から秋分まで" />
      <Says date={`${md(addDays(D.geshi, i))}${name && `、${name}`}、昼の長さは${dayLength(s.len[i]! - 720)}`} cells={halfWords(s, i)} />
    </div>
  );
}

/** 図 2 の期間：5 月 1 日から 10 月 31 日まで。平年値の並びは 1 月 1 日からの 365 日。 */
const FROM = "2027-05-01", TO = "2027-10-31";
export const HEAT_COUNT = span(FROM, TO) + 1;
const at = (date: string) => span("2027-01-01", date);
export const MARKS = [["夏至", span(FROM, D.geshi)], ["立秋", span(FROM, D.risshu)], ["秋分", span(FROM, D.shubun)]] as const;

/** 1 つの町の、昼の長さと平年の気温。top＝気温が一年でいちばん高い値の日の、初めと終わり。back＝立秋のあと初めて夏至の日の値以下になる日（一年の並びの番号）。 */
export function heatSeries(town: (typeof YEAR_NORMALS)[number]) {
  const place = stationLatLon(town.blockNo)!;
  const list = Array.from({ length: HEAT_COUNT }, (_, k) => ({ date: addDays(FROM, k), len: lenAt(addDays(FROM, k), place), t: town.t[at(FROM) + k]! }));
  const max = Math.max(...town.t);
  return { list, max, top: [town.t.indexOf(max), town.t.lastIndexOf(max)] as const, back: town.t.findIndex((t, k) => k > at(D.risshu) && t <= town.t[at(D.geshi)]!) };
}
/** 「夏至の日とくらべた気温」の字。 */
export const heatGap = (gap: number) => (gap === 0 ? "同じ" : `${deg1(Math.abs(gap))}℃${gap < 0 ? "低い" : "高い"}`);

export function HeatTopFig() {
  const [town, setTown] = useState("高知");
  const s = useMemo(() => heatSeries(YEAR_NORMALS.find((x) => x.town === town)!), [town]);
  const [i, setI] = useState<number>(MARKS[1][1]);
  const X0 = 12, X1 = 308, n = HEAT_COUNT;
  const xOf = (k: number) => X0 + ((X1 - X0) * k) / (n - 1);
  const scale = (f: (x: (typeof s.list)[number]) => number, top: number, bottom: number) => {
    const v = s.list.map(f);
    const lo = Math.min(...v), hi = Math.max(...v);
    return (k: number) => bottom - ((bottom - top) * (v[k]! - lo)) / (hi - lo);
  };
  const yL = scale((x) => x.len, 50, 100), yT = scale((x) => x.t, 160, 214);
  const path = (y: (k: number) => number, to = n - 1) => Array.from({ length: to + 1 }, (_, k) => `${k ? "L" : "M"}${xOf(k).toFixed(1)} ${y(k).toFixed(1)}`).join("");
  /** 縦の線。「いちばん高いころ」の字にかからないよう、そこだけ切る。 */
  const upright = (k: number) => `M${xOf(k).toFixed(1)} 22V126M${xOf(k).toFixed(1)} 155V218`;
  const d = s.list[i]!;
  const top = s.top.map((k) => xOf(k - at(FROM))) as [number, number];
  const mark = MARKS.find(([, k]) => k === i)?.[0];
  return (
    <div className="rd-play">
      <div className="rd-picks" role="group" aria-label="町を選ぶ">
        {YEAR_NORMALS.map((x) => (
          <Chip key={x.town} size="sm" on={x.town === town} onClick={() => setTown(x.town)}>
            {x.town}
          </Chip>
        ))}
      </div>
      <svg viewBox="0 0 320 244" role="img" aria-label={`${town}。昼の長さは夏至がいちばん長く、そのあと短くなる。平年の気温がいちばん高いのは、${md(addDays("2027-01-01", s.top[0]))}から${md(addDays("2027-01-01", s.top[1]))}のあいだ`}>
        {MARKS.map(([w, k]) => (
          <g key={w}>
            <path className="rd-dr-before" d={upright(k)} />
            <T x={xOf(k)} y={14} k={k === i ? "rd-dt-key" : ""}>
              {w}
            </T>
          </g>
        ))}
        {s.list.flatMap((x, k) => (x.date.endsWith("-01") ? [<g key={k}><line className="rd-dr-base" x1={xOf(k)} y1="220" x2={xOf(k)} y2="225" /><T x={xOf(k) + 3} y={238} k="rd-dt-faint" a="start">{`${Number(x.date.slice(5, 7))}月`}</T></g>] : []))}
        {([[yL, "昼の長さ", 40], [yT, "平年の気温", 138]] as const).map(([y, w, ty]) => (
          <g key={w}>
            <path className="rd-dr-base" d={path(y)} />
            <path className="rd-dr-main" d={path(y, i)} />
            <T x={X0 + 5} y={ty} a="start">
              {w}
            </T>
          </g>
        ))}
        <line className="rd-dr-main" x1={top[0] - 2} y1="152" x2={top[1] + 2} y2="152" />
        <T x={(top[0] + top[1]) / 2 + 4} y={145} k="rd-dt-key">
          いちばん高いころ
        </T>
        <path className="rd-dr-now" d={upright(i)} />
        <circle className="rd-dr-sun" cx={xOf(i)} cy={yL(i)} r="4.5" />
        <circle className="rd-dr-sun" cx={xOf(i)} cy={yT(i)} r="4.5" />
      </svg>
      <Scrub count={n} value={i} set={setI} label={(k) => md(s.list[k]!.date)} ticks={MARKS.map(([, k]) => k)} name="昼と気温" per={2} />
      <Says
        date={`${town}、${md(d.date)}${mark ? `、${mark}` : ""}`}
        cells={[
          ["昼の長さ", dayLength(d.len - 720)],
          ["平年の気温", `${deg1(d.t)}℃`],
          ["夏至の日より", heatGap(d.t - s.list[MARKS[0][1]]!.t)],
        ]}
      />
    </div>
  );
}

/** 補足の表：町ごとの平年の気温（幅の狭い画面のため 2 つに分ける）。 */
export function risshuTables() {
  const slash = (k: number) => addDays("2027-01-01", k).slice(5).replace("-", "/").replace(/0(\d)/g, "$1");
  const rows = YEAR_NORMALS.map((x) => ({ ...x, s: heatSeries(x) }));
  return {
    days: rows.map(({ town, t }) => [town, ...[D.geshi, D.risshu, D.shubun].map((d) => `${deg1(t[at(d)]!)}℃`)]),
    top: rows.map(({ town, s }) => [town, `${deg1(s.max)}℃`, `${slash(s.top[0])}〜${slash(s.top[1])}`, slash(s.back)]),
  };
}
export function RisshuTables() {
  const s = useMemo(risshuTables, []);
  return (
    <div className="rd-tables">
      <Table head={["町", "夏至（6/21）", "立秋（8/8）", "秋分（9/23）"]} rows={s.days} />
      <Table head={["町", "一年でいちばん\n高い値", "その日", "夏至の値へ\n戻る日"]} rows={s.top}>
        <p>気象庁、日平均気温の日ごとの平年値。ならして小数 1 けたに丸めた値なので、「その日」は同じ値が続く期間です。毎年その日にいちばん暑くなる、という意味ではありません。「夏至の値へ戻る日」は、立秋のあと初めて 6 月 21 日の値以下になる日。そのあと、次の年の 6 月 21 日まで、上回る日はありません。7 つの町とも、次に上回るのは 6 月 22 日です</p>
      </Table>
    </div>
  );
}
