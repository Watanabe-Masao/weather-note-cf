// 決まりの小さな版（12/15 意味の鍵の再審査 MK-07・T26、判断 2 (a)「決まりごとに小さな版」渡辺さん 12/15 08:39）。
// 定義の版（意味の台帳の rev）は、集め方（演算・変数・閾値）を変えたときに上がる。けれど、同じ定義でも、次の決まりが変われば数の意味が変わる：
// - band.complete：時間帯の日の値の決まり（src/bandRow.ts rowIn・aggDayOf）。どの時間を使うか（その日・1〜24 時・観測だけ・重なりは欠け）、
//   予定の時間が欠けたら値にしない（取れた時間の和を確定にしない）、品質の印と確定か・取得時刻をどこから取るか。
// - pair.weekday：前年同曜日の計画の決まり（shared/claims/plan.ts planOf・planFor）。相手は 364 日前、相手の無い日は無い。
// - pair.calendar：暦の前年の計画の決まり（同、shared/prevYear.ts sameDatePairs）。相手は前年の同じ日付、相手の無い日（うるう日）は選んだ日から一度だけ導く。
//   （12/15 渡辺さん「おすすめで」：前は pair.plan 1 つ。暦の受け方を変えるとき、意味の変わらない月の鍵まで版が動くので分けた。pair.plan@1 は
//   RETIRED_RULE_REV に残し、記録の行も消さない）
// - day.target：日の主張の対象の決まり（shared/claims/day.ts dayValueClaim、src/data/dayClaimOf.ts）。1 日の観測・今日ここまでの観測・1 日の予報の
//   どれを問うかの決め方と、今日ここまでの印（いつまで・いつ）。
// 版は鍵に出る（claimKeyText）。決まりの意味を変えたら版を上げる。上げ忘れは、境目の期待の記録（test/data/rule-versions.json）との比べで落ちる
// （test/data/rule-versions.test.ts）。前の版の記録を書き換えたら、PR のときにベースとの比べで止まる（scripts/check-rule-versions.mjs）。
// 名前を替えるだけ（意味が同じ）なら、期待が同じなので版はそのまま通る。

/** 決まりの名前と今の版。 */
export const RULE_REV = {
  "band.complete": 1,
  "pair.weekday": 1,
  "pair.calendar": 1,
  // 2：行の無い今日の主張の保証を、対象（1 日の予報）に合わせた（12/15 渡辺さん「おすすめで」）。
  // 3：0 時の締めの前の速報（JMA-recent・品質 partial）の最高を下限、最低を上限にした（12/16 渡辺さん、段3 中の決まり①）。
  "day.target": 3,
  // 前後の日との比べの問いの決まり（X1、src/data/x1/compare.ts question・check）：知り方は日付で、量は知り方と日と時計で決める。
  // 1〜T 時は全部そろったときだけ。予報は量が同じときだけ差を作る。
  "near.x1": 1,
} as const;
export type RuleId = keyof typeof RULE_REV;

/** 使わなくなった決まりと、最後の版（記録の行は残す。鍵には出ない）。 */
export const RETIRED_RULE_REV: Readonly<Record<string, number>> = { "pair.plan": 1 };

/** 鍵に入れる決まりの版の文字（名前の順に並べて "+" でつなぐ。同じ決まりの組は同じ文字）。 */
export const rulesOf = (...ids: (RuleId | false | null | undefined)[]): string =>
  [...new Set(ids.filter((x): x is RuleId => !!x))]
    .sort()
    .map((id) => `${id}@${RULE_REV[id]}`)
    .join("+");
