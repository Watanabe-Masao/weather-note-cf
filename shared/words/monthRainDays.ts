// 今月の雨の日の札（12/19 渡辺さん S1、外部設計レビュー 第 2 版 MR-01〜11）：今月の 1 日〜昨日の雨の日（日降水量 1 mm 以上）の数を、
// 前年の同じ曜日の日々（364 日前、月の概要と同じ比べ方の計画）と、組でそろえて比べる。主張は公開の入口 pairDiffOf（period.rainDays）の答え。
// 数は組の上の a・b（両側から同じ日を外すので、比べた日どうしでは確定の数）。単独の月の数（下限）は使わない（MR-01：組の数を月全体の数と言わない）。
// 欠けの無いときと、あるときで主文を分ける（欠けのあるときは「比べられた N 日では」と主文で限る）。差が小さいときは札にしない。
// 前年同曜日を使うのは月の概要の比べ方を保つため（MR-02。気象として最適だからではない）。前年の期間は計画の日から言う（1 日ずれと決めつけない）。
import { addDays } from "../dates";
import type { PairDiff } from "../wpe/publicPeriod";
import type { Condition, FormKey, WordRule } from "./rule";
import type { Verdict } from "./verdict";

/** 比べられた日がこれ未満なら札にしない（月の初めの数日の差は、たまたまの 1 日で向きが変わる。MR-09：暦の日数ではなく組の数で見る）。 */
export const MONTH_RAIN_MIN_PAIRS = 6;
/** この日数以上の差だけ札にする（言葉の境目の取り決め。意味のある差の検定ではない。月の概要の WORD_BOUNDS と同じ扱い、判断 3）。 */
export const MONTH_RAIN_MIN_DIFF = 3;
/** 前年の同じ曜日（shared/prevYear.ts の PREV_SAME_WEEKDAY と同じ 364 日。言葉の層は dates だけを読むので数を持つ。試験で照らす）。 */
export const SAME_WEEKDAY_DAYS = 364;

/** 入口（pairDiffOf）を呼んだときの引数と、返ってきた組の差。 */
export interface MonthRainInput {
  meaning: string;
  where: string;
  /** 計画の日（今年＝今月の 1 日〜昨日、前年＝それぞれの 364 日前）。並びは組の順。 */
  plan: { partner: string; a: readonly string[]; b: readonly string[] };
  pair: PairDiff;
  /** 使った日のどれかが、その日の終わりより前に受け取った行（途中の雨の量）。MR-04・T17。 */
  partial: readonly string[];
}

const yes = (b: boolean): Verdict => (b ? "satisfied" : "violated");
const md = (d: string) => [String(+d.slice(5, 7)), String(+d.slice(8, 10))].join("/");
const span = (ds: readonly string[]) => (ds.length ? [md(ds[0]!), "〜", md(ds[ds.length - 1]!)].join("") : "");
const whole = (i: MonthRainInput) => i.pair.pairs === i.pair.expected;
const dropped = (i: MonthRainInput) => i.plan.a.filter((d) => !i.pair.used.a.includes(d));

type Cond = Condition<MonthRainInput>;
const c = (id: string, says: string, risks: string[], f: (i: MonthRainInput, base: string) => boolean): Cond => ({ id, says, risks, evaluate: (i, ctx) => yes(f(i, ctx.baseDate)) });
const SAME: Cond[] = [
  c("meaning", "主張は雨の日の数（period.rainDays、1 mm 以上）の組の差", ["K15"], (i) => i.meaning === "period.rainDays"),
  c("frame", "今年の日が基準日の月の 1 日から昨日まで、とびなく並ぶ（今日は数えない）", ["K07", "K06"], (i, b) => i.plan.a.length >= 1 && i.plan.a[0] === `${b.slice(0, 8)}01` && i.plan.a[i.plan.a.length - 1] === addDays(b, -1) && i.plan.a.every((d, k) => k === 0 || d === addDays(i.plan.a[k - 1]!, 1))),
  c("partner", "前年の日がそれぞれ 364 日前（前年の同じ曜日、月の概要と同じ計画）", ["K15"], (i) => i.plan.partner === "sameWeekday" && i.plan.b.length === i.plan.a.length && i.plan.a.every((d, k) => i.plan.b[k] === addDays(d, -SAME_WEEKDAY_DAYS))),
  c("pairs", "比べられた日が MONTH_RAIN_MIN_PAIRS 日以上", ["K05"], (i) => i.pair.pairs >= MONTH_RAIN_MIN_PAIRS && i.pair.expected === i.plan.a.length),
  c("counted", "数えた日が日数と同じで、組にした日の中にある（図と読み上げが同じ答えを言う）", ["K15"], (i) => i.pair.counted != null && i.pair.counted.a.length === i.pair.a && i.pair.counted.b.length === i.pair.b && i.pair.counted.a.every((d) => i.pair.used.a.includes(d)) && i.pair.counted.b.every((d) => i.pair.used.b.includes(d))),
  c("complete", "使った日に、その日の途中で受け取った行が無い（途中の雨の量を数えない、MR-04）", ["K06"], (i) => i.partial.length === 0),
];
const FEWER = c("fewer", "差が −MONTH_RAIN_MIN_DIFF 日以下", ["K10"], (i) => i.pair.d <= -MONTH_RAIN_MIN_DIFF);
const MORE = c("more", "差が MONTH_RAIN_MIN_DIFF 日以上", ["K10"], (i) => i.pair.d >= MONTH_RAIN_MIN_DIFF);
const WHOLE = c("whole", "欠けた組が無い（比べた日が今月の 1 日〜昨日の全部）", ["K04"], (i) => whole(i));
const PART = c("part", "欠けた組がある（主文を比べられた日に限る、MR-01）", ["K04"], (i) => !whole(i));

const PROV = "（速報値を含む）";
const forms = (t: string) => ({ observed: t, observedProvisional: [t, PROV].join("") });
const formOf = (i: MonthRainInput): FormKey => (i.pair.used.provisional.length ? "observedProvisional" : "observed");
const evidence = (i: MonthRainInput) => [`${i.meaning}@${i.where}:${i.plan.a[0]}..${i.plan.a[i.plan.a.length - 1]}`, "sameWeekday"];

/** 添える行：比べた期間（欠けがあれば外した日の数）。 */
const noteOf = (i: MonthRainInput) =>
  whole(i)
    ? [span(i.plan.a), " の ", String(i.pair.pairs), " 日で比べています"].join("")
    : [span(i.plan.a), " のうち ", String(i.pair.expected - i.pair.pairs), " 日は記録を比べられないので外しました"].join("");
/** 根拠の行：前年の実際の期間（計画の日から。MR-02）。 */
const basisOf = (i: MonthRainInput) => ["今年 ", span(i.plan.a), " と、前年の同じ曜日 ", span(i.plan.b), "（", i.plan.b[0]!.slice(0, 4), " 年）"].join("");
/** 読み上げ（図の代わり、MR-10）：降った日・外した日を同じ答えから。 */
const daysText = (ds: readonly string[]) => (ds.length ? [ds.map(md).join("・"), " に降りました"].join("") : "1 mm 以上の日はありませんでした");
const speechOf = (i: MonthRainInput) =>
  [
    "今年は ", daysText(i.pair.counted?.a ?? []), "。前年の同じ曜日は ", daysText(i.pair.counted?.b ?? []), "。",
    dropped(i).length ? ["比べられない日：", dropped(i).map(md).join("・"), "。"].join("") : "",
    i.pair.used.provisional.length ? "速報値を含みます。" : "",
  ].join("");

/** 札のいちばん上の一言（12/19 渡辺さん「何を伝えたいか、だからこう表現する」）：数を入れず、伝えたいこと（少ない・多い）だけを言う。
 *  欠けのあるときは「比べられた日では」と限る（MR-01）。leadWord は太字にする語。主文（数の入った文）は読み上げに残す。 */
const leadOf = (i: MonthRainInput) => (whole(i) ? "今月は、前年より雨の日が" : "比べられた日では、前年より雨の日が");
/** 根拠の 1 行：欠けなし＝期間と相手、欠けあり＝比べた日と外した日の数。速報を含めば添える。 */
const scopeOf = (i: MonthRainInput) =>
  [
    whole(i) ? [span(i.plan.a), "、前年は同じ曜日の日"].join("") : ["比べられた ", String(i.pair.pairs), " 日（", String(i.pair.expected - i.pair.pairs), " 日は記録が無く外した）"].join(""),
    i.pair.used.provisional.length ? "・速報値を含む" : "",
  ].join("");

const rule = (id: string, conditions: Cond[], text: string, word: "少ない" | "多い"): WordRule<MonthRainInput> => ({
  version: 1,
  mainIndicator: "period.rainDays",
  id,
  conditions,
  forms: forms(text),
  formOf,
  evidence,
  tests: ["test/words/month-rain-days.test.ts"],
  fallbackIds: [],
  bind: (i) => ({ a: i.pair.a, b: i.pair.b, pairs: i.pair.pairs }),
  parts: (i) => ({ lead: leadOf(i), leadWord: word, scope: scopeOf(i), note: noteOf(i), basis: basisOf(i), speech: speechOf(i) }),
});

export const MONTH_RAIN_WORDS: readonly WordRule<MonthRainInput>[] = [
  rule("rainDays.month.fewer", [...SAME, WHOLE, FEWER], "今月、雨が降ったのはまだ {a} 日。前年の同じころは {b} 日でした", "少ない"),
  rule("rainDays.month.more", [...SAME, WHOLE, MORE], "今月はもう {a} 日雨が降りました。前年の同じころは {b} 日でした", "多い"),
  // 欠けのあるときの言い方（縮退先、MR-01）：組の数を月全体の数と言わない。
  rule("rainDays.pairs.fewer", [...SAME, PART, FEWER], "比べられた {pairs} 日では、雨の日は今年 {a} 日、前年 {b} 日でした", "少ない"),
  rule("rainDays.pairs.more", [...SAME, PART, MORE], "比べられた {pairs} 日では、雨の日は今年 {a} 日、前年 {b} 日でした", "多い"),
];
export const MONTH_RAIN_BY_ID: ReadonlyMap<string, WordRule<MonthRainInput>> = new Map(MONTH_RAIN_WORDS.map((r) => [r.id, r]));
export const MONTH_RAIN_MAIN: readonly string[] = MONTH_RAIN_WORDS.map((r) => r.id);
