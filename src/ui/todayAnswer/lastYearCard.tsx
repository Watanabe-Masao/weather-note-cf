// 去年のこの時期と比べる札（12/19 渡辺さん「この時期、今日の最高気温は去年のいちばん低い最高気温を下回った」、統合審査 R-01〜R-07）。
// 伝えたいこと：今日の最高気温は、去年のこの時期のどの日よりも低い（高い）。
// だから：見出し「最高気温」の下に数の無い一言（低い・高いだけ項目の色で太字）→ 去年の同じ日の前後 15 日の毎日の最高気温の細い線と、
// いちばん低い（高い）値の横の線、その日に輪、去年の同じ日の位置に今日の点、点と横の線の間を項目の色の棒で → 根拠の 1 行（期間と端の日）と ⓘ。
// 横の軸は去年の日付（R-05：左の端に「去年」と書き、年が違うことを見せる）。予報は白抜きの点線の点。
// 名前がぶつからないように（R-06）：今日の名前は、名前を付ける端の日と反対の横に書く。端の日が今日の近くなら、端の名前も今日と反対の横へ寄せる。
// 値・端の日・比べは主張（shared/claims/lastYearMax.ts）、一言と根拠の行は言葉の層（shared/words/lastYearMax.ts）から渡すだけ。
import { dayValueClaim } from "../../../shared/claims/day";
import { LAST_YEAR_HALF, lastYearDates, type LastYearMaxClaim, lastYearMaxClaimOf } from "../../../shared/claims/lastYearMax";
import { formatNumber } from "../../../shared/numbers";
import { LAST_YEAR_BY_ID, LAST_YEAR_MAIN, lastYearPick } from "../../../shared/words/lastYearMax";
import { sayOneOf, type WordResult } from "../../../shared/words/rule";
import { observedExtremes } from "../../data/observed";
import type { WeatherStore } from "../../data/store";
import { aggDayOf } from "../../bandRow";
import { FIGURE } from "../../design/figure";
import { DATA } from "../../design/tokens";
import { FactCard } from "../figures/FactCard";
import { Frame } from "../figures/figures";
import { linePath } from "../figures/scale";
import { InfoNote } from "../kit";

type Ok = Extract<LastYearMaxClaim, { kind: "ok" }>;
type Accepted = Extract<WordResult, { kind: "accepted" }>;
const S = FIGURE.lastYear;
const absOf = (x: number) => (x < 0 ? -x : x);
const c1 = (v: number) => formatNumber(v, 1) + "℃";
/** 一言の終わりの「よりも」と太字の語を 1 つにまとめて折り返す（1 字だけ次の行に落とさない）。 */
const KEEP = 3;
const md = (d: string) => `${+d.slice(5, 7)}/${+d.slice(8, 10)}`;

/** 札に要る日（去年の窓の 31 日）。今日の行は今日のページがもう読んでいる。 */
export const lastYearNeed = lastYearDates;

/** 札に出すか：今日の行（最高の札と同じ行の同じ主張）・ここまでの観測・去年の窓から、主張と言葉の層を通ったときだけ。 */
export function lastYearCardOf(store: WeatherStore, station: string, today: string) {
  const dates = lastYearDates(today);
  if (dates.some((d) => store.getDay(station, d).state === "empty")) return null; // 読み込み中は出さない
  const row = store.getDay(station, today).row ?? null;
  if (!row) return null;
  const soFar = observedExtremes(store.getHours(station, today).rows).max?.v ?? null;
  const days = dates.map((d) => aggDayOf(store, station, d, store.getDay(station, d).row ?? null));
  const c = lastYearMaxClaimOf({ today, target: dayValueClaim(row, station, "max"), place: station, days, soFar });
  if (c.kind !== "ok") return null;
  const result = sayOneOf(LAST_YEAR_MAIN, LAST_YEAR_BY_ID, c, { baseDate: today });
  return result.kind === "accepted" ? { c, result } : null;
}

export function LastYearCurve({ c, tone, label }: { c: Ok; tone: string; label: string }) {
  const pick = lastYearPick(c);
  const below = pick?.side === "below";
  const end = below ? c.low : c.high;
  // 今日の点：「すでに」はここまでの観測の値（予報の値ではない）。予報の文は白抜きの点線。
  const v = pick?.form === "soFar" && c.guarantee === "forecast" && c.soFar != null ? c.soFar : c.v;
  const fc = pick?.form === "forecast";
  let lo = v;
  let hi = v;
  for (const s of c.series) {
    if (s.v < lo) lo = s.v;
    if (s.v > hi) hi = s.v;
  }
  lo -= 1;
  hi += 1;
  const AX = S.height - S.axis;
  const n = c.series.length;
  return (
    <Frame size="l" label={label} kind="last-year" height={S.height}>
      {(g) => {
        const X = (i: number) => g.x0 + (i / (n - 1)) * (g.x1 - g.x0);
        const Y = (t: number) => S.top + (1 - (t - lo) / (hi - lo)) * (AX - S.top - 6);
        const x0 = X(LAST_YEAR_HALF);
        const yv = Y(v);
        const yr = Y(end.v);
        const hits = c.series.map((s, i) => ({ ...s, i })).filter((s) => s.v === end.v);
        const named = hits.find((s) => s.date === end.dates[0]) ?? hits[0]!;
        const xn = X(named.i);
        // 今日の名前は名前を付ける端の日と反対の横（R-06）。端の日が近いときは、端の名前も今日と反対の横へ。
        const todayRight = xn <= x0;
        const near = absOf(xn - x0) < S.near;
        const edge = (x: number) => (x < g.x0 + 24 ? "start" : x > g.x1 - 24 ? "end" : "middle");
        const endAnchor = near ? (todayRight ? "end" : "start") : edge(xn);
        const endX = near ? (todayRight ? xn - 8 : xn + 8) : xn;
        // 端の名前は横の線の、今日の点の側（線の外側には去年の日が無い）。
        const endY = below ? yr + 15 : yr - 8;
        return (
          <>
            <text x={g.x0} y={12} className="chart-tick">去年のこの時期の毎日の最高気温</text>
            <line x1={g.x0} x2={g.x1} y1={AX} y2={AX} stroke="var(--line-soft)" />
            <path data-mark="days" d={linePath(c.series.map((s, i) => ({ x: X(i), y: Y(s.v) })), false)} fill="none" stroke="var(--ink-secondary)" style={{ strokeWidth: "var(--stroke-hair)" }} />
            {c.series.map((s, i) => (
              <circle key={s.date} cx={X(i)} cy={Y(s.v)} r={S.dot} fill="var(--ink-tertiary)" />
            ))}
            <line data-mark="end" x1={g.x0} x2={g.x1} y1={yr} y2={yr} stroke="var(--ink-secondary)" strokeDasharray={FIGURE.dash.none} style={{ strokeWidth: "var(--stroke-hair)" }} />
            {hits.map((s) => (
              <circle key={s.date} data-mark="end-day" cx={X(s.i)} cy={yr} r={S.hit} fill="var(--surface-raised)" stroke="var(--ink-primary)" style={{ strokeWidth: "var(--stroke-select)" }} />
            ))}
            <text x={endX} y={endY} textAnchor={endAnchor} className="chart-tick ly-halo" style={{ fill: "var(--ink-primary)" }}>
              {[md(named.date), c1(end.v)].join(" ")}
            </text>
            <rect data-mark="gap" x={x0 - S.gap / 2} y={yv < yr ? yv : yr} width={S.gap} height={absOf(yv - yr)} rx={S.gap / 2} fill={tone} />
            <circle data-mark="today" cx={x0} cy={yv} r={S.now} fill={fc ? "var(--surface-raised)" : tone} stroke={tone} strokeDasharray={fc ? FIGURE.dash.pending : undefined} style={{ strokeWidth: "var(--stroke-select)" }} />
            <text x={todayRight ? x0 + 10 : x0 - 10} y={yv + 4} textAnchor={todayRight ? "start" : "end"} className="chart-tick ly-halo" fontWeight={700} style={{ fill: "var(--ink-primary)" }}>
              {["今日 ", c1(v)].join("")}
            </text>
            <text x={X(0)} y={AX + 14} className="chart-tick">{["去年 ", md(c.window.from)].join("")}</text>
            <text x={x0} y={AX + 14} textAnchor="middle" className="chart-tick" fontWeight={700} style={{ fill: "var(--ink-primary)" }}>
              {md(c.window.center)}
            </text>
            <text x={X(n - 1)} y={AX + 14} textAnchor="end" className="chart-tick">{md(c.window.to)}</text>
          </>
        );
      }}
    </Frame>
  );
}

/** ⓘ の中：窓と、上回る日の多さが去年の暖かさで変わること（R-07）。 */
const MORE =
  "去年の同じ日の前後 15 日（31 日）の毎日の最高気温（確定した観測）と比べています。31 日のうち 1 日でも記録が欠けていれば出しません。同じ値は「よりも」に入れません。上回る日・下回る日の多さは、去年のこの時期が暖かかったか寒かったかで変わります。";

export function LastYearTile({ c, result }: { c: Ok; result: Accepted }) {
  const b = result.bindings;
  const below = b.side === "below";
  const tone = below ? DATA.cold : DATA.hot;
  return (
    <div className="nw-tile" data-key="lastYear">
      <FactCard
        wide
        tone={tone}
        label="最高気温"
        tag={<span className="nw-src">{lastYearPick(c)?.form === "forecast" ? "予報" : "観測"}</span>}
        answer={
          <span className="st-lead" data-side={below ? "cold" : "warm"}>
            <span className="sr-only">{result.text}</span>
            <span aria-hidden="true">
              {String(b.head).slice(0, -KEEP)}
              <span className="ly-keep">
                {String(b.head).slice(-KEEP)}
                <b>{String(b.word)}</b>
              </span>
              {String(b.tail)}
            </span>
          </span>
        }
        figure={<LastYearCurve c={c} tone={tone} label={[String(b.scope), "。去年の日ごとの最高気温の線と、今日の点"].join("")} />}
        basis={<InfoNote className="nw-lines" more={MORE}>{String(b.scope)}</InfoNote>}
      />
    </div>
  );
}
