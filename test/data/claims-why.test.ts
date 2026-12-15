// 主張の不明のわけは、値が無いわけの正本（NoValueWhy）と 1 つの言葉（段3 の最初の条件 1、12/14 渡辺さん。段2 完了審査 A の SA-C-09）。
// 前は主張だけの言葉（missing など）があり、正本との関係が書かれておらず、× も /// も空欄も「missing」になっていた。答えは手で書いた。
import { describe, it } from "vitest";
import { NO_VALUE } from "../../shared/availability";
import { dayValueClaim } from "../../shared/claims/day";
import { monthRainClaims } from "../../shared/claims/period";
import { planOf } from "../../shared/claims/plan";
import { addDays } from "../../shared/dates";
import { sameWeekdayBack } from "../../shared/prevYear";
import { CLAIM_ONLY_WHY } from "../../shared/claims/types";
import { claimWhyName } from "../../shared/claims/why";
import type { WeatherRow } from "../../shared/types";

function same(got: unknown, want: unknown) {
  if (got !== want) throw new Error(`出た：${String(got)}\n要る：${String(want)}`);
}
const R = (type: "actual" | "forecast", o: Record<string, unknown> = {}) =>
  ({ date: "2026-12-10", n: 10, type, provider: "JMA", raw: {}, quality: {}, max: 20.04, min: 12.06, rain: 0, ...o }) as unknown as WeatherRow;
const why = (row: WeatherRow) => {
  const c = dayValueClaim(row, "47893", "max");
  return `${c.value.why}｜${c.value.why ? claimWhyName(c.value.why) : "（値あり）"}`;
};

describe("日の主張の不明のわけは、元の表の書き方から正本の言葉で（S-05・R3-04）", () => {
  it("× は欠測", () => same(why(R("actual", { max: null, raw: { max: "×" } })), "absent｜欠測"));
  it("/// は観測値なし", () => same(why(R("actual", { max: null, raw: { max: "///" } })), "unobserved｜観測値なし"));
  it("空欄は判定できない（欠測と言い切らない）", () => same(why(R("actual", { max: null, raw: { max: "" } })), "undetermined｜判定できない"));
  it("資料不足（「]」）は主張の側のわけ", () => same(why(R("actual", { max: null, quality: { max: "insufficient" } })), "insufficient｜資料不足"));
  it("予報の行に項目そのものが無いのは対象外（出どころがその項目を持たない）", () => {
    const row = R("forecast") as unknown as Record<string, unknown>;
    delete row.max;
    same(why(row as unknown as WeatherRow), "outside｜対象外");
  });
});

describe("期間の主張：読み込み中は読み込み中（前は「missing」で、同じ組の差の loading と食い違っていた）", () => {
  const nov = Array.from({ length: 30 }, (_, i) => addDays("2026-11-01", i));
  const plan = planOf({ partner: "sameWeekday", a: nov, b: nov.map(sameWeekdayBack) });
  const claimA = (loading: boolean) =>
    monthRainClaims({ place: "47893", grain: "month", plan, a: { rain: null, q: {}, loading }, b: { rain: 48, q: {} }, pair: undefined }).find((c) => c.role?.side === "a")!;
  it("読み込み中の日がある月", () => same(claimA(true).value.why, "loading"));
  it("読み終わって値が無い月は判定できない", () => same(claimA(false).value.why, "undetermined"));
});

describe("わけの名前は 1 つの表から（足し忘れと重なりが無い）", () => {
  it("正本の 8 つと主張の側の 6 つ（12/15 に「断った」と「選んだ時間帯の時刻が欠けた」を足した）に、どれも名前があり、重ならない", () => {
    const keys = [...Object.keys(NO_VALUE), ...Object.keys(CLAIM_ONLY_WHY)];
    same(new Set(keys).size, 14);
    for (const k of keys) if (!claimWhyName(k as never)) throw new Error(`名前が無い：${k}`);
  });
});
