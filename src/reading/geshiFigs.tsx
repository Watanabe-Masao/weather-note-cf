// 夏至の読みもの：触って動かす帯の図（同じ図を 2 か所で開く）と、止まった地球の図と、補足の表。どれも同じ計算（bandYear・viewOf）の結果を受け取る。
//   1 二つの町の昼の帯：一日を横の時刻に置き、札幌と那覇の日の出から日の入りまでを並べる。見方を替えると、北にある分・東にある分に分けて見られる。
//   2 傾いた地球：軸の向きは夏至も冬至も同じで、日の当たる側だけが替わる。昼の長さは地球の絵でなく、下の輪で見せる（横から見た線は北ほど短く、逆に見えるため）。
import { useMemo, useState } from "react";
import { clockOf } from "../../shared/dayParts";
import { solarTimes, stationLatLon } from "../../shared/sunTimes";
import { RADIUS } from "../design/tokens";
import { Chip } from "../ui/kit";
import { dayLength, noonHeight } from "./figWords";
import { GESHI_DAYS as D } from "./geshi";
import { addDays, md, Says, Scrub, T, Table } from "./playFigs";

export const YEAR_DAYS = 365;
const NEW_YEAR = `${D.geshi.slice(0, 4)}-01-01`;
const dateOf = (i: number) => addDays(NEW_YEAR, i);
const idx = (d: string) => Math.round((Date.parse(d) - Date.parse(NEW_YEAR)) / 86_400_000);
export const TERMS = [["春分", idx(D.shunbun)], ["夏至", idx(D.geshi)], ["秋分", idx(D.shubun)], ["冬至", idx(D.toji)]] as const;
const GESHI_AT = idx(D.geshi);

const SAPPORO = stationLatLon("47412")!;
const NAHA = stationLatLon("47936")!;

/** 日の出と日の入り（分、丸めない）。 */
export interface Day { rise: number; set: number }
/** 札幌（s）と那覇（n）の、2027 年の毎日。 */
export const bandYear = () =>
  Array.from({ length: YEAR_DAYS }, (_, i) => {
    const at = (p: typeof SAPPORO): Day => {
      const { rise, set } = solarTimes(dateOf(i), p.lat, p.lon);
      return { rise, set };
    };
    return { s: at(SAPPORO), n: at(NAHA) };
  });

export const VIEWS = [["real", "じっさいの帯"], ["north", "北にある分だけ"], ["east", "東にある分だけ"]] as const;
export type View = (typeof VIEWS)[number][0];

/**
 * 見方ごとの札幌の帯。shift＝帯のまん中の時刻の差（東にある分）。
 * 北だけ＝札幌の帯を、那覇とまん中がそろう所へずらす。東だけ＝那覇と同じ長さの帯を、札幌のまん中に置く。新しい計算は無く、その日の日の出と日の入りだけから描く。
 */
export function viewOf({ s, n }: { s: Day; n: Day }, view: View) {
  const shift = (n.rise + n.set) / 2 - (s.rise + s.set) / 2;
  const band: Day = view === "north" ? { rise: s.rise + shift, set: s.set + shift } : view === "east" ? { rise: n.rise - shift, set: n.set - shift } : s;
  return { band, shift };
}

/** 「同じくらい」と言う幅（分、丸める前）。 */
const NEAR = 5;
/** 升（町の名のあとで折る）と、その下の文。差は丸める前どうしを引いてから分に丸める。 */
export function bandWords(day: { s: Day; n: Day }, view: View) {
  const { band, shift } = viewOf(day, view);
  const rise = day.n.rise - band.rise;
  const set = day.n.set - band.set;
  const longer = band.set - band.rise - (day.n.set - day.n.rise);
  const min = (x: number) => Math.round(Math.abs(x));
  const word = (x: number, plus: string, minus: string, tail: string) => (min(x) ? `${x > 0 ? plus : minus}が\n${min(x)}分${tail}` : "同じ");
  const same = Math.abs(longer) < NEAR;
  const gap = Math.abs(rise) - Math.abs(set);
  const say =
    view === "east"
      ? [`札幌の帯は、長さを変えずに、まるごと${min(shift)}分ほど早い時刻へ寄ります。`]
      : view === "north"
        ? same
          ? ["二つの帯は、同じくらいの長さです。"]
          : [`札幌の帯は、朝と夕方の両方${longer > 0 ? "へ" : "から"}、${min(longer / 2)}分ほどずつ${longer > 0 ? "長く" : "短く"}なります。`]
        : [
            same ? "二つの町の昼は、同じくらいの長さです。" : `${longer > 0 ? "札幌" : "那覇"}の昼が、${min(longer)}分長い日です。`,
            Math.abs(gap) < NEAR ? "朝の端と夕方の端は、同じくらい離れています。" : `離れ方が大きいのは、${gap > 0 ? "朝" : "夕方"}の端です。`,
          ];
  return {
    cells: [
      ["朝の端", word(rise, "札幌", "那覇", "早い")],
      ["夕方の端", word(set, "那覇", "札幌", "遅い")],
      ["昼の長さ", word(longer, "札幌", "那覇", "長い")],
    ] as const,
    say,
  };
}

/** 横の時刻。3 つの見方の帯が、一年のどの日も目盛りの中に収まる（「北にある分だけ」の夕方は 20 時を過ぎる日がある）。 */
export const HOURS = { from: 3, to: 21 } as const;
const X0 = 16, X1 = 304;
const xOf = (min: number) => X0 + ((X1 - X0) * (min / 60 - HOURS.from)) / (HOURS.to - HOURS.from);

export function TwoBandsFig({ first = "real" }: { first?: View }) {
  const year = useMemo(bandYear, []);
  const [i, setI] = useState<number>(GESHI_AT);
  const [view, setView] = useState<View>(first);
  const day = year[i]!;
  const { band } = viewOf(day, view);
  const w = bandWords(day, view);
  const A = 24, B = 66, H = 14, BASE = 94; // 札幌の帯・那覇の帯の上の端、帯の太さ、目盛りの線
  const row = (name: string, b: Day, y: number, k: string, real: boolean) => (
    <>
      <rect className={real ? k : "rd-gs-thin rd-door-glow"} x={xOf(b.rise)} y={y} width={xOf(b.set) - xOf(b.rise)} height={H} rx={RADIUS.xs} />
      {!real && <rect className="rd-gs-edge" x={xOf(b.rise)} y={y} width={xOf(b.set) - xOf(b.rise)} height={H} rx={RADIUS.xs} />}
      <T x={(xOf(b.rise) + xOf(b.set)) / 2} y={y - 5} k="rd-dt-strong">
        {name}
      </T>
      {real && (
        <>
          <T x={xOf(b.rise) + 2} y={y - 5} a="start">
            {clockOf(b.rise)}
          </T>
          <T x={xOf(b.set) - 2} y={y - 5} a="end">
            {clockOf(b.set)}
          </T>
        </>
      )}
    </>
  );
  const term = TERMS.find(([, k]) => k === i)?.[0];
  return (
    <div className="rd-play rd-gs">
      <div className="rd-picks" role="group" aria-label="帯の見方">
        {VIEWS.map(([k, name]) => (
          <Chip key={k} size="sm" on={k === view} onClick={() => setView(k)}>
            {name}
          </Chip>
        ))}
      </div>
      <svg viewBox="0 0 320 116" role="img" aria-label={`札幌と那覇の、日の出から日の入りまでの帯。横は 3 時から 21 時。${w.say.join("")}`}>
        {[3, 6, 9, 12, 15, 18, 21].map((h) => (
          <g key={h}>
            <line className="rd-dr-base" x1={xOf(h * 60)} y1={BASE} x2={xOf(h * 60)} y2={BASE + 5} />
            <T x={xOf(h * 60)} y={BASE + 17} k="rd-dt-faint">
              {`${h}時`}
            </T>
          </g>
        ))}
        <line className="rd-dr-base" x1={X0} y1={BASE} x2={X1} y2={BASE} />
        {[day.n.rise, day.n.set].map((m, k) => (
          <line key={k} className="rd-dr-before" x1={xOf(m)} y1={A} x2={xOf(m)} y2={B} />
        ))}
        {row("札幌", band, A, "rd-gs-s", view === "real")}
        {row("那覇", day.n, B, "rd-gs-n", true)}
      </svg>
      <Scrub count={YEAR_DAYS} value={i} set={setI} label={(k) => md(dateOf(k))} ticks={TERMS.map(([, k]) => k)} name="二つの町の帯" />
      <div className="rd-picks" role="group" aria-label="節気の日へ動かす">
        {TERMS.map(([name, k]) => (
          <Chip key={name} size="sm" on={k === i} onClick={() => setI(k)}>
            {name}
          </Chip>
        ))}
      </div>
      <Says date={`${md(dateOf(i))}${term ? `、${term}` : ""}`} cells={w.cells} more={`${VIEWS.find(([k]) => k === view)![1]}。${w.say.join("")}`} />
      <p className="rd-gs-say" aria-hidden>
        {w.say.map((x) => (
          <span key={x}>{x}</span>
        ))}
      </p>
    </div>
  );
}

/** 〔科学〕の終わりに置く、同じ図の入口。読んだあとに前の図まで戻らなくてよいように、「北にある分だけ」から開く。 */
export const BandsApartFig = () => (
  <details className="rd-fold">
    <summary>二本の帯を、分けて見る</summary>
    <TwoBandsFig first="north" />
  </details>
);

/** 自転軸の傾き（度）。図の線の向きだけに使う。 */
const TILT = 23.44;
const rad = (deg: number) => (deg * Math.PI) / 180;
/** 地球の絵：横から見た球の上の点（x＝赤道の向き、y＝軸の向き、半径 1）を、軸を傾けて置く。 */
const onGlobe = (cx: number, cy: number, r: number) => (x: number, y: number) => [cx + r * (x * Math.cos(rad(TILT)) - y * Math.sin(rad(TILT))), cy - r * (x * Math.sin(rad(TILT)) + y * Math.cos(rad(TILT)))] as const;

export function TiltedEarthFig() {
  const year = useMemo(bandYear, []);
  const R = 52, CY = 74, RING = { y: 200, r: 20 };
  const globe = (cx: number, name: string, left: boolean, i: number) => {
    const at = onGlobe(cx, CY, R);
    const lat = (deg: number, k: string) => {
      const [[x1, y1], [x2, y2]] = [at(-Math.cos(rad(deg)), Math.sin(rad(deg))), at(Math.cos(rad(deg)), Math.sin(rad(deg)))];
      return <line className={k} x1={x1} y1={y1} x2={x2} y2={y2} />;
    };
    const [[ax, ay], [bx, by]] = [at(0, -1.2), at(0, 1.2)];
    const sun = left ? cx - R - 24 : cx + R + 24;
    const dir = left ? 1 : -1;
    const half = (toLeft: boolean) => `M${cx} ${CY - R}A${R} ${R} 0 0 ${toLeft ? 0 : 1} ${cx} ${CY + R}Z`;
    const ring = (x: number, town: string, d: Day, k: string) => {
      const c = 2 * Math.PI * RING.r;
      const f = (d.set - d.rise) / 1440; // 輪の一周が一日。色の部分が昼（丸める前の長さ）
      return (
        <g>
          <circle className="rd-gs-ring rd-gs-night" cx={x} cy={RING.y} r={RING.r} />
          <circle className={`rd-gs-ring ${k}`} cx={x} cy={RING.y} r={RING.r} strokeDasharray={`${c * f} ${c * (1 - f)}`} transform={`rotate(${-90 - 180 * f} ${x} ${RING.y})`} />
          <T x={x} y={RING.y + 4}>
            {town}
          </T>
          <T x={x} y={RING.y + 40}>
            {dayLength(d.set - d.rise - 720)}
          </T>
        </g>
      );
    };
    return (
      <g>
        {/* 日の当たる側。うすい光の色を 2 回重ねて、夜の側と見分ける */}
        <path className="rd-gs-day rd-door-glow" d={half(left)} />
        <path className="rd-gs-day rd-door-glow" d={half(left)} />
        <path className="rd-dr-shade" d={half(!left)} />
        <circle className="rd-dr-ring" cx={cx} cy={CY} r={R} />
        <line className="rd-dr-before" x1={ax} y1={ay} x2={bx} y2={by} />
        <T x={bx - 5} y={by + 4} a="end">
          北
        </T>
        {lat(66.6, "rd-dr-before")}
        {lat(SAPPORO.lat, "rd-gs-line-s")}
        {lat(NAHA.lat, "rd-gs-line-n")}
        {[-20, 0, 20].map((dy) => (
          <path key={dy} className="rd-dr-arrow" d={`M${sun} ${CY + dy}h${dir * 16}m${-dir * 5} -3l${dir * 5} 3l${-dir * 5} 3`} />
        ))}
        <T x={sun + dir * 8} y={CY - 30} k="rd-dt-key">
          日
        </T>
        <T x={cx} y={CY + R + 26} k="rd-dt-strong">
          {name}
        </T>
        {ring(cx - 38, "札幌", year[i]!.s, "rd-gs-line-s")}
        {ring(cx + 38, "那覇", year[i]!.n, "rd-gs-line-n")}
      </g>
    );
  };
  return (
    <div className="rd-play rd-gs">
      <svg viewBox="0 0 320 268" role="img" aria-label="上は、横から見た地球が二つ。左は夏至、右は冬至。自転軸は同じ向きに傾き、日の当たる側だけが替わる。下は、札幌と那覇が一日に回る輪。夏至は札幌の昼が長く、冬至は那覇の昼が長い">
        {globe(82, "夏至", true, GESHI_AT)}
        {globe(238, "冬至", false, idx(D.toji))}
        <T x={160} y={262} k="rd-dt-faint">
          輪の一周が一日。色の部分が昼
        </T>
      </svg>
    </div>
  );
}

/** 補足の表：札幌・那覇・石垣島の、夏至と冬至の日の出・日の入り・昼の長さ（2027 年）。 */
export function geshiTables() {
  const towns = [["札幌", SAPPORO], ["那覇", NAHA], ["石垣島", stationLatLon("47918")!]] as const;
  const row = (date: string, at: typeof SAPPORO) => {
    const { rise, set } = solarTimes(date, at.lat, at.lon);
    return [clockOf(rise), clockOf(set), dayLength(set - rise - 720)];
  };
  return {
    geshi: towns.map(([name, at]) => [name, ...row(D.geshi, at), `約${Math.round(noonHeight(D.geshi, at))}度`]),
    toji: towns.map(([name, at]) => [name, ...row(D.toji, at)]),
  };
}
export function GeshiTables() {
  const s = useMemo(geshiTables, []);
  return (
    <div className="rd-tables">
      <Table head={["夏至", "日の出", "日の入り", "昼", "真昼の高さ"]} rows={s.geshi} />
      <Table head={["冬至", "日の出", "日の入り", "昼"]} rows={s.toji}>
        <p>2027 年の計算値。時刻は分に四捨五入。昼の長さと本文の差は、丸める前の値から出したもので、表の時刻どうしを引いた数と 1 分ちがうことがあります。国立天文台の表とは、計算の定数の違いで 1 分ちがう所があります。</p>
      </Table>
    </div>
  );
}
