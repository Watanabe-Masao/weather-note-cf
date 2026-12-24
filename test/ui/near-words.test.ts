// 今日のページの前後の日との言葉（src/ui/todayAnswer/NearWords.tsx・rainDays.ts）：雨の続きの「数えた日」（12/18 渡辺さん「正しくカウントされてるか確認したい」）。
// 並べる日は演算の答え（使った値・外した日）と入口の確定前の日だけから作り、言葉の数と同じ日数を「数えた」にする。
import { describe, expect, it } from "vitest";
import { type RainDay, rainDaysOf, withRainDryNow } from "../../shared/claims/rainDry";
import { readSaid } from "../../shared/said";
import type { WeatherRow } from "../../shared/types";
import { MIN_LOW, MIN_LOW_BY_ID } from "../../shared/words/minLow";
import { RAIN_DRY_BY_ID, rainDaysSaid } from "../../shared/words/rainDry";
import { sayOneOf, sayWord } from "../../shared/words/rule";
import { type AggDay, aggregateOf } from "../../shared/wpe/publicPeriod";
import type { WeatherStore } from "../../src/data/store";
import { fakeStore } from "../support/store";
import { minLowDates, minLowInputOf, winterLineOf } from "../../src/ui/todayAnswer/minLowInput";

const FETCHED = Date.parse("2026-11-11T03:00:00Z");
const D = Array.from({ length: 10 }, (_, i) => `2026-11-${String(i + 1).padStart(2, "0")}`);
const FRAME = { from: "2026-11-01", to: "2026-11-11" };
const row = (date: string, rain: number, o: Partial<WeatherRow> = {}): WeatherRow => ({ date, n: 0, type: "actual", provider: "JMA", raw: {}, quality: {}, temp: 10, max: 15, min: 5, rain, sun: 5, ...o });
const input = (rain: (number | null)[], prov: string[] = [], o: (d: string) => Partial<WeatherRow> = () => ({})) => {
  const days: AggDay[] = D.map((d, i) => ({ date: d, row: rain[i] == null ? null : row(d, rain[i]!, o(d)), fixed: !prov.includes(d), fetchedAt: FETCHED }));
  const a = aggregateOf("streak.dryDays", "47893", days, FRAME);
  const finding = a.result && "finding" in a.result ? a.result.finding : undefined;
  return withRainDryNow({ finding: finding!, meaning: "streak.dryDays", where: "47893", frame: FRAME, provisional: a.facts!.provisional });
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
  it("一覧の字：雨の量か、量が無いわけ・その日の扱い・下の説明（数えた日数と、左端の日）", () => {
    const cells = (i: ReturnType<typeof input>) => rainDaysSaid(i).days.map(({ mm, tag }) => `${mm ? readSaid(mm) : "-"} ${readSaid(tag)}`);
    const i = input([0, 0, 0, 0, 0, 3, 0, null, 0, 0.5], ["2026-11-10"], (d) => (d === "2026-11-09" ? { raw: { rain: "0.0#" } } : {}));
    expect(cells(i)).toEqual(["3.0 雨の日", "0.0 数えた", "記録なし 分からない", "疑問値 分からない", "0.5 速報"]);
    const HEAD = "日の降水量 1 mm 以上を「雨の日」として数えます。単位は mm。枠のある日が「1 mm 以上の雨が無い日」として数えた日";
    expect(readSaid(rainDaysSaid(i).legend)).toBe(`${HEAD}（2 日）。左端はその前の 1 mm 以上の日。`);
    expect(readSaid(rainDaysSaid(input([0, 0, 0, 0, 0, 0, 0, 0, 0, 0])).legend)).toBe(`${HEAD}（10 日）。11/1 より前は数えていない。`);
  });
});

// 順 8：今冬のいちばん低い最低気温との比べを今日のページへ（src/ui/todayAnswer/minLowInput.ts）。主張は正本が作り、ここは店の行を集めて渡すだけ。
describe("今冬の最低の札の入力（minLowInputOf）", () => {
  const MINS = [5, 4.1, 3, 6, 2.5, 3.3, 4, 2, 1.2, 3, 4, 5, 2.2, 3.1, 1.9, 2.4, 3]; // 12/1〜12/17（いちばん低いのは 12/9 の 1.2）
  const dec = (d: number) => `2026-12-${String(d).padStart(2, "0")}`;
  const fetched = (d: string) => Date.parse(`${d}T23:30:00+09:00`) + 2 * 3600_000;
  const store = (today: WeatherRow | null, o: { missing?: string[]; empty?: string[] } = {}) => {
    const days: Record<string, WeatherRow | null> = {};
    MINS.forEach((m, i) => (days[dec(i + 1)] = o.missing?.includes(dec(i + 1)) ? null : row(dec(i + 1), 0, { min: m, max: m + 8 })));
    days["2026-12-18"] = today;
    return fakeStore({ days, states: Object.fromEntries((o.empty ?? []).map((d) => [d, "empty" as const])), other: "empty", kind: "fixed", fetchedAt: fetched });
  };
  const soFar = (v: number) => ({ ...row("2026-12-18", 0, { min: v, max: v + 6 }), type: "forecast", observed: { upTo: 7, min: { n: 7 } } }) as unknown as WeatherRow;
  const say = (s: WeatherStore, d: string) => {
    const i = minLowInputOf(s, "47893", d);
    if (i === "loading" || i == null) return i;
    const r = sayOneOf(MIN_LOW.map((x) => x.id), MIN_LOW_BY_ID, i, { baseDate: "2026-12-18" });
    return r.kind === "accepted" ? r.text : r.kind;
  };
  it("要る日は今冬の始まりから対象の日まで", () => {
    expect(minLowDates("2026-12-18")).toEqual(Array.from({ length: 18 }, (_, i) => dec(i + 1)));
  });
  it("今冬の線（札の図）は比べと同じ入口が使った値だけ。欠けた日は null、最後は対象の日の見せる値", () => {
    const s = store(soFar(1.8), { missing: ["2026-12-04"] });
    const i = minLowInputOf(s, "47893", "2026-12-18");
    if (!i || i === "loading") throw new Error("入力が無い");
    const line = winterLineOf(s, "47893", "2026-12-18", i)!;
    expect(line).toHaveLength(18);
    expect(line[3]).toBeNull();
    expect(line[8]).toBe(1.2);
    expect(line[17]).toBe(i.claim.conds.pairA);
  });
  it("今日ここまでの最低が今冬いちばん低い値を下回れば、その言葉（数は正本の見せる差）", () => {
    expect(say(store(soFar(0.8)), "2026-12-18")).toBe("今日ここまでで、今冬のいちばん低い最低気温を下回りました");
    expect(say(store(soFar(1.8)), "2026-12-18")).toBe("今日ここまでの最低気温は、今冬（12/1 から 17 日間）のいちばん低い最低気温まで、あと 0.6℃");
  });
  it("昨日の言葉は昨日を対象に作る（期間は昨日の前の日まで）", () => {
    expect(say(store(soFar(1.8)), "2026-12-17")).toMatch(/^昨日の最低気温は/);
  });
  it("読み込み中の日があれば loading（言葉を出さない）。今日の行が無ければ null", () => {
    expect(minLowInputOf(store(soFar(0.8), { empty: ["2026-12-05"] }), "47893", "2026-12-18")).toBe("loading");
    expect(minLowInputOf(store(null), "47893", "2026-12-18")).toBeNull();
  });
  it("欠けた日があれば、期間のいちばん低い値は上限で、「下回った」とは言わない（言える言葉に縮む）", () => {
    const t = say(store(soFar(0.8), { missing: ["2026-12-04"] }), "2026-12-18");
    expect(t).not.toBe("今日ここまでで、今冬のいちばん低い最低気温を下回りました");
  });
});
