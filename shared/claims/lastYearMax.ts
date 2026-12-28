// 去年のこの時期と比べる（12/19 渡辺さん「この時期、今日の最高気温は去年のいちばん低い最高気温を下回った」。統合審査の段 A）。
// 今日の最高気温を、去年の同じ日の前後 LAST_YEAR_HALF 日（31 日）の最高気温のいちばん低い値・いちばん高い値と比べる。
// どちらの側をどの確かさで言えるか（R-01 の順）も、ここが状態（now）として決める。文は言葉の層（shared/words/lastYearMax.ts）。
//
// 意味の契約（数-1）：
//   入力：今日の最高の主張（shared/claims/day.ts dayValueClaim、item max・帯なし）、地点、去年の窓の日々（AggDay、行の無い日も入れる）、
//         今日ここまでの観測の最高（予報の行のときだけ。src/data/observed.ts observedExtremes の max、無ければ null）。
//   窓：去年の同じ日（shared/prevYear.ts sameDateBack。今日が 2/29 なら去年の 2/28）の前後 LAST_YEAR_HALF 日、実際の日付で 31 日（lastYearWindow）。
//       日数は数えて決めた（research/last-year-max/results.md：±15 日で 1 年に下回る日 約 10.6 日・上回る日 約 20.5 日。月ごとの偏りと端の位置も数えた）。
//   期間の答えはここで WPE の入口（aggregateOf の period.lowestMax・period.highestMax）を呼んで作る（periodLow.ts と同じ：呼ぶ側が別の地点・
//     別の期間の答えを渡せない）。日々は窓の日を 1 日ずつ全部持つこと（欠けた日は行なしで）。
//   3 つの場合：
//     窓がそろった（31 日とも確定の観測）→ いちばん低い値・高い値は確定。比べる。
//     欠け・確定前・速報の日がある → 断る（gap）。去年の端が上限・下限になると「どの日よりも」と言えないため（統合審査 D1：全日そろったときだけ）。
//     今日の最高が無い・種類が違う → 断る。
//   値の刻み：両側とも見せる桁（0.1℃）の刻みの値だけ比べる。今日の値は表示の桁に丸めた値（今日のページの最高の札と同じ数、shared/wpe/ops/standing.ts r1）。
//     去年の値は観測の 0.1℃ の値で、刻みの外なら断る（grid）。だから等しい・上回る・下回るは見せる数のまま読める。等しいは「下回る・上回る」に入れない。
//   比べ（sideOf）：below＝いちばん低い値より低い、low＝ちょうど等しい、inside、high＝いちばん高い値と等しい、above＝より高い。
//   今日の値の種類：fixed（確定の観測か予報）・lower（今日ここまでの観測が予報に届いた、または締めの前の速報。日の最高はこれ以上）。
import { addDays, daysBetween } from "../dates";
import { sameDateBack } from "../prevYear";
import { roundJma } from "../numbers";
import { meaningOf } from "../wpe/ledger";
import { type AggDay, aggregateOf } from "../wpe/publicPeriod";
import type { Finding } from "../wpe/types";
import { r1 } from "../wpe/ops/standing";
import { CLAIM_DIGITS, type Claim } from "./types";

/** 去年の同じ日から前後に見る日数（窓は 2×15+1＝31 日）。 */
export const LAST_YEAR_HALF = 15;
export const LAST_YEAR_LOW = "period.lowestMax";
export const LAST_YEAR_HIGH = "period.highestMax";
/** 受ける演算（演算の版を上げたら、答えの形を確かめてから足す）。 */
const OPS_OK: readonly string[] = ["agg.extreme@2"];

/** 去年の同じ日（2/29 は去年の 2/28）と、その前後 LAST_YEAR_HALF 日の窓（to は含む）。 */
export function lastYearWindow(today: string): { center: string; from: string; to: string } {
  const center = sameDateBack(today) ?? `${+today.slice(0, 4) - 1}-02-28`;
  return { center, from: addDays(center, -LAST_YEAR_HALF), to: addDays(center, LAST_YEAR_HALF) };
}
/** 窓の日付（古い順、31 日）。 */
export const lastYearDates = (today: string): string[] => {
  const w = lastYearWindow(today);
  return daysBetween(w.from, w.to);
};

export type LastYearSide = "below" | "low" | "inside" | "high" | "above";
export interface LastYearEnd {
  v: number;
  /** その値の去年の日（古い順）。 */
  dates: readonly string[];
}

/** 言う向き（去年のどの日より低い・高い）と、確かさ（確定の観測・予報・今日ここまでの観測）。 */
export type LastYearPick = { side: "below" | "above"; form: "observed" | "forecast" | "soFar" };
/** 言葉と図が読む状態（主張の答えから決める）。 */
export interface LastYearNow {
  /** 去年の窓の全部の日の値を持っている。 */
  whole: boolean;
  /** 言う向きと確かさ。言わないなら null。 */
  pick: LastYearPick | null;
  /** 見せる今日の値と、その知り方。「すでに」はここまでの観測の値（予報の値ではない）。 */
  shown: { v: number; how: "soFar" | "forecast" | "day" };
  /** 比べる去年の端：値・いちばん古い日・ほかにもある日の数（無ければ null）。 */
  end: { v: number; date: string; others: number | null };
  /** 見せる今日の値が、去年の端の外へ出た幅（表示の桁、正の数）。 */
  gap: number | null;
}

export type LastYearMaxClaim =
  | {
      kind: "ok";
      today: string;
      station: string;
      window: { center: string; from: string; to: string };
      /** 今日の値（表示の桁）・種類・保証。soFar は「今日ここまで」の観測の印（予報の行に観測が届いた）。 */
      v: number;
      valueKind: "fixed" | "lower";
      guarantee: "observed" | "forecast";
      soFarMark: boolean;
      /** 今日ここまでの観測の最高（表示の桁）。予報の値のときだけ（観測の値のときは v がそれ）。 */
      soFar: number | null;
      low: LastYearEnd;
      high: LastYearEnd;
      side: LastYearSide;
      soFarSide: LastYearSide | null;
      /** 外へ出た幅（表示の桁、正の数）：below＝去年のいちばん低い値 − 今日、above＝今日 − いちばん高い値。soFarAbove はここまでの観測の分。外でなければ null。 */
      gap: { below: number | null; above: number | null; soFarAbove: number | null };
      /** 図に使う去年の日ごとの最高（WPE が使った値、古い順、31 日）。 */
      series: readonly { date: string; v: number }[];
      now: LastYearNow;
    }
  | { kind: "none"; code: "target" | "station" | "days" | "gap" | "grid" | "finding" | "refused"; why: string };

const onGrid = (v: number) => Number.isFinite(v) && roundJma(v, CLAIM_DIGITS.max) === v;
const findingOf = (r: ReturnType<typeof aggregateOf>["result"]): Finding | null => (r && "finding" in r ? r.finding : null);

/** 比べ（等しいは below・above に入れない）。 */
export function sideOf(v: number, low: number, high: number): LastYearSide {
  return v < low ? "below" : v === low ? "low" : v > high ? "above" : v === high ? "high" : "inside";
}

type LastYearRaw = Omit<Extract<LastYearMaxClaim, { kind: "ok" }>, "now">;
/**
 * 確かさの順で、言う向きと形を 1 つ選ぶ（R-01、どの組み合わせでも 0 か 1）。
 *   確定の観測        → そのまま。
 *   予報（＋ここまで）：高い側は、ここまでの観測がすでに去年のいちばん高い値を超えていれば soFar、まだなら forecast。
 *                       低い側は、ここまでの観測が去年のいちばん低い値以上なら言わない（日の最高はもう下回れない）。まだ下なら forecast。
 *   ここまでの観測が予報に届いた（lower・soFar の印）：高い側は soFar。低い側は、予報も観測以下なので forecast。
 *   締めの前の速報など、予報の無い lower：高い側だけ soFar。低い側は言わない（このあと上がりうる）。
 */
function pickOf(i: LastYearRaw): LastYearPick | null {
  if (i.guarantee === "observed" && i.valueKind === "fixed") return i.side === "below" || i.side === "above" ? { side: i.side, form: "observed" } : null;
  if (i.guarantee === "observed") {
    // lower：日の最高は v 以上。
    if (i.side === "above") return { side: "above", form: "soFar" };
    if (i.side === "below" && i.soFarMark) return { side: "below", form: "forecast" }; // 予報は観測以下（overlayObserved が観測に替えた）
    return null;
  }
  // 予報の値（ここまでの観測 soFar は予報より低い）。
  if (i.soFarSide === "above") return { side: "above", form: "soFar" };
  if (i.side === "above") return { side: "above", form: "forecast" };
  if (i.side === "below") return i.soFar != null && i.soFar >= i.low.v ? null : { side: "below", form: "forecast" };
  return null;
}
function withLastYearNow(i: LastYearRaw): Extract<LastYearMaxClaim, { kind: "ok" }> {
  const pick = pickOf(i);
  const below = pick?.side === "below";
  const already = pick?.form === "soFar" && i.guarantee === "forecast" && i.soFar != null;
  const end = below ? i.low : i.high;
  return {
    ...i,
    now: {
      whole: i.series.length === 2 * LAST_YEAR_HALF + 1,
      pick,
      shown: { v: already ? i.soFar! : i.v, how: pick?.form === "soFar" ? "soFar" : i.guarantee === "forecast" ? "forecast" : "day" },
      end: { v: end.v, date: end.dates[0]!, others: end.dates.length > 1 ? end.dates.length - 1 : null },
      gap: below ? i.gap.below : already ? i.gap.soFarAbove : i.gap.above,
    },
  };
}

export interface LastYearMaxInput {
  today: string;
  /** 今日の最高の主張（dayValueClaim(row, place, "max")）。 */
  target: Claim;
  place: string;
  /** 去年の窓の日々（lastYearDates の順に 1 日ずつ。行の無い日は row null）。 */
  days: readonly AggDay[];
  /** 今日ここまでの観測の最高（予報の行で観測がまだ予報に届かないとき。無ければ null）。 */
  soFar?: number | null;
  now?: string;
}

/** 今日の最高を、予報と観測のどちらとして読むか。日の値の保証は observed か forecast だけで、ほかは作られない（来たら前から観測の側に入れている）。 */
const SEEN_AS: Readonly<Record<Claim["guarantee"], "observed" | "forecast">> = { observed: "observed", forecast: "forecast", estimate: "observed", convention: "observed", computed: "observed" };

export function lastYearMaxClaimOf(p: LastYearMaxInput): LastYearMaxClaim {
  const no = (code: Extract<LastYearMaxClaim, { kind: "none" }>["code"], why: string): LastYearMaxClaim => ({ kind: "none", code, why });
  const t = p.target;
  const k = t.key;
  if (k.side !== "value" || k.item !== "max" || k.grain !== "day" || k.span.from !== p.today || k.span.to !== p.today || k.span.bands) return no("target", "対象が今日の最高（帯なし）の主張でない");
  if (k.place !== p.place) return no("station", `今日の地点 ${k.place} と去年の地点 ${p.place} が違う`);
  if (t.value.v == null || (t.value.kind !== "fixed" && t.value.kind !== "lower")) return no("target", `今日の最高が無いか、種類が ${t.value.kind}`);
  const window = lastYearWindow(p.today);
  const want = daysBetween(window.from, window.to);
  const got = p.days.map((d) => d.date);
  if (got.length !== want.length || got.some((d, i) => d !== want[i])) return no("days", `日々が去年の窓（${window.from}〜${window.to}、${want.length} 日）を 1 日ずつ持っていない（${got.length} 日）`);
  const off = p.days.find((d) => d.row != null && d.row.date !== d.date);
  if (off) return no("days", `${off.date} の入れ物に ${off.row!.date} の行が入っている`);

  const frame = { from: window.from, to: addDays(window.to, 1) };
  const ends: LastYearEnd[] = [];
  let used: Finding["evidence"] = [];
  for (const id of [LAST_YEAR_LOW, LAST_YEAR_HIGH]) {
    const m = meaningOf(id)!;
    const a = aggregateOf(m.id, p.place, p.days, frame, p.now ? { now: p.now } : {});
    if (!a.answer.ok) return no("refused", a.answer.why);
    const f = findingOf(a.result);
    if (!f) return no("gap", "去年の窓に使える日が無い");
    if (f.op !== m.op || !OPS_OK.includes(f.op) || f.var.id !== "day.max" || f.var.origin !== "obs" || f.params.lowest !== (id === LAST_YEAR_LOW ? 1 : 0)) return no("finding", `答えの形が受ける物でない（${f.op}・${f.var.id}）`);
    const c = f.claim as { v: number; unknownDays: number; limited: number; expected: number; used: number };
    if (c.unknownDays > 0 || c.limited > 0 || f.upper?.length || f.lower?.length || f.estimated?.length || c.used !== want.length) return no("gap", `去年の窓に使えない日か速報の日がある（使えた ${c.used} 日／${want.length} 日）`);
    if (typeof c.v !== "number" || !onGrid(c.v)) return no("grid", `去年の値 ${c.v} が 0.1℃ の刻みでない`);
    used = f.evidence;
    const hits = f.evidence.filter((e) => e.v === c.v).map((e) => e.t.slice(0, 10)).sort();
    ends.push({ v: c.v, dates: hits });
  }
  const [low, high] = ends as [LastYearEnd, LastYearEnd];
  const series = [...used].map((e) => ({ date: e.t.slice(0, 10), v: e.v })).sort((a, b) => (a.date < b.date ? -1 : 1));
  if (series.length !== want.length || series.some((s) => !onGrid(s.v))) return no("grid", "去年の日の値に 0.1℃ の刻みでない値がある");

  const v = r1(t.value.v);
  const guarantee = SEEN_AS[t.guarantee];
  const soFar = guarantee === "forecast" && typeof p.soFar === "number" && Number.isFinite(p.soFar) ? r1(p.soFar) : null;
  return withLastYearNow({
    kind: "ok",
    today: p.today,
    station: p.place,
    window,
    v,
    valueKind: t.value.kind,
    guarantee,
    soFarMark: t.marks.soFar === true,
    soFar,
    low,
    high,
    side: sideOf(v, low.v, high.v),
    soFarSide: soFar == null ? null : sideOf(soFar, low.v, high.v),
    // 差は丸めの正本で桁にそろえる（両側とも 0.1℃ の刻みの上なので、丸める前の差と同じ。浮動小数の誤差を残さない）。
    gap: {
      below: v < low.v ? roundJma(low.v - v, CLAIM_DIGITS.max) : null,
      above: v > high.v ? roundJma(v - high.v, CLAIM_DIGITS.max) : null,
      soFarAbove: soFar != null && soFar > high.v ? roundJma(soFar - high.v, CLAIM_DIGITS.max) : null,
    },
    series,
  });
}
