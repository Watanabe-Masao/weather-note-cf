// 言葉：18 時からの最高気温（昨日 → 今日 → 明日。12/27 渡辺さん「案の形で直す」）。続きが言えない日の最高気温の札が、18 時の観測が届いたあとに言う。
// 主張：向き・差・何時までの観測かは状態の側（shared/claims/maxEvening.ts）が決め、ここは読むだけ。
// 決めたこと（12/27、見本 yuugata）：
//   1℃ 未満の差は「ほぼ同じ」（続きの札と同じ線）。今日と昨日の差の数は根拠の行に出す。
//   明日の差の数は言わない（今日の観測は 0.1℃、明日の予報は 1℃ の細かさなので、引いた数は細かく見えすぎる）。
import { sayNumber, type Slot } from "../said";
import type { EveningWay, MaxEvening } from "../claims/maxEvening";
import type { Condition, WordRule } from "./rule";
import type { Verdict } from "./verdict";

const yes = (b: boolean): Verdict => (b ? "satisfied" : "violated");
const WAYS: readonly EveningWay[] = ["up", "down", "same"];
/** 今日の向き → 明日の向きごとの文。 */
const TEXT: Record<EveningWay, Record<EveningWay, string>> = {
  up: { up: "今日は昨日より高く、明日も上がる予報", down: "今日は昨日より高く、明日は下がる予報", same: "今日は昨日より高く、明日は今日とほぼ同じ予報" },
  down: { up: "今日は昨日より低く、明日は上がる予報", down: "今日は昨日より低く、明日も下がる予報", same: "今日は昨日より低く、明日は今日とほぼ同じ予報" },
  same: { up: "今日は昨日とほぼ同じで、明日は上がる予報", down: "今日は昨日とほぼ同じで、明日は下がる予報", same: "今日は昨日とほぼ同じで、明日もほぼ同じ予報" },
};
const DAY: Condition<MaxEvening> = { id: "day.base", says: "状態の基準日が、文の「今日」と同じ日", risks: ["K06", "K07"], evaluate: (i, c) => yes(i.baseDate === c.baseDate) };

const rule = (id: string, form: "outlook" | "soFarProvisional", text: string, conditions: readonly Condition<MaxEvening>[], bind: (i: MaxEvening) => Record<string, Slot> = () => ({})): WordRule<MaxEvening> => ({
  id: `temp.max.evening.${id}`,
  version: 1,
  mainIndicator: "x1.max",
  conditions: [DAY, ...conditions],
  forms: { [form]: text },
  formOf: () => form,
  bind,
  evidence: (i) => [`evening:${i.station}:${i.baseDate}`],
  fallbackIds: [],
  tests: ["test/data/max-evening.test.ts"],
});

/** 札の一言：今日の向き 3 つ × 明日の向き 3 つ。 */
export const MAX_EVENING: readonly WordRule<MaxEvening>[] = WAYS.flatMap((a: EveningWay) =>
  WAYS.map((b: EveningWay) =>
    rule(`${a}.${b}`, "outlook", TEXT[a][b], [
      { id: `today.${a}`, says: `今日の観測の最高が、昨日の最高と比べて ${a}（線は状態の側）`, risks: ["K10"], evaluate: (i) => yes(i.today === a) },
      { id: `tomorrow.${b}`, says: `明日の予報の最高が、今日の観測の最高と比べて ${b}（線は状態の側）`, risks: ["K10"], evaluate: (i) => yes(i.tomorrow === b) },
    ]),
  ),
);

const GAP: Record<MaxEvening["gap"]["way"], string> = { higher: "昨日より {x}℃ 高い", lower: "昨日より {x}℃ 低い", equal: "昨日と同じ" };
/** 根拠の行：今日と昨日の差（何時までの観測か・速報値）。 */
export const MAX_EVENING_GAP: readonly WordRule<MaxEvening>[] = (["higher", "lower", "equal"] as const).map((w: MaxEvening["gap"]["way"]) =>
  rule(`gap.${w}`, "soFarProvisional", `今日の最高気温は、${GAP[w]}（{T}時まで・速報値）`, [{ id: `gap.${w}`, says: `今日の観測の最高と昨日の最高の差の向きが ${w}`, risks: ["K10"], evaluate: (i) => yes(i.gap.way === w) }], (i) => ({ x: sayNumber(i.gap.by, 1), T: i.upTo })),
);
/** 根拠の行：明日の向きを何と比べたか（続きの札と同じ文）。 */
export const MAX_EVENING_AGAINST: readonly WordRule<MaxEvening>[] = [rule("against", "outlook", "明日は、今日の観測と比べた向き", [])];
/** 図の今日の点の名前。 */
export const MAX_EVENING_POINT: readonly WordRule<MaxEvening>[] = [rule("point", "soFarProvisional", "今日 〜{T}時", [], (i) => ({ T: i.upTo }))];

export const MAX_EVENING_BY_ID: ReadonlyMap<string, WordRule<MaxEvening>> = new Map([...MAX_EVENING, ...MAX_EVENING_GAP, ...MAX_EVENING_AGAINST, ...MAX_EVENING_POINT].map((r) => [r.id, r]));
