// 割合の言い方（shared/words/share.ts、12/22）：10mm以上の雨の日の数え（period.rain10Days）の答えから、言い分けを 1 つ選ぶ。
// 入力は本物の入口 aggregateOf で作る（手で書いた答えを信じない）。期待の数は手で数えた（雨の量の並びを書き、10 以上の日を数えた）。
import { describe, expect, it } from "vitest";
import { SHARE_LINE, type ShareInput, shareOf, shareStateOf } from "../../shared/claims/share";
import type { WeatherRow } from "../../shared/types";
import { TH } from "../../shared/weatherThresholds";
import { judgeWord, sayOneOf } from "../../shared/words/rule";
import { SHARE_BY_ID, SHARE_MAIN, SHARE_WORDS } from "../../shared/words/share";
import { MEANINGS } from "../../shared/wpe/ledger";
import { type AggDay, aggregateOf } from "../../shared/wpe/publicPeriod";

const ST = "47893";
const FETCHED = Date.parse("2027-02-10T00:00:00Z");
const NOW = "2027-02-10T10:00";
const row = (date: string, rain: number, q: WeatherRow["quality"] = {}): WeatherRow => ({ date, n: 0, type: "actual", provider: "JMA", raw: {}, quality: q, temp: 10, max: 15, min: 5, rain, sun: 5 });
const dates = (from: string, n: number) => Array.from({ length: n }, (_, i) => new Date(Date.parse(`${from}T00:00:00Z`) + i * 864e5).toISOString().slice(0, 10));
const next = (d: string) => dates(d, 2)[1]!;
/** 並びの 1 字が 1 日：R＝10 mm ちょうど、r＝9.9 mm、0＝0 mm、x＝行が無い、i＝資料不足、p＝15 mm の速報（確定前）。 */
function inputOf(from: string, pat: string): ShareInput {
  const ds = dates(from, pat.length);
  const days: AggDay[] = ds.flatMap((d, k): AggDay[] => {
    const ch = pat[k]!;
    if (ch === "x") return [];
    const rain = ch === "R" ? 10 : ch === "p" ? 15 : ch === "r" ? 9.9 : ch === "i" ? 20 : 0;
    return [{ date: d, row: row(d, rain, ch === "i" ? { rain: "insufficient" } : {}), fixed: ch !== "p", fetchedAt: FETCHED }];
  });
  const frame = { from: ds[0]!, to: next(ds[ds.length - 1]!) };
  // 行の無い日も予定に入れるため、予定の日は並びの全部（aggregateOf は渡された日を予定にする）。
  const r = aggregateOf("period.rain10Days", ST, days.length === ds.length ? days : withPlan(ds, days), frame, { now: NOW });
  if (!r.result || !("finding" in r.result)) throw new Error(JSON.stringify(r.answer));
  const claim = r.result.finding.claim as unknown as ShareInput["count"];
  return { meaning: "period.rain10Days", where: ST, from: ds[0]!, to: ds[ds.length - 1]!, count: claim, provisional: r.facts?.provisional ?? [] };
}
/** 行の無い日は、行を null にして予定に残す。 */
const withPlan = (ds: string[], days: AggDay[]): AggDay[] => ds.map((d) => days.find((x) => x.date === d) ?? ({ date: d, row: null, fixed: true, fetchedAt: FETCHED } as unknown as AggDay));
const say = (i: ShareInput) => sayOneOf(SHARE_MAIN, SHARE_BY_ID, shareStateOf(i), { baseDate: "2027-02-10" });
const textOf = (i: ShareInput) => {
  const r = say(i);
  return r.kind === "accepted" ? r.text : null;
};
const at = (len: number, hits: number[], fill = "0", mark = "R") => [...fill.repeat(len)].map((c, k) => (hits.includes(k) ? mark : c)).join("");

describe("数えは台帳の線（10 mm 以上、気象庁の階級別日数）", () => {
  it("台帳の意味は雨の日と同じ演算で、線だけが TH.rain10Day（10 mm、以上）", () => {
    const m = MEANINGS.find((x) => x.id === "period.rain10Days")!;
    expect([m.op, m.var, m.params, m.threshold, TH.rain10Day.value, TH.rain10Day.cmp, TH.rain10Day.basis]).toEqual(["agg.count@2", "day.rain", { value: 10, below: 0 }, "rain10Day", 10, ">=", "external-definition"]);
  });
  it("境目：10.0 mm は数え、9.9 mm は数えない", () => {
    expect(inputOf("2027-01-01", "Rr0").count).toEqual({ n: 1, unknownDays: 0, expected: 3, used: 3 });
  });
});

describe("言い分け（記録がそろったとき）", () => {
  it("S1 割り切れる：30 日のうち 3 日 → 10日に1日（「およそ」を付けない）", () => {
    expect(textOf(inputOf("2026-11-01", at(30, [2, 12, 22])))).toBe("10mm以上の雨の日は、10日に1日（30日のうち3日）");
  });
  it("S2 割り切れない：31 日のうち 3 日 → およそ10日に1日", () => {
    expect(textOf(inputOf("2027-01-01", at(31, [2, 12, 22])))).toBe("10mm以上の雨の日は、およそ10日に1日（31日のうち3日）");
  });
  it("S3 いちばん近い整数：31 日のうち 4 日（7.75）→ およそ8日に1日", () => {
    expect(textOf(inputOf("2027-01-01", at(31, [1, 9, 17, 25])))).toBe("10mm以上の雨の日は、およそ8日に1日（31日のうち4日）");
  });
  it("S4 割合が大きい（25% を超える）：31 日のうち 20 日 → 数のまま", () => {
    expect(textOf(inputOf("2027-01-01", at(31, Array.from({ length: 20 }, (_, k) => k))))).toBe("10mm以上の雨の日は、31日のうち20日");
  });
  it("S5 線の境目：割合ちょうど 25%（28 日は短いので 32 日で 8 日）は言い、9 日は言わない", () => {
    expect(textOf(inputOf("2027-01-01", at(32, [0, 4, 8, 12, 16, 20, 24, 28])))).toBe("10mm以上の雨の日は、4日に1日（32日のうち8日）");
    expect(textOf(inputOf("2027-01-01", at(32, [0, 4, 8, 12, 16, 20, 24, 28, 30])))).toBe("10mm以上の雨の日は、32日のうち9日");
    expect(SHARE_LINE).toEqual({ minDays: 30, minN: 3, maxShare: 0.25 });
  });
  it("S6 日数が少ない（2 日）：31 日のうち 2 日 → 数のまま", () => {
    expect(textOf(inputOf("2027-01-01", at(31, [3, 20])))).toBe("10mm以上の雨の日は、31日のうち2日");
  });
  it("S7 期間が短い（7 日）：この7日間では1日（「7日に1日」と言わない）", () => {
    expect(textOf(inputOf("2027-01-04", at(7, [3])))).toBe("10mm以上の雨の日は、この7日間では1日");
    expect(textOf(inputOf("2027-01-01", at(29, [2, 12, 22])))).toBe("10mm以上の雨の日は、この29日間では3日");
  });
  it("S8 0 日（そろったとき）：一度もありませんでした", () => {
    expect(textOf(inputOf("2026-11-01", at(30, [])))).toBe("10mm以上の雨の日は、この30日間では一度もありませんでした");
  });
  it("S9 速報の日を使えば添える", () => {
    expect(textOf(inputOf("2026-11-01", at(30, [2, 12, 22], "0", "p")))).toBe("10mm以上の雨の日は、10日に1日（30日のうち3日）（速報値を含む）");
  });
});

describe("記録の無い日があるとき（N日に1日は言わない）", () => {
  it("G1 行の無い日と資料不足の日：少なくとも（記録なしの日数を添える）", () => {
    const i = inputOf("2026-11-01", at(30, [2, 12, 22]).replace(/^0/, "x").replace(/0$/, "i"));
    expect(i.count).toEqual({ n: 3, unknownDays: 2, expected: 30, used: 28 });
    expect(textOf(i)).toBe("10mm以上の雨の日は、30日のうち少なくとも3日（2日は記録なし）");
  });
  it("G2 0 日で記録の無い日がある：確かめられた日に限る（少なくとも 0 日と言わない）", () => {
    expect(textOf(inputOf("2026-11-01", at(30, []).replace(/^000/, "xxx")))).toBe("10mm以上の雨の日は、確かめられた27日では一度もありませんでした（3日は記録なし）");
  });
  it("G3 全部の日に記録が無い：入口が断り、手で作った答え（used 0）でも言わない", () => {
    expect(() => inputOf("2026-11-01", "xxxxxxx")).toThrow(/refused/);
    const i = inputOf("2026-11-01", at(7, []));
    expect(textOf({ ...i, count: { n: 0, unknownDays: 7, expected: 7, used: 0 } })).toBeNull();
  });
});

describe("分母 2 つ（shareOf）", () => {
  it("確かめられた日の中（n÷used）と、期間全体の幅（n÷expected 〜 (n+不明)÷expected）を分ける", () => {
    expect(shareOf({ n: 3, unknownDays: 2, expected: 30, used: 28 })).toEqual({ among: 3 / 28, whole: { lo: 3 / 30, hi: 5 / 30 } });
    expect(shareOf({ n: 3, unknownDays: 0, expected: 30, used: 30 })).toEqual({ among: 0.1, whole: { lo: 0.1, hi: 0.1 } });
    expect(shareOf({ n: 0, unknownDays: 7, expected: 7, used: 0 }).among).toBeNull();
  });
});

describe("言葉の台帳の決まり", () => {
  const cases = ["0R0000000000R000000000R0000000", at(31, [2, 12, 22]), at(31, [1, 9, 17, 25]), at(31, [3, 20]), at(7, [3]), at(30, []), at(30, [2]).replace(/^0/, "x"), at(30, []).replace(/^0/, "x")];
  it("どの入力でも、成り立つ言い分けはちょうど 1 つ（互いに排他）", () => {
    for (const p of cases) {
      const i = inputOf(p.length === 7 ? "2027-01-04" : "2026-11-01", p);
      expect(SHARE_WORDS.filter((w) => judgeWord(w, shareStateOf(i), { baseDate: "2027-02-10" }).verdict === "satisfied").map((w) => w.id), p).toHaveLength(1);
    }
  });
  it("どの文も、期間の日数（または確かめられた日数）と数えた日数を残す。「およそ」は割り切れない言い分けだけ", () => {
    for (const r of SHARE_WORDS) {
      const t = r.forms.observed!;
      expect(t, r.id).toMatch(/\{days\}|\{used\}/);
      expect(t.includes("およそ"), r.id).toBe(r.id === "share.about");
      expect(t.includes("日に1日"), r.id).toBe(r.id === "share.every" || r.id === "share.about");
    }
  });
  it("壊すと落ちる：数えの答えが整っていなければ（used + 不明 ≠ 期間）どれも言わない", () => {
    const i = inputOf("2026-11-01", at(30, [2, 12, 22]));
    expect(textOf({ ...i, count: { ...i.count, used: 29 } })).toBeNull();
    expect(textOf({ ...i, count: { ...i.count, n: 31, used: 30 } })).toBeNull();
  });
});
