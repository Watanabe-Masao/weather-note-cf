// 今月の雨の日の札（12/19 渡辺さん S1、外部設計レビュー 第 2 版 MR-01〜11）：今月の 1 日〜昨日の雨の日（日降水量 1 mm 以上）の数を、
// 前年の同じ曜日の日々（364 日前、月の概要と同じ比べ方の計画）と、組でそろえて比べる。主張は公開の入口 pairDiffOf（period.rainDays）の答え。
// 数は組の上の a・b（両側から同じ日を外すので、比べた日どうしでは確定の数）。単独の月の数（下限）は使わない（MR-01：組の数を月全体の数と言わない）。
// 欠けの無いときと、あるときで主文を分ける（欠けのあるときは「比べられた N 日では」と主文で限る）。比べられた日の数と差の大きさの線は、重さの層（shared/weight/monthRain.ts）が決める。
// 降った量（12/28 渡辺さん 案A）：主文は雨の日の数を先に言い、日数の差が線に届かない日だけ、量の差で言う（主文はいつも 1 つ）。札の一言は両方を見る。
// 前年同曜日を使うのは月の概要の比べ方を保つため（MR-02。気象として最適だからではない）。前年の期間は計画の日から言う（1 日ずれと決めつけない）。
import type { MonthRainDay, MonthRainSum } from "../claims/monthRain";
import { type Said, say, sayNumber } from "../said";
import type { OnDay } from "../stated";
import type { MonthRainWeighed } from "../weight/monthRain";
import type { Weighed } from "../weighed";
import { type Condition, type FormKey, sayWeighed, type WordRule } from "./rule";
import type { Verdict } from "./verdict";

/** 主張の答えと、重さの段の名前（weight）。 */
export type MonthRainWordInput = MonthRainWeighed;
type I = MonthRainWordInput;

const yes = (b: boolean): Verdict => (b ? "satisfied" : "violated");
const md = (d: string): Said => say`${+d.slice(5, 7)}/${+d.slice(8, 10)}`;
const span = (s: { from: string; to: string }): Said => say`${md(s.from)}〜${md(s.to)}`;

type Cond = Condition<I>;
const c = (id: string, says: string, risks: string[], f: (i: I, base: string) => boolean): Cond => ({ id, says, risks, evaluate: (i, ctx) => yes(f(i, ctx.baseDate)) });
const SAME: Cond[] = [
  c("meaning", "主張は雨の日の数（period.rainDays、1 mm 以上）の組の差", ["K15"], (i) => i.meaning === "period.rainDays"),
  { id: "frame", says: "今年の日が基準日の月の 1 日から昨日まで、とびなく並ぶ（今日は数えない）", risks: ["K07", "K06"], evaluate: (i, ctx) => yes(i.now.base === ctx.baseDate) },
  c("partner", "前年の日がそれぞれ 364 日前（前年の同じ曜日、月の概要と同じ計画）", ["K15"], (i) => i.now.partner === "sameWeekday"),
  c("pairs", "比べられた日の数が、札の線（monthRain.pairs）以上", ["K05"], (i) => i.weight.enough),
  c("counted", "組の数が計画の日数と同じで、数えた日が日数と同じで、組にした日の中にある（図と読み上げが同じ答えを言う）", ["K15"], (i) => i.now.sound),
  c("complete", "使った日に、その日の途中で受け取った行が無い（途中の雨の量を数えない、MR-04）", ["K06"], (i) => i.partial.length === 0),
];
const FEWER = c("fewer", "前年より少なく、差の大きさが札の線（monthRain.diff）以上", ["K10"], (i) => i.now.way === "fewer" && i.weight.far);
const MORE = c("more", "前年より多く、差の大きさが札の線（monthRain.diff）以上", ["K10"], (i) => i.now.way === "more" && i.weight.far);
const NOT_DAYS = c("notDays", "雨の日の数では言えない（前年と同じか、差が札の線（monthRain.diff）に届かない）", ["K10"], (i) => i.now.way === "same" || !i.weight.far);
const LESS_MM = c("lessMm", "降った量が前年より少なく、差が札の線（monthRain.amountDiff・amountTimes）以上", ["K10"], (i) => i.now.amount?.way === "fewer" && i.weight.amountFar);
const MORE_MM = c("moreMm", "降った量が前年より多く、差が札の線（monthRain.amountDiff・amountTimes）以上", ["K10"], (i) => i.now.amount?.way === "more" && i.weight.amountFar);
const WHOLE = c("whole", "欠けた組が無い（比べた日が今月の 1 日〜昨日の全部）", ["K04"], (i) => i.now.kept === "all");
const PART = c("part", "欠けた組がある（主文を比べられた日に限る、MR-01）", ["K04"], (i) => i.now.kept === "part");

const PROV = "（速報値を含む）";
const forms = (t: string) => ({ observed: t, observedProvisional: [t, PROV].join("") });
const formOf = (i: I): FormKey => (i.pair.used.provisional.length ? "observedProvisional" : "observed");
const evidence = (i: I) => [`${i.meaning}@${i.where}:${i.now.span.a.from}..${i.now.span.a.to}`, "sameWeekday"];

/** 添える行：比べた期間（欠けがあれば外した日の数）。 */
const noteOf = ({ now, pair }: I): Said =>
  now.kept === "all" ? say`${span(now.span.a)} の ${pair.pairs} 日で比べています` : say`${span(now.span.a)} のうち ${now.left} 日は記録を比べられないので外しました`;
/** 根拠の行：前年の実際の期間（計画の日から。MR-02）。 */
const basisOf = ({ now: { span: s } }: I): Said => say`今年 ${span(s.a)} と、前年の同じ曜日 ${span(s.b)}（${+s.b.from.slice(0, 4)} 年）`;
const mmOf = (s: MonthRainSum): Said => say`${sayNumber(s.total, 1)} mm`;
/** 日付の並び：「12/3・12/9」。無ければ null。 */
const listOf = ([first, ...rest]: readonly string[]): Said | null => {
  if (!first) return null;
  const more = listOf(rest);
  return more ? say`${md(first)}・${more}` : md(first);
};
/** 読み上げ（図の代わり、MR-10）：降った日・外した日を同じ答えから。 */
const daysText = (ds: readonly string[]): Said => {
  const list = listOf(ds);
  return list ? say`${list} に降りました` : say`1 mm 以上の日はありませんでした`;
};
const speechOf = ({ now, pair }: I): Said => {
  const out = listOf(now.days.filter((d) => d.seen === null).map((d) => d.date));
  const rain = say`今年は ${daysText(pair.counted?.a ?? [])}。前年の同じ曜日は ${daysText(pair.counted?.b ?? [])}。`;
  const mm = now.amount ? say`${rain}降った量は、今年 ${mmOf(now.amount.a)}、前年 ${mmOf(now.amount.b)}。` : rain;
  const left = out ? say`${mm}比べられない日：${out}。` : mm;
  return pair.used.provisional.length ? say`${left}速報値を含みます。` : left;
};
/** 根拠の 1 行：欠けなし＝期間と相手、欠けあり＝比べた日と外した日の数。速報を含めば添える。 */
const scopeOf = ({ now, pair }: I): Said => {
  const t = now.kept === "all" ? say`${span(now.span.a)}、前年は同じ曜日の日` : say`比べられた ${pair.pairs} 日（${now.left} 日は記録が無く外した）`;
  return pair.used.provisional.length ? say`${t}・速報値を含む` : t;
};

/** 数えた日の 1 日。label は雨のしるしの読み上げ（図の aria-label に入れるので文字）、left は比べられず外した日の字（どちらか一方だけ）。 */
export interface MonthRainDaySaid {
  day: MonthRainDay;
  label: string | null;
  left: Said | null;
}
const rained = (yes: boolean) => (yes ? "雨" : "雨なし");
const dayOf = (day: MonthRainDay): MonthRainDaySaid => (day.seen ? { day, label: ["今年 ", rained(day.seen.a), "、前年 ", rained(day.seen.b)].join(""), left: null } : { day, label: null, left: say`外す` });

/** 主文のほかの、札の字。 */
export interface MonthRainCardSaid {
  /**
   * 札のいちばん上の一言（12/19 渡辺さん「何を伝えたいか、だからこう表現する」）：数を入れず、伝えたいこと（少ない・多い）だけを言う。
   * 雨の日と降った量が同じ向きなら 1 つにまとめ、逆なら両方の向きを言う。片方だけが線を越えた日は、その片方だけを言う。
   * 欠けのあるときは「比べられた日では」と限る（MR-01）。leadWord は太字にする語。主文（数の入った文）は読み上げに残す。
   */
  lead: Said;
  leadWord: Said;
  scope: Said;
  note: Said;
  basis: Said;
  speech: Said;
  /** しずくの列の左の日数。 */
  counts: { a: Said; b: Said };
  days: readonly MonthRainDaySaid[];
  /** 降った量を並べるときの 2 つの小見出し、棒の上の数と、棒の読み方。量を言えない日は null。 */
  amount: { daysHead: Said; head: Said; a: Said; b: Said; legend: Said; more: Said } | null;
}
type Way = "fewer" | "more";
const WAY: Readonly<Record<Way, Said>> = { fewer: say`少ない`, more: say`多い` };
/** 雨の日（外側）と量（内側）の向きの組：同じ向きなら 1 つにまとめる。終わりの語は量の向き。 */
const BOTH: Readonly<Record<Way, Readonly<Record<Way, Said>>>> = {
  fewer: { fewer: say`雨の日も量も`, more: say`雨の日は少ないが、量は` },
  more: { fewer: say`雨の日は多いが、量は`, more: say`雨の日も量も` },
};
const farWay = (way: Way | "same" | undefined, far: boolean): Way | null => (far && way && way !== "same" ? way : null);
/** 一言：雨の日（days）と降った量（mm）の、線を越えた向きから。どちらも越えなければ null。 */
function leadOf(i: I): Pick<MonthRainCardSaid, "lead" | "leadWord"> | null {
  const days = farWay(i.now.way, i.weight.far);
  const mm = farWay(i.now.amount?.way, i.weight.amountFar);
  const head = i.now.kept === "all" ? say`今月は、前年より` : say`比べられた日では、前年より`;
  if (days && mm) return { lead: say`${head}${BOTH[days][mm]}`, leadWord: WAY[mm] };
  if (days) return { lead: say`${head}雨の日が`, leadWord: WAY[days] };
  return mm && { lead: say`${head}降った量が`, leadWord: WAY[mm] };
}
/** 雨の日も量も、少ない・多いと言うほどの差が無ければ null。 */
export const monthRainCardSaid = (i: I): MonthRainCardSaid | null => {
  const lead = leadOf(i);
  const m = i.now.amount;
  return (
    lead && {
      ...lead,
      scope: scopeOf(i),
      note: noteOf(i),
      basis: basisOf(i),
      speech: speechOf(i),
      counts: { a: say`${i.pair.a} 日`, b: say`${i.pair.b} 日` },
      days: i.now.days.map(dayOf),
      amount: m && { daysHead: say`雨の日`, head: say`降った量`, a: mmOf(m.a), b: mmOf(m.b), legend: say`棒の区切り＝1 日ごとの量`, more: say`降った量は、1 mm に届かない日の雨も足した合計です。量のごく少ない日は、棒を区切らずに続けて描きます。` },
    }
  );
};

const rule = (id: string, conditions: Cond[], text: string, mainIndicator = "period.rainDays"): WordRule<I> => ({
  version: 1,
  mainIndicator,
  id,
  conditions,
  forms: forms(text),
  formOf,
  evidence,
  tests: ["test/words/month-rain-days.test.ts"],
  fallbackIds: [],
  bind: (i) => ({ a: i.pair.a, b: i.pair.b, pairs: i.pair.pairs, ...(i.now.amount ? { mmA: mmOf(i.now.amount.a), mmB: mmOf(i.now.amount.b) } : {}) }),
});

export const MONTH_RAIN_WORDS: readonly WordRule<I>[] = [
  rule("rainDays.month.fewer", [...SAME, WHOLE, FEWER], "今月、雨が降ったのはまだ {a} 日。前年の同じころは {b} 日でした"),
  rule("rainDays.month.more", [...SAME, WHOLE, MORE], "今月はもう {a} 日雨が降りました。前年の同じころは {b} 日でした"),
  // 欠けのあるときの言い方（縮退先、MR-01）：組の数を月全体の数と言わない。
  rule("rainDays.pairs.fewer", [...SAME, PART, FEWER], "比べられた {pairs} 日では、雨の日は今年 {a} 日、前年 {b} 日でした"),
  rule("rainDays.pairs.more", [...SAME, PART, MORE], "比べられた {pairs} 日では、雨の日は今年 {a} 日、前年 {b} 日でした"),
  // 雨の日の数では言えず、降った量だけが線を越えた日（12/28）。
  rule("rainTotal.month.fewer", [...SAME, WHOLE, NOT_DAYS, LESS_MM], "今月、降った雨はまだ {mmA}。前年の同じころは {mmB} でした", "period.rainTotal"),
  rule("rainTotal.month.more", [...SAME, WHOLE, NOT_DAYS, MORE_MM], "今月はもう {mmA} の雨が降りました。前年の同じころは {mmB} でした", "period.rainTotal"),
  rule("rainTotal.pairs.fewer", [...SAME, PART, NOT_DAYS, LESS_MM], "比べられた {pairs} 日では、降った量は今年 {mmA}、前年 {mmB} でした", "period.rainTotal"),
  rule("rainTotal.pairs.more", [...SAME, PART, NOT_DAYS, MORE_MM], "比べられた {pairs} 日では、降った量は今年 {mmA}、前年 {mmB} でした", "period.rainTotal"),
];
export const MONTH_RAIN_BY_ID: ReadonlyMap<string, WordRule<I>> = new Map(MONTH_RAIN_WORDS.map((r) => [r.id, r]));
export const MONTH_RAIN_MAIN: readonly string[] = MONTH_RAIN_WORDS.map((r) => r.id);

/** Worker の札の文：今月の雨の日の数と、前年の同じ曜日の日々の数。 */
export const monthRainSaid = (s: Weighed<OnDay<I>>): Said | null => sayWeighed(MONTH_RAIN_MAIN, MONTH_RAIN_BY_ID, s);
