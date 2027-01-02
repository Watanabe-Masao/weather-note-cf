// 立冬の読みもの：日付で動かす図と、止まった図。
//   1 朝の端、夕方の端：縦が日付（秋分から春分）、横が時計。左に朝、右に夕方を、1 分の幅をそろえて置く（あいだは省く）。
//     立冬の時刻に点線。夕方の端は先に折り返して先に戻り、朝の端はあとから戻る。
//   2 戻ってくる順番：夕方・昼の長さ・朝・暖かさが、立冬のころと同じ所へ戻る時期の幅。全地点と 7 つの町をまとめた物で、一つの冬の記録ではない。
import { useMemo, useState } from "react";
import { solarTimes, stationLatLon } from "../../shared/sunTimes";
import { RADIUS } from "../design/tokens";
import { Chip } from "../ui/kit";
import { clockWords, dayLength, degWords, shiftWords } from "./figWords";
import { addDays, md, Says, Scrub, Table, T } from "./playFigs";
import { RITTOU_DAYS as D } from "./rittou";
import { YEAR_NORMALS } from "./yearNormals";

const span = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000);
/** 図に印を置く節気（日の番号は秋分から）。 */
export const TERM_MARKS = ([["秋分", D.shubun], ["立冬", D.rittou], ["冬至", D.toji], ["立春", D.risshun], ["春分", D.shunbun]] as const).map(([w, d]) => [w, span(D.shubun, d)] as const);
const START = TERM_MARKS[1]![1];

/**
 * 秋分から春分までの毎日の、日の出・日の入り（0 時からの分、丸めない）と、折り返しの日・戻るころの日の番号。
 * 戻るころ＝折り返しのあと、立冬の日の時刻に初めて届いた日。どの日も、丸める前の値で決める。
 */
export function edgeSeries(at: { lat: number; lon: number }) {
  const days = Array.from({ length: span(D.shubun, D.shunbun) + 1 }, (_, k) => {
    const date = addDays(D.shubun, k);
    return { date, ...solarTimes(date, at.lat, at.lon) };
  });
  const base = days[START]!;
  const setTurn = days.reduce((b, d, k) => (d.set < days[b]!.set ? k : b), 0);
  const riseTurn = days.reduce((b, d, k) => (d.rise > days[b]!.rise ? k : b), 0);
  return {
    days,
    setTurn,
    riseTurn,
    setBack: days.findIndex((d, k) => k > setTurn && d.set >= base.set),
    riseBack: days.findIndex((d, k) => k > riseTurn && d.rise <= base.rise),
  };
}
const placeOf = (town: string) => stationLatLon(YEAR_NORMALS.find((x) => x.town === town)!.blockNo)!;
const slash = (date: string) => `${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))}`;
const mid = (d: { rise: number; set: number }) => (d.rise + d.set) / 2;

export function TwoEndsFig() {
  const [town, setTown] = useState("高知");
  const s = useMemo(() => edgeSeries(placeOf(town)), [town]);
  const [i, setI] = useState<number>(START);
  const n = s.days.length, c = s.days[i]!, base = s.days[START]!;
  const TOP = 24, BOTTOM = 272, LEFT = 32, RIGHT = 316, GAP = 24, PAD = 6;
  const yOf = (k: number) => TOP + ((BOTTOM - TOP) * k) / (n - 1);
  // 左右の窓：その町の秋分から春分までが全部入る幅。1 分の幅は左右で同じ
  const range = (key: "rise" | "set") => { const v = s.days.map((d) => d[key]); return [Math.min(...v) - PAD, Math.max(...v) + PAD] as const; };
  const am = range("rise"), pm = range("set");
  const K = (RIGHT - LEFT - GAP) / (am[1] - am[0] + pm[1] - pm[0]);
  const amEnd = LEFT + K * (am[1] - am[0]), pmStart = amEnd + GAP;
  const xA = (m: number) => LEFT + K * (m - am[0]), xP = (m: number) => pmStart + K * (m - pm[0]);
  const edge = (f: (k: number) => number, to = n - 1, from = 0) => Array.from({ length: to - from + 1 }, (_, k) => `${k ? "L" : "M"}${f(from + k).toFixed(1)} ${yOf(from + k).toFixed(1)}`).join("");
  const fa = (k: number) => xA(s.days[k]!.rise), fp = (k: number) => xP(s.days[k]!.set);
  const wave = (x: number) => `M${x} ${TOP}` + `q3 2 0 4q-3 2 0 4`.repeat((BOTTOM - TOP) / 8);
  const ticks = ([[am, xA, LEFT - 14, amEnd], [pm, xP, pmStart, RIGHT]] as const).flatMap(([r, x, a, b]) =>
    Array.from({ length: 6 }, (_, k) => (Math.ceil(r[0] / 30) + k) * 30).filter((m) => x(m) > a + 14 && x(m) < b - 12).map((m) => [x(m), clockWords(m)] as const),
  );
  const name = TERM_MARKS.find(([, k]) => k === i)?.[0];
  const off = i - START;
  const since = off ? `立冬の${Math.abs(off)}日${off > 0 ? "あと" : "前"}` : "立冬の日";
  const against = (gap: number) => (off ? shiftWords(gap) : "立冬の日");
  const back = i === s.setBack ? "夕方が、立冬の日の時刻へ戻るころ。" : i === s.riseBack ? "朝が、立冬の日の時刻へ戻るころ。" : "";
  return (
    <div className="rd-play rd-rt">
      <div className="rd-picks" role="group" aria-label="町を選ぶ">
        {YEAR_NORMALS.map((x) => (
          <Chip key={x.town} size="sm" on={x.town === town} onClick={() => setTown(x.town)}>
            {x.town}
          </Chip>
        ))}
      </div>
      <svg viewBox="0 0 320 316" role="img" aria-label={`${town}。秋分から春分までの、日の出と日の入りの時刻。点線は立冬の日の時刻。日の入りがいちばん早いのは${md(s.days[s.setTurn]!.date)}、日の出がいちばん遅いのは${md(s.days[s.riseTurn]!.date)}。夕方がその時刻へ戻るころは${md(s.days[s.setBack]!.date)}、朝は${md(s.days[s.riseBack]!.date)}。いまは${md(c.date)}、日の出${clockWords(c.rise)}、日の入り${clockWords(c.set)}`}>
        <path className="rd-dr-wash" d={`${edge(fa)}L${amEnd} ${BOTTOM}L${amEnd} ${TOP}Z`} />
        <path className="rd-dr-wash" d={`${edge(fp)}L${pmStart} ${BOTTOM}L${pmStart} ${TOP}Z`} />
        <path className="rd-dr-base" d={wave(amEnd + 3)} />
        <path className="rd-dr-base" d={wave(pmStart - 3)} />
        <T x={(LEFT + amEnd) / 2} y={14} k="rd-dt-strong">
          朝（日の出）
        </T>
        <T x={(pmStart + RIGHT) / 2} y={14} k="rd-dt-strong">
          夕方（日の入り）
        </T>
        {[amEnd - 9, pmStart + 9].map((x) => (
          <T key={x} x={x} y={yOf(START / 2) + 4}>
            昼
          </T>
        ))}
        {TERM_MARKS.map(([w, k]) => (
          <g key={w}>
            <line className="rd-dr-base" x1={LEFT - 4} y1={yOf(k)} x2={RIGHT} y2={yOf(k)} />
            <T x={2} y={yOf(k) + 4} k={k === START ? "rd-dt-key" : "rd-dt-faint"} a="start">
              {w}
            </T>
          </g>
        ))}
        <line className="rd-dr-before rd-rt-base" x1={xA(base.rise)} y1={TOP} x2={xA(base.rise)} y2={BOTTOM} />
        <line className="rd-dr-before rd-rt-base" x1={xP(base.set)} y1={TOP} x2={xP(base.set)} y2={BOTTOM} />
        <path className="rd-dr-tick" d={edge(fa)} />
        <path className="rd-dr-tick" d={edge(fp)} />
        {off !== 0 && <path className="rd-dr-main" d={edge(fa, Math.max(i, START), Math.min(i, START))} />}
        {off !== 0 && <path className="rd-dr-main" d={edge(fp, Math.max(i, START), Math.min(i, START))} />}
        <circle className="rd-dr-ring rd-dr-ring-fill" cx={fa(s.riseTurn)} cy={yOf(s.riseTurn)} r="3" />
        <circle className="rd-dr-ring rd-dr-ring-fill" cx={fp(s.setTurn)} cy={yOf(s.setTurn)} r="3" />
        <T x={fa(s.riseTurn) - 7} y={yOf(s.riseTurn) - 3} a="end">
          いちばん
        </T>
        <T x={fa(s.riseTurn) - 7} y={yOf(s.riseTurn) + 11} a="end">
          遅い
        </T>
        <T x={xP(base.set) + 6} y={yOf(s.setTurn) + 2} a="start">
          いちばん早い
        </T>
        <circle className="rd-dr-ring rd-dr-ring-key rd-dr-ring-fill" cx={fa(s.riseBack)} cy={yOf(s.riseBack)} r="4" />
        <circle className="rd-dr-ring rd-dr-ring-key rd-dr-ring-fill" cx={fp(s.setBack)} cy={yOf(s.setBack)} r="4" />
        <T x={xA(base.rise) - 7} y={yOf(s.riseBack) - 18} k="rd-dt-key" a="end">
          戻るころ
        </T>
        <T x={xA(base.rise) - 7} y={yOf(s.riseBack) - 4} k="rd-dt-key" a="end">
          {slash(s.days[s.riseBack]!.date)}
        </T>
        <T x={xP(base.set) + 7} y={yOf(s.setBack) - 3} k="rd-dt-key" a="start">
          {`戻るころ ${slash(s.days[s.setBack]!.date)}`}
        </T>
        <line className="rd-dr-now" x1={fa(i)} y1={yOf(i)} x2={fp(i)} y2={yOf(i)} />
        <circle className="rd-dr-sun" cx={fa(i)} cy={yOf(i)} r="4.5" />
        <circle className="rd-dr-sun" cx={fp(i)} cy={yOf(i)} r="4.5" />
        {ticks.map(([x, w]) => (
          <g key={w}>
            <line className="rd-dr-base" x1={x} y1={BOTTOM} x2={x} y2={BOTTOM + 5} />
            <T x={x} y={BOTTOM + 18} k="rd-dt-faint">
              {w}
            </T>
          </g>
        ))}
        <T x={(amEnd + pmStart) / 2} y={BOTTOM + 18} k="rd-dt-faint">
          省略
        </T>
        <T x={160} y={BOTTOM + 38} k="rd-dt-strong">
          {`${since}　昼の長さ ${dayLength(c.set - c.rise - 720)}`}
        </T>
      </svg>
      <Scrub count={n} value={i} set={setI} label={(k) => md(s.days[k]!.date)} ticks={TERM_MARKS.slice(1, 4).map(([, k]) => k)} name="秋分から春分まで" />
      <Says
        date={`${town}、${md(c.date)}、${name && off ? `${name}、` : ""}${since}`}
        cells={[
          ["日の出", `${clockWords(c.rise)}\n${against(c.rise - base.rise)}`],
          ["昼のまん中", `${clockWords(mid(c))}\n${against(mid(c) - mid(base))}`],
          ["日の入り", `${clockWords(c.set)}\n${against(c.set - base.set)}`],
        ]}
        more={`昼の長さは${dayLength(c.set - c.rise - 720)}。${back}`}
      />
    </div>
  );
}

// ---- 図 2 ----

/**
 * 戻る時期の幅（月日）。夕方・朝は全 113 地点 × 2025〜2027 年、暖かさは 7 つの町の平年値を、立冬が 11 月 7 日の年と 8 日の年の両方で数えた物。
 * 幅の両端が計算と同じことは、test/data/rittou-facts.test.ts が見る。
 */
export const RETURNS = [
  { name: "夕方", from: "12-21", to: "01-13", words: "冬至のころ〜1月半ば" },
  { name: "昼の長さ", from: "02-04", to: "02-04", words: "立春のころ" },
  { name: "朝", from: "02-25", to: "03-15", words: "2月の終わり〜3月半ば" },
  { name: "暖かさ", from: "04-13", to: "05-06", words: "4月半ば〜5月初め（7つの町）" },
] as const;

export function ReturnOrderFig() {
  const X0 = 12, X1 = 308, TOP = 24, BOTTOM = 212;
  /** 月日を横の位置に（11 月 1 日から 5 月 15 日まで。2 月は 28 日として置く）。 */
  const day = (date: string) => span("2026-11-01", `${Number(date.slice(0, 2)) > 6 ? 2026 : 2027}-${date}`);
  const xOf = (date: string) => X0 + ((X1 - X0) * day(date)) / day("05-15");
  const from = xOf("11-08");
  return (
    <div className="rd-play">
      <svg viewBox="0 0 320 236" role="img" aria-label={`立冬のころと同じ所へ戻ってくる時期。${RETURNS.map((r) => `${r.name}は${r.words}`).join("、")}`}>
        <line className="rd-dr-base" x1={X0} y1={BOTTOM} x2={X1} y2={BOTTOM} />
        {["11", "12", "01", "02", "03", "04", "05"].map((m, k, all) => (
          <g key={m}>
            {k % 2 === 1 && <rect className="rd-dr-shade" x={xOf(`${m}-01`)} y={TOP} width={xOf(`${all[k + 1]}-01`) - xOf(`${m}-01`)} height={BOTTOM - TOP} />}
            <line className="rd-dr-base" x1={xOf(`${m}-01`)} y1={BOTTOM} x2={xOf(`${m}-01`)} y2={BOTTOM + 5} />
            <T x={xOf(`${m}-01`) + (m === "05" ? 0 : 3)} y={BOTTOM + 16} k="rd-dt-faint" a="start">
              {`${Number(m)}月`}
            </T>
          </g>
        ))}
        <line className="rd-dr-tick" x1={from} y1={TOP - 6} x2={from} y2={BOTTOM} />
        <T x={from + 5} y={14} k="rd-dt-strong" a="start">
          立冬のころ
        </T>
        {RETURNS.map((r, k) => {
          const y = 62 + k * 44, a = xOf(r.from), b = xOf(r.to), late = a > 160;
          return (
            <g key={r.name}>
              <line className="rd-dr-before" x1={from} y1={y} x2={a} y2={y} />
              <rect className="rd-dr-pill-key" x={a - 2} y={y - 5} width={b - a + 4} height="10" rx={RADIUS.xs} />
              <text className="rd-dt" x={late ? b + 2 : a - 2} y={y - 12} textAnchor={late ? "end" : "start"}>
                <tspan className="rd-dt-strong">{r.name}</tspan>
                {`　${r.words}`}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

// ---- 補足の表 ----

/** 平年の気温が、立冬の日の値へ戻るころ：寒さの底のあと、その値に初めて届いた日（一年の何番めの日か）。 */
export function warmBack(t: readonly number[], from: number): number {
  const low = t.lastIndexOf(Math.min(...t));
  return t.findIndex((v, k) => k > low && v >= t[from]!);
}
export function rittouTables() {
  const at = span("2027-01-01", D.rittou);
  return {
    sun: YEAR_NORMALS.map(({ town }) => { const s = edgeSeries(placeOf(town)); return [town, slash(s.days[s.setBack]!.date), slash(s.days[s.riseBack]!.date)]; }),
    warm: YEAR_NORMALS.map(({ town, t }) => [town, degWords(t[at]!), slash(addDays("2027-01-01", warmBack(t, at)))]),
  };
}
export function RittouTables() {
  const s = useMemo(rittouTables, []);
  return (
    <div className="rd-tables">
      <Table head={["町", "日の入りが\n戻るころ", "日の出が\n戻るころ"]} rows={s.sun}>
        <p>2027 年の立冬から先の計算で、月日は 2027 年 12 月〜2028 年 3 月。年やほかの計算では、1 日動くことがあります</p>
      </Table>
      <Table head={["町", "立冬のころ（11/8）の\n平年の気温", "その気温へ\n戻るころ"]} rows={s.warm}>
        <p>気象庁、日平均気温の日ごとの平年値で、年によらず 11 月 8 日の値（立冬の日は、年によって 11 月 7 日か 8 日）。戻るころは、その値に初めて届き、そのあと次の立冬のころまで下回らない日。立春の読みものの表は、くらべる年の立冬の日の値です。その日が 11 月 7 日の年は、この表より気温が 0.1〜0.3℃ 高く、戻るころが 1〜2 日あとになります</p>
      </Table>
    </div>
  );
}
