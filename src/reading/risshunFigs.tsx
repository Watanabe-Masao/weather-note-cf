// 立春の読みもの：触って動かす 2 つの図。日付だけを動かす（冬至の playFigs と同じ約束）。
//   1 戻る太陽：真昼の日が窓からどこまで届くか。立冬と立春は同じ所、向きだけが反対。角度は計算のまま（大げさに描かない）。
//   2 戻る昼、戻らない気温：昼の長さは立春で立冬の高さに戻り、平年の気温はそこから 2〜3 か月かかる。
import { useMemo, useState } from "react";
import { solarAltitude, solarNoon, solarTimes, stationLatLon } from "../../shared/sunTimes";
import { formatNumber } from "../../shared/numbers";
import { Chip } from "../ui/kit";
import { addDays, ARC_MODEL, md, Says, Scrub, T } from "./playFigs";
import { RISSHUN_DAYS as D } from "./risshun";
import { RISSHUN_NORMALS } from "./risshunNormals";

const days = (from: string, to: string) => {
  const out: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
};
const rad = (deg: number) => (deg * Math.PI) / 180;

/** 11 月 1 日から 2 月 11 日までの、真昼の太陽の高さ（度）。日本の中ほどで計算する。 */
export function noonSeries() {
  const list = days("2026-11-01", "2027-02-11").map((date) => ({ date, alt: solarAltitude(date, solarNoon(date, ARC_MODEL.lon), ARC_MODEL.lat, ARC_MODEL.lon) }));
  const at = (d: string) => list.findIndex((x) => x.date === d);
  return { list, ritto: at(D.ritto), toji: at(D.toji), risshun: at(D.risshun) };
}

export function SunReturnFig() {
  const s = useMemo(() => noonSeries(), []);
  const [i, setI] = useState(s.ritto);
  // 部屋を横から見た図。左が南。窓の下の縁と上の縁を通った光が、床（と奥の壁）に届く。
  const W = 128, FLOOR = 166, SILL = 34, TOP = 92, BACK = 142;
  const eye = { x: W, y: FLOOR - (SILL + TOP) / 2 };
  const sun = (alt: number) => ({ x: eye.x - 118 * Math.cos(rad(alt)), y: eye.y - 118 * Math.sin(rad(alt)) });
  /** 窓の高さ h を通った光の届く所：床の上なら y=0、奥の壁に当たれば壁の高さ。 */
  const hit = (h: number, alt: number) => {
    const x = h / Math.tan(rad(alt));
    return x <= BACK ? { x, y: 0 } : { x: BACK, y: h - BACK * Math.tan(rad(alt)) };
  };
  const now = s.list[i]!.alt;
  const c = sun(now);
  const near = hit(SILL, now);
  const far = hit(TOP, now);
  const out = `${(-104 * Math.cos(rad(now))).toFixed(1)} ${(-104 * Math.sin(rad(now))).toFixed(1)}`;
  const px = (p: { x: number; y: number }) => `${(W + p.x).toFixed(1)} ${(FLOOR - p.y).toFixed(1)}`;
  const same = sun(s.list[s.ritto]!.alt);
  const low = sun(s.list[s.toji]!.alt);
  const sameX = W + hit(TOP, s.list[s.ritto]!.alt).x;
  const way = i === s.toji ? 0 : i < s.toji ? 1 : -1;
  const tip = W + near.x + (far.x - near.x) / 2;
  const name = i === s.ritto ? "立冬" : i === s.toji ? "冬至" : i === s.risshun ? "立春" : "";
  const cells = [
    ["真昼の太陽", way === 0 ? "いちばん低い" : way > 0 ? "低くなる" : "高くなる"],
    ["昼の長さ", way === 0 ? "いちばん短い" : way > 0 ? "短くなる" : "長くなる"],
    ["日の届く所", way === 0 ? "いちばん奥" : way > 0 ? "奥へ" : "窓のほうへ"],
  ] as const;
  return (
    <div className="rd-play">
      <svg viewBox="0 0 320 212" role="img" aria-label="模式図：真昼の日が南の窓から畳に届く所。立冬と立春は同じ所まで届き、冬至はいちばん奥の壁まで届く。立冬は奥へ向かう途中、立春は窓のほうへ戻る途中">
        <defs>
          <linearGradient id="rd-rs-fade" className="rd-rs-grad" x1="0" x2="1">
            <stop offset="0.1" stopColor="currentColor" stopOpacity="0" />
            <stop offset="1" stopColor="currentColor" stopOpacity="1" />
          </linearGradient>
        </defs>
        {/* 光の帯 */}
        <path className="rd-door-glow rd-rs-beam" d={`M${W} ${FLOOR - TOP}L${px(far)}${far.y > 0 ? `L${W + BACK} ${FLOOR}` : ""}L${px(near)}L${W} ${FLOOR - SILL}Z`} />
        {/* 窓の外の光も平行に描く（太陽は遠いので、窓で折れない）。空の側は消えていく */}
        <path className="rd-door-glow rd-rs-out" d={`M${W} ${FLOOR - TOP}l${out}V${(FLOOR - SILL - 104 * Math.sin(rad(now))).toFixed(1)}L${W} ${FLOOR - SILL}Z`} />
        {/* 部屋 */}
        <line className="rd-dr-base" x1="8" y1={FLOOR} x2={W + BACK} y2={FLOOR} />
        <line className="rd-dr-tick" x1={W} y1={FLOOR} x2={W} y2={FLOOR - SILL} />
        <path className="rd-dr-tick" d={`M${W} ${FLOOR - TOP}V44H${W + BACK}V${FLOOR}`} />
        {/* 目印：立冬と立春は同じ所、冬至は低い所 */}
        <circle className="rd-dr-ring" cx={same.x} cy={same.y} r="6.5" />
        <circle className="rd-dr-ring rd-dr-dash" cx={low.x} cy={low.y} r="6.5" />
        <T x={same.x - 2} y={same.y - 13}>
          立冬・立春
        </T>
        <T x={low.x + 2} y={low.y + 21} k="rd-dt-faint">
          冬至
        </T>
        <circle className="rd-dr-sun" cx={c.x} cy={c.y} r="4.5" />
        {/* 畳に落ちた日 */}
        <path className="rd-dr-main rd-rs-patch" d={`M${px(near)}L${far.y > 0 ? `${W + BACK} ${FLOOR}L` : ""}${px(far)}`} />
        <line className="rd-dr-tick" x1={sameX} y1={FLOOR + 4} x2={sameX} y2={FLOOR + 10} />
        {/* 動かさなくても読めるように、同じ所を通る 2 つの日の向きを置いておく */}
        <T x={sameX} y={FLOOR + 23} a="end" k={i === s.ritto ? "rd-dt-key" : ""}>
          立冬 →
        </T>
        <T x={sameX} y={FLOOR + 39} a="end" k={i === s.risshun ? "rd-dt-key" : ""}>
          ← 立春
        </T>
        <line className="rd-dr-before" x1={W + BACK} y1={FLOOR + 4} x2={W + BACK} y2={FLOOR + 10} />
        <T x={W + BACK + 8} y={FLOOR + 23} k="rd-dt-faint">
          冬至
        </T>
        <T x={W - 6} y={FLOOR + 13} k="rd-dt-faint" a="end">
          南の窓
        </T>
        {/* いまの向き */}
        <g>
          <T x={W + BACK / 2} y={66} k="rd-dt-title">
            {way === 0 ? "折り返し" : way > 0 ? "行きの道" : "帰りの道"}
          </T>
          {way !== 0 && <path className="rd-dr-arrow" d={`M${tip - way * 13} ${FLOOR - 12}h${way * 26}m${-way * 5} -4l${way * 5} 4l${-way * 5} 4`} />}
        </g>
      </svg>
      <Scrub count={s.list.length} value={i} set={setI} label={(k) => md(s.list[k]!.date)} ticks={[s.ritto, s.toji, s.risshun]} name="真昼の日" />
      <Says date={`${md(s.list[i]!.date)}${name && `、${name}`}`} cells={cells} />
    </div>
  );
}

/** 昼の長さ：丸める前の長さを、分に丸めて書く（日の出と日の入りを別々に丸めて引かない）。 */
const hm = (min: number) => {
  const m = Math.round(min);
  return `${Math.floor(m / 60)}時間${m % 60}分`;
};
/** 平年値（0.1℃ を 1 とした整数）を、小数 1 桁の字に。 */
const deg1 = (t: number) => formatNumber(t / 10, 1).replace("-", "−");

export function warmSeries(town: (typeof RISSHUN_NORMALS)[number]) {
  const at = stationLatLon(town.blockNo)!;
  const list = days("2026-11-01", "2027-05-31").map((date, k) => {
    const { rise, set } = solarTimes(date, at.lat, at.lon);
    return { date, len: set - rise, t: town.t[k]! };
  });
  const idx = (d: string) => list.findIndex((x) => x.date === d);
  const ritto = idx(D.ritto);
  const risshun = idx(D.risshun);
  /** 立春のあと、立冬の日の平年値に届き、そのあと下回らない、最初の日（6 月から次の立冬までは RISSHUN_REST_MIN を試験で見る）。
   *  届いたあとでもう一度下回る町があっても、最後に下回った日の次の日を返す。 */
  const back = list.findLastIndex((x, k) => k > risshun && x.t < list[ritto]!.t) + 1;
  return { list, ritto, risshun, back };
}

export function WarmReturnFig() {
  const [town, setTown] = useState("高知");
  const s = useMemo(() => warmSeries(RISSHUN_NORMALS.find((x) => x.town === town)!), [town]);
  const [i, setI] = useState(s.risshun);
  const n = s.list.length;
  const X0 = 12, X1 = 308;
  const xOf = (k: number) => X0 + ((X1 - X0) * k) / (n - 1);
  const scale = (f: (x: (typeof s.list)[number]) => number, top: number, bottom: number) => {
    const v = s.list.map(f);
    const lo = Math.min(...v);
    const hi = Math.max(...v);
    return (k: number) => bottom - ((bottom - top) * (v[k]! - lo)) / (hi - lo);
  };
  const yL = scale((x) => x.len, 26, 84);
  const yT = scale((x) => x.t, 136, 194);
  const path = (y: (k: number) => number, to = n - 1) => Array.from({ length: to + 1 }, (_, k) => `${k ? "L" : "M"}${xOf(k).toFixed(1)} ${y(k).toFixed(1)}`).join("");
  const months = s.list.flatMap((x, k) => (x.date.endsWith("-01") ? [[k, `${Number(x.date.slice(5, 7))}月`] as const] : []));
  const d = s.list[i]!;
  const gap = d.t - s.list[s.ritto]!.t;
  const cells = [
    ["昼の長さ", hm(d.len)],
    ["平年の気温", `${deg1(d.t)}℃`],
    ["立冬とくらべた気温", gap === 0 ? "同じ" : `${deg1(Math.abs(gap))}℃${gap < 0 ? "低い" : "高い"}`],
  ] as const;
  const row = (y: (k: number) => number, end: number, word: string, label: string, top: number) => (
    <g>
      <line className="rd-dr-before" x1={xOf(s.ritto)} y1={y(s.ritto)} x2={X1} y2={y(s.ritto)} />
      <path className="rd-dr-base rd-rs-line" d={path(y)} />
      <path className="rd-dr-main" d={path(y, i)} />
      <circle className="rd-dr-ring rd-dr-ring-fill" cx={xOf(s.ritto)} cy={y(s.ritto)} r="3.5" />
      <circle className="rd-dr-ring rd-dr-ring-fill rd-dr-ring-key" cx={xOf(end)} cy={y(end)} r="3.5" />
      <T x={xOf(s.ritto) + 7} y={y(s.ritto) - 6} k="rd-dt-faint" a="start">
        立冬
      </T>
      <T x={xOf(end) - 6} y={y(end) - 7} k="rd-dt-key" a="end">
        {word}
      </T>
      <T x={X0} y={top} a="start">
        {label}
      </T>
    </g>
  );
  return (
    <div className="rd-play">
      <div className="rd-rs-towns" role="group" aria-label="町を選ぶ">
        {RISSHUN_NORMALS.map((x) => (
          <Chip key={x.town} on={x.town === town} onClick={() => setTown(x.town)}>
            {x.town}
          </Chip>
        ))}
      </div>
      <svg viewBox="0 0 320 222" role="img" aria-label={`${town}。昼の長さは立春に立冬と同じくらいまで戻る。平年の気温が立冬の値に戻るのは${md(s.list[s.back]!.date)}`}>
        {months.map(([k, m]) => (
          <g key={m}>
            <line className="rd-dr-base" x1={xOf(k)} y1="198" x2={xOf(k)} y2="203" />
            <T x={xOf(k) + 3} y={216} k="rd-dt-faint" a="start">
              {m}
            </T>
          </g>
        ))}
        {row(yL, s.risshun, "立春に戻る", "昼の長さ", 28)}
        {row(yT, s.back, `${md(s.list[s.back]!.date)}に戻る`, "平年の気温", 118)}
        <line className="rd-dr-now" x1={xOf(i)} y1="12" x2={xOf(i)} y2="202" />
        <circle className="rd-dr-sun" cx={xOf(i)} cy={yL(i)} r="4.5" />
        <circle className="rd-dr-sun" cx={xOf(i)} cy={yT(i)} r="4.5" />
      </svg>
      <Scrub count={n} value={i} set={setI} label={(k) => md(s.list[k]!.date)} ticks={[s.ritto, s.risshun, s.back]} name="昼と気温" />
      <Says date={md(d.date)} cells={cells} />
    </div>
  );
}
