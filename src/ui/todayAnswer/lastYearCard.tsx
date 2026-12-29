// 去年のこの時期と比べる札（12/19 渡辺さん「この時期、今日の最高気温は去年のいちばん低い最高気温を下回った」、統合審査 R-01〜R-07）。
// 伝えたいこと：今日の最高気温は、去年のこの時期のどの日よりも低い（高い）。
// だから（UI デザインの作業の直し 12/19）：見出し「最高気温　去年のこの時期と」の下に数の無い一言（低い・高いだけ項目の色で太字）→
// 図の主役は「去年の 31 日が占めた幅」（いちばん低い値〜高い値の薄い面と、その中の hair の線）と「その外にある今日」。
// 今日の点は去年の時間の軸に置かず（置くと去年の同じ日の値に読める）、右の「今日」の列に。端の値の点線を今日の列まで伸ばし、
// 点と線の間に小さな括弧と「0.6℃ 低い」（数は項目の色の太字。気温は棒にしない）。目盛りはゆがめず、今日の点の外側に字 1 行の余白。
// 輪は名前を付ける端の日だけ。横の軸は去年の日付（R-05：左の端に「去年」）。予報は白抜きの点線の点 → 根拠の 1 行（期間と端の日）と ⓘ。
// 名前は線に重ねない（R-06）：端の名前は線の今日の側、今日の数は点の右、差の字は点の外側。
// 値・端の日・比べは主張（shared/claims/lastYearMax.ts）、一言と根拠の行は言葉の層（shared/words/lastYearMax.ts）から渡すだけ。
import { dayValueClaim } from "../../../shared/claims/day";
import { LAST_YEAR_HALF, lastYearDates, type LastYearMaxClaim, lastYearMaxClaimOf } from "../../../shared/claims/lastYearMax";
import { formatNumber } from "../../../shared/numbers";
import { LAST_YEAR_BY_ID, LAST_YEAR_MAIN, LAST_YEAR_NOTE, lastYearGapSaid } from "../../../shared/words/lastYearMax";
import { sayOneOf, type WordResult } from "../../../shared/words/rule";
import { observedExtremes } from "../../../shared/claims/observedSoFar";
import type { WeatherStore } from "../../data/store";
import { aggDayOf } from "../../bandRow";
import { FIGURE } from "../../design/figure";
import { DATA } from "../../design/tokens";
import { FactCard } from "../figures/FactCard";
import { Frame, share } from "../figures/figures";
import { linePath } from "../figures/scale";
import { InfoNote } from "../kit";
import { SaidText } from "../SaidText";

type Ok = Extract<LastYearMaxClaim, { kind: "ok" }>;
type Accepted = Extract<WordResult, { kind: "accepted" }>;
const S = FIGURE.lastYear;
const mix = (color: string, pct: number) => `color-mix(in srgb, ${color} ${pct}%, transparent)`;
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
  const soFar = observedExtremes(store.getHours(station, today).rows, store.getLatest(station)).max?.v ?? null;
  const days = dates.map((d) => aggDayOf(store, station, d, store.getDay(station, d).row ?? null));
  const c = lastYearMaxClaimOf({ today, target: dayValueClaim(row, station, "max"), place: station, days, soFar });
  if (c.kind !== "ok") return null;
  const result = sayOneOf(LAST_YEAR_MAIN, LAST_YEAR_BY_ID, c, { baseDate: today });
  return result.kind === "accepted" ? { c, result } : null;
}

export function LastYearCurve({ c, tone, label }: { c: Ok; tone: string; label: string }) {
  // 今日の点の値・比べる端・差は、どれも主張の now（「すでに」はここまでの観測の値）。予報の文は白抜きの点線。
  const { pick, end, shown } = c.now;
  const below = pick?.side === "below";
  const gap = lastYearGapSaid(c);
  const fc = pick?.form === "forecast";
  const all = [shown.v, ...c.series.map((s) => s.v)];
  const scale = { lo: Math.min(...all), hi: Math.max(...all) };
  const AX = S.height - S.axis;
  // 縦：今日の点の外側（低い側は下、高い側は上）に字 1 行ぶんの余白を取る。目盛りはゆがめない。
  const yTop = S.top + (below ? 0 : S.pad);
  const yBot = AX - 6 - (below ? S.pad : 0);
  const n = c.series.length;
  return (
    <Frame size="l" label={label} kind="last-year" height={S.height}>
      {(g) => {
        const xd = g.x1 - S.col; // 去年の日の右の端
        const xc = xd + S.colGap + S.now; // 今日の列（去年の時間の軸の外）
        const X = (i: number) => g.x0 + (i / (n - 1)) * (xd - S.colGap - g.x0);
        const Y = (t: number) => yTop + (1 - share(t, scale)) * (yBot - yTop);
        const yv = Y(shown.v);
        const yr = Y(end.v);
        const box = { top: Y(c.high.v), bottom: Y(c.low.v) };
        const named = c.series.map((s, i) => ({ ...s, i })).find((s) => s.date === end.date)!;
        const xn = X(named.i);
        const anchor = (x: number) => (x < g.x0 + 24 ? "start" : x > xd - 40 ? "end" : "middle");
        // 差の字は今日の点の外側（低い側は下、高い側は上）。括弧は点と端の線の間。
        const gy = below ? yv + 17 : yv - 9;
        const by = below ? [yr, yv] : [yv, yr];
        return (
          <>
            <rect data-mark="range" x={g.x0} y={box.top} width={xd - S.colGap - g.x0} height={box.bottom - box.top} fill={mix(tone, S.fill)} />
            {/* 右の端を去年の線にそろえる。狭い画面（幅 320）で左が切れるときは、左の端から書く。 */}
            <text x={Math.max(xd - S.colGap, g.x0 + S.name)} y={12} textAnchor="end" className="chart-tick">去年のこの時期の毎日の最高気温</text>
            <line x1={g.x0} x2={g.x1} y1={AX} y2={AX} stroke="var(--line-soft)" />
            <path data-mark="days" d={linePath(c.series.map((s, i) => ({ x: X(i), y: Y(s.v) })), false)} fill="none" stroke="var(--ink-secondary)" style={{ strokeWidth: "var(--stroke-hair)" }} />
            <line data-mark="end" x1={g.x0} x2={xc + S.now + S.bracket} y1={yr} y2={yr} stroke="var(--ink-secondary)" strokeDasharray={FIGURE.dash.none} style={{ strokeWidth: "var(--stroke-hair)" }} />
            <circle data-mark="end-day" cx={xn} cy={yr} r={S.hit} fill="var(--surface-raised)" stroke="var(--ink-primary)" style={{ strokeWidth: "var(--stroke-select)" }} />
            <text x={xn} y={below ? yr + 15 : yr - 8} textAnchor={anchor(xn)} className="chart-tick ly-halo" style={{ fill: "var(--ink-primary)" }}>
              {[md(named.date), c1(end.v)].join(" ")}
            </text>
            {gap && (
              <g data-mark="gap">
                <path d={`M${xc - S.now - 3 - S.bracket},${by[0]} h${S.bracket} V${by[1]} h${-S.bracket}`} fill="none" stroke={tone} style={{ strokeWidth: "var(--stroke-hair)" }} />
                <text x={xc} y={gy} textAnchor="middle" className="chart-tick ly-halo">
                  <tspan fontWeight={700} style={{ fill: tone }}><SaidText said={gap.by} /></tspan>
                  <tspan style={{ fill: "var(--ink-primary)" }}><SaidText said={gap.way} /></tspan>
                </text>
              </g>
            )}
            <circle data-mark="today" cx={xc} cy={yv} r={S.now} fill={fc ? "var(--surface-raised)" : tone} stroke={tone} strokeDasharray={fc ? FIGURE.dash.pending : undefined} style={{ strokeWidth: "var(--stroke-select)" }} />
            <text x={xc + S.now + 5} y={yv + 4} className="chart-tick ly-halo" fontWeight={700} style={{ fill: "var(--ink-primary)" }}>
              {c1(shown.v)}
            </text>
            <text x={X(0)} y={AX + 14} className="chart-tick">{["去年 ", md(c.window.from)].join("")}</text>
            <text x={X(LAST_YEAR_HALF)} y={AX + 14} textAnchor="middle" className="chart-tick">
              {md(c.window.center)}
            </text>
            <text x={X(n - 1)} y={AX + 14} textAnchor="end" className="chart-tick">{md(c.window.to)}</text>
            <text x={xc} y={AX + 14} textAnchor="middle" className="chart-tick" fontWeight={700} style={{ fill: "var(--ink-primary)" }}>
              今日
            </text>
          </>
        );
      }}
    </Frame>
  );
}

export function LastYearTile({ c, result }: { c: Ok; result: Accepted }) {
  const b = result.bindings;
  const below = c.now.pick?.side === "below";
  const tone = below ? DATA.cold : DATA.hot;
  return (
    <div className="nw-tile" data-key="lastYear">
      <FactCard
        wide
        tone={tone}
        label="最高気温　去年のこの時期と"
        tag={<span className="nw-src">{String(b.source)}</span>}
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
        basis={<InfoNote className="nw-lines" more={LAST_YEAR_NOTE}>{String(b.scope)}</InfoNote>}
      />
    </div>
  );
}
