// 期間のいちばん低い値との比べの主張（12/18 渡辺さん、カード「主張に比べの相手を 1 つ足す」。言葉の成立条件の共通仕様 第 3 版 10.4・W2-05）。
// 例：今日ここまでの最低 1.8℃ と、今冬（12/1〜12/17）のいちばん低い最低 1.2℃ の比べ。言葉の層（shared/words）は引き算しないので、
// 差・見せる差・確かめた日との関係はここで作る。画面にはつながない。
//
// 意味の契約（数-1）：
//   入力：対象の日の最低の主張（shared/claims/day.ts dayValueClaim、item min・帯なし）、地点、今冬の日々（AggDay、行の無い日も入れる）。
//   期間：「今冬」は shared/seasonCalendar.ts seasonOf の季節の初めの日から、対象の日の前の日まで（seasonLowFrame）。対象の日は期間に入れない。
//   期間の答えはここで WPE の入口（aggregateOf("period.lowestMin", 地点, 日々, frame)）を呼んで作る。呼んだ地点・期間・意味と答えが
//     離れないようにするため（R5-01：呼ぶ側が別の地点・別の期間の答えを渡せない）。日々は期間の日を 1 日ずつ全部持つこと（欠けた日は行なしで）。
//   受ける答え（R5-02、許した物だけ）：演算は意味の台帳の period.lowestMin のもの（今は agg.extreme@2）で、欄は最低、変数は day.min、
//     出どころは観測、いちばん低い値は確定か上限（推定・下限は断る）、値は有限。対象の日の保証は観測だけ（予報・推定・取り決めは断る）。
//   値の刻み（R5-04）：両側とも見せる桁（0.1℃）の刻みの値だけ比べる。刻みの外の値は丸めると差の保証が強まる（上限 1.80 と確定 1.26 の
//     見せる差 0.5 は、本当の差の上限 0.54 より小さい）ので断る。刻みの上の値では、見せる差＝丸める前の差。
//   差：対象の日 − 期間のいちばん低い値。分かっている程度は X1 の言い直しの表（shared/x1/question.ts diffKind）：
//       対象 確定 × 期間 確定 → 確定、対象 上限（今日ここまで・締めの前の速報）× 期間 確定 → 上限、
//       対象 確定 × 期間 上限（欠け・速報の日がある）→ 下限、上限 × 上限 → 不明。
//   確かめた日との関係（R5-05、conds.lowest.checked）：対象の日の値（今日ここまでなら今の観測値）と、期間の確かめた日のいちばん低い値の
//     大小。期間の候補に締めの前の速報の日（その日の本当の最低はもっと低いかもしれない）があれば unknown。欠けた日は「確かめた日」に入らない。
//   向き（answer.dir）：見せる差から（x1/claim.ts directionOf と同じ：確定は > = <、下限は > か >=、上限は < か <=、ほかは unknown）。
//   鍵（R5-03）：def に、対象の定義と版・期間の意味と版・その演算を入れる（どれかが変われば別の鍵）。比べの決まりの版は rev（PERIOD_LOW_REV）。
//   断る（値は unknown、conds.refused に code とわけ）：target・guarantee・frame・days（並び・入れ物と行の日のずれ）・grid・finding・kind・（WPE の断り）。
//   差の値（value.v）は見せる差と同じ数（刻みの上なので丸める前の差と等しい。浮動小数の誤差を残さない、R6-01）。
//   値の無いとき：対象の日が不明 → そのわけ、期間に使える日が無い → short。入口を通ったあとなら、どちらも採否を残す（R7-04）。
import { addDays, daysBetween } from "../dates";
import { seasonSoFarFrame } from "../seasonCalendar";
import { roundJma } from "../numbers";
import { meaningOf } from "../wpe/ledger";
import { type AggDay, aggregateOf } from "../wpe/publicPeriod";
import type { Finding } from "../wpe/types";
import { directionOf } from "../x1/claim";
import { diffKind, shownSide } from "../x1/question";
import { claimKeyText } from "./period";
import { CLAIM_DIGITS, type Claim, type ClaimConds, type ClaimKey } from "./types";

/** 定義の版（*.vsPeriodLowest）。差・見せる差・確かめた日との関係の作り方を変えたら上げる。 */
export const PERIOD_LOW_REV = 2;
/** 期間の意味（意味の台帳の id）。 */
export const PERIOD_LOW_MEANING = "period.lowestMin";
/** 受ける演算（R5-02）。演算の版を上げたら、答えの形を確かめてからここに足す。 */
const OPS_OK: readonly string[] = ["agg.extreme@2"];
const SOURCE = "期間のいちばん低い値との比べ（shared/claims/periodLow.ts。対象の日は shared/claims/day.ts、期間は意味 period.lowestMin を WPE の入口で）";

/** 今冬（その日を含む季節の初めの日から、その日の前の日まで）の frame。正本は shared/seasonCalendar.ts seasonSoFarFrame（R6-06・R7-01）。 */
export const seasonLowFrame = seasonSoFarFrame;

export interface PeriodLowInput {
  /** 対象の日の最低の主張（dayValueClaim(row, place, "min")）。 */
  target: Claim;
  place: string;
  /** 今冬の日々（seasonLowFrame の from から対象の日の前の日まで、1 日ずつ。行の無い日は row null）。 */
  days: readonly AggDay[];
  /** WPE の入口の今の時刻（ISO、分まで。aggregateOf の req.now。省けば時計から）。 */
  now?: string;
}

/** 見せる桁（0.1℃）の刻みの上の値か。 */
const onGrid = (v: number) => Number.isFinite(v) && roundJma(v, CLAIM_DIGITS.min) === v;
const finding = (r: ReturnType<typeof aggregateOf>["result"]): Finding | null => (r && "finding" in r ? r.finding : null);

/** 答えが受けてよい形か（演算・欄・変数・出どころ・保証・値）。言えないわけを返す。 */
export function lowestFindingWhy(f: Finding, op: string, target: string): string | null {
  if (f.op !== op || !OPS_OK.includes(f.op)) return `演算が受ける物でない（${f.op}）`;
  if (f.subject.key !== "min" || f.var.id !== "day.min") return `欄・変数が最低でない（${f.subject.key}・${f.var.id}）`;
  if (f.var.origin !== "obs") return `出どころが観測でない（${f.var.origin ?? "無し"}）`;
  if (f.params.lowest !== 1) return "いちばん低い値でない（lowest が 1 でない）";
  if (f.estimated?.includes("v") || f.lower?.includes("v")) return "いちばん低い値が推定か下限（確定か上限だけ受ける）";
  if (typeof f.claim.v !== "number" || !Number.isFinite(f.claim.v)) return "いちばん低い値が数でない";
  if (f.subject.to >= target) return `期間の最後の日 ${f.subject.to} が対象の日 ${target} より前でない`;
  return null;
}

/** 期間のいちばん低い値との比べ（差の主張）。言えないときも主張は作り、値は unknown とわけ。 */
export function periodLowDiffClaim(p: PeriodLowInput): Claim {
  const t = p.target;
  const date = t.key.span.from;
  const frame = seasonLowFrame(date);
  const m = meaningOf(PERIOD_LOW_MEANING)!;
  const key: ClaimKey = {
    place: p.place,
    item: "min",
    grain: "day",
    span: t.key.span,
    side: "diff",
    against: { from: frame.from, to: addDays(frame.to, -1) },
    partner: "periodLowest",
    def: `${t.key.def}@${t.key.rev}~${m.id}@${m.rev}:${m.op}`,
    rev: PERIOD_LOW_REV,
    rules: t.key.rules,
  };
  const request = { meaning: m.id, place: p.place, from: frame.from, to: frame.to, target: claimKeyText(t.key) };
  const base = { key, marks: t.marks, guarantee: t.guarantee, source: SOURCE } as const;
  const no = (why: NonNullable<Claim["value"]["why"]>, conds: ClaimConds, said: string): Claim => ({
    ...base,
    value: { kind: "unknown", v: null, unit: "℃", why },
    conds,
    answer: { dir: "unknown", why: said },
  });
  const refuse = (code: string, why: string) => no("refused", { refused: { code, why } }, why);

  const k = t.key;
  if (k.side !== "value" || k.item !== "min" || k.grain !== "day" || k.span.from !== k.span.to || k.span.bands || k.span.days) return refuse("target", "対象が 1 日の最低（帯なし）の主張でない");
  if (k.place !== p.place) return refuse("target", `対象の地点 ${k.place} と期間の地点 ${p.place} が違う`);
  if (t.guarantee !== "observed") return refuse("guarantee", `対象の日の最低の保証が観測でない（${t.guarantee}）`);
  if (frame.from >= frame.to) return refuse("frame", "期間が空（季節の初めの日）");
  const want = daysBetween(frame.from, addDays(frame.to, -1));
  const got = p.days.map((d) => d.date);
  if (got.length !== want.length || got.some((d, i) => d !== want[i])) return refuse("days", `日々が今冬の期間（${frame.from}〜${addDays(frame.to, -1)}、${want.length} 日）を 1 日ずつ持っていない（${got.length} 日）`);
  // 入れ物の日と中の行の日がずれていれば断る（R6-02：別の日の行を入れても、日付の並びだけでは見分けられない）。
  // 行は地点を持たない（WeatherRow）ので、地点は取得の入口（地点ごとの日の表）が守る。画面につなぐときの条件。
  const off = p.days.find((d) => d.row != null && d.row.date !== d.date);
  if (off) return refuse("days", `${off.date} の入れ物に ${off.row!.date} の行が入っている`);
  if (t.value.kind !== "unknown" && t.value.v != null && !onGrid(t.value.v)) return refuse("grid", `対象の日の値 ${t.value.v} が 0.1℃ の刻みでない`);

  const a = aggregateOf(m.id, p.place, p.days, frame, p.now ? { now: p.now } : {});
  if (!a.answer.ok) return refuse(a.answer.refused, a.answer.why);
  // 使わなかった日とわけは WPE の採否（adoption）から（R6-05・R5-07：集計し直さない）。
  // 入口を通ったあとの早い return でも、分かっている範囲の採否を主張に残す（R7-04）：期間の答えが使えないときは conds の
  // expectedDays・excluded に、使えるときは conds.lowest に（比べの欄 checked・kinds・shown は比べたときだけ）。
  const excluded = a.adoption?.excluded ?? [];
  const known: ClaimConds = { expectedDays: p.days.length, excluded };
  const f = finding(a.result);
  if (!f) return no("short", known, "期間に使える日が無い");
  const fw = lowestFindingWhy(f, m.op, date);
  if (fw) return no("refused", { ...known, refused: { code: "finding", why: fw } }, fw);
  const c = f.claim as { v: number; t: string; same: number; expected: number; used: number; unknownDays: number; limited: number };
  if (!onGrid(c.v)) {
    const why = `期間のいちばん低い値 ${c.v} が 0.1℃ の刻みでない`;
    return no("refused", { ...known, refused: { code: "grid", why } }, why);
  }
  // asOf は期間の値の取得の時点（使った日の取得のいちばん遅い時刻）。
  const period = { op: f.op, v: c.v, t: c.t, same: c.same, expected: c.expected, used: c.used, unknownDays: c.unknownDays, limited: c.limited, request, excluded, ...(f.asOf ? { asOf: f.asOf.cutoff } : {}) };
  if (t.value.kind === "unknown" || t.value.v == null) return no(t.value.why ?? "undetermined", { expectedDays: c.expected, lowest: period }, "対象の日の最低が無い");
  if (t.value.kind !== "fixed" && t.value.kind !== "upper") {
    const why = `対象の値の種類が ${t.value.kind}（確定か上限だけ比べる）`;
    return no("refused", { expectedDays: c.expected, lowest: period, refused: { code: "kind", why } }, why);
  }

  const lowKind = f.upper?.includes("v") ? "upper" : "fixed";
  const kind = diffKind(t.value.kind, lowKind);
  const digits = CLAIM_DIGITS.min;
  // 刻みの上の値なので、見せる片側は値そのもの（shownSide は刻みの外の値のときだけ動く）。差は丸めの正本で桁にそろえ、浮動小数の誤差を残さない。
  const shownT = shownSide(t.value.kind, t.value.v, digits);
  const shownL = shownSide(lowKind, c.v, digits);
  const d = roundJma(shownT - shownL, digits);
  const checked: "higher" | "equal" | "lower" | "unknown" = c.limited > 0 ? "unknown" : d > 0 ? "higher" : d < 0 ? "lower" : "equal";
  const { asOf, ...rest } = period;
  const lowest = { ...rest, checked, ...(asOf ? { asOf } : {}), kinds: { target: t.value.kind, low: lowKind } as const, shown: { target: shownT, low: shownL, d, digits } };
  return {
    ...base,
    // 差の値も見せる差と同じ正規化（R6-01：0.3 − 0.2 を 0.09999999999999998 にしない）。刻みの上の値なので、これが丸める前の差。
    value: kind === "unknown" ? { kind, v: null, unit: "℃", why: "undetermined" } : { kind, v: d, unit: "℃" },
    conds: { expectedDays: c.expected, pairA: shownT, pairB: shownL, lowest },
    answer: { dir: directionOf({ d, kind, digits: digits as 0 | 1 }), ...(kind === "unknown" ? { why: "両側とも上限（対象の日も期間も、本当はもっと低いかもしれない）" } : {}) },
  };
}
