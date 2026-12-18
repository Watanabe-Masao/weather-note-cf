// 今日のページの前後の日との言葉（src/ui/todayAnswer/NearWords.tsx・rainDays.ts）：雨の続きの「数えた日」（12/18 渡辺さん「正しくカウントされてるか確認したい」）。
// 並べる日は演算の答え（使った値・外した日）と入口の確定前の日だけから作り、言葉の数と同じ日数を「数えた」にする。
import { describe, expect, it } from "vitest";
import type { WeatherRow } from "../../shared/types";
import { RAIN_DRY_BY_ID } from "../../shared/words/rainDry";
import { sayWord } from "../../shared/words/rule";
import { type AggDay, aggregateOf } from "../../shared/wpe/publicPeriod";
import { type RainDay, rainDaysOf } from "../../src/ui/todayAnswer/rainDays";

const FETCHED = Date.parse("2026-11-11T03:00:00Z");
const D = Array.from({ length: 10 }, (_, i) => `2026-11-${String(i + 1).padStart(2, "0")}`);
const FRAME = { from: "2026-11-01", to: "2026-11-11" };
const row = (date: string, rain: number, o: Partial<WeatherRow> = {}): WeatherRow => ({ date, n: 0, type: "actual", provider: "JMA", raw: {}, quality: {}, temp: 10, max: 15, min: 5, rain, sun: 5, ...o });
const input = (rain: (number | null)[], prov: string[] = [], o: (d: string) => Partial<WeatherRow> = () => ({})) => {
  const days: AggDay[] = D.map((d, i) => ({ date: d, row: rain[i] == null ? null : row(d, rain[i]!, o(d)), fixed: !prov.includes(d), fetchedAt: FETCHED }));
  const a = aggregateOf("streak.dryDays", "47893", days, FRAME);
  const finding = a.result && "finding" in a.result ? a.result.finding : undefined;
  return { finding: finding!, meaning: "streak.dryDays", where: "47893", frame: FRAME, provisional: a.facts!.provisional };
};
const roles = (i: ReturnType<typeof input>) => rainDaysOf(i).map((d: RainDay) => `${d.date.slice(8)}:${d.role}${d.provisional ? "*" : ""}`);

describe("数えた日（雨の続きの確かめ）", () => {
  it("最後の 1 mm 以上の日から昨日まで。数えた日の数は言葉の数と同じ", () => {
    const i = input([0, 0, 0, 0, 0, 3, 0, 0.5, 0, 0]);
    expect(roles(i)).toEqual(["06:edge", "07:counted", "08:counted", "09:counted", "10:counted"]);
    expect(rainDaysOf(i).map((d: RainDay) => d.mm)).toEqual([3, 0, 0.5, 0, 0]);
    const w = sayWord("rain.dry.streak.fixed", RAIN_DRY_BY_ID, i, { baseDate: "2026-11-11" });
    expect(w.kind === "accepted" && w.bindings.n).toBe(rainDaysOf(i).filter((d: RainDay) => d.role === "counted").length);
  });
  it("欠けた日・疑問値の日は「分からない」で、数えない（わけを残す）", () => {
    const i = input([0, 0, 0, 0, 0, 3, 0, null, 0, 0], [], (d) => (d === "2026-11-09" ? { raw: { rain: "0.0#" } } : {}));
    expect(roles(i)).toEqual(["06:edge", "07:counted", "08:unknown", "09:unknown", "10:counted"]);
    expect(rainDaysOf(i).find((d: RainDay) => d.date === "2026-11-09")?.why).toBe("doubtful");
  });
  it("速報の日に印。1 mm 以上の日が期間に無ければ期間の頭から", () => {
    expect(roles(input([0, 0, 0, 0, 0, 0, 0, 0, 0, 0], ["2026-11-10"])).slice(-2)).toEqual(["09:counted", "10:counted*"]);
    expect(rainDaysOf(input([0, 0, 0, 0, 0, 0, 0, 0, 0, 0]))[0]).toMatchObject({ date: "2026-11-01", role: "counted" });
  });
});
