// きのうの振り返りの材料に入れる「型の事実」（docs/lookback.md 9-2章「WPE の型を使う」）。
// 計算はアプリの正本（shared/claims・shared/wpe・shared/words）を呼ぶだけで、ここでは数えない・判定しない。
// 型が「分からない」と返した物は、わけを付けてそのまま出す（言わない物を黙って落とさない）。
// 渡してよいのはその日までの値だけ（後の日を混ぜない）。後の日の行が混ざっていたら止まる。
import { dayValueClaim } from "../shared/claims/day";
import { FLOW_LOOKBACK, flowStateOf } from "../shared/claims/dayFlow";
import { dayRangeOf } from "../shared/claims/dayRange";
import { type FlowDay, flowEdgeOf } from "../shared/claims/flowInput";
import { mostKindStateOf } from "../shared/claims/mostKind";
import { MONTH_LINES, monthDaysOf, type MonthDaysLine, type MonthDryRunClaim, monthDryRunOf, type MonthLineId } from "../shared/claims/monthDays";
import { DRY_DROP, NORTH_DRY_BASE, type NorthDryClaim, northDryOf } from "../shared/claims/northDry";
import { type EveningFall, type HourDiffClaim, type HourDiffItem, hourDiffOf, type HourSide, NIGHT_FALL, type NightFallClaim, nightFallOf } from "../shared/claims/prevHours";
import { type DayValue, RANK_TOP, type RankList, topOf } from "../shared/claims/recentRank";
import { RAIN_RANGE_HALF, type RainRangeClaim, type RainStep, rainRangeOf } from "../shared/claims/rainRange";
import { rainShapeOf } from "../shared/claims/rainShape";
import { type RecentMean, SAME_SEASON_FROM, SAME_SEASON_HALF, SAME_SEASON_TOP, type SameSeasonClaim, type SameSeasonItem, sameSeasonOf } from "../shared/claims/sameSeason";
import { AGO_MIN, FIRST_RUN, type FirstLineClaim, type FirstLineId, ORDER_TOP, seasonFirstOf } from "../shared/claims/seasonFirst";
import { seasonNormalsOf, seasonTempClaimOf } from "../shared/claims/seasonTemp";
import { type SeasonSpreadClaim, type SpreadStep, seasonSpreadOf } from "../shared/claims/seasonSpread";
import { dewMeanOf } from "../shared/dewMean";
import { type CountClaim, shareOf, shareStateOf } from "../shared/claims/share";
import { type SkyFlowClaim, type SkyForm, skyFlowOf } from "../shared/claims/skyFlow";
import { type EdgeItem, edgeHoursOf, edgeTimeOf, type EdgeTimeClaim, type RainMarksClaim, rainMarksOf, type SunMarksClaim, sunMarksOf, tenNumber, type TenRow, tenRowOf, type TenSpan, WIND_RUN_MIN, type WindRunsClaim, windRunsOf, type WindSide } from "../shared/claims/tenMinutes";
import { type UsualTempClaim, usualTempClaimOf } from "../shared/claims/usualTemp";
import { addDays, daysBetween } from "../shared/dates";
import { DAY_KIND_NAME, DAY_KINDS, dayKindsOf, tallyKinds } from "../shared/dayKinds";
import { isFixedDay } from "../shared/fixed";
import { windDirName } from "../shared/ids/windDir";
import type { NormalsResponse } from "../shared/normals";
import { dateIn } from "../shared/seasonCalendar";
import { INS_BIT, type SeasonHistoryResponse } from "../shared/seasonHistory";
import type { SpreadItem } from "../shared/seasonSpread";
import type { WeatherRow } from "../shared/types";
import { seasonWeightOf } from "../shared/weight/seasonTemp";
import { usualWeightOf } from "../shared/weight/usualTemp";
import { MOST_KIND_BY_ID, MOST_KIND_MAIN } from "../shared/words/mostKind";
import { RAIN_LEAN_BY_ID, RAIN_LEAN_ORDER, RAIN_SHAPE_BY_ID } from "../shared/words/rainShape";
import { sayOneOf, type WordResult } from "../shared/words/rule";
import { SEASON_TEMP_BY_ID, SEASON_TEMP_MAIN } from "../shared/words/seasonTemp";
import { SHARE_BY_ID, SHARE_MAIN } from "../shared/words/share";
import { USUAL_TEMP_BY_ID, USUAL_TEMP_MAIN } from "../shared/words/usualTemp";
import { opName, run } from "../shared/wpe/op";
import { seriesFeatures } from "../shared/wpe/ops/features";
import { r1, standingRank } from "../shared/wpe/ops/standing";
import { tempChange } from "../shared/wpe/ops/tempChange";
import { type AggDay, aggregateOf, dayDeltaOf } from "../shared/wpe/publicPeriod";
import { seriesOfDayRows, seriesOfHours } from "../shared/wpe/series";
import type { Outcome } from "../shared/wpe/types";
import { feelFactOf } from "./lookback-feel-facts";
import { moveFactsOf } from "./lookback-move-facts";

export interface FactsInput {
  station: string;
  date: string;
  /** その日までの日ごとの行（古い順。前の月の 1 日から）。 */
  days: readonly WeatherRow[];
  /** その日と前の日の、1 時間ごとの行。 */
  hours: readonly WeatherRow[];
  /** 値を取った時刻（ミリ秒）。 */
  fetchedAt: number;
  /** 日ごとの平年値（無ければ null。季節の中の最高気温だけが使う）。 */
  normals: NormalsResponse | null;
  /** 1978 年からの、その日の前後の季節の日ごとの値（/api/season-history。取れなければ null）。後の日が入っていてもよい（読まない）。 */
  history?: readonly SeasonHistoryResponse[] | null;
  /** その日の 10 分ごとの表の行（lookback-around.mjs の tenOf の rows。raw は表の元の字。取れなければ null）。 */
  ten?: readonly { time: string; raw: { temp: string; humidity: string; rain: string; sunMin: string; direction: string } }[] | null;
  /** 日の最高・最低の、分までの時刻（同じく timesOf。取れなければ null）。 */
  times?: Partial<Record<EdgeItem, { at: string } | null>> | null;
  /** 前の日 17 時の 3 時間ごとの予報（取れなければ null）。 */
  threeHourly?: { temp: readonly { hour: number; v: number }[]; weather: readonly { hour: number; v: string }[] } | null;
}
/** 型の事実 1 つ。type は型の名前、ok でなければ why にわけ。said は言葉の層の文（言える文が無ければ無い）。 */
export type Fact = { type: string; of: string; from?: string } & ({ ok: true; claim: unknown; lower?: readonly string[]; upper?: readonly string[]; unknown?: unknown; said?: string[] } | { ok: false; why: string });

const jstMinute = (ms: number) => new Date(ms + 9 * 3_600_000).toISOString().slice(0, 16);
const saidOf = (...r: WordResult[]) => {
  const said = r.flatMap((x) => (x.kind === "accepted" ? [x.text] : []));
  return said.length ? { said } : {};
};
function factOf(type: string, of: string, o: Outcome, from?: string): Fact {
  const head = { type, of, ...(from ? { from } : {}) };
  if (!("finding" in o)) return { ...head, ok: false, why: `足りない（${JSON.stringify(o.short)}）` };
  const f = o.finding;
  return { ...head, ok: true, claim: f.claim, ...(f.lower?.length ? { lower: f.lower } : {}), ...(f.upper?.length ? { upper: f.upper } : {}), ...(f.unknown && Object.keys(f.unknown).length ? { unknown: f.unknown } : {}) };
}

/** 一日の形の呼び名（書く役が読む材料の印。画面の言葉ではない）。 */
const SKY_FORM_NAME: Record<SkyForm, string> = { same: "一日同じ", once: "一度変わる", back: "いったん変わって戻る", order: "順に変わる", many: "何度も変わる", unsettled: "定まらない", unknown: "分からない（記録の無い時刻がある）" };
const SKY_WHY = { station: "天気の記録の決まり方を確かめていない地点", forecast: "予報の行が混ざっている", noValue: "天気の記録が無い" } as const;
/**
 * 天気の移り変わりを、時刻の順の並びに。塊の中の短い変化は必ず添える
 * （夏の夕立は塊を切らずにここへ入る。高知の 5 年で 1mm 以上が 15 回、最大は 2025-09-10 の 2 時間 16.5mm）。
 */
function skyLineOf(c: Extract<SkyFlowClaim, { kind: "ok" }>): string[] {
  const hours = (p: { from: number; to: number }) => (p.from === p.to ? `${p.from}時` : `${p.from}〜${p.to}時`);
  const name = (k: (typeof c.parts)[number]["kind"]) => (k === "mixed" ? "入れ替わり" : DAY_KIND_NAME[k]);
  const weak = (p: { weak?: boolean | null }) => (p.weak ? ["0.5mm以上の1時間は無い"] : p.weak === null ? ["雨の量が分からない時間がある"] : []);
  const thunder = (p: { thunder: number[] }) => (p.thunder.length ? [`雷の記録${p.thunder.map((h) => `${h}時`).join("・")}`] : []);
  const noted = (head: string, notes: string[]) => (notes.length ? `${head}（${notes.join("、")}）` : head);
  const parts = c.parts.map((p) => ({ from: p.from, text: noted(`${name(p.kind)}${hours(p)}`, [...p.shorts.map((r) => `間に${name(r.kind)}${hours(r)}${weak(r).map((w) => `・${w}`).join("")}`), ...thunder(p), ...weak(p)]) }));
  const turns = c.turns.map((t) => ({ from: t.from, text: noted(`変わり目の${name(t.kind)}${hours(t)}`, [...thunder(t), ...weak(t)]) }));
  const missing = c.missing.map((h) => ({ from: h, text: `記録なし${h}時` }));
  return [...parts, ...turns, ...missing].sort((a, b) => a.from - b.from).map((x) => x.text);
}

/** 項目ごとの、順位の側の言い方と、数えた日の前置き（雨は 1mm 以上の日だけを数える）。 */
const SAME_SEASON_SAID: Readonly<Record<SameSeasonItem, { sides: readonly (readonly ["high" | "low", string])[]; among: (n: number) => string }>> = {
  max: { sides: [["high", "高い"], ["low", "低い"]], among: () => "" },
  min: { sides: [["high", "高い"], ["low", "低い"]], among: () => "" },
  rain: { sides: [["high", "多い"]], among: (n) => `1mm以上の雨の日${n}日のうち、` },
};
/** 「1978年から」の順位に添える、近い10年の平均（docs/lookback.md「この日の位置」）。 */
const recentText = (r: RecentMean | null, what: string, unit: string) => (r ? [`近い10年（${r.from}〜${r.to}年）の${what}の平均は${r.mean.toFixed(1)}${unit}${unit === "日" && r.mean >= 10 ? `（およそ${r.mean.toFixed(0)}日）` : ""}`] : []);
/** 1978 年からの前後 7 日の順位を、書く役が読む形に。言う線（SAME_SEASON_TOP）に入らない側は出さない。 */
function sameSeasonLines(c: Extract<SameSeasonClaim, { kind: "ok" }>): string[] {
  const gap = c.missing ? `（値の無い日が${c.missing}日あり、順位はその分下がるかもしれない）` : "";
  const { sides, among } = SAME_SEASON_SAID[c.item];
  const said = sides.flatMap(([k, word]) => {
    const { rank, years } = c[k];
    if (rank > SAME_SEASON_TOP) return [];
    const tie = c.same ? `に並ぶ（同じ値の日がほかに${c.same}日）` : "";
    return [`${among(c.n)}${word}方から${rank}番目${tie}。もっと${word}日があった年は、これまでの${c.years}年${years ? `のうち${years}年` : "に無い"}${gap}`];
  });
  return said.length ? [...said, ...recentText(c.recent, `前後${SAME_SEASON_HALF}日の${c.item === "max" ? "最高" : "最低"}気温`, "℃")] : said;
}
/** 季節の始まりの線の呼び名（書く役が読む材料の印。画面の言葉ではない）。 */
const FIRST_NAME: Record<FirstLineId, string> = { winterDay: "冬日（最低0℃未満）", min5: "最低5℃未満の日", max10: "最高10℃未満の日", summerDay: "夏日（最高25℃以上）", midsummerDay: "真夏日（最高30℃以上）", hotDay: "猛暑日（最高35℃以上）", min25: "最低25℃以上の日" };
/** 季節の始まりを、書く役が読む形に。この日に言えることが無い線は出さない。 */
function firstLinesOf(date: string, l: FirstLineClaim): string[] {
  if (!l.hit) return l.hit === null ? [`${FIRST_NAME[l.id]}かどうかは分からない（この日の値が無い）`] : [];
  const name = FIRST_NAME[l.id];
  const season = l.side === "warm" ? "今年" : ["12", "01", "02"].includes(date.slice(5, 7)) ? "今季（この冬）" : "今季";
  const out: string[] = [];
  if (l.first) {
    const o = l.order!;
    const same = o.same ? `（同じ月日の年がほかに${o.same}年）` : "";
    const left = o.left ? `（値の無い日があって比べていない年が${o.left}年）` : "";
    const rank = ([["早い", o.early], ["遅い", o.late]] as const).filter(([, n]) => n <= ORDER_TOP).map(([w, n]) => `。1978年からの${o.years}年の中で、${w}方から${n}番目${same}${left}`);
    out.push(`${name}は、${season}はじめて（${+l.from.slice(5, 7)}月1日から数えて）${rank.join("")}`);
  }
  if (l.firstRun) out.push(`${name}が${FIRST_RUN}日続いた。${FIRST_RUN}日続いたのは、${season}はじめて`);
  if (l.ago && l.ago.days >= AGO_MIN) out.push(`${name}は、${l.ago.days}日ぶり（前は${+l.ago.last.slice(5, 7)}月${+l.ago.last.slice(8)}日）`);
  if (l.first === null) out.push(`${name}が${season}はじめてかどうかは分からない（期間に値の無い日がある）`);
  return out;
}
/** 線の数（書く役が「5℃」の出どころとして指せるように、行ごとに添える）。 */
const lineOf = (id: MonthLineId): { cmp: string; limit: number } => {
  const { cmp, value } = MONTH_LINES.find((l) => l.id === id)!.th;
  return { cmp, limit: value };
};
/** 月の初めからの日数の線の呼び名（書く役が読む材料の印）。 */
const MONTH_LINE_NAME: Record<MonthLineId, string> = { ...FIRST_NAME, rainDay: "1mm以上の雨の日" };
/** 月の初めからの日数を、書く役が読む形に。1 日も無く、年どうしでも言えない線は出さない。 */
function monthLineOf(date: string, of: number, l: MonthDaysLine): string[] {
  const m = +date.slice(5, 7);
  if (!l.days) return [`${MONTH_LINE_NAME[l.id]}の数は分からない（${m}月に値の無い日がある）`];
  if (!l.days.length && !l.say) return [];
  const count = `${MONTH_LINE_NAME[l.id]}は、${m}月1日から${of}日までの${of}日間で${l.days.length}日${l.days.length ? `（${l.days.map((d) => +d.slice(8)).join("・")}日）` : ""}`;
  if (!l.say) return [count];
  const { same, years, left } = l.rank!;
  return [`${count}。${SAME_SEASON_FROM}年からの${years}年の、${m}月1日からの${of}日間の中で、${l.say === "high" ? "多い" : "少ない"}方から${l.rank![l.say]}番目${same ? `に並ぶ（同じ数の年がほかに${same}年）` : ""}${left ? `（値の無い日があって比べていない年が${left}年）` : ""}`, ...recentText(l.recent, `、${m}月1日から${of}日までの${of}日間の${MONTH_LINE_NAME[l.id]}`, "日")];
}
const NORTH_DRY_WHY = { station: "確かめていない地点", noValue: "使う時刻の値が無いか、昼の風の向きが決まらない", notSunny: "晴れ（日照6時間以上・雨0mm）が2日続いていない" } as const;
/** 晴れの続きの中で昼の風が北寄りに変わった日を、書く役が読む形に。風と露点は並べるだけで、わけにしない。 */
function northDryLines(c: Extract<NorthDryClaim, { kind: "ok" }>): string[] {
  const { turned, other } = NORTH_DRY_BASE;
  const { before, after, d } = c.dew;
  const moved = d === 0 ? "前の日と同じ" : `前の日より${Math.abs(d).toFixed(1)}℃${d < 0 ? "低い" : "高い"}`;
  const [from, to] = [NORTH_DRY_BASE.from, NORTH_DRY_BASE.to].map((m) => `${m.slice(0, 4)}年${+m.slice(5)}月`);
  return [
    `晴れが続く中で、昼（11〜13時）の風が${windDirName(c.wind.before)}から${windDirName(c.wind.after)}へ、北寄りに変わった。昼（12〜15時）の露点の平均は${before.toFixed(1)}℃から${after.toFixed(1)}℃で、${moved}`,
    `高知の${from}〜${to}では、晴れが2日以上続く中で昼の風が北寄りに変わった日は、${turned.n}日のうち${turned.dry}日で昼の露点が前の日より${DRY_DROP}℃以上下がった。ほかの晴れの続きの日は、${other.n}日のうち${other.dry}日`,
  ];
}
const NIGHT_FALL_WHY: Record<Extract<NightFallClaim, { kind: "none" }>["why"], string> = { noValue: `前の日もこの日も、${NIGHT_FALL.from}時か${NIGHT_FALL.to}時の気温が無い` };
const HOUR_DIFF_WHY: Record<Extract<HourDiffClaim, { kind: "none" }>["why"], string> = { noValue: "2日とも値のある時刻が無い" };
const HOUR_SIDE_NAME: Record<HourSide, string> = { low: "低い", high: "高い", same: "同じ", unknown: "分からない（値が無い）" };
const HOUR_DIFF_NAME: Record<HourDiffItem, string> = { temp: "気温", dew: "露点" };
const hoursText = (at: readonly number[]) => at.map((h) => `${h}時`).join("・");
/** 17時からの下がりを、書く役が読む形に。天気の記録は並べるだけで、わけにしない。 */
function nightFallLines(c: Extract<NightFallClaim, { kind: "ok" }>): string[] {
  const { from, to, until } = NIGHT_FALL;
  const moved = (d: number) => (d === 0 ? "変わらない" : `${Math.abs(d).toFixed(1)}℃${d > 0 ? "下がった" : "上がった"}`);
  const than = (d: number) => (d === 0 ? "と同じ" : `より${Math.abs(d).toFixed(1)}℃${d > 0 ? "低い" : "高い"}`);
  const evening = (day: string, e: EveningFall | null) => (e ? `${day}の${from}時${e.from.toFixed(1)}℃から${to}時${e.to.toFixed(1)}℃：${moved(e.d)}` : `${day}の${from}時から${to}時：分からない（値が無い）`);
  const sky = (day: string, e: EveningFall | null) => (e ? [`${day}は${[...DAY_KINDS.filter((k) => e.sky[k]).map((k) => `${DAY_KIND_NAME[k]}${e.sky[k]}回`), ...(e.unknown ? [`記録なし${e.unknown}回`] : [])].join("・")}`] : []);
  return [
    evening("前の日", c.before),
    c.low ? `この日の1〜${until}時の毎正時でいちばん低い値は${c.low.v.toFixed(1)}℃（${hoursText(c.low.at)}）：前の日の${to}時${than(c.low.d)}。前の日の${from}時${than(c.low.all)}` : `この日の1〜${until}時のいちばん低い値と、そこまでの下がり：分からない（値が無い時刻がある）`,
    evening("この日", c.after),
    `${from}時から${to}時の${to - from + 1}回の天気の記録：${[...sky("前の日", c.before), ...sky("この日", c.after)].join("、")}`,
  ];
}
/** 前の日の同じ時刻との差を、書く役が読む形に。24回の差そのものは JSON の d にある。 */
function hourDiffLines(c: Extract<HourDiffClaim, { kind: "ok" }>): string[] {
  const sides = (["low", "high", "same", "unknown"] as const).filter((k) => c.counts[k]).map((k) => `${HOUR_SIDE_NAME[k]}${c.counts[k]}回`);
  const spans = c.spans.map((s) => {
    const hours = s.from === s.to ? `${s.from}時` : `${s.from}〜${s.to}時`;
    const size = s.side === "same" || s.side === "unknown" ? "" : s.least === s.most ? `${s.most.toFixed(1)}℃` : `${s.least.toFixed(1)}〜${s.most.toFixed(1)}℃`;
    return `${hours}は${size}${HOUR_SIDE_NAME[s.side]}`;
  });
  const edges = ([["低い", c.lowest], ["高い", c.highest]] as const).flatMap(([word, e]) => (e ? [`${hoursText(e.at)}が${Math.abs(e.d).toFixed(1)}℃${word}`] : []));
  return [`前の日の同じ時刻より、24回のうち${sides.join("・")}`, `時刻の順：前の日の同じ時刻より、${spans.join("、")}`, ...(edges.length ? [`差がいちばん大きい時刻：${edges.join("、")}`] : [])];
}
const TEN_WHY: Record<Extract<RainMarksClaim, { kind: "none" }>["why"], string> = { rows: "10分ごとの表が取れていないか、144行そろっていない", noValue: "10分ごとの表に値が無い" };
const tenSpan = (s: TenSpan) => `${s.from}〜${s.to}`;
const tenGap = (unknown: number) => (unknown ? [`分からない（値が無い）10分が${unknown}回ある。続きはそこで切ってある`] : []);
/** 雨の記録の続きを、書く役が読む形に。 */
function rainMarkLines(c: Extract<RainMarksClaim, { kind: "ok" }>): string[] {
  const n = c.trace + (c.wet?.n ?? 0);
  if (!n) return ["10分ごとの雨の記録は1回も無い（0.5mmに届かない雨も無い）", ...tenGap(c.unknown)];
  return [
    `10分ごとの144回のうち、雨の記録は${n}回（0.5mmに届かない雨${c.trace}回・0.5mm以上${c.wet?.n ?? 0}回）`,
    `雨の記録が続いた所：${c.spans.map((s) => `${tenSpan(s)}（${s.n}回）`).join("、")}`,
    ...(c.wet ? [`0.5mm以上は${c.wet.from}〜${c.wet.to}のあいだの${c.wet.n}回で、合わせて${c.wet.mm.toFixed(1)}mm`] : []),
    ...tenGap(c.unknown),
  ];
}
/** 10 分に足りなかった所を 1 つずつ書くのは、この数まで（多い日は回数だけ。全部は JSON の short にある）。 */
const SHORT_LIST = 6;
/** 日が差した時間の続きを、書く役が読む形に。 */
function sunMarkLines(c: Extract<SunMarksClaim, { kind: "ok" }>): string[] {
  if (!c.n) return ["10分ごとの日照は、一日を通して0分", ...tenGap(c.unknown)];
  const short = c.spans.flatMap((s) => s.short);
  const least = short.length > SHORT_LIST ? `${short.length}回` : short.map((x) => `${x.to}までの10分は${x.min}分`).join("、");
  return [
    `日が差した10分は${c.n}回、合わせて${c.min}分`,
    `日が差した所：${c.spans.map((s) => `${tenSpan(s)}（${s.n}回・${s.min}分）`).join("、")}`,
    `そのうち10分に足りなかった所：${short.length ? least : "無い"}`,
    ...(c.longest?.length ? [`10分とも日が差した記録がいちばん長く続いた所：${c.longest.map((s) => `${tenSpan(s)}（${s.n}回）`).join("、")}`] : []),
    ...tenGap(c.unknown),
  ];
}
const WIND_SIDE_NAME: Record<WindSide, string> = { north: "北寄り", east: "東寄り", south: "南寄り", west: "西寄り" };
/** 風向の続きを、書く役が読む形に。 */
function windRunLines(c: Extract<WindRunsClaim, { kind: "ok" }>): string[] {
  const runs = c.runs.map((r) => `${tenSpan(r)}は${WIND_SIDE_NAME[r.side]}（${r.n}回：${r.dirs.map((d) => `${windDirName(d.id)}${d.n}`).join("・")}）`);
  return [runs.length ? `同じ寄りの風が1時間以上続いた所：${runs.join("、")}` : "同じ寄りの風が1時間以上続いた所は無い", ...(c.loose ? [`1時間以上の続きに入らない10分（静穏を含む）：${c.loose}回`] : []), ...tenGap(c.unknown)];
}
const EDGE_NAME: Record<EdgeItem, string> = { max: "最高気温", min: "最低気温" };
const EDGE_WHY: Record<Extract<EdgeTimeClaim, { kind: "none" }>["why"], string> = {
  noValue: "日の値が無い",
  noTime: "分までの時刻が無く、10分ごとの表にも日の値と同じ値が無い",
  midnight: "時刻が00:00で、その日の始まりか終わりか分からない",
  both: "10分ごとの表で、同じ値が時間帯の中と外の両方にある",
};
/** 最高・最低の時刻を、書く役が読む形に。 */
function edgeLine(c: Extract<EdgeTimeClaim, { kind: "ok" }>): string {
  const { from, to } = edgeHoursOf(c.item);
  const at = c.by === "minute" ? c.at.join("・") : `${c.at.join("・")}（10分ごとの表で、日の値と同じ値だった時刻）`;
  return `${EDGE_NAME[c.item]}${c.v.toFixed(1)}℃が出たのは${at}。気象庁の予報の${EDGE_NAME[c.item]}の時間帯（${from}〜${to}時）の${c.outside ? "外" : "中"}`;
}
/** 雨の無い日のいちばん長い続きを、書く役が読む形に。 */
function monthDryRunLine(c: Extract<MonthDryRunClaim, { kind: "ok" }>): string {
  const m = +c.date.slice(5, 7);
  const day = (d: string) => +d.slice(8);
  const span = c.runs.map((r) => (r.from === r.to ? `${day(r.from)}日` : `${day(r.from)}〜${day(r.to)}日`)).join("、");
  const head = `${m}月1日から${c.of}日までの${c.of}日間で、1mm以上の雨の無い日がいちばん長く続いたのは${c.n}日${c.n ? `（${span}）` : ""}`;
  if (!c.say) return head;
  const { same, years, left } = c.rank;
  return `${head}。この${c.n}日という長さは、${SAME_SEASON_FROM}年からの${years}年の、${m}月1日からの${c.of}日間のいちばん長い続きどうしを比べて、${c.say === "high" ? "長い" : "短い"}方から${c.rank[c.say]}番目${same ? `に並ぶ（同じ日数の年がほかに${same}年）` : ""}${left ? `（値の無い日があって比べていない年が${left}年）` : ""}${recentText(c.recent, `、${m}月1日から${c.of}日までの${c.of}日間のいちばん長い続き`, "日").map((x) => `。${x}`).join("")}`;
}
/** 月の中の順位に、上位の日付と値を添えるのは、この順位まで。 */
const MONTH_LIST_TOP = 3;
/** 表の元：言う側の上位の日付と値（この日には印）。言わない側は出さない（全部は JSON の top にある）。 */
const topLine = (word: string, days: readonly DayValue[], date: string, unit: string): string => `${word}方から：${days.map(([d, v]) => `${d.replaceAll("-", "/")} ${v.toFixed(1)}${unit}${d === date ? "（この日）" : ""}`).join("、")}`;
const topLines = (c: Pick<RankList, "high" | "low" | "top">, date: string, unit: string, sides: readonly (readonly ["high" | "low", string])[], top = RANK_TOP): { 上位?: string[] } => {
  const said = sides.filter(([k]) => c[k] <= top).map(([k, word]) => topLine(word, c.top[k], date, unit));
  return said.length ? { 上位: said } : {};
};
/** 最近 5 年の中の順位（where＝相手の日の呼び名）。どちらの側も線（RANK_TOP）に入らなければ、言わないと書く。 */
function recentRankLines(c: RankList, where: string, of: string, sides: readonly (readonly ["high" | "low", string])[]): string[] | string {
  const tie = c.same ? `に並ぶ（同じ値の日がほかに${c.same}日）` : "";
  const said = sides.filter(([k]) => c[k] <= RANK_TOP).map(([k, word]) => `${where}の${of}${c.n}日のうち、${word}方から${c[k]}番目${tie}`);
  return said.length ? said : `${RANK_TOP}番目までに入らない（何番目とは言わない）`;
}
const RAIN_SIDES = [["high", "多い"]] as const;
/** 相手の日の呼び名。「この時季」は前後 15 日だけに使い、幅の違う物は幅で呼ぶ（12/26 渡辺さん）。 */
const SEASON_WHERE = "最近5年のこの時季";
const RAIN_WHERE = `最近5年の前後${RAIN_RANGE_HALF}日`;
const SAME_SEASON_WHY = { station: "1978年からの表が無い地点", noValue: "その日の値が無い", history: "1978年からの表に無い日がある", dry: "雨の日（1mm以上）ではない" } as const;

/** 雨の日の中の位置の言い方（書く役が読む材料の印。画面の言葉ではない）。 */
const RAIN_STEP_NAME: Record<RainStep, string> = { less: "少ない方", middle: "真ん中あたり", more: "多い方", most: "とくに多い方" };
function rainRangeLines(c: Extract<RainRangeClaim, { kind: "ok" }>): string[] {
  const wet = `${RAIN_WHERE}の、1mm以上の雨の日は${c.every ? `およそ${c.every}日に1日（${c.days}日のうち${c.wet}日）` : `、${c.days}日のうち${c.wet}日`}`;
  if (!c.amount) return [wet];
  const { step, middle, most, over } = c.amount;
  return [wet, `${RAIN_WHERE}の雨の日の中では、${RAIN_STEP_NAME[step]}の量${over ? "（どの日よりも多い）" : ""}。雨の日の真ん中の半分は${r1(middle[0])}〜${r1(middle[1])}mm、多い方の1割は${r1(most)}mmより多い日`];
}
/** 寒暖差・日照・湿りの位置の言い方（書く役が読む材料の印。画面の言葉ではない）。 */
const SPREAD_NAME: Record<SpreadItem, { name: string; unit: string; low: string; high: string }> = {
  range: { name: "寒暖差", unit: "℃", low: "小さい方", high: "大きい方" },
  sun: { name: "日照", unit: "時間", low: "短い方", high: "長い方" },
  dew: { name: "空気の湿り（露点の一日の平均）", unit: "℃", low: "乾いた方", high: "湿った方" },
};
function spreadWord(item: SpreadItem, step: SpreadStep): string {
  const { low, high } = SPREAD_NAME[item];
  return { lowest: `とくに${low}`, low, middle: "真ん中あたり", high, highest: `とくに${high}` }[step];
}
function spreadLine(c: Extract<SeasonSpreadClaim, { kind: "ok" }>): string {
  const { unit, low, high } = SPREAD_NAME[c.item];
  if (c.zero) return `${SEASON_WHERE}の、日照が0時間の日は${c.zero.every ? `およそ${c.zero.every}日に1日（${c.days}日のうち${c.zero.n}日）` : `、${c.days}日のうち${c.zero.n}日`}`;
  const { step, middle, eight, ends, beyond } = c.place!;
  const edge = beyond ? `（${c.days}日のどの日よりも${(step === "lowest" ? low : high).slice(0, -1)}）` : "";
  return `${SEASON_WHERE}の中では、${spreadWord(c.item, step)}${edge}。この日 ${c.v.toFixed(1)}${unit}、真ん中の半分は${r1(middle[0]).toFixed(1)}〜${r1(middle[1]).toFixed(1)}${unit}、8割の日は${r1(eight[0]).toFixed(1)}〜${r1(eight[1]).toFixed(1)}${unit}、${c.days}日の端は${ends[0].toFixed(1)}と${ends[1].toFixed(1)}${unit}`;
}
/** 前の日の値と位置（続けて同じ側・大きく変わったのに同じ側、の日に、書く役が並べて読めるように）。 */
function eveLine(c: Extract<SeasonSpreadClaim, { kind: "ok" }>): string {
  const { unit } = SPREAD_NAME[c.item];
  return `前の日は${c.v.toFixed(1)}${unit}${c.place ? `で、${SEASON_WHERE}の中では${spreadWord(c.item, c.place.step)}` : ""}。位置は前の日との比べではないので、前の日より大きく変わっても同じ側になることがある`;
}
const USUAL_TEMP_WHY: Record<Extract<UsualTempClaim, { kind: "none" }>["why"], string> = {
  noValue: "その日の値が無い", target: "一日の値ではない", quality: "資料不足の値", guarantee: "観測でも予報でもない値", valueKind: "値の種類が合わない", noScale: "最近5年の表が無い地点", inTable: "表を作った期間の終わりまでの日（自分や後の日が表に混ざる）",
};
const RAIN_RANGE_WHY = { station: "最近5年の表が無い地点", noValue: "その日の雨の量が無い", inTable: "表を作った期間の終わりまでの日（自分や後の日が表に混ざる）" } as const;

/** この月のここまでの、10mm以上の雨の日の割合と、いちばん多かった天気。月の初めの日は、期間がその日だけなので文にしない。 */
function monthSharesOf(station: string, date: string, days: readonly AggDay[], now: string): Fact[] {
  const from = days[0]!.date;
  const span = { where: station, from, to: date };
  const meaning = "period.rain10Days";
  const share = { type: "shareOf", of: "この月のここまでの、10mm以上の雨の日の割合", from };
  const r = aggregateOf(meaning, station, days, { from, to: addDays(date, 1) }, { now });
  const f = r.result && "finding" in r.result ? r.result.finding : null;
  const count = f?.claim as CountClaim | undefined;
  const most = mostKindStateOf({ ...span, tally: tallyKinds(dayKindsOf(days)) });
  const { counts, unknownDays, expected } = most.tally;
  const kind = saidOf(sayOneOf(MOST_KIND_MAIN, MOST_KIND_BY_ID, most, { baseDate: date }));
  return [
    count
      ? { ...share, ok: true, claim: { ...count, ...shareOf(count) }, ...(from < date ? saidOf(sayOneOf(SHARE_MAIN, SHARE_BY_ID, shareStateOf({ ...span, meaning, count, provisional: r.facts?.provisional ?? [] }), { baseDate: date })) : {}) }
      : { ...share, ok: false, why: "why" in r.answer ? r.answer.why : "断られた" },
    // いちばんは、言葉の層が言えるときだけ文に出る。言えない日（7 日より短い・分からない日で決まらない）も、日数は出す
    { type: "tallyKinds", of: "この月のここまでの、昼の概況の初めの言葉で分けた天気の日数（文の無い日は、いちばんを言わない）", from, ok: true, claim: { ...Object.fromEntries(DAY_KINDS.map((k) => [DAY_KIND_NAME[k], counts[k]])), unknownDays, expected }, ...kind },
  ];
}

export function factsOf(x: FactsInput): Fact[] {
  const { station, date } = x;
  const late = [...x.days, ...x.hours].find((r) => r.date > date);
  if (late) throw new Error(`後の日（${late.date}）の値が混ざっている`);
  const next = addDays(date, 1);
  const now = jstMinute(x.fetchedAt);
  const today = now.slice(0, 10);
  const byDate = new Map(x.days.map((r) => [r.date, r]));
  const first = x.days[0]?.date ?? date;
  const month = `${date.slice(0, 7)}-01`;
  /** 期間の日を全部並べる（行の無い日は欠けのまま渡す）。 */
  const daysFrom = (from: string): AggDay[] => daysBetween(from, date).map((d) => ({ date: d, row: byDate.get(d) ?? null, fixed: isFixedDay(byDate.get(d), today), fetchedAt: x.fetchedAt }));
  const out: Fact[] = [];

  // 雨の降り方（後の日の行は渡さない：24 時まで降っていた日は「少なくとも24時まで」になる）
  const rain = rainShapeOf({ station, date, frame: { s: 0, e: 24 }, nowH: 24, rows: x.hours });
  out.push(
    rain.kind === "ok"
      ? { type: "rainShapeOf", of: "雨の降り方", ok: true, claim: rain, ...saidOf(sayOneOf([...RAIN_SHAPE_BY_ID.keys()], RAIN_SHAPE_BY_ID, rain, { baseDate: date }), sayOneOf(RAIN_LEAN_ORDER, RAIN_LEAN_BY_ID, rain, { baseDate: date })) }
      : { type: "rainShapeOf", of: "雨の降り方", ok: false, why: rain.why },
  );

  // 一日の中の天気の移り変わり（前の日の行は渡さない）
  const sky = skyFlowOf({ station, date, rows: x.hours.filter((r) => r.date === date) });
  const skyHead = { type: "skyFlowOf", of: "一日の中の天気の移り変わり（同じ空が3時間以上続いた所。時刻は1時間ごとの天気の記録の時刻で、一日の初めと終わりの空が前の日から・次の日へ続くかは見ていない。雨の降った時刻と量は、上の雨の降り方で書く）" };
  out.push(sky.kind === "ok" ? { ...skyHead, ok: true, claim: { ...sky, 形: SKY_FORM_NAME[sky.form], 並び: skyLineOf(sky) } } : { ...skyHead, ok: false, why: SKY_WHY[sky.why] });

  // 台帳の意味（shared/wpe/ledger.ts）で数える物
  const agg = (meaning: string, of: string, from: string) => {
    const r = aggregateOf(meaning, station, daysFrom(from), { from, to: next }, { now });
    out.push(r.result ? factOf(meaning, of, r.result, from) : { type: meaning, of, from, ok: false, why: "why" in r.answer ? r.answer.why : "断られた" });
  };
  for (const [k, name] of [["max", "最高気温"], ["min", "最低気温"]] as const) {
    const d = dayDeltaOf(`delta.${k}`, station, daysFrom(first), { from: date, to: next }, { now });
    const v = d.viewed;
    out.push(v && v.d !== null ? { type: `delta.${k}`, of: `${name}の前の日との差`, ok: true, claim: v } : { type: `delta.${k}`, of: `${name}の前の日との差`, ok: false, why: v && v.d === null ? v.why : "why" in d.answer ? d.answer.why : "分からない" });
  }
  agg("run.maxUp", "最高気温が前の日より上がった日の続き", first);
  agg("run.maxDown", "最高気温が前の日より下がった日の続き", first);
  agg("streak.dryDays", "1mm以上の雨が無い日の続き", first);
  agg("period.highestMax", "この月のここまででいちばん高い最高気温", month);
  agg("period.lowestMax", "この月のここまででいちばん低い最高気温", month);
  agg("period.lowestMin", "この月のここまででいちばん低い最低気温", month);
  out.push(...monthSharesOf(station, date, daysFrom(month), now));
  // この月のここまでの中の順位（日照は 0.1 時間の刻みで、同じ値の日が並びやすい）
  for (const [k, name, unit, high, low] of [["max", "最高気温", "℃", "高い", "低い"], ["min", "最低気温", "℃", "高い", "低い"], ["sun", "日照時間", "時間", "長い", "短い"]] as const) {
    const rows = daysFrom(month).map((d) => ({ date: d.date, row: d.row, fixed: d.fixed, fetchedAt: now }));
    const rank = factOf(opName(standingRank), `${name}の、この月のここまでの中の順位（high＝${high}方から・low＝${low}方から）`, run(standingRank, seriesOfDayRows(`day.${k}`, rows, { from: month, to: next }, { where: station }).series), month);
    if (rank.ok) {
      const c = rank.claim as { high: number; low: number };
      const top = topOf(rows.flatMap((r): DayValue[] => (typeof r.row?.[k] === "number" && r.row.quality[k] !== "insufficient" ? [[r.date, r1(r.row[k] as number)]] : [])));
      rank.claim = { ...c, ...topLines({ ...c, top }, date, unit, [["high", high], ["low", low]], MONTH_LIST_TOP) };
    }
    out.push(rank);
  }
  for (const [k, name] of [["max", "最高気温"], ["min", "最低気温"]] as const) {
    // 上がり下がりの流れ
    const flow = (d: string): FlowDay | undefined => {
      const r = byDate.get(d);
      if (!r) return undefined;
      return { station, item: k, date: d, v: typeof r[k] === "number" && r.quality[k] !== "insufficient" ? (r[k] as number) : null, digits: 1, how: "observed", of: "day" };
    };
    const edges = Array.from({ length: FLOW_LOOKBACK }, (_, i) => addDays(date, i + 1 - FLOW_LOOKBACK)).map((to) => flowEdgeOf(flow(addDays(to, -1)), flow(to), addDays(to, -1), to, "observed"));
    out.push({ type: "flowStateOf", of: `${name}の上がり下がりの流れ（前の${FLOW_LOOKBACK}日）`, ok: true, claim: flowStateOf(edges) });
  }

  // 1978 年からの前後 7 日で何番目か（前の月からの日ごとの行を先に、無い日は表から）
  const past = new Map<string, Record<"max" | "min", number | null> & { rain: number | null | undefined }>();
  for (const h of x.history ?? [])
    for (const { year, days } of h.years ?? [])
      for (const [md, max, min, , ins, rain] of days) past.set(dateIn(year, h.start, md)!, { max: ins & INS_BIT.max ? null : max, min: ins & INS_BIT.min ? null : min, rain: ins & INS_BIT.rain ? null : rain });
  for (const r of x.days) {
    const at = (k: "max" | "min" | "rain") => (typeof r[k] === "number" && r.quality[k] !== "insufficient" ? (r[k] as number) : null);
    past.set(r.date, { max: at("max"), min: at("min"), rain: at("rain") });
  }
  for (const [k, name] of [["max", "最高気温"], ["min", "最低気温"], ["rain", "雨の量"]] as const) {
    const head = { type: "sameSeasonOf", of: `${name}の、${SAME_SEASON_FROM}年からの前後${SAME_SEASON_HALF}日（年ごとの同じ月日の前後）の中の順位` };
    const c: SameSeasonClaim | null = x.history ? sameSeasonOf({ station, date, item: k, v: past.get(date)?.[k] ?? null, past: (d) => past.get(d)?.[k] }) : null;
    if (!c) out.push({ ...head, ok: false, why: "1978年からの表が取れていない" });
    else if (c.kind === "none") out.push({ ...head, ok: false, why: SAME_SEASON_WHY[c.why] });
    else {
      const lines = sameSeasonLines(c);
      out.push({ ...head, ok: true, claim: { ...c, 順位: lines.length ? lines : `${SAME_SEASON_TOP}番目までに入らない（何番目とは言わない）`, ...topLines({ ...c, high: c.high.rank, low: c.low.rank }, date, k === "rain" ? "mm" : "℃", k === "rain" ? RAIN_SIDES : [["high", "高い"], ["low", "低い"]]) } });
    }
  }
  const firstHead = { type: "seasonFirstOf", of: "季節の始まり（はじめて・はじめて3日続いた・14日以上ぶり）" };
  const f = x.history ? seasonFirstOf({ station, date, past: (d, k) => (d > date ? undefined : past.get(d)?.[k]) }) : null;
  if (!f) out.push({ ...firstHead, ok: false, why: "1978年からの表が取れていない" });
  else if (f.kind === "none") out.push({ ...firstHead, ok: false, why: SAME_SEASON_WHY[f.why] });
  else {
    const lines = f.lines.flatMap((l) => firstLinesOf(date, l));
    out.push({ ...firstHead, ok: true, claim: { lines: f.lines.map((l) => ({ ...l, ...lineOf(l.id) })), 言えること: lines.length ? lines : "この日に当たる物は無い" } });
  }

  // 月の初めからの日数と、1978 年からの同じ日数の中の順位（この月のここまでと、前の月の全部）
  for (const [d, what] of [[date, "この月のここまで"], [addDays(month, -1), "前の月の全部"]] as const) {
    const head = { type: "monthDaysOf", of: `${what}の、雨の日や冷えた日などの日数と、${SAME_SEASON_FROM}年からの同じ期間の中の順位` };
    const c = x.history ? monthDaysOf({ station, date: d, past: (p, k) => (p > date ? undefined : past.get(p)?.[k]) }) : null;
    if (!c) out.push({ ...head, ok: false, why: "1978年からの表が取れていない" });
    else if (c.kind === "none") out.push({ ...head, ok: false, why: SAME_SEASON_WHY[c.why] });
    else {
      const lines = c.lines.flatMap((l) => monthLineOf(d, c.of, l));
      out.push({ ...head, ok: true, claim: { ...c, lines: c.lines.map((l) => ({ ...l, ...lineOf(l.id) })), 言えること: lines.length ? lines : "当てはまる日は無い" } });
    }
    const runHead = { type: "monthDryRunOf", of: `${what}の、1mm以上の雨の無い日のいちばん長い続きと、${SAME_SEASON_FROM}年からの同じ期間の中の順位（前の月から続く分は入れない）` };
    const r = x.history ? monthDryRunOf({ station, date: d, past: (p) => (p > date ? undefined : past.get(p)?.rain) }) : null;
    out.push(!r ? { ...runHead, ok: false, why: "1978年からの表が取れていない" } : r.kind === "none" ? { ...runHead, ok: false, why: r.why === "noValue" ? "この月に雨の値の無い日がある" : SAME_SEASON_WHY[r.why] } : { ...runHead, ok: true, claim: { ...r, 言えること: monthDryRunLine(r) } });
  }

  // この時季としての段・季節の中の位置・寒暖差
  const row = byDate.get(date);
  if (row) {
    for (const k of ["max", "min"] as const) {
      const c = usualTempClaimOf(date, dayValueClaim(row, station, k));
      const of = `${k === "max" ? "最高" : "最低"}気温の、この時季の中の段`;
      out.push(c.kind === "ok" ? { type: "usualOf", of, ok: true, claim: { side: c.side, ...c.answer }, ...saidOf(sayOneOf(USUAL_TEMP_MAIN, USUAL_TEMP_BY_ID, { ...c, weight: usualWeightOf(c) }, { baseDate: date })) } : { type: "usualOf", of, ok: false, why: USUAL_TEMP_WHY[c.why] });
    }
    const rr = rainRangeOf({ station, date, v: typeof row.rain === "number" ? row.rain : null });
    const rrHead = { type: "rainRangeOf", of: "雨の、最近5年の前後30日（年ごとの同じ月日の前後）の中の位置" };
    out.push(rr.kind === "ok" ? { ...rrHead, ok: true, claim: { ...rr, 位置: rainRangeLines(rr), ...(rr.rank ? { 順位: recentRankLines(rr.rank, RAIN_WHERE, "1mm以上の雨の日", RAIN_SIDES), ...topLines(rr.rank, date, "mm", RAIN_SIDES) } : {}) } } : { ...rrHead, ok: false, why: RAIN_RANGE_WHY[rr.why] });
    const n = x.normals?.days ? seasonNormalsOf(station, x.normals.period ?? null, x.normals.days) : null;
    const s = seasonTempClaimOf(date, dayValueClaim(row, station, "max"), n);
    // 図のための並び（series）は日ごとの平年値なので、材料には入れない
    if (s.kind === "ok") {
      const { series: _, ...claim } = s;
      out.push({ type: "seasonTempClaimOf", of: "最高気温の、季節の中の位置", ok: true, claim, ...saidOf(sayOneOf(SEASON_TEMP_MAIN, SEASON_TEMP_BY_ID, { ...s, weight: seasonWeightOf(s) }, { baseDate: date })) });
    } else out.push({ type: "seasonTempClaimOf", of: "最高気温の、季節の中の位置", ok: false, why: !n || s.kind === "loading" ? "平年値が無い" : s.why });
    const num = (v: unknown) => (typeof v === "number" ? v : null);
    const range = dayRangeOf(num(row.max), num(row.min));
    out.push(range == null ? { type: "dayRangeOf", of: "一日の寒暖差", ok: false, why: "最高か最低が無い" } : { type: "dayRangeOf", of: "一日の寒暖差", ok: true, claim: { d: range } });
    const dewOf = (d: string) => dewMeanOf(x.hours.filter((r) => r.date === d).map((r) => num(r.dew)));
    const dew = dewOf(date);
    const dewBefore = dewOf(addDays(date, -1));
    const eve = addDays(date, -1);
    const before = byDate.get(eve);
    const eveOf = { range: dayRangeOf(num(before?.max), num(before?.min)), sun: num(before?.sun), dew: dewBefore };
    for (const [item, v] of [["range", range], ["sun", num(row.sun)], ["dew", dew]] as const) {
      const c = seasonSpreadOf({ station, date, item, v });
      const e = seasonSpreadOf({ station, date: eve, item, v: eveOf[item] });
      const { unit, low, high } = SPREAD_NAME[item];
      const sides = [["high", high.slice(0, -1)], ["low", low.slice(0, -1)]] as const;
      const head = { type: "seasonSpreadOf", of: `${SPREAD_NAME[item].name}の、最近5年のこの時季（同じ月日の前後15日）の中の位置（相手は表を作った5年の日で、今年のほかの日は入らない）` };
      out.push(c.kind === "ok" ? { ...head, ok: true, claim: { ...c, 位置: spreadLine(c), ...(e.kind === "ok" ? { 前の日の位置: eveLine(e) } : {}), ...(c.rank ? { 順位: recentRankLines(c.rank, SEASON_WHERE, "", sides), ...topLines(c.rank, date, unit, sides) } : {}) } } : { ...head, ok: false, why: { ...RAIN_RANGE_WHY, noValue: "その日の値が無いか、欠けた時刻がある" }[c.why] });
    }
    const dewHead = { type: "dewMeanOf", of: "空気の湿り（露点の一日の平均、℃）と、前の日との差" };
    out.push(dew === null || dewBefore === null ? { ...dewHead, ok: false, why: "その日か前の日に、露点の欠けた時刻がある" } : { ...dewHead, ok: true, claim: { v: dew, before: dewBefore, d: r1(dew - dewBefore) } });
  } else out.push({ type: "usualOf", of: "この時季の中の段", ok: false, why: "その日の行が無い" });

  // 晴れの続きの中で、昼の風が北寄りに変わったか（前の日の行も使う）
  const nd = northDryOf({ station, date, rows: x.hours });
  const ndHead = { type: "northDryOf", of: "晴れが続く中で昼の風が北寄りに変わった日の、昼の露点（風が乾かしたとは言えない。2つを並べて書く）" };
  out.push(nd.kind === "ok" ? { ...ndHead, ok: true, claim: { ...nd, 言えること: nd.turned ? northDryLines(nd) : "昼の風は、北寄りに変わっていない" } } : { ...ndHead, ok: false, why: NORTH_DRY_WHY[nd.why] });

  // 夜の冷え方と、前の日の同じ時刻との差（前の日の行も使う）
  const nf = nightFallOf({ station, date, rows: x.hours });
  const nfHead = { type: "nightFallOf", of: `夜の冷え方（${NIGHT_FALL.from}時から${NIGHT_FALL.to}時、そのあと${NIGHT_FALL.until}時までの気温の下がり。毎正時の値。天気の記録は並べるだけで、冷えたわけとは言えない）` };
  out.push(nf.kind === "ok" ? { ...nfHead, ok: true, claim: { ...nf, 言えること: nightFallLines(nf) } } : { ...nfHead, ok: false, why: NIGHT_FALL_WHY[nf.why] });
  for (const item of ["temp", "dew"] as const) {
    const hd = hourDiffOf({ station, date, item, rows: x.hours });
    const hdHead = { type: "hourDiffOf", of: `${HOUR_DIFF_NAME[item]}の、前の日の同じ時刻との差（1〜24時の毎正時）` };
    out.push(hd.kind === "ok" ? { ...hdHead, ok: true, claim: { ...hd, 言えること: hourDiffLines(hd) } } : { ...hdHead, ok: false, why: HOUR_DIFF_WHY[hd.why] });
  }

  // 体感温度の、前の日の同じ時間との差と、いちばん効いた要因
  out.push(feelFactOf(station, date, x.hours));

  // 10 分ごとの表から：雨の記録・日が差した時間・風向の続きと、最高・最低が出た時刻
  const ten: TenRow[] = (x.ten ?? []).map((r) => tenRowOf({ time: r.time, temp: r.raw.temp, rain: r.raw.rain, sun: r.raw.sunMin, direction: r.raw.direction }));
  const TEN_CLOCK = "10分ごとの表。時刻は10分の始まりと終わりで、表の時刻は終わりの方";
  const tenFact = <C extends { kind: "ok" }>(type: string, of: string, c: C | { kind: "none"; why: keyof typeof TEN_WHY }, lines: (c: C) => string[]) =>
    out.push(c.kind === "ok" ? { type, of, ok: true, claim: { ...c, 言えること: lines(c) } } : { type, of, ok: false, why: TEN_WHY[c.why] });
  tenFact("rainMarksOf", `雨の始まり・終わり・回数（${TEN_CLOCK}）`, rainMarksOf(ten), rainMarkLines);
  tenFact("sunMarksOf", `日が差した時間と途切れた時間（${TEN_CLOCK}）`, sunMarksOf(ten), sunMarkLines);
  tenFact("windRunsOf", `風向の続きと変わった時刻（${TEN_CLOCK}。${WIND_RUN_MIN}回＝1時間から。北寄りは北西〜北東、南寄りは南東〜南西）`, windRunsOf(ten), windRunLines);
  const dayRow = byDate.get(date);
  for (const item of ["max", "min"] as const) {
    const v = dayRow?.[item];
    const e = edgeTimeOf({ item, v: typeof v === "number" && dayRow!.quality[item] !== "insufficient" ? v : null, minute: x.times?.[item]?.at ?? null, rows: ten });
    const head = { type: "edgeTimeOf", of: `${EDGE_NAME[item]}が出た時刻と、予報の時間帯` };
    out.push(e.kind === "ok" ? { ...head, ok: true, claim: { ...e, 言えること: edgeLine(e) } } : { ...head, ok: false, why: EDGE_WHY[e.why] });
  }

  // 露点の大きな動き・動かなかった時間・寒暖差と風の月の順位・3 時間ごとの予報と記録
  const dayNum = (d: string, k: string) => {
    const r = byDate.get(d);
    return typeof r?.[k] === "number" && r.quality[k] !== "insufficient" ? r1(r[k] as number) : null;
  };
  out.push(
    ...moveFactsOf({
      date,
      ten: (x.ten ?? []).map((r, i) => ({ ...ten[i]!, humidity: tenNumber(r.raw.humidity) })),
      hours: x.hours,
      valueOf: (item) => (d) => (item === "range" ? dayRangeOf(dayNum(d, "max"), dayNum(d, "min")) : dayNum(d, item)),
      threeHourly: x.threeHourly ?? null,
    }),
  );

  // 1 時間ごとの並びから
  const hourDays = [{ date, rows: x.hours.filter((r) => r.date === date) }];
  const frame = { from: `${date}T00:00`, to: `${next}T00:00` };
  const hours = (v: string) => seriesOfHours(v, hourDays, frame, { where: station, fetchedAt: now });
  out.push(factOf(opName(seriesFeatures), "1時間ごとの雨の特徴", run(seriesFeatures, hours("hour.rain"))));
  for (const win of [1, 3]) out.push(factOf(opName(tempChange), `気温の${win}時間の変化でいちばん大きい物（毎正時の値）`, run(tempChange, hours("hour.temp"), { win })));
  return out;
}
