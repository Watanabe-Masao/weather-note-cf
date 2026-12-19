// 季節の中の暖かさの言葉（12/19 渡辺さん T4、外部設計レビュー 第 2 版 STP-01・03・08）：主張 shared/claims/seasonTemp.ts の答えから一言を選ぶ。
// 札に出す境目（段 ±2・14 日）はここに置く（数の主張はこの境目で断らない、STP-08）。旬は代表日から（暦の日を読むだけ）。
// 言い分け：
// - 確定・予報：「今日の最高気温は、…と同じくらい（になる予報）」。
// - ここまで（下限）：主語を「ここまでの最高気温」に変える（STP-01。このあと上がれば季節が変わるので、今日の最高とは言わない）。
//   寒い側（段が負）と「いちばん寒いころより低い」は、ここまでの値では言わない（このあと上がりうる）。
//   「いちばん暑いころの平年より高い」は、このあと上がっても崩れないので「すでに」で言う。
// - 「平年並み」は使わない（normalStep の「ふつう」と意味が当たる、STP-03）。感じの言葉（暖かい・寒い）も入れない。
import { addDays } from "../dates";
import { formatNumber } from "../numbers";
import type { SeasonTempClaim } from "../claims/seasonTemp";
import type { Condition, FormKey, WordRule } from "./rule";
import type { Verdict } from "./verdict";

export type SeasonTempInput = Extract<SeasonTempClaim, { kind: "ok" }>;

/** 札に出す段（散らばりの 80% 点の外）。編集上の境目（高知の 5 年で 1 年に約 69 日、設計 第 3 版）。 */
export const SEASON_MIN_STEP = 2;
/** 交点の代表日が今日からこの日数以上離れたときだけ言う（旬より細かいずれは言わない）。 */
export const SEASON_MIN_DAYS = 14;

const yes = (b: boolean): Verdict => (b ? "satisfied" : "violated");
type Cond = Condition<SeasonTempInput>;
const c = (id: string, says: string, risks: string[], f: (i: SeasonTempInput, base: string) => boolean): Cond => ({ id, says, risks, evaluate: (i, ctx) => yes(f(i, ctx.baseDate)) });
const abs = (x: number) => (x < 0 ? -x : x);

const SAME = c("today", "主張の今日が基準日（今日の最高気温の主張）", ["K07"], (i, b) => i.today === b && i.series.length > 0 && addDays(i.series[0]!.date, -i.series[0]!.k) === b);
const FAR = c("step.far", "平年との差の段が ±SEASON_MIN_STEP 以上（ふつうの幅の内側は言わない）", ["K10"], (i) => abs(i.step) >= SEASON_MIN_STEP);
const WARM = c("step.warm", "段が +SEASON_MIN_STEP 以上（平年より高い側）", ["K10"], (i) => i.step >= SEASON_MIN_STEP);
const COLD = c("step.cold", "段が −SEASON_MIN_STEP 以下（平年より低い側）", ["K10"], (i) => i.step <= -SEASON_MIN_STEP);
const MATCH = c("match", "交点があり、代表日が今日から SEASON_MIN_DAYS 日以上離れる", ["K05"], (i) => i.beyond == null && i.chosen != null && abs(i.chosen.repDays) >= SEASON_MIN_DAYS);
const BELOW = c("beyond.min", "1 年の平年のいちばん低い値より低い（ちょうどは交点）", ["K10"], (i) => i.beyond === "belowMin" && i.v < i.min.v);
const ABOVE = c("beyond.max", "1 年の平年のいちばん高い値より高い（ちょうどは交点）", ["K10"], (i) => i.beyond === "aboveMax" && i.v > i.max.v);
const WHOLE = c("value.whole", "値は日の最高（確定か予報）。ここまでの観測ではない", ["K06"], (i) => i.valueKind === "fixed");
const SOFAR = c("value.soFar", "値は今日ここまでの観測の最高（少なくとも）", ["K06"], (i) => i.valueKind === "lower" && i.guarantee === "observed");

/** 代表日の旬（1〜10 日＝上旬、11〜20 日＝中旬、21 日〜＝下旬）。 */
export function junOf(date: string): string {
  const d = +date.slice(8, 10);
  return [String(+date.slice(5, 7)), "月", d <= 10 ? "上旬" : d <= 20 ? "中旬" : "下旬"].join("");
}
/** 気温を表示の桁 1 つで（℃ 付き）。 */
const c1 = (v: number) => formatNumber(v, 1) + "℃";
const md = (d: string) => [String(+d.slice(5, 7)), String(+d.slice(8, 10))].join("/");

const formOf = (i: SeasonTempInput): FormKey => (i.valueKind === "lower" ? "soFar" : i.guarantee === "forecast" ? "forecast" : "observed");
const evidence = (i: SeasonTempInput) => [`day.max@${i.station}:${i.today}`, `normals.max@${i.station}:${i.period ?? ""}`];

/** 一言を 3 つに分ける（head・word・tail）：word を項目の色で太字にする。text はつないだ文と同じ。 */
const rule = (id: string, conditions: Cond[], forms: Partial<Record<FormKey, string>>, parts: (i: SeasonTempInput, f: FormKey) => [string, string, string]): WordRule<SeasonTempInput> => ({
  version: 1,
  mainIndicator: "day.max",
  id,
  conditions,
  forms,
  formOf,
  evidence,
  tests: ["test/words/season-temp.test.ts"],
  fallbackIds: [],
  bind: (i) => {
    const [head, word, tail] = parts(i, formOf(i));
    const rep = i.chosen?.rep ?? (i.beyond === "belowMin" ? i.min.rep : i.max.rep);
    const f = formOf(i);
    const how = f === "forecast" ? "（予報）" : f === "soFar" ? "（ここまで）" : "";
    const ext = i.beyond === "belowMin" ? i.min : i.beyond === "aboveMax" ? i.max : null;
    // 根拠の 1 行と、図の読み上げ（数は表示の桁 1 つ）。
    const scope = ["今日 ", c1(i.v), how, "・今日の平年 ", c1(i.normal)].join("");
    const speech = ext
      ? ["平年の最高気温の 1 年の線。今日の ", c1(i.v), " は、1 年でいちばん", i.beyond === "belowMin" ? "低い" : "高い", "平年 ", c1(ext.v), "（", md(ext.rep), " ごろ）より", i.beyond === "belowMin" ? "低い" : "高い"].join("")
      : ["平年の最高気温の 1 年の線。今日の ", c1(i.v), " と同じ平年になるのは ", md(rep), " ごろ（今日の平年は ", c1(i.normal), "）"].join("");
    return { jun: i.chosen ? junOf(i.chosen.rep) : "", head, word, tail, side: i.step > 0 ? "warm" : "cold", rep, repLabel: md(rep), v: i.v, normal: i.normal, scope, speech };
  },
});
const TODAY = "今日の最高気温は、";
const SO_FAR = "ここまでの最高気温は、";

export const SEASON_TEMP_WORDS: readonly WordRule<SeasonTempInput>[] = [
  rule("season.max.match", [SAME, FAR, MATCH, WHOLE], { observed: `${TODAY}{jun}ごろの平年と同じくらい`, forecast: `${TODAY}{jun}ごろの平年と同じくらいになる予報` }, (i, f) => [TODAY, junOf(i.chosen!.rep), f === "forecast" ? "ごろの平年と同じくらいになる予報" : "ごろの平年と同じくらい"]),
  rule("season.max.match.soFar", [SAME, WARM, MATCH, SOFAR], { soFar: `${SO_FAR}{jun}ごろの平年と同じくらい` }, (i) => [SO_FAR, junOf(i.chosen!.rep), "ごろの平年と同じくらい"]),
  rule("season.max.belowMin", [SAME, COLD, BELOW, WHOLE], { observed: `${TODAY}いちばん寒いころの平年より低い`, forecast: `${TODAY}いちばん寒いころの平年より低くなる予報` }, (_, f) => [TODAY, f === "forecast" ? "いちばん寒いころの平年より低く" : "いちばん寒いころの平年より低い", f === "forecast" ? "なる予報" : ""]),
  rule("season.max.aboveMax", [SAME, WARM, ABOVE, WHOLE], { observed: `${TODAY}いちばん暑いころの平年より高い`, forecast: `${TODAY}いちばん暑いころの平年より高くなる予報` }, (_, f) => [TODAY, f === "forecast" ? "いちばん暑いころの平年より高く" : "いちばん暑いころの平年より高い", f === "forecast" ? "なる予報" : ""]),
  rule("season.max.aboveMax.soFar", [SAME, WARM, ABOVE, SOFAR], { soFar: `${SO_FAR}すでにいちばん暑いころの平年より高い` }, () => [`${SO_FAR}すでに`, "いちばん暑いころの平年より高い", ""]),
];
export const SEASON_TEMP_BY_ID: ReadonlyMap<string, WordRule<SeasonTempInput>> = new Map(SEASON_TEMP_WORDS.map((r) => [r.id, r]));
export const SEASON_TEMP_MAIN: readonly string[] = SEASON_TEMP_WORDS.map((r) => r.id);
