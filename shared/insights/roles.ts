// 書くものの種類（段2 工程9、設計 第5版 柱4「書くものの 3 種類と表示の順」J9）。気づきの候補の kind を、種類に振り分ける。
// 種類を持たせるまでは「移すだけ」：並ぶ順・件数・文・AI に渡す物は変えない（どれもまだ種類を読まない。並べ替えは段3）。
//   urgent 即時（緊急）：いちばん上の独立した枠。警報・台風・強風・暴風。ただし今日とこの先の日だけ（過ぎた日は basic）
//   basic  基本の情報：4 つの問いの答えと、その条件（比べの意味を変える曜日・祝日・値の種類）
//   update 即時（更新）：関わる基本の数のそばに、時点を添えて（次の日の朝の冷え込み）
//   view   新たな視点：基本の答えのあと、1 画面 2 件まで（README 7.5、J2）
// 決まったこと：前後との比べは、前（昨日・先週）も先（明日・来週）も基本（先は「この先」の答えの材料、12/14 渡辺さん。前は 12/17 渡辺さん E3：
// X1 の比べは「いつも言う」ので、1 画面 2 件までの視点の上限の外に置く。前は視点だった）。
// 発表と実績（issue.*）は、比べの画面の別の枠（発表と実績の欄）で、4 つの問いの答えではないので視点にした（おすすめで決めた。12/14、PR に書いた）。

export type InsightRole = "urgent" | "basic" | "update" | "view";

const FIXED: Record<string, InsightRole> = {
  "day.rain": "basic",
  "day.flowAhead": "basic",
  "day.flowBack": "basic",
  "day.nextMorning": "update",
  "day.sunshine": "view",
  "day.diurnal": "view",
  "day.monthStep": "view",
  "day.trend": "view",
  "day.trendAhead": "view",
  "pair.sky": "basic",
  "pair.rain": "basic",
  "pair.weekday": "basic",
  "pair.holiday": "basic",
  "pair.quality": "basic",
  "pair.typhoon": "basic",
  "pair.sun": "view",
  "week.trend": "view",
  "issue.changes": "view",
  "issue.closest": "view",
  "issue.hit": "view",
  "issue.range": "view",
  "issue.soFar": "view",
};

/** 気づきの種類の表（kind。day.monthRank は前に付く名前で、後ろは項目）。文の登録の場面がどの種類も覆うかを確かめるのに使う（test/quality/sentences.test.ts）。 */
export const INSIGHT_KINDS: readonly string[] = [...Object.keys(FIXED), "day.typhoon", "day.wind", "day.monthRank"];

/** 候補の種類。台風・強風は、その日が今日か先の日なら緊急、過ぎた日なら基本。知らない kind は null（試験が落とす）。 */
export function roleOf(kind: string, date: string, today: string): InsightRole | null {
  if (kind === "day.typhoon" || kind === "day.wind") return date >= today ? "urgent" : "basic";
  if (kind.startsWith("day.monthRank.")) return "view";
  return FIXED[kind] ?? null;
}
