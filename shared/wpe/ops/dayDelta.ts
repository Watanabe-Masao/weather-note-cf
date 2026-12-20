// 前の日との差（2026-12-20 渡辺さん「今つくる」：統計の面の「前の日からの変わり幅」の図と、すでに自前で差を作っている 2 か所
// ─ 前後 1 か月の下がり幅・上がり幅の順位 shared/insights/month.ts と、月の概要の「前の日からいちばん変わった日」src/monthReport.ts standoutsOf ─
// を寄せられる 1 か所）。2 か所をここへ寄せるのは別の PR（言葉が変わる場面は PR に書く）。
//
// 意味の契約（数-1）：
//   入力：日の系列（day.max・day.min・day.temp。期間の毎日 1 点、行の無い日は欠測。shared/wpe/series.ts の seriesOfDayRows）。
//         系列の最初の日は「前の日」としてだけ使う（差は 2 日目から）。系列の最後の日が見ている日。
//   差（決まり 1・2・5）：暦で隣り合う 2 日だけ。d ＝（その日の値を 0.1 に丸めた値）−（前の日の値を 0.1 に丸めた値）を、もう一度 0.1 に丸めたもの
//         （N9、shared/insights/words.ts の diff と同じ。丸めは shared/numbers.ts の roundJma 1 か所）。d が 0 なら「同じ」（same）で、
//         上がり（up）・下がり（down）のどちらにも入れない。
//   分からない日（決まり 3）：日ごとに理由を返し、黙って抜かない（agg.streak と同じ 3 つの状態：上がり・下がり・同じ／分からない）。
//         その日か前の日が、次のどれかなら、その日の差は作らない。理由は op.ts usable の印と同じ言葉に early を足したもの：
//           absent（値が無い）・pending（予報の行）・undetermined（取得の時刻で確かめられない）・insufficient（資料不足）・
//           doubtful（疑問値 #）・quality:… ・bound:…（打ち切り）・early（0 時の締めの前：shared/closing.ts の速報、または
//           取得の時点でまだ終わっていない日＝今日の途中の値）。
//         of は、理由がその日（this）か前の日（prev）か。両方なら this を返す。
//   確定前（暫定）の日（決まり 4、12/18 R4-05）：外さずに使う。どの日が確定前かは系列が持たないので、印は公開の入口
//         （shared/wpe/publicPeriod.ts dayDeltaOf）が日の事実（DayFacts.provisional）から付ける。
//   答え（claim）：
//     t        見ている日（系列の最後の日）。
//     n        差が分かった日の数（系列の 2 日目から最後の日まで）。expected はその予定の日の数（系列の点の数 − 1）。unknownDays ＝ expected − n。
//     down・up・same  分かった日のうち、下がった・上がった・同じだった日の数。
//     d・dir   見ている日の差と向き（分からなければ持たず、why・of を持つ。unknown.d ＝ insufficient）。
//     low・high・sameD  見ている日の差の、範囲の中の順位（standing.stats の ranksOf と同じ形）：low＝小さい方（下がった方）から何番目、
//              high＝大きい方（上がった方）から何番目、sameD＝同じ差の日の数（見ている日を含む）。見ている日の差が分からなければ持たない。
//     n・median・q1・q3・lo・hi・mean・sd  分かった差の統計値（statsOf と同じ：四分位は直線で補う、母標準偏差）。2 日に満たなければ持たない（unknown ＝ insufficient）。
//   3 つの場合：
//     そろったとき → すべての日に差。欠けがあるとき → その日だけ分からない（理由つき）。統計と順位は分かった日だけで数え、
//     unknownDays を添える（言葉にするときは「N 日のうち」と数えた範囲を言う。継-1）。足りないとき（系列が 2 日に満たない）→ 足りない。
//   差は丸めた観測どうしの引き算で、推定ではない（lower・upper・estimated は持たない）。締めの前の値は使わないので、下限・上限の差も作らない。
//   日は続いていること（決まり 1）：系列の点が 1 日ずつ続いていなければ断る（投げる。agg.streak と同じ：選んだ日々は受けない）。
//   終わりの日は期間の最後の日（frame があれば照らす。agg.streak ST-01 と同じ）。
//   限界：「取得の時点でまだ終わっていない」は系列の取得の時刻（asOf.cutoff＝使った日の取得の時刻のいちばん遅いもの）で見る。
//     ある過去の日を、その日のうちに取得したまま取り直していない系列は見分けられない（agg.streak ST-05 と同じ限界）。最高・最低は
//     shared/closing.ts の速報の印で見分けられる。
import { roundJma } from "../../numbers";
import { closingLimit } from "../../closing";
import { defineOp, type Point, usable } from "../op";
import type { Series } from "../types";
import { ranksOf, statsOf } from "./standing";

/** 次の日（YYYY-MM-DD）。shared/dates.ts を読まない（演算が読む WPE の外のファイルは許した一覧だけ：test/wpe/m6-version.test.ts C-08b）。 */
const nextDay = (t: string) => new Date(Date.parse(`${t}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);

/** 0.1 に丸める（気象庁の四捨五入、shared/numbers.ts の正本）。 */
const r1 = (v: number) => roundJma(v, 1);

/** 1 日の差。分かった日は d と向き、分からない日は理由（why）と、理由がその日か前の日か（of）。 */
export type DayStep = { t: string; d: number; dir: "down" | "up" | "same" } | { t: string; d: null; why: string; of: "this" | "prev" };

/** 前処理の決まり（op の定義と同じ物を、日ごとの理由を作るときにも使う）。 */
const PREP = { doubtful: "exclude" } as const;

/**
 * 日ごとの差（系列の 2 日目から最後の日まで、1 日 1 つ）。演算の答えも、公開の入口の日ごとの並びも、これ 1 つから作る。
 * 日が続いていなければ投げる。
 */
export function dayStepsOf(s: Series): DayStep[] {
  for (let i = 1; i < s.points.length; i++) {
    if (nextDay(s.points[i - 1].t) !== s.points[i].t) throw new Error(`day.delta：日が飛んだ ${s.points[i - 1].t}→${s.points[i].t}`);
  }
  const { points, excluded } = usable(s, PREP);
  const val = new Map<string, number>(points.map((x: Point) => [x.t, x.v]));
  const why = new Map<string, string>(excluded.map((x) => [x.t, x.why]));
  const cutoff = s.asOf?.cutoff.slice(0, 16);
  for (const { t, val: v } of s.points) {
    if (why.has(t) || !("v" in v)) continue;
    const early = closingLimit({ provider: v.src, quality: { [s.key]: v.q } }, s.key) != null || (cutoff != null && cutoff < `${nextDay(t)}T00:00`);
    if (early) why.set(t, "early");
  }
  const out: DayStep[] = [];
  for (let i = 1; i < s.points.length; i++) {
    const t = s.points[i].t;
    const prev = s.points[i - 1].t;
    const wThis = why.get(t);
    const wPrev = why.get(prev);
    if (wThis != null) out.push({ t, d: null, why: wThis, of: "this" });
    else if (wPrev != null) out.push({ t, d: null, why: wPrev, of: "prev" });
    else {
      const d = r1(r1(val.get(t)!) - r1(val.get(prev)!));
      out.push({ t, d, dir: d < 0 ? "down" : d > 0 ? "up" : "same" });
    }
  }
  return out;
}

export const dayDelta = defineOp({
  id: "day.delta",
  version: 1,
  stage: 1,
  label: "前の日との差",
  unit: "℃",
  grain: "1d",
  needs: ["day.max", "day.min", "day.temp"],
  time: ["max", "min", "mean"],
  doubtful: PREP.doubtful,
  params: {},
  // 前の日と見ている日の 2 日が要る（値が無い日も点として数える：分からない日として理由を返すため）
  enough: (_pts, _p, s) => (s.points.length >= 2 ? null : { have: s.points.length, need: 2, of: "日（前の日と見ている日）" }),
  compute: (_pts, _p, s) => {
    const end = s.points[s.points.length - 1].t;
    if (s.frame && nextDay(end) !== s.frame.to.slice(0, 10)) throw new Error(`day.delta：終わりの日 ${end} が期間の最後でない`);
    const steps = dayStepsOf(s);
    const known = steps.flatMap((x) => (x.d === null ? [] : [x.d]));
    const last = steps[steps.length - 1];
    const count = (dir: string) => steps.filter((x) => x.d !== null && x.dir === dir).length;
    const stats = known.length >= 2 ? statsOf(known) : null;
    const unknown: Record<string, "insufficient"> = {};
    const claim: Record<string, number | string> = { t: end, n: known.length, expected: steps.length, unknownDays: steps.length - known.length, down: count("down"), up: count("up"), same: count("same") };
    if (last.d !== null) {
      const r = ranksOf(known, last.d);
      Object.assign(claim, { d: last.d, dir: last.dir, low: r.low, high: r.high, sameD: r.same });
    } else {
      Object.assign(claim, { why: last.why, of: last.of });
      unknown.d = "insufficient";
    }
    if (stats) Object.assign(claim, { median: stats.median, q1: stats.q1, q3: stats.q3, lo: stats.lo, hi: stats.hi, mean: stats.mean, sd: stats.sd });
    else for (const k of ["median", "q1", "q3", "lo", "hi", "mean", "sd"]) unknown[k] = "insufficient";
    return { __full: true as const, claim, unknown };
  },
});
