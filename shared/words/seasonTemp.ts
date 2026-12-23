// 季節の中の暖かさの言葉（12/19 渡辺さん T4、外部設計レビュー 第 2 版 STP-01・03・08）：主張 shared/claims/seasonTemp.ts の答えから一言を選ぶ。
// 札に出す境目（段 ±2・14 日）は、移すまでここにある（重さを決める線は言葉の層に置かない、12/23 渡辺さん）。数の主張はこの境目で断らない（STP-08）。旬は代表日から（暦の日を読むだけ）。
// 言い分け：
// - 確定・予報：「今日の最高気温は、…と同じくらい（になる予報）」。
// - ここまで（下限）：主語を「ここまでの最高気温」に変える（STP-01。このあと上がれば季節が変わるので、今日の最高とは言わない）。
//   寒い側（段が負）は、ここまでの値では言わない（このあと上がりうる）。
// - 1 年の平年の端を越える日（「いちばん寒いころの平年より低い」「いちばん暑いころの平年より高い」）は言わない
//   （12/19 渡辺さん「これだけ不要」「誤解を生みやすい為」：平年値の端を記録や真冬・真夏と読まれやすい）。交わる日が無いので札は出ない。
// - 「平年並み」は使わない（normalStep の「ふつう」と意味が当たる、STP-03）。
// - 季節名（12/20 渡辺さん、設計「「春のような暖かさ」の言い方」）：交点の日の気象の季節（seasonOf）が今日の季節と違うときだけ、
//   「春のような暖かさ」と言う（季節名は気象の季節なので「暦の上では」を付けない）。旬は根拠の行に回す。
//   感じの言葉は交点の季節で 1 つに決める：暖かい側は夏なら「暑さ」ほかは「暖かさ」、寒い側は冬なら「寒さ」ほかは「涼しさ」
//   （12/18 渡辺さん：暖かい／暑い、冷える／涼しいの混同は危険）。起きない組（暖かい側で冬・寒い側で夏）は言わない。ここまでの値では季節名を言わない。
//   どちらの側の交点を指すかは主張の picked（冬の暖かい日だけ春の側）。図も同じ picked を描く。
import { addDays } from "../dates";
import { formatNumber } from "../numbers";
import { type Said, say } from "../said";
import { type SeasonName, seasonOf } from "../seasonCalendar";
import type { SeasonTempClaim } from "../claims/seasonTemp";
import { seasonNameOf } from "../wordNames";
import type { OnDay, Stated } from "../stated";
import { type Condition, type FormKey, sayState, type WordRule } from "./rule";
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
const FAR = c("step.far", "平年との差の段が ±SEASON_MIN_STEP 以上（平年との差が小さい日は言わない）", ["K10"], (i) => abs(i.step) >= SEASON_MIN_STEP);
const WARM = c("step.warm", "段が +SEASON_MIN_STEP 以上（平年より高い側）", ["K10"], (i) => i.step >= SEASON_MIN_STEP);
const MATCH = c("match", "交点があり、指す代表日（picked）が今日から SEASON_MIN_DAYS 日以上離れる", ["K05"], (i) => i.beyond == null && i.picked != null && abs(i.picked.repDays) >= SEASON_MIN_DAYS);

type Feel = "暑さ" | "暖かさ" | "寒さ" | "涼しさ";
const FEEL: Record<Feel, Said> = { 暑さ: say`暑さ`, 暖かさ: say`暖かさ`, 寒さ: say`寒さ`, 涼しさ: say`涼しさ` };
/** 感じの言葉（交点の季節と向きで 1 つ）。起きない組は null。 */
export function feelOf(side: "warm" | "cold", target: SeasonName): Feel | null {
  if (side === "warm") return target === "冬" ? null : target === "夏" ? "暑さ" : "暖かさ";
  return target === "夏" ? null : target === "冬" ? "寒さ" : "涼しさ";
}
/** 言う季節名と感じの言葉：交点の日の気象の季節が今日と違い、組が起きるものなら。 */
export function likeOf(i: SeasonTempInput): { season: SeasonName; feel: Feel } | null {
  if (!i.picked || i.pickRule === "noAhead") return null; // 探した窓の都合で指す季節が変わる日は、季節名を言わず旬で言う（SW-02）
  const target = seasonOf(i.picked.rep).name;
  if (target === seasonOf(i.today).name) return null;
  const feel = feelOf(i.step > 0 ? "warm" : "cold", target);
  return feel ? { season: target, feel } : null;
}
const LIKE = c("season.like", "交点の日の気象の季節が今日の季節と違い、季節名と感じの言葉の組が起きるもの", ["K05"], (i) => likeOf(i) != null);
const UNLIKE = c("season.unlike", "季節名を言わない日（交点が今日と同じ季節か、組が起きない）", ["K05"], (i) => likeOf(i) == null);
const WHOLE = c("value.whole", "値は日の最高（確定か予報）。ここまでの観測ではない", ["K06"], (i) => i.valueKind === "fixed");
const SOFAR = c("value.soFar", "値は今日ここまでの観測の最高（少なくとも）", ["K06"], (i) => i.valueKind === "lower" && i.guarantee === "observed");

/** 代表日の旬（1〜10 日＝上旬、11〜20 日＝中旬、21 日〜＝下旬）。 */
export function junOf(date: string): string {
  const d = +date.slice(8, 10);
  return [String(+date.slice(5, 7)), "月", d <= 10 ? "上旬" : d <= 20 ? "中旬" : "下旬"].join("");
}
/** 同じ旬を、文に差し込む形で（junOf と同じ答えかは試験が見る）。 */
const junSaid = (date: string): Said => {
  const d = +date.slice(8, 10);
  return say`${+date.slice(5, 7)}月${d <= 10 ? say`上旬` : d <= 20 ? say`中旬` : say`下旬`}`;
};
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
    const like = likeOf(i);
    return { jun: junSaid(i.picked!.rep), ...(like ? { season: seasonNameOf(i.picked!.rep), feel: FEEL[like.feel] } : {}) };
  },
  parts: (i) => {
    const [head, word, tail] = parts(i, formOf(i));
    const rep = i.picked!.rep;
    const f = formOf(i);
    const how = f === "forecast" ? "（予報）" : f === "soFar" ? "（ここまで）" : "";
    // 根拠の 1 行と、図の読み上げ（数は表示の桁 1 つ）。
    const scope = ["今日 ", c1(i.v), how, "・今日の平年 ", c1(i.normal)].join("");
    const speech = ["平年の最高気温の 1 年の線。今日の ", c1(i.v), " と同じ平年になるのは ", md(rep), " ごろ（今日の平年は ", c1(i.normal), "）"].join("");
    const like = likeOf(i);
    const jun = junOf(rep);
    // 季節名の一言のときの根拠の 1 行目（旬）。季節名を言わない一言は旬を一言の中で言うので空。
    const basis = like && f !== "soFar" ? ["最高気温は ", jun, "ごろの平年と同じくらい", f === "forecast" ? "になる予報" : ""].join("") : "";
    return { season: like?.season ?? "", feel: like?.feel ?? "", basis, srHead: head === "" ? TODAY : "", head, word, tail, side: i.step > 0 ? "warm" : "cold", rep, repLabel: md(rep), v: i.v, normal: i.normal, scope, speech };
  },
});
const TODAY = "今日の最高気温は、";
const SO_FAR = "ここまでの最高気温は、";

export const SEASON_TEMP_WORDS: readonly WordRule<SeasonTempInput>[] = [
  // 「今日は、」を付けない（外部実装レビュー SW-04：最高気温だけから 1 日全体の体感を言い切る強さを抑える）。何の話かは札の名前「季節の中の最高気温」と、
  // 読み上げだけの頭 srHead「今日の最高気温は、」で言う。
  rule("season.max.like", [SAME, FAR, MATCH, WHOLE, LIKE], { observed: "{season}のような{feel}", forecast: "{season}のような{feel}になる予報" }, (i, f) => {
    const l = likeOf(i)!;
    return ["", l.season, ["のような", l.feel, f === "forecast" ? "になる予報" : ""].join("")];
  }),
  rule("season.max.match", [SAME, FAR, MATCH, WHOLE, UNLIKE], { observed: `${TODAY}{jun}ごろの平年と同じくらい`, forecast: `${TODAY}{jun}ごろの平年と同じくらいになる予報` }, (i, f) => [TODAY, junOf(i.picked!.rep), f === "forecast" ? "ごろの平年と同じくらいになる予報" : "ごろの平年と同じくらい"]),
  rule("season.max.match.soFar", [SAME, WARM, MATCH, SOFAR], { soFar: `${SO_FAR}{jun}ごろの平年と同じくらい` }, (i) => [SO_FAR, junOf(i.picked!.rep), "ごろの平年と同じくらい"]),
];
export const SEASON_TEMP_BY_ID: ReadonlyMap<string, WordRule<SeasonTempInput>> = new Map(SEASON_TEMP_WORDS.map((r) => [r.id, r]));
export const SEASON_TEMP_MAIN: readonly string[] = SEASON_TEMP_WORDS.map((r) => r.id);

/** Worker の札の文：今日の最高気温と同じ平年になる時季。 */
export const seasonTempSaid = (s: Stated<OnDay<SeasonTempInput>>): Said | null => sayState(SEASON_TEMP_MAIN, SEASON_TEMP_BY_ID, s);
