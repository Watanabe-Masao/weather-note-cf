// 立夏の読みもの：触って動かす 2 つの図と、補足の表。どれも同じ計算（ninetySums・lightYear・heatYear）の結果を受け取り、図や表の中で数え直さない。
//   1 九十日の窓：一年の昼の長さの山の上を、幅 90 日の窓が動く。いちばん長い九十日を、自分で探す。
//   2 光の九十日、暑さの九十日：同じ日付の上下に、昼の長さと平年の気温。それぞれのいちばん大きい 90 日に帯を引く。
import { useMemo, useState, type ReactNode } from "react";
import { solarAltitude, solarNoon, solarTimes, stationLatLon } from "../../shared/sunTimes";
import { Chip } from "../ui/kit";
import { dayLength, deg1, gapWords } from "./figWords";
import { addDays, md, Says, Scrub, T } from "./playFigs";
import { RIKKA_DAYS as D } from "./rikka";
import { YEAR_NORMALS } from "./yearNormals";

/** 一年（くらべる年は平年）の日数と、窓の幅。 */
export const YEAR_DAYS = 365;
export const SPAN = 90;
const NEW_YEAR = `${D.rikka.slice(0, 4)}-01-01`;
const dateOf = (i: number) => addDays(NEW_YEAR, i);
const idx = (d: string) => Math.round((Date.parse(d) - Date.parse(NEW_YEAR)) / 86_400_000);
export const AT = { rikka: idx(D.rikka), geshi: idx(D.geshi), risshu: idx(D.risshu) } as const;
const TERMS = [["立夏", AT.rikka], ["夏至", AT.geshi], ["立秋", AT.risshu]] as const;

/** ひと続きの 90 日の合計を、一年のすべての始まり（年をまたぐ物も）で数える。best は合計がいちばん大きい始まりの全部（早い順）。アプリの「今日の問い」（koyomiAsk の立夏）と同じ数え方。 */
export function ninetySums(at: (i: number) => number) {
  const sums: number[] = [];
  for (let i = 0; i < YEAR_DAYS; i++) {
    let sum = 0;
    for (let k = 0; k < SPAN; k++) sum += at(i + k);
    sums.push(sum);
  }
  const top = Math.max(...sums);
  return { sums, best: sums.flatMap((x, i) => (x === top ? [i] : [])) };
}

/** 昼の長さ（分、丸めない）の一年と、九十日。年をまたぐ窓のために、次の年の 89 日先まで持つ。 */
export function lightYear(at: { lat: number; lon: number }) {
  const len = Array.from({ length: YEAR_DAYS + SPAN - 1 }, (_, i) => {
    const { rise, set } = solarTimes(dateOf(i), at.lat, at.lon);
    return set - rise;
  });
  return { len, ...ninetySums((i) => len[i]!) };
}
/** 平年値（0.1℃ を 1 とした整数）の一年と、九十日。back は、立秋のあと初めて立夏の値以下になる日。 */
export function heatYear(t: readonly number[]) {
  return { t, ...ninetySums((i) => t[i % YEAR_DAYS]!), back: t.findIndex((x, i) => i > AT.risshu && x <= t[AT.rikka]!) };
}
/** 真昼の太陽の高さ（度、太陽のまん中、空気のぶんは入れない）。 */
export const noonHeight = (date: string, at: { lat: number; lon: number }) => solarAltitude(date, solarNoon(date, at.lon), at.lat, at.lon);

const X0 = 12, X1 = 308;
const xOf = (i: number) => X0 + ((X1 - X0) * i) / (YEAR_DAYS - 1);
const MONTHS = Array.from({ length: 12 }, (_, m) => ({ m: m + 1, at: idx(`${D.rikka.slice(0, 4)}-${String(m + 1).padStart(2, "0")}-01`) }));
const slash = (i: number) => dateOf(i).slice(5).split("-").map(Number).join("/");
const spanWords = (i: number) => `${slash(i)}〜${slash(i + SPAN - 1)}`;

/** 一年の線。値の範囲いっぱいを top〜bottom に置く。 */
function curve(v: readonly number[], top: number, bottom: number) {
  const year = v.slice(0, YEAR_DAYS);
  const lo = Math.min(...year);
  const hi = Math.max(...year);
  const y = (i: number) => bottom - ((bottom - top) * (v[i]! - lo)) / (hi - lo);
  return { y, d: year.map((_, i) => `${i ? "L" : "M"}${xOf(i).toFixed(1)} ${y(i).toFixed(1)}`).join("") };
}
const Window = ({ from, top, bottom }: { from: number; top: number; bottom: number }) => <rect className="rd-door-glow rd-rk-band" x={xOf(from)} y={top} width={xOf(from + SPAN - 1) - xOf(from)} height={bottom - top} />;
const Axis = ({ y }: { y: number }) => (
  <>
    <line className="rd-dr-base" x1={X0} y1={y} x2={X1} y2={y} />
    {MONTHS.map(({ m, at }) => (
      <g key={m}>
        <line className="rd-dr-base" x1={xOf(at)} y1={y} x2={xOf(at)} y2={y + 5} />
        {m % 2 === 1 && (
          <T x={xOf(at) + 3} y={y + 17} k="rd-dt-faint" a="start">
            {`${m}月`}
          </T>
        )}
      </g>
    ))}
  </>
);
const TermLines = ({ top, bottom, names }: { top: number; bottom: number; names?: boolean }) => (
  <>
    {TERMS.map(([name, i]) => (
      <g key={name}>
        <line className="rd-dr-before" x1={xOf(i)} y1={top} x2={xOf(i)} y2={bottom} />
        {names && (
          <T x={xOf(i)} y={top - 5}>
            {name}
          </T>
        )}
      </g>
    ))}
  </>
);

/** 窓の始まりを動かせるのは、窓が一年の中に収まる所（1 月 1 日〜10 月 3 日）。数えるのは一年のすべての始まり。 */
export const WINDOW_COUNT = YEAR_DAYS - SPAN + 1;
/** 答えの近く（前後 10 日）は、昼の平均が分に丸めると同じ字になるので、九十日の合計の差を出す。 */
const NEAR = 10;
export function windowWords(s: ReturnType<typeof lightYear>, i: number): string {
  const best = s.best[0]!;
  if (i === best) return "ここが、いちばん長い九十日";
  return Math.abs(i - best) <= NEAR ? `いちばん長い所より、合計で${gapWords(s.sums[best]! - s.sums[i]!).slice(1)}短い` : "";
}

export function NinetyWindowFig() {
  const s = useMemo(() => lightYear(stationLatLon("47893")!), []);
  const [i, setI] = useState(idx(`${D.rikka.slice(0, 4)}-02-15`)); // 答えから離れた所から始める
  const TOP = 48, BASE = 158;
  const c = curve(s.len, TOP + 6, BASE - 6);
  const words = windowWords(s, i);
  return (
    <div className="rd-play rd-rk">
      <svg viewBox="0 0 320 182" role="img" aria-label="高知、2027 年の計算。一年の昼の長さの山の上を、幅 90 日の窓が動く。山のいちばん高い所が夏至で、その前に立夏、あとに立秋がある">
        <T x={160} y={16} k="rd-dt-key">
          {words}
        </T>
        <Window from={i} top={TOP} bottom={BASE} />
        <TermLines top={TOP} bottom={BASE} names />
        <T x={X0} y={TOP + 16} a="start">
          昼の長さ
        </T>
        <path className="rd-dr-main" d={c.d} />
        <Axis y={BASE} />
      </svg>
      <Scrub count={WINDOW_COUNT} value={i} set={setI} label={(k) => md(dateOf(k))} ticks={[AT.rikka]} name="九十日の窓" unit="始まりの日" per={2} />
      <Says
        date={`九十日の窓${words && `、${words}`}`}
        cells={[
          ["窓の始まり", md(dateOf(i))],
          ["窓の終わり", md(dateOf(i + SPAN - 1))],
          ["昼の長さの平均", dayLength(s.sums[i]! / SPAN - 720)],
        ]}
      />
    </div>
  );
}

const Table = ({ head, rows, children }: { head: readonly string[]; rows: readonly (readonly string[])[]; children?: ReactNode }) => (
  <>
    <table className="rd-rk-table">
      <thead>
        <tr>
          {head.map((h, k) => (
            <th key={k} scope="col">
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map(([name, ...cells]) => (
          <tr key={name}>
            <th scope="row">{name}</th>
            {cells.map((x, k) => (
              <td key={k}>{x}</td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
    {children}
  </>
);

/** 立夏と立秋の比べ。差は丸める前どうしを引いてから丸める。 */
export function compareWords(len: readonly number[], t: readonly number[]) {
  const light = len[AT.rikka]! - len[AT.risshu]!;
  const row = (name: string, i: number) => [`${name}（${slash(i)}）`, dayLength(len[i]! - 720), `${deg1(t[i]!)}℃`];
  return [row("立夏", AT.rikka), row("立秋", AT.risshu), ["ちがい", `立${light > 0 ? "夏" : "秋"}が${gapWords(Math.abs(light)).slice(1)}長い`, `立秋が${deg1(t[AT.risshu]! - t[AT.rikka]!)}℃高い`]];
}

/** その日が、昼の長い九十日・暑い九十日のどちらの中か。 */
export function insideWords(i: number, light: number, hot: number): string {
  const has = (from: number) => i >= from && i < from + SPAN;
  return [has(light) && "昼", has(hot) && "暑さ"].filter(Boolean).join("と") || "なし";
}

export function TwoNinetiesFig() {
  const [town, setTown] = useState("高知");
  const s = useMemo(() => {
    const n = YEAR_NORMALS.find((x) => x.town === town)!;
    return { light: lightYear(stationLatLon(n.blockNo)!), heat: heatYear(n.t) };
  }, [town]);
  const [i, setI] = useState<number>(AT.rikka);
  const A = { top: 24, base: 92 }, B = { top: 126, base: 194 };
  const a = curve(s.light.len, A.top + 6, A.base - 5);
  const b = curve(s.heat.t, B.top + 6, B.base - 5);
  const [light, hot] = [s.light.best[0]!, s.heat.best[0]!];
  const mid = (from: number) => (xOf(from) + xOf(from + SPAN - 1)) / 2;
  return (
    <div className="rd-play rd-rk">
      <div className="rd-rk-picks" role="group" aria-label="町を選ぶ">
        {YEAR_NORMALS.map((x) => (
          <Chip key={x.town} on={x.town === town} onClick={() => setTown(x.town)}>
            {x.town}
          </Chip>
        ))}
      </div>
      <svg viewBox="0 0 320 232" role="img" aria-label={`${town}。昼のいちばん長い 90 日は${spanWords(light)}、平年の気温がいちばん高い 90 日は${spanWords(hot)}。昼の長さは立夏と立秋で同じくらいで、平年の気温は立秋のほうが高い`}>
        <Window from={light} top={A.top} bottom={A.base} />
        <Window from={hot} top={B.top} bottom={B.base} />
        <TermLines top={A.top} bottom={A.base} names />
        <TermLines top={B.top} bottom={B.base} />
        <T x={X0} y={A.top + 12} a="start">
          昼の長さ
        </T>
        <T x={X0} y={B.top + 12} a="start">
          平年の気温
        </T>
        <path className="rd-dr-main" d={a.d} />
        <path className="rd-dr-main" d={b.d} />
        <line className="rd-dr-base" x1={X0} y1={A.base} x2={X1} y2={A.base} />
        <Axis y={B.base} />
        <T x={mid(light)} y={A.base + 16} k="rd-dt-key">
          {`昼の長い90日 ${spanWords(light)}`}
        </T>
        <T x={mid(hot)} y={B.base + 34} k="rd-dt-key">
          {`暑い90日 ${spanWords(hot)}`}
        </T>
        {[AT.rikka, AT.risshu].map((k) => (
          <g key={k}>
            <circle className="rd-dr-ring rd-dr-ring-fill" cx={xOf(k)} cy={a.y(k)} r="3.5" />
            <circle className="rd-dr-ring rd-dr-ring-fill" cx={xOf(k)} cy={b.y(k)} r="3.5" />
          </g>
        ))}
        <line className="rd-dr-now" x1={xOf(i)} y1={A.top} x2={xOf(i)} y2={A.base} />
        <line className="rd-dr-now" x1={xOf(i)} y1={B.top} x2={xOf(i)} y2={B.base} />
        <circle className="rd-dr-sun" cx={xOf(i)} cy={a.y(i)} r="4.5" />
        <circle className="rd-dr-sun" cx={xOf(i)} cy={b.y(i)} r="4.5" />
      </svg>
      <Scrub count={YEAR_DAYS} value={i} set={setI} label={(k) => md(dateOf(k))} ticks={TERMS.map(([, k]) => k)} name="昼と気温" per={2} />
      <Says
        date={`${town}、${md(dateOf(i))}`}
        cells={[
          ["昼の長さ", dayLength(s.light.len[i]! - 720)],
          ["平年の気温", `${deg1(s.heat.t[i]!)}℃`],
          ["入っている九十日", insideWords(i, light, hot)],
        ]}
      />
      <Table head={["", "昼の長さ", "平年の気温"]} rows={compareWords(s.light.len, s.heat.t)}>
        {s.heat.best.length > 1 && <p className="rd-rk-tie">{`暑い90日は、同じ合計になる期間が ${s.heat.best.length} つあるため、始まりが早いほうを表示しています。`}</p>}
      </Table>
    </div>
  );
}

/** 補足の表：町ごとの平年の気温と、真昼の太陽の高さ。 */
export function rikkaTables() {
  const towns = YEAR_NORMALS.map(({ town, blockNo, t }) => ({ town, t, at: stationLatLon(blockNo)!, heat: heatYear(t) }));
  return {
    heat: towns.map(({ town, t, heat }) => [town, `${deg1(t[AT.rikka]!)}℃`, `${deg1(t[AT.risshu]!)}℃`, spanWords(heat.best[0]!), slash(heat.back)]),
    /** 同じ合計の、もう 1 つの期間がある町。 */
    ties: towns.filter((x) => x.heat.best.length > 1).map((x) => `${x.town}は ${x.heat.best.slice(1).map(spanWords).join("、")}`),
    noon: towns.map(({ town, at }) => [town, ...[D.rikka, D.geshi, D.risshu].map((d) => `${noonHeight(d, at).toFixed(1)}度`)]),
  };
}
export function RikkaTables() {
  const s = useMemo(rikkaTables, []);
  return (
    <div className="rd-rk-tables">
      <Table head={["町", "立夏", "立秋", "暑い90日", "戻る日"]} rows={s.heat}>
        <p>{`気象庁、日平均気温の日ごとの平年値。立夏（${slash(AT.rikka)}）と立秋（${slash(AT.risshu)}）は 2027 年の日付。暑い 90 日の同じ合計のもう一つは、${s.ties.join("、")}。「戻る日」は、立秋のあと初めて 5 月 6 日の値以下になり、そのあと、次の年の 5 月 6 日まで上回らない日。昼のいちばん長い 90 日は、2027 年はどの町も 5/8〜8/5。`}</p>
      </Table>
      <Table head={["町", "立夏", "夏至", "立秋"]} rows={s.noon}>
        <p>真昼の太陽の高さ。2027 年のアプリの計算値で、太陽のまん中の高さ。空気で浮き上がって見えるぶんは入れていません。</p>
      </Table>
    </div>
  );
}
