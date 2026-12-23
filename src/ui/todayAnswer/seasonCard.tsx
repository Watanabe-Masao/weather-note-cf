// 季節の中の最高気温の札（12/19 渡辺さん T4、外部設計レビュー 第 2 版 → 設計 第 3 版、見本 第 2 版）。
// 伝えたいこと：今日の最高気温を季節で言い直す（「11月下旬ごろの平年と同じくらい」）。
// だから：いちばん上に数の無い一言（旬だけ項目の色で太字）→ 平年の最高気温の 1 年の線（ふつうの幅の帯つき）の上に今日の点を置き、
// 同じ高さで平年の線と交わる所まで横の点線、そこから軸へ縦の線と日付 → 根拠の 1 行（今日・今日の平年）と ⓘ。
// 交わる日が無い（1 年の平年の端を越える）日は札を出さない（12/19 渡辺さん「誤解を生みやすい為」、言葉の層が言わない）。
// 図と一言の旬は主張の picked（冬の暖かい日は春の側、12/20）を指す。値・交点・代表日は主張（shared/claims/seasonTemp.ts）、一言と根拠の行は言葉の層（shared/words/seasonTemp.ts）から渡すだけ。図の側で計算し直さない（STP-05）。
// 図の期間はふだん今日の前 75 日〜後 45 日（毎日同じ時間の目盛り）。交点・端の日がその外なら、その日が入るまで広げる。
// 過ぎた側には、これまでの日の最高気温（確定した観測だけ）を細い 1 本の線で重ねる（12/19 渡辺さん「過去の値が参考程度に載ってる方がいい」、
// UI デザインの作業の案 A：点の群れは 1 つずつが見る物になり主役の横の点線と目を取り合うので、項目の色を薄めた hair の線に。昨日の値があれば今日の点へ点線でつなぐ。毎日の値は曲線でならさず折れ線のまま＝なめらかにすると無い山ができる）。
// 参考の値で、一言と交点には使わない（言葉の層の条件は今日の値だけ）。強さの順は 今日の点と横の点線 → 平年の線と帯 → これまでの日の線。
// 交わる日があるときは、軸の上に「交わる日〜今日」の帯を置く（横の点線の意味＝季節でこれだけ戻った・進んだ、を下でもう一度読む）。
// 季節名で言う札（「春のような暖かさ」、12/20）は、帯をやめて軸の上に気象の季節の境目の印と両側の季節名を書く（横の点線が境目をまたいで別の季節の平年に当たる＝一言の証拠）。
// 交点が先へ遠い（窓を前へ広げた）ときは、過ぎた側を 30 日に縮めて今日から交点までを図の真ん中に置く（UI デザインの作業、12/20）。
import { dayValueClaim } from "../../../shared/claims/day";
import { addDays } from "../../../shared/dates";
import { type SeasonTempClaim, seasonNormalsOf, seasonTempClaimOf } from "../../../shared/claims/seasonTemp";
import { formatNumber } from "../../../shared/numbers";
import type { WeatherRow } from "../../../shared/types";
import { seasonWeightOf } from "../../../shared/weight/seasonTemp";
import { SEASON_TEMP_BY_ID, SEASON_TEMP_MAIN } from "../../../shared/words/seasonTemp";
import { sayOneOf, type WordResult } from "../../../shared/words/rule";
import { seasonOf } from "../../../shared/seasonCalendar";
import { FIGURE } from "../../design/figure";
import { DATA } from "../../design/tokens";
import { FactCard } from "../figures/FactCard";
import { Frame } from "../figures/figures";
import { linePath } from "../figures/scale";
import { InfoNote } from "../kit";

type Ok = Extract<SeasonTempClaim, { kind: "ok" }>;
type Accepted = Extract<WordResult, { kind: "accepted" }>;
const S = FIGURE.seasonCurve;
const absOf = (x: number) => (x < 0 ? -x : x);
const mix = (color: string, pct: number) => `color-mix(in srgb, ${color} ${pct}%, transparent)`;
const c1 = (v: number) => formatNumber(v, 1) + "℃";

/** 図の札に出すか：今日の行と平年値から、主張と言葉の層を通ったときだけ。読み込み中・言えないときは null。 */
export function seasonCardOf(today: string, station: string, row: WeatherRow | null, normals: { period: string | null; days: ReadonlyMap<string, { md: string; max: number | null }> } | null) {
  if (!row) return null;
  const n = normals ? seasonNormalsOf(station, normals.period, [...normals.days.values()]) : null;
  const c = seasonTempClaimOf(today, dayValueClaim(row, station, "max"), n);
  if (c.kind !== "ok") return null;
  const result = sayOneOf(SEASON_TEMP_MAIN, SEASON_TEMP_BY_ID, { ...c, weight: seasonWeightOf(c) }, { baseDate: today });
  return result.kind === "accepted" ? { c, result } : null;
}

/** 重ねる過ぎた日の数（図のふだんの窓の過去の側）。 */
export const SEASON_PAST_DAYS = -S.from;
/** 重ねる過ぎた日の日付（古い順）。 */
export const seasonPastDates = (today: string) => Array.from({ length: SEASON_PAST_DAYS }, (_, i) => addDays(today, i - SEASON_PAST_DAYS));
export type PastDot = { k: number; v: number };
/** 過ぎた日の最高気温：日の主張が確定の観測のものだけ（予報・途中・欠けは点にしない）。k は今日からの日数。 */
export function seasonPastOf(today: string, station: string, rowOf: (d: string) => WeatherRow | null): PastDot[] {
  return seasonPastDates(today).flatMap((d, i) => {
    const row = rowOf(d);
    if (!row) return [];
    const c = dayValueClaim(row, station, "max");
    return c.value.kind === "fixed" && c.guarantee === "observed" && c.value.v != null ? [{ k: i - SEASON_PAST_DAYS, v: c.value.v }] : [];
  });
}

/** 図の窓（今日からの日数）：ふだんは前 75 日〜後 45 日。交点・端の日が端の近くか外なら、刻みずつ広げる（探した窓の中まで）。 */
export function curveWindow(c: Ok): { from: number; to: number; target: number } {
  const target = c.picked ? c.picked.pos : 0; // 札に出るのは交わる日があるときだけ（言葉の層の match）
  const lim = c.series[c.series.length - 1]!.k;
  let from: number = S.from;
  let to: number = S.to;
  while (target < from + S.margin && from > -lim) from = from - S.widen < -lim ? -lim : from - S.widen;
  while (target > to - S.margin && to < lim) to = to + S.widen > lim ? lim : to + S.widen;
  if (to > S.to) from = S.pastAhead; // 先へ広げたら、過ぎた側は短く（これまでの日は参考）
  return { from, to, target };
}

/** season：一言が言う季節名（言葉の層の bindings。季節名で言わない札は空）。図はこの季節を強調し、選び直さない（SW-03）。 */
export function SeasonCurve({ c, tone, label, past = [], season = "" }: { c: Ok; tone: string; label: string; past?: readonly PastDot[]; season?: string }) {
  const like = season !== "";
  const { from, to, target } = curveWindow(c);
  const days = c.series.filter((s) => s.k >= from && s.k <= to);
  const dots = past.filter((p) => p.k >= from && p.k < 0);
  let lo = c.v;
  let hi = c.v;
  for (const s of days) {
    const b = s.b ?? 0;
    if (s.n - b < lo) lo = s.n - b;
    if (s.n + b > hi) hi = s.n + b;
  }
  for (const p of dots) {
    if (p.v < lo) lo = p.v;
    if (p.v > hi) hi = p.v;
  }
  lo -= 1;
  hi += 1;
  const fc = c.guarantee === "forecast";
  const AX = S.height - S.axis;
  return (
    <Frame size="l" label={label} kind="season-curve" height={S.height}>
      {(g) => {
        const X = (k: number) => g.x0 + ((k - from) / (to - from)) * (g.x1 - S.right - g.x0);
        const Y = (t: number) => S.top + (1 - (t - lo) / (hi - lo)) * (AX - S.top - 6);
        const x0 = X(0);
        const xt = X(target);
        const keep = (x: number) => absOf(x - x0) >= S.near && absOf(x - xt) >= S.near;
        const months = days.filter((s) => s.date.endsWith("-01") && keep(X(s.k) + S.near / 2));
        const band = days.filter((s) => s.b != null);
        const area = [...band.map((s) => `${X(s.k)},${Y(s.n + s.b!)}`), ...band.map((s) => `${X(s.k)},${Y(s.n - s.b!)}`).reverse()].join(" ");
        const anchor = (x: number) => (x < g.x0 + 16 ? "start" : x > g.x1 - 16 ? "end" : "middle");
        const yv = Y(c.v);
        const ahead = c.picked != null && c.picked.pos > 0;
        const room = ahead ? x0 - g.x0 >= S.numRoom : g.x1 - S.right - x0 >= S.numRoom - S.right;
        // 季節名で言う札：今日と交点の間で、気象の季節が変わる日を全部（暦の取り決めを描くだけ、主張の値ではない。SW-01）。
        const rep = c.picked?.rep ?? c.today;
        const inside = (d: string) => (ahead ? d > c.today && d <= rep : d <= c.today && d > rep);
        const edges = like ? days.filter((s, i) => days[i - 1] != null && inside(s.date) && seasonOf(s.date).name !== seasonOf(days[i - 1]!.date).name) : [];
        const nameAt = (k: number) => seasonOf(addDays(c.today, k)).name;
        const seasonLabel = (name: string, x: number, end: boolean) => (
          <text key={`${name}${x}`} x={end ? x - 4 : x + 4} y={AX - 4} textAnchor={end ? "end" : "start"} className="chart-tick" fontWeight={name === season ? 700 : undefined} style={name === season ? { fill: tone } : undefined}>
            {name}
          </text>
        );
        // これまでの日を、続いた日ごとの線に分ける（記録の無い日で切る）。
        const runs: PastDot[][] = [];
        for (const p of dots) {
          const r = runs[runs.length - 1];
          if (r && r[r.length - 1]!.k === p.k - 1) r.push(p);
          else runs.push([p]);
        }
        const last = dots[dots.length - 1];
        const pastColor = mix(tone, S.pastMix);
        // 名前は線の始めの、平年の線から離れる側に（平年の線と帯に重ねない）。
        const first = runs[0]?.[0];
        const pastAbove = first == null || first.v >= (days.find((s) => s.k === first.k)?.n ?? first.v);
        // 名前の字の幅（labelWidth px）にかかる日々の上の端・下の端（字が線にかからない高さ）。
        let headHi = first?.v ?? 0;
        let headLo = first?.v ?? 0;
        for (const p of (runs[0] ?? []).filter((p) => X(p.k) <= X(first!.k) + S.labelWidth)) {
          if (p.v > headHi) headHi = p.v;
          if (p.v < headLo) headLo = p.v;
        }
        return (
          <>
            <line x1={g.x0} x2={g.x1 - S.right} y1={AX} y2={AX} stroke="var(--line-soft)" />
            {months.map((s) => (
              <g key={s.date} data-mark="month">
                <line x1={X(s.k)} x2={X(s.k)} y1={AX} y2={AX + 4} stroke="var(--line-strong)" />
                <text x={X(s.k) + 3} y={AX + 14} className="chart-tick">{`${+s.date.slice(5, 7)}月`}</text>
              </g>
            ))}
            {band.length > 1 && <polygon data-mark="band" points={area} fill={mix("var(--ink-tertiary)", S.band)} />}
            <path data-mark="normal" d={linePath(days.map((s) => ({ x: X(s.k), y: Y(s.n) })))} fill="none" stroke="var(--ink-secondary)" style={{ strokeWidth: "var(--stroke-hair)" }} />
            {/* 「平年」の名前は線の右端（先の側にはこれまでの日の点が無い）。 */}
            <text x={X(to)} y={Y(days[days.length - 1]!.n) - 10} textAnchor="end" className="chart-tick">平年</text>
            {runs.map((r, i) => (
              <path key={r[0]!.k} data-mark="past" d={linePath(r.map((p) => ({ x: X(p.k), y: Y(p.v) })), false)} fill="none" stroke={pastColor} style={{ strokeWidth: "var(--stroke-hair)" }} data-run={i} />
            ))}
            {/* 過ぎた側を縮めた図では名前を書かない（今日の数と重なる。線の意味は ⓘ に）。 */}
            {runs.length > 0 && from !== S.pastAhead && (
              <text x={X(runs[0]![0]!.k) + 4} y={pastAbove ? Y(headHi) - 6 : Y(headLo) + 13} className="chart-tick" style={{ fill: pastColor }}>
                これまでの日
              </text>
            )}
            {last?.k === -1 && <line data-mark="past-join" x1={X(-1)} x2={x0} y1={Y(last.v)} y2={yv} stroke={pastColor} strokeDasharray={FIGURE.dash.tick} style={{ strokeWidth: "var(--stroke-hair)" }} />}
            {/* 境目ごとに印と右の季節名、最初の境目だけ左の季節名も（間の季節は 1 度だけ書く）。太字と項目の色は一言の季節だけ（SW-03）。 */}
            {edges.map((e, n) => (
              <g key={e.date} data-mark="season-edge" data-season={nameAt(e.k)}>
                <line x1={X(e.k)} x2={X(e.k)} y1={AX - S.seasonTick} y2={AX} stroke="var(--line-strong)" style={{ strokeWidth: "var(--stroke-hair)" }} />
                {n === 0 ? seasonLabel(nameAt(e.k - 1), X(e.k), true) : null}
                {seasonLabel(nameAt(e.k), X(e.k), false)}
              </g>
            ))}
            {!like && c.picked && c.picked.pos !== 0 && (
              <rect data-mark="span" x={xt < x0 ? xt : x0} y={AX - S.span / 2} width={absOf(x0 - xt)} height={S.span} rx={S.span / 2} fill={tone} />
            )}
            {c.picked && (
              <g data-mark="hit">
                <line x1={xt} x2={x0} y1={yv} y2={yv} stroke={tone} strokeDasharray={FIGURE.dash.none} style={{ strokeWidth: "var(--stroke-select)" }} />
                <line x1={xt} x2={xt} y1={yv} y2={AX} stroke={tone} strokeDasharray={FIGURE.dash.tick} style={{ strokeWidth: "var(--stroke-hair)" }} />
                <circle cx={xt} cy={yv} r={S.hit} fill="var(--surface-raised)" stroke={tone} style={{ strokeWidth: "var(--stroke-select)" }} />
                <text x={xt} y={AX + 14} textAnchor={anchor(xt)} className="chart-tick" fontWeight={700} style={{ fill: tone }}>
                  {md(c.picked.rep)}
                </text>
              </g>
            )}
            <line x1={x0} x2={x0} y1={yv + S.now} y2={AX} stroke="var(--line-strong)" strokeDasharray={FIGURE.dash.tick} />
            <circle data-mark="today" cx={x0} cy={yv} r={S.now} fill={fc ? "var(--surface-raised)" : tone} stroke={tone} strokeDasharray={fc ? FIGURE.dash.pending : undefined} style={{ strokeWidth: "var(--stroke-select)" }} />
            {/* 今日の数は、横の点線の無い側に書く（交わる日が先なら左）。その側に字の幅が無ければ点の上に（320 幅で欠けない）。 */}
            <text x={!room ? x0 : ahead ? x0 - 9 : x0 + 9} y={room ? yv + 4 : yv - 10} textAnchor={!room ? "middle" : ahead ? "end" : "start"} className="chart-tick" fontWeight={700} stroke="var(--surface-raised)" strokeWidth={S.halo} strokeLinejoin="round" paintOrder="stroke" style={{ fill: "var(--ink-primary)" }}>
              {c1(c.v)}
            </text>
            <text x={x0} y={AX + 14} textAnchor="middle" className="chart-tick" fontWeight={700} style={{ fill: "var(--ink-primary)" }}>
              今日
            </text>
          </>
        );
      }}
    </Frame>
  );
}

const md = (d: string) => `${+d.slice(5, 7)}/${+d.slice(8, 10)}`;

/** ⓘ の中：平年と帯とこれまでの日の線の説明。 */
const MORE =
  "平年は 1991〜2020 年の平年値（気象庁）の日ごとの最高気温です。帯は、その時季に平年との差の半分が収まる幅です。細い線は、これまでの日の最高気温（確定した観測）です。";

/** 季節名で言う札の ⓘ に足す（外部実装レビュー 5 章：季節名は気象の分類で、体感の判定ではない）。 */
const MORE_SEASON = "季節名は、最高気温が同じくらいになる平年の日を、春（3〜5 月）・夏（6〜8 月）・秋（9〜11 月）・冬（12〜2 月）の 3 か月ごとの季節に当てはめたものです。";

export function SeasonTile({ c, result, past = [] }: { c: Ok; result: Accepted; past?: readonly PastDot[] }) {
  const b = result.bindings;
  const warm = b.side === "warm";
  const tone = warm ? DATA.hot : DATA.cold;
  return (
    <div className="nw-tile" data-key="season">
      <FactCard
        wide
        tone={tone}
        label="季節の中の最高気温"
        tag={<span className="nw-src">{c.guarantee === "forecast" ? "予報" : "観測"}</span>}
        answer={
          <span className="st-lead" data-side={warm ? "warm" : "cold"}>
            {b.srHead ? <span className="sr-only">{String(b.srHead)}</span> : null}
            {String(b.head)}
            <b>{String(b.word)}</b>
            {String(b.tail)}
          </span>
        }
        figure={
          <SeasonCurve c={c} tone={tone} label={String(b.speech)} past={past} season={b.basis ? String(b.season) : ""} />
        }
        basis={
          <InfoNote className="nw-lines" more={b.basis ? `${MORE}${MORE_SEASON}` : MORE}>
            {b.basis ? (
              <>
                <span className="st-basis">{String(b.basis)}</span>
                <br />
              </>
            ) : null}
            <span className={b.basis ? "st-scope" : undefined}>{String(b.scope)}</span>
          </InfoNote>
        }
      />
    </div>
  );
}
