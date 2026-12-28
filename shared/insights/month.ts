// 1日の候補：前後1か月の中での位置（順位・変化の大きさ）と、流れ（1週間あたりの傾きと、その線からのずれ）。
import { addDays } from "../dates";
import { P } from "./params";
import type { Mark, Rank } from "../claims/dayInsight";
import { restOutlook } from "../restTemp";
import { type ObservedRow, observedRows } from "../facts";
import type { WeatherRow } from "../types";
import type { DayInput, Finding } from "./types";
import { cap, diff, n, nearSame } from "./words";
import { WORD_BOUNDS } from "../wpe/ledger";

/** 7 日平均どうしの比べの「ほぼ同じ」（線は WORD_BOUNDS.nearSame.week）。 */
const nearWeek = (d: number) => nearSame(d, WORD_BOUNDS.nearSame.week);

const rankOf = (k: number): Rank => ({ k, first: k === 1 });

/** 最小二乗の直線：1日あたりの傾き・当てはまり（R²）・次の点（m 番目）の値。横軸は並びの番号（0, 1, 2, …）。 */
/** ahead：最後の点からいくつ先を next にするか（ふだんは 1 つ先）。 */
export function fitLine(ys: number[], ahead = 1): { slope: number; r2: number; next: number; mean: number } {
  return fitLineAt(ys.map((_, i) => i), ys, ys.length - 1 + ahead);
}

/** 最小二乗の直線を、横軸 xs（日付からの日数など）で引く。next は横軸 at の位置の値。xs が 0, 1, …, m−1 なら fitLine と同じ答え。 */
export function fitLineAt(xs: number[], ys: number[], at: number): { slope: number; r2: number; next: number; mean: number } {
  const m = ys.length;
  const xm = xs.reduce((s, q) => s + q, 0) / m;
  const ym = ys.reduce((s, q) => s + q, 0) / m;
  let sxy = 0;
  let sxx = 0;
  let syy = 0;
  ys.forEach((q, i) => {
    sxy += (xs[i]! - xm) * (q - ym);
    sxx += (xs[i]! - xm) ** 2;
    syy += (q - ym) ** 2;
  });
  const slope = sxx ? sxy / sxx : 0;
  return { slope, r2: syy && sxx ? (sxy * sxy) / (sxx * syy) : 0, next: ym + slope * (at - xm), mean: ym };
}

/** 日付 a から b までの日数（b − a）。どちらも UTC の 0 時なので割り切れる（丸めない）。 */
const daysFrom = (a: string, b: string) => (Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000;

export function dayMonth(x: DayInput): Finding[] {
  const out: Finding[] = [];
  const row = x.row;
  const max = n(row?.max);
  if (!row || max == null) return out;
  const before = x.before.filter((r) => n(r.max) != null);
  if (before.length < P.month.minDays) return out;
  // 先の日：実績はそのまま、予報は今日から7日先まで（params.ts）。
  const limit = addDays(x.today, P.month.aheadDays);
  const after = x.after.filter((r) => n(r.max) != null && (r.type !== "forecast" || r.date <= limit));
  const fc = row.type === "forecast";
  // 今日の最高が今日ここまでの観測（shared/insights/day.ts dayFlow と同じ決まり）：そこから出した順位・変化・流れからのずれは、
  // 主語を「今日ここまでの最高」にし、今日の値については「見込み」を付けない（12/15 21:16 決定 ①）。このあと上がれば変わる文には添える。
  const seen = (k: "max" | "min") => fc && row.observed != null && typeof row.observed === "object" && (row.observed as Record<string, unknown>)[k] != null;
  const soFar = seen("max");
  // このあと上がれば変わる文に添えること（比較のグラフと同じ決め方、shared/restTemp.ts restOutlook）。越えない夜は null。
  const later: Mark = soFar ? restOutlook("max", max, x.rest, 1) : null;
  // 順位は集まりに予報の日が 1 日でもあれば「見込み」（12/14 渡辺さん a、段2 完了審査 A の SA-C-03。#1017 の週の差と同じ決まり：
  // 予報の値が変われば順位も入れ替わる。見ている日が実績でも、先の 7 日の予報が集まりに入る）。観測の日だけの順位は段3 の並べ替えで決める。
  const anyFc = fc || after.some((r) => r.type === "forecast");

  // 位置：最高・最低が、低いほう／高いほうから何番目か。
  for (const key of ["max", "min"] as const) {
    const v = n(row[key]);
    if (v == null) continue;
    const all = [...before, ...after].map((r) => n(r[key])).filter((q): q is number => q != null);
    const low = all.filter((q) => q < v).length + 1;
    const high = all.filter((q) => q > v).length + 1;
    const k = Math.min(low, high);
    if (k <= P.month.rank)
      out.push({
        kind: `day.monthRank.${key}`, section: "month", score: P.month.w * (1 + (P.month.rank - k) * P.month.rankStep), facts: { [key]: v, rank: k, days: all.length + 1 },
        // 最低も今日ここまでの観測なら範囲を言う（12/16 の見本：「最低気温9.8℃は、…いちばん低い見込み」と主語に範囲が無かった）。
        found: { is: "monthRank", item: key, soFar: seen(key), v, way: low <= high ? "low" : "high", rank: rankOf(k), days: before.length + after.length + 1, outlook: anyFc },
      });
  }
  // 変化の大きさ：前の日からの下がり幅・上がり幅が、前の30日の中で何番目か。
  const pm = n(x.prev?.max);
  if (pm != null) {
    const d = diff(max, pm);
    // 差の列は暦で隣り合う 2 日だけで作る（12/12 D-05、月の概要の standoutsOf と同じ。保守 12/20 ⚠4）：前は欠けた日を詰めた並びの
    // 隣どうしで差を取り、2 日分の差を「1日前からの下がり幅」として順位に入れていた。
    const steps: number[] = [];
    for (let i = 1; i < before.length; i++) if (before[i - 1].date === addDays(before[i].date, -1)) steps.push(diff(n(before[i].max)!, n(before[i - 1].max)!));
    if (Math.abs(d) >= P.month.step && steps.length) {
      const k = steps.filter((q) => (d < 0 ? q < d : q > d)).length + 1;
      if (k <= P.month.rank)
        out.push({
          kind: "day.monthStep", section: "month", score: P.month.w * (1 + (P.month.rank - k) * P.month.rankStep), facts: { step: Math.abs(d), rank: k },
          // 今日ここまで：上がり幅はこのあと増えるだけ（小さく言うことはない）、下がり幅はこのあと縮むことがある。
          found: { is: "monthStep", way: d < 0 ? "down" : "up", by: Math.abs(d), rank: rankOf(k), soFar, mark: soFar ? (d < 0 ? later : null) : fc ? "outlook" : null },
        });
    }
  }
  // 流れ：前の30日の最高に直線を当てる。1週間あたりの傾きと、その線からのずれ。
  const { line, perWeek, off, clear, obsDays } = trendOf(observedRows(before), max, x.date);
  if (obsDays < P.month.minDays) {
    // 観測した日が足りなければ、流れの文は出さない（予報の日で埋めない）。
  } else if (clear) {
    const apart = Math.abs(off) >= P.month.off;
    out.push({
      kind: "day.trend", section: "month", score: P.month.w * cap(Math.max(1, Math.abs(off) / P.month.off)), facts: { perWeek: Math.abs(perWeek), off: Math.abs(off) },
      found: {
        is: "trend", way: perWeek < 0 ? "down" : "up", perWeek: Math.abs(perWeek), fromToday: x.date === x.today, soFar,
        off: apart ? { way: off > 0 ? "high" : "low", by: Math.abs(off) } : null,
        mark: soFar ? (apart && off > 0 ? null : later) : fc ? "outlook" : null,
      },
    });
  } else {
    out.push({ kind: "day.trend", section: "month", score: P.month.flatScore, facts: { mean: +line.mean.toFixed(1) }, found: { is: "noTrend", mean: line.mean } });
  }
  // この先：先の7日の最高の平均を、直前の7日と比べる（今日と先の日だけ）。
  const ah = aheadOf(x.date, x.today, before, after);
  if (ah) {
    const { ma, d, days } = ah;
    out.push({
      kind: "day.trendAhead", section: "ahead", score: P.month.w * cap(Math.max(P.month.aheadFloor, Math.abs(d) / P.month.aheadStep)), facts: { meanAhead: +ma.toFixed(1), d: Math.abs(d), days },
      found: { is: "trendAhead", days, mean: ma, gap: d === 0 ? null : { way: d > 0 ? "high" : "low", by: Math.abs(d), near: nearWeek(d) } },
    });
  }
  return out;
}

/**
 * 前の30日の最高（key で最低も）の流れ（1週間あたりの傾き）と、その日の線からのずれ。はっきりした流れか（params.ts の境目）も。
 * 流れは観測した日だけで作る（12/14 渡辺さん b：先の日を見ると前の 30 日に予報の日が入り、「この1か月…平均は20.0℃」に予報が混ざっていた。
 * 過ぎた日の様子を言う文なので予報を混ぜない）。観測の行しか受け取らないので、予報の混ざった並びを渡すと型の検査で止まる。線は見ている日（date）の位置まで延ばす（予報の日・欠けた日は横軸の日数に入るだけ）。
 * obsDays：流れに使った観測の日の数（呼ぶ側が要る日数を確かめる）。
 */
export function trendOf(obs: readonly ObservedRow[], max: number, date: string, key: "max" | "min" | "temp" = "max") {
  // 横軸は見ている日からの日数（保守 12/20 ⚠4）：前は並びの番号で引いたので、欠けた日があると時間が詰まり「1週間に◯℃」の 1 週間が
  // 実際より長い期間になっていた。欠けの無い前の 30 日なら、並びの番号と同じ答え。その日の位置は 0（線をそこまで延ばす）。
  const line = fitLineAt(obs.map((r) => daysFrom(date, r.date)), obs.map((r) => n(r[key])!), 0);
  const perWeek = +(line.slope * 7).toFixed(1);
  const off = +(max - line.next).toFixed(1);
  return { line, perWeek, off, obsDays: obs.length, clear: obs.length >= P.month.minDays && Math.abs(perWeek) >= P.month.slope && line.r2 >= P.month.r2 };
}

/** この先7日の最高（key で最低も）の平均と、直前の7日の平均の差（今日と先の日だけ。5日以上そろったとき）。 */
export function aheadOf(date: string, today: string, before: WeatherRow[], after: WeatherRow[], key: "max" | "min" | "temp" = "max") {
  const a7 = after.slice(0, 7);
  const b7 = before.slice(-7);
  if (!(date >= today && a7.length >= P.month.aheadMin && b7.length >= P.month.aheadMin)) return null;
  const ma = a7.reduce((s, r) => s + n(r[key])!, 0) / a7.length;
  const mb = b7.reduce((s, r) => s + n(r[key])!, 0) / b7.length;
  return { ma, d: +(ma - mb).toFixed(1), days: a7.length };
}
