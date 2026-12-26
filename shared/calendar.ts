// 暦の決まりの入口（うるう日 2/29。12/10 渡辺さん「記録は暦で、季節は連続で」、設計審査 L-01〜L-16）。
//
// 段 1（移すだけ）：今ある 2/29 の扱いを、ここ 1 か所に集める。動きは変えない。意味を変えるのは段 2・3・4（別の PR）。
//
// 正本の分担（審査 L-10）：
// - shared/prevYear.ts：前年のどの日と比べるか（同じ曜日の 364 日前、同じ日付、年の概要の組）。ここはそれを読む。
// - ここ（shared/calendar.ts）：数ごとの比べの登録（下の表）と、ほかの年の同じ期間の当て方（ここ5年）、
//   季節の比べで 2/29 を寄せる日付の計算。
// - ここ5年の定義（重み・採る条件・leapDay 欄）の正本は shared/wpe/reference.ts の REF_RECENT5。段 1 では触らない（審査 L-07）。
import { addDays } from "./dates";
import { sameRangeBack, yearsBack } from "./prevYear";

/**
 * 比べの種類（審査 L-11）。
 * - boxes：暦の箱どうし（年・月まるごとの合計・平均・日数）。2/29 は箱に入れ、長さが違ってよい（段 2・3 で入れる。今は外している所がある）。
 * - dayPairs：1 日ずつの組（364 日前、比べる画面、選んだ日々）。2/29 は相手の無い日になりうる。
 * - seasonLine：季節の線（平年の幅・立ち位置、似た条件の日）。2/29 は自分の位置を持つか、前後に寄せる。
 * - outside：日数で数える窓（直近 N 日）。暦の決まりの外。
 */
export type CompareKind = "boxes" | "dayPairs" | "seasonLine" | "outside";

export interface CalendarEntry {
  /** 何の数か。 */
  what: string;
  kind: CompareKind;
  /** どこで計算しているか。 */
  where: string;
  /** 今の 2/29 の扱い（段 1 の時点）。 */
  leapNow: string;
  /** 変える段（設計の段 2〜4）。変えないなら null。 */
  stage: 2 | 3 | 4 | null;
}

/** 比べの登録（設計審査の 3 章の表と L-01 の 6 か所）。段を進めたら leapNow と stage を書き換える。 */
export const CALENDAR_REGISTRY: readonly CalendarEntry[] = [
  { what: "年の概要の前年差・前年の列・冬日と嵐の差・肌感・冒頭の文・取りに行く日", kind: "boxes", where: "src/ui/YearReview.tsx（shared/prevYear.ts の sameDatePairs）", leapNow: "暦どおりの期間（366 日と 365 日）。同じ日付どうしの組に、2/29 を値があれば足す（段 2、12/10）", stage: null },
  { what: "ここ5年（月・年まるごと、途中まで）", kind: "boxes", where: "shared/recent.ts（recentCompare）", leapNow: "各年の同じ期間の暦の日すべて（ref.recent5@3、段 3、12/10）", stage: null },
  { what: "ここ5年（選んだ日々）", kind: "dayPairs", where: "shared/recent.ts（recentCompare）", leapNow: "1 日ずつ同じ月日。2/29 は相手の無い年があるので外し、注で言う", stage: null },
  { what: "年の概要の月ごとの 2 月", kind: "boxes", where: "src/ui/YearReview.tsx（monthDaysOf）", leapNow: "暦の 2 月どうし。日数が違えば棒グラフの注に日数と 2/29 の値（段 4、12/10）", stage: null },
  { what: "月の概要の前年差・旬・曜日", kind: "dayPairs", where: "shared/prevYear.ts（sameWeekdayBack）", leapNow: "364 日前。2/29 にも相手がある", stage: null },
  { what: "比べる画面の前年の同じ日付・同じ曜日", kind: "dayPairs", where: "shared/prevYear.ts（prevYearCompare）", leapNow: "同じ日付は 2/29 に相手なし（見ている側の値は出す）。同じ曜日は 364 日前", stage: null },
  { what: "平年の幅・立ち位置", kind: "seasonLine", where: "shared/normalSpread.ts・shared/wpe/ops/standing.ts・shared/normals.ts", leapNow: "366 日。2/29 は気象庁の表の 2/29 の行と、自分の 31 日窓", stage: null },
  { what: "似た条件の日", kind: "seasonLine", where: "shared/conditions.ts（sameDateBack → foldLeapDayYearsBack）", leapNow: "2/29 の中心は前の年の 2/28 に寄せる（半日のずれ）", stage: null },
  { what: "1978年からの前後7日の順位", kind: "seasonLine", where: "shared/claims/sameSeason.ts（foldLeapDayYearsBack）", leapNow: "2/29 の中心は、その年に無ければ 2/28 に寄せる。窓の中の 2/29 は値があれば数える", stage: null },
  { what: "立ち位置の 1 か月・3 か月の順位、比べの「1年」（365 日）、肌感の 30 日平均", kind: "outside", where: "TempStanding・HistoryCompareBoard・肌感", leapNow: "日数で数える", stage: null },
];

/** 2/29 か。 */
/** 相手の無い日を足したと画面で言うときの日付の文字（「364日と2/29で」、src/claimWords.ts）。 */
export const LEAP_DAY_TEXT = "2/29";
export const isLeapDay = (d: string): boolean => d.slice(5) === "02-29";

/** 2/29 を外した日々（ここ5年の比べる日。REF_RECENT5 の leapDay が "exclude" のとき）。 */
export const withoutLeapDay = (days: readonly string[]): string[] => days.filter((d) => !isLeapDay(d));

/** とびの無い日々か（1 日ずつ続いている。月・年まるごと、途中まで）。 */
export const isContiguous = (days: readonly string[]): boolean => days.every((d, i) => i === 0 || addDays(days[i - 1], 1) === d);

/**
 * ここ5年の当て方（REF_RECENT5 の leapDay）。"calendar"（@3、暦の決まり 段 3・審査 L-02）：とびの無い日々は暦の箱どうし、
 * とびのある日々（選んだ日）は 1 日ずつの組。"exclude"（@2 まで）：どちらも 2/29 を外して 1 日ずつ。
 */
export type RecentLeap = "calendar" | "exclude";

/** ここ5年の比べる日（見ている側）から、2/29 を外すか。暦の箱（とびの無い日々）なら外さない。 */
export const recentOwnDays = (done: readonly string[], mode: RecentLeap): string[] => (mode === "calendar" && isContiguous(done) ? [...done] : withoutLeapDay(done));

/**
 * ここ5年の、k 年前の同じ期間の日（審査 L-02）。
 * - 暦の箱（mode "calendar" で、とびの無い日々）：k 年前の同じ期間の暦の日すべて（sameRangeBack：その年に 2/29 があれば入る。
 *   終わりが月の末日なら、その年の月の末日まで）。年ごとに日数が違ってよい（366 日と 365 日、29 日と 28 日）。
 * - 1 日ずつの組（とびのある日々、または "exclude"）：1 日ずつ k 年前の同じ月日。2/29 は相手の無い年があるので外す。
 */
export function recentDaysBack(days: readonly string[], k: number, mode: RecentLeap = "exclude"): string[] {
  if (mode === "calendar" && isContiguous(days)) return sameRangeBack(days, k);
  return withoutLeapDay(days).map((d) => yearsBack(d, k));
}

/** 1 日あたりに直す期間か（REF の items.perDay、段 3c）："feb-and-early-year" は 2 月の中の日々、または 1/1 から 3/31 までの日々。 */
export function perDayPeriod(rule: "feb-and-early-year" | undefined, days: readonly string[]): boolean {
  if (!rule || !days.length) return false;
  const [first, last] = [days[0], days[days.length - 1]];
  const inFeb = days.every((d) => d.slice(5, 7) === "02");
  return inFeb || (first.slice(5) === "01-01" && last.slice(5) <= "03-31");
}

/** ここ5年のために取りに行く日（月・年の概要）：比べに使う日と同じ当て方（暦に無い日 "2023-02-29" は並ばない）。 */
export const recentFetchDays = (days: readonly string[], years: number, mode: RecentLeap = "exclude"): string[] =>
  Array.from({ length: years }, (_, i) => recentDaysBack(days, i + 1, mode)).flat();

/** 季節の比べ（似た条件の日）：`years` 年前の同じ月日。2/29 は、その年に無ければ 2/28 に寄せる（shared/conditions.ts から移した）。 */
export function foldLeapDayYearsBack(day: string, years: number): string {
  const [y, m, d] = day.split("-").map(Number);
  const target = new Date(Date.UTC(y - years, m - 1, d));
  if (target.getUTCMonth() !== m - 1) target.setUTCDate(0);
  return target.toISOString().slice(0, 10);
}
