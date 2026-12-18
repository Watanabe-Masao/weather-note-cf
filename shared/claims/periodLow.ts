// 期間のいちばん低い値との比べの主張（12/18 渡辺さん、カード「主張に比べの相手を 1 つ足す」。言葉の成立条件の共通仕様 第 3 版 10.4・W2-05）。
// 例：今日ここまでの最低 1.8℃ と、今冬（12/1〜12/17）のいちばん低い最低 1.2℃ の比べ。言葉の層（shared/words）は引き算しないので、
// 差と見せる差はここで作る。画面にはつながない。
//
// 意味の契約（数-1）：
//   入力：対象の日の最低の主張（shared/claims/day.ts dayValueClaim、item min・帯なし）、地点、期間（frame、[from, 対象の日)）、
//         期間のいちばん低い値の答え（shared/wpe/publicPeriod.ts aggregateOf("period.lowestMin", 地点, 日々, frame)）。
//   期間：「今冬」は shared/seasonWalk.ts seasonOf の季節の初めの日から、対象の日の前の日まで（seasonLowFrame）。対象の日は期間に入れない。
//   差：対象の日 − 期間のいちばん低い値（丸めない）。分かっている程度は X1 の言い直しの表（shared/x1/question.ts diffKind）：
//       対象 確定 × 期間 確定 → 確定、対象 上限（今日ここまで・締めの前の速報）× 期間 確定 → 上限、
//       対象 確定 × 期間 上限（欠け・速報の日がある）→ 下限、上限 × 上限 → 不明。
//   見せる差：両側を見せる桁に丸めてから引く（X1 の shownDiff と同じ。上限の側は切り上げ、shownSide）。向き（answer.dir）は見せる差から
//       （x1/claim.ts directionOf と同じ：確定は > = <、下限は > か >=、上限は < か <=、ほかは unknown）。
//   断る（値は unknown、conds.refused に code とわけ）：
//     forecast  対象の日の最低が予報（予報の最低から「更新」と言わない。W2-04）
//     target    対象の主張が日の最低（帯なし）でない、地点が違う
//     kind      対象の値が確定・上限のどちらでもない（推定・下限）
//     frame     期間の終わりが対象の日でない（対象の日を含める・間が空く）、期間が空
//     finding   答えが period.lowestMin のものでない（演算・欄・向き・期間の最後の日が対象の日より後）
//     （WPE の断り）aggregateOf が断った（意味の台帳・入口・EX-01 予報の行・EX-02 終わっていない期間）
//   値の無いとき：対象の日が不明 → そのわけ、期間に使える日が無い → short。
import { addDays } from "../dates";
import { roundJma } from "../numbers";
import { seasonOf } from "../seasonWalk";
import type { UseAnswer } from "../wpe/gate";
import type { Finding, Outcome } from "../wpe/types";
import { directionOf } from "../x1/claim";
import { diffKind, shownSide } from "../x1/question";
import { CLAIM_DIGITS, type Claim, type ClaimConds, type ClaimKey } from "./types";

/** 定義の版（*.vsPeriodLowest）。差の作り方・見せる差の決め方を変えたら上げる。 */
export const PERIOD_LOW_REV = 1;
const SOURCE = "期間のいちばん低い値との比べ（shared/claims/periodLow.ts。対象の日は shared/claims/day.ts、期間は agg.extreme の period.lowestMin）";

/** 今冬（その日を含む季節の初めの日から、その日の前の日まで）の frame。to は含まない（aggregateOf の frame と同じ）。 */
export function seasonLowFrame(target: string): { from: string; to: string } {
  const s = seasonOf(target);
  return { from: `${s.startYear}-${String(s.startMonth).padStart(2, "0")}-01`, to: target };
}

export interface PeriodLowInput {
  /** 対象の日の最低の主張（dayValueClaim(row, place, "min")）。 */
  target: Claim;
  place: string;
  frame: { from: string; to: string };
  /** aggregateOf("period.lowestMin", place, days, frame) の答え。 */
  lowest: { answer: UseAnswer; result?: Outcome };
}

const finding = (r: Outcome | undefined): Finding | null => (r && "finding" in r ? r.finding : null);

/** 答えが period.lowestMin の形か（演算・欄・向き・期間の最後の日）。言えないわけを返す。 */
function findingWhy(f: Finding, target: string): string | null {
  if (!f.op.startsWith("agg.extreme@")) return `演算が agg.extreme でない（${f.op}）`;
  if (f.subject.key !== "min") return `欄が最低でない（${f.subject.key}）`;
  if (f.params.lowest !== 1) return "いちばん低い値でない（lowest が 1 でない）";
  if (f.subject.to >= target) return `期間の最後の日 ${f.subject.to} が対象の日 ${target} より前でない`;
  return null;
}

/** 期間のいちばん低い値との比べ（差の主張）。言えないときも主張は作り、値は unknown とわけ。 */
export function periodLowDiffClaim(p: PeriodLowInput): Claim {
  const t = p.target;
  const date = t.key.span.from;
  const key: ClaimKey = {
    place: p.place,
    item: "min",
    grain: "day",
    span: t.key.span,
    side: "diff",
    against: { from: p.frame.from, to: addDays(p.frame.to, -1) },
    partner: "periodLowest",
    def: `${t.key.def}.vsPeriodLowest`,
    rev: PERIOD_LOW_REV,
    rules: t.key.rules,
  };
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
  if (t.guarantee === "forecast") return refuse("forecast", "対象の日の最低が予報（予報の値とは比べない）");
  if (p.frame.to !== date) return refuse("frame", `期間の終わり ${p.frame.to} が対象の日 ${date} でない（対象の日は含めず、間を空けない）`);
  if (p.frame.from >= p.frame.to) return refuse("frame", "期間が空（季節の初めの日）");
  if (!p.lowest.answer.ok) return refuse(p.lowest.answer.refused, p.lowest.answer.why);
  const f = finding(p.lowest.result);
  if (!f) return no("short", {}, "期間に使える日が無い");
  const fw = findingWhy(f, date);
  if (fw) return refuse("finding", fw);
  if (t.value.kind === "unknown" || t.value.v == null) return no(t.value.why ?? "undetermined", {}, "対象の日の最低が無い");
  if (t.value.kind !== "fixed" && t.value.kind !== "upper") return refuse("kind", `対象の値の種類が ${t.value.kind}（確定か上限だけ比べる）`);

  const c = f.claim as { v: number; t: string; same: number; expected: number; used: number; unknownDays: number; limited: number };
  const lowKind = f.upper?.includes("v") ? "upper" : "fixed";
  const kind = diffKind(t.value.kind, lowKind);
  const digits = CLAIM_DIGITS.min;
  const shownT = shownSide(t.value.kind, t.value.v, digits);
  const shownL = shownSide(lowKind, c.v, digits);
  const shown = { d: roundJma(shownT - shownL, digits), kind, digits: digits as 0 | 1 };
  const lowest = { op: f.op, v: c.v, t: c.t, same: c.same, expected: c.expected, used: c.used, unknownDays: c.unknownDays, limited: c.limited, shown: { target: shownT, low: shownL, d: shown.d, digits } };
  return {
    ...base,
    value: kind === "unknown" ? { kind, v: null, unit: "℃", why: "undetermined" } : { kind, v: t.value.v - c.v, unit: "℃" },
    conds: { expectedDays: c.expected, pairA: shownT, pairB: shownL, lowest },
    answer: { dir: directionOf(shown), ...(kind === "unknown" ? { why: "両側とも上限（対象の日も期間も、本当はもっと低いかもしれない）" } : {}) },
  };
}
