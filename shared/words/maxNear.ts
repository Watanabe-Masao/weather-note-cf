// 最初に登録する言葉：最高気温の前の日との比べ（言葉の成立条件の共通仕様 第 3 版 10.3、W2-01・W2-06）。画面にはつながない。
// 主張：X1 の比べ（Compared）と、そこから作った差の主張（x1DiffClaim）。
// - 数 X は shownDiff(later, earlier) の数、向きは差の主張の answer.dir（両方とも見せる桁に丸めた両側の差から。MK-11）。
//   Compared に向きを当て直さない。value.v（丸める前）や pairA − pairB（下限の側の丸めが違う）から X を作らない。
// - 組は X1 の question が基準日から決める。基準日が今日のときに起きる組は 3 つ：今日と昨日（観測・1〜T 時）、明日と今日（予報）、
//   昨日と一昨日（観測・日の最高）。言い方は X1 の問いが比べているものに合わせる（今日と昨日は「同じ時刻まで」）。
// - 差が確定のときだけ言う（R4-02）。「>=」「<=」「unknown」は出さない（「0℃ 以上」とも言わない）。
// - R4-04（12/18 外部レビュー R4）：入力は比べ 1 つ。差の主張は中で同じ比べから作る（x1DiffClaim）。前は呼ぶ側が比べと差の主張を別々に渡し、
//   鍵だけを照らしたので、別の読み取りの主張と比べが組になっても通った。
// - R4-05（同、渡辺さん「成立する事実は表示し、必要に応じて確定前と添える」）：確定前（速報）の値を含む比べは、同じ言葉に「（速報値）」と添える。
//   前は出さなかった。予報どうしの比べは確定前の印を持たない（持てば言い方が無く断る）。
import { addDays } from "../dates";
import type { Claim } from "../claims/types";
import type { TodayMaxHeld } from "../claims/todayMaxHeld";
import { formatNumber } from "../numbers";
import { x1DiffClaim } from "../x1/claim";
import { type Compared, shownDiff } from "../x1/question";
import type { Condition, FormKey, WordRule } from "./rule";
import type { Verdict } from "./verdict";

export interface MaxNearInput {
  compared: Compared;
  /**
   * 明日と今日の比べだけが読む：今日の最高の予報が、今日ここまでの観測に越えられていないか（shared/claims/todayMaxHeld.ts）。
   * 越えたあとは、今日の側の予報が事実とずれるので「明日は今日より…の予報」と言わない（12/23 外部レビュー 必須 4、DS-06）。
   * 渡さなければ不明で、言わない。
   */
  todayHeld?: TodayMaxHeld;
}

// 差の主張は比べから作る（R4-04）。同じ比べを何度も読むので、比べごとに 1 回だけ作る。
const claims = new WeakMap<Compared, Claim>();
const claimOf = (i: MaxNearInput): Claim => {
  let c = claims.get(i.compared);
  if (!c) claims.set(i.compared, (c = x1DiffClaim(i.compared)));
  return c;
};

type Pair = "todayVsYesterday" | "tomorrowVsToday" | "pastPair";
const yes = (b: boolean): Verdict => (b ? "satisfied" : "violated");
const ok = (i: MaxNearInput) => (i.compared.state === "ok" ? i.compared : null);

/** 組ごとの条件：両側の日と基準日の関係と、言い方（知り方と量の組）。 */
const PAIR: Record<Pair, { later: number; earlier: number; form: FormKey }> = {
  todayVsYesterday: { later: 0, earlier: -1, form: "soFar" },
  tomorrowVsToday: { later: 1, earlier: 0, form: "forecast" },
  pastPair: { later: -1, earlier: -2, form: "observed" },
};

// 比べが成り立たないときは、差の主張の値が unknown で答えが無いので、向きの条件（dir）が不明にする。比べの成立だけの条件は重ねない
// （R4-04 で差の主張を比べから作るようにしたので、重ねると外しても落ちない条件になる）。
const common = (p: Pair): Condition<MaxNearInput>[] => [
  {
    id: "days.base",
    says: "後の日・前の日と基準日の関係が組のとおり（今日と昨日・明日と今日・昨日と一昨日）",
    risks: ["K06", "K07"],
    evaluate: (i, c) => yes(i.compared.q.later === addDays(c.baseDate, PAIR[p].later) && i.compared.q.earlier === addDays(c.baseDate, PAIR[p].earlier)),
  },
];
// R4-02（12/18 外部レビュー）：「X℃ 高い・低い」は差が確定のときだけ。下限・上限の差でも向きは「>」「<」になる（x1/claim.ts directionOf）ので、
// 値の種類を条件にする（仕様 8 章：値の種類と符号はその言葉の条件）。下限の言い方（「X℃ 以上高い」）が要るなら別の言葉として足す。
// 「同じ」は向き「=」が確定の差だけに付く（directionOf）ので、この条件を重ねない（重ねると外しても落ちない条件になる）。
const FIXED: Condition<MaxNearInput> = { id: "diff.fixed", says: "差の主張が確定（下限・上限の差で「X℃ 高い・低い」と言わない）", risks: ["K04", "K05"], evaluate: (i) => yes(claimOf(i).value.kind === "fixed") };
const dir = (want: ">" | "<" | "="): Condition<MaxNearInput> => ({
  id: `dir${want}`,
  says: `差の主張の向き（answer.dir）が「${want}」`,
  risks: ["K10"],
  evaluate: (i) => { const a = claimOf(i).answer; return a == null ? "unknown" : yes(a.dir === want); },
});

// 言い方の鍵は X1 の問いの知り方と量の組から（8 章の表）。ほかの組は言い方を持たない（断る）。知り方と量の照らしはここだけで持つ。
const formOf = (i: MaxNearInput): FormKey | null => {
  const q = i.compared.q;
  const prov = claimOf(i).marks.provisional === true;
  if (q.how === "forecast") return q.quantity.q === "sameForecast" && !prov ? "forecast" : null;
  if (q.quantity.q === "upToT") return prov ? "soFarProvisional" : "soFar";
  return q.quantity.q === "day" ? (prov ? "observedProvisional" : "observed") : null;
};
const bind = (i: MaxNearInput): Record<string, string | number> => {
  const c = ok(i);
  if (!c) return {};
  const s = shownDiff(c.later, c.earlier);
  const q = c.q;
  // 見せる差は小数 1 桁（予報の 1℃ 単位でも「4.0℃」。出どころで桁を変えない design-system 3 章、ひと目の差の棒 nearShort と同じ）。
  return { x: formatNumber(Math.abs(s.d), 1), T: q.quantity.q === "upToT" ? q.quantity.T : "", later: q.later, earlier: q.earlier };
};
// 明日と今日：今日の側（今日の予報の最高）が、今日の観測に越えられていない（越えたかの比べは shared/claims/todayMaxHeld.ts）。
const HELD: Condition<MaxNearInput> = {
  id: "today.forecastHeld",
  says: "今日の最高の予報が、今日ここまでの観測に越えられていない（越えたあとは今日の側の予報が事実とずれる）",
  risks: ["K04", "K11"],
  evaluate: (i) => (i.todayHeld === "held" ? "satisfied" : i.todayHeld === "exceeded" ? "violated" : "unknown"),
};
const rule = (id: string, p: Pair, want: ">" | "<" | "=", text: string): WordRule<MaxNearInput> => ({
  id,
  version: 1,
  mainIndicator: "x1.max",
  // 予報どうしの比べは、X1 の combine が幅のある予報を断る（「予報が幅なしでない」）ので差はいつも確定。FIXED を重ねない（外しても落ちない条件になる）。
  conditions: [...common(p), ...(want === "=" || p === "tomorrowVsToday" ? [] : [FIXED]), ...(p === "tomorrowVsToday" ? [HELD] : []), dir(want)],
  forms: PAIR[p].form === "forecast" ? { forecast: text } : { [PAIR[p].form]: text, [`${PAIR[p].form}Provisional`]: `${text}（速報値）` },
  formOf,
  bind,
  evidence: (i) => [`x1:${i.compared.q.station}:${i.compared.q.later}-${i.compared.q.earlier}`],
  fallbackIds: [],
  tests: ["test/words/maxNear.test.ts"],
});

export const MAX_NEAR: readonly WordRule<MaxNearInput>[] = [
  rule("temp.max.todayVsYesterday.higher", "todayVsYesterday", ">", "今日 {T} 時までの最高気温は、昨日の同じ時刻までより {x}℃ 高い"),
  rule("temp.max.todayVsYesterday.lower", "todayVsYesterday", "<", "今日 {T} 時までの最高気温は、昨日の同じ時刻までより {x}℃ 低い"),
  rule("temp.max.todayVsYesterday.same", "todayVsYesterday", "=", "今日 {T} 時までの最高気温は、昨日の同じ時刻までと同じ"),
  rule("temp.max.tomorrowVsToday.higher", "tomorrowVsToday", ">", "明日の最高気温は、今日より {x}℃ 高くなる予報"),
  rule("temp.max.tomorrowVsToday.lower", "tomorrowVsToday", "<", "明日の最高気温は、今日より {x}℃ 低くなる予報"),
  rule("temp.max.tomorrowVsToday.same", "tomorrowVsToday", "=", "明日の最高気温は、今日と同じ予報"),
  rule("temp.max.pastPair.higher", "pastPair", ">", "昨日の最高気温は、一昨日より {x}℃ 高かった"),
  rule("temp.max.pastPair.lower", "pastPair", "<", "昨日の最高気温は、一昨日より {x}℃ 低かった"),
  rule("temp.max.pastPair.same", "pastPair", "=", "昨日の最高気温は、一昨日と同じだった"),
];
export const MAX_NEAR_BY_ID: ReadonlyMap<string, WordRule<MaxNearInput>> = new Map(MAX_NEAR.map((r) => [r.id, r]));
