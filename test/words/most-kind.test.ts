// 日の天気の種類（shared/dayKinds.ts）と、いちばん多かった天気の言い方（shared/words/mostKind.ts）、12/22。
// 入力は行から dayKindsOf・tallyKinds で作る（手で書いた日数を信じない）。期待の日数は並びの字を手で数えた。
import { describe, expect, it } from "vitest";
import { MOST_MIN_DAYS, type MostKindInput, mostKindStateOf } from "../../shared/claims/mostKind";
import { dayKindOfText, dayKindsOf, tallyKinds } from "../../shared/dayKinds";
import type { WeatherRow } from "../../shared/types";
import { judgeWord, sayOneOf } from "../../shared/words/rule";
import { MOST_KIND_BY_ID, MOST_KIND_MAIN, MOST_KIND_WORDS } from "../../shared/words/mostKind";

const dates = (from: string, n: number) => Array.from({ length: n }, (_, i) => new Date(Date.parse(`${from}T00:00:00Z`) + i * 864e5).toISOString().slice(0, 10));
const TEXT: Record<string, string> = { s: "晴", c: "曇", r: "雨", w: "雪" };
const row = (date: string, o: Partial<WeatherRow>): WeatherRow => ({ date, n: 0, type: "actual", provider: "JMA", raw: {}, quality: {}, temp: 10, max: 15, min: 5, rain: 0, sun: 5, ...o });
/** 並びの 1 字が 1 日：s 晴・c 曇・r 雨・w 雪、e＝概況がまだ（推定の材料はある）、f＝予報の日、x＝行が無い。 */
function inputOf(pat: string, from = "2026-11-01"): MostKindInput {
  const ds = dates(from, pat.length);
  const days = ds.map((d, k) => {
    const ch = pat[k]!;
    if (ch === "x") return { date: d, row: null };
    if (ch === "f") return { date: d, row: row(d, { type: "forecast", provider: "Open-Meteo", dayWeather: "晴" }) };
    if (ch === "e") return { date: d, row: row(d, { rain: 12, sun: 0 }) };
    return { date: d, row: row(d, { dayWeather: TEXT[ch] }) };
  });
  return { where: "47893", from: ds[0]!, to: ds[ds.length - 1]!, tally: tallyKinds(dayKindsOf(days)) };
}
const textOf = (i: MostKindInput) => {
  const r = sayOneOf(MOST_KIND_MAIN, MOST_KIND_BY_ID, mostKindStateOf(i), { baseDate: "2026-12-22" });
  return r.kind === "accepted" ? r.text : null;
};

describe("日の天気の種類（概況の初めの言葉）", () => {
  it("初めの言葉で決める。後ろの時々・一時・後は種類を変えない", () => {
    const cases: [string, string | null][] = [
      ["晴", "sun"], ["快晴", "sun"], ["晴時々曇", "sun"], ["晴一時雨", "sun"], ["晴後雨", "sun"],
      ["曇", "cloud"], ["曇時々晴", "cloud"], ["曇一時雨", "cloud"], ["薄曇", "cloud"], ["霧", "cloud"],
      ["雨", "rain"], ["雨後晴", "rain"], ["大雨", "rain"], ["霧雨", "rain"], ["雷雨", "rain"], ["みぞれ", "snow"],
      ["雪", "snow"], ["雪時々曇", "snow"], ["くもりのち晴れ", "cloud"], ["", null], ["不明", null],
    ];
    expect(cases.map(([t]) => [t, dayKindOfText(t)])).toEqual(cases);
  });
  it("観測の行の概況だけを読む：概況がまだの日（推定は数えない）・予報の日・行の無い日は分からない、わけを返す", () => {
    const s = dayKindsOf([
      { date: "2026-11-01", row: row("2026-11-01", { rain: 12, sun: 0 }) },
      { date: "2026-11-02", row: row("2026-11-02", { type: "forecast", dayWeather: "晴" }) },
      { date: "2026-11-03", row: null },
      { date: "2026-11-04", row: row("2026-11-04", { dayWeather: "曇後雨" }) },
    ]);
    expect(s).toEqual([
      { t: "2026-11-01", kind: null, why: "no-summary" },
      { t: "2026-11-02", kind: null, why: "forecast" },
      { t: "2026-11-03", kind: null, why: "no-row" },
      { t: "2026-11-04", kind: "cloud" },
    ]);
  });
});

describe("いちばん多かった天気", () => {
  it("M1 1 つに決まる：晴れ 4・くもり 2・雨 1", () => {
    expect(textOf(inputOf("sscsrsc"))).toBe("この7日間でいちばん多かったのは、晴れの日（4日）");
  });
  it("M2 同じ数で並ぶ：両方を言い、1 つに決めない", () => {
    expect(textOf(inputOf("sscccsr"))).toBe("この7日間は、晴れとくもりの日が同じ3日でいちばん多かった");
    expect(textOf(inputOf("sscrrcw"))).toBe("この7日間は、晴れとくもりと雨の日が同じ2日でいちばん多かった");
  });
  it("M3 分からない日：差が分からない日より大きければ「少なくとも」で言う", () => {
    // 晴れ 6・くもり 2・分からない 3（予報・概況まだ・行なし）。差 4 > 3。
    expect(textOf(inputOf("sssssscc" + "fex"))).toBe("この11日間でいちばん多かったのは、晴れの日（少なくとも6日、3日は分からない）");
  });
  it("M4 分からない日：差が分からない日の数以下なら言わない（全部 2 位なら並ぶ・抜かれる）", () => {
    // 晴れ 5・くもり 2・分からない 3。差 3 は 3 より大きくない。
    expect(textOf(inputOf("sssssccfex"))).toBeNull();
    // 同じ数で、分からない日がある。
    expect(textOf(inputOf("ssscccx"))).toBeNull();
  });
  it("M5 期間が短い（6 日）は言わない。7 日からは言う", () => {
    expect(textOf(inputOf("sssscc"))).toBeNull();
    expect(textOf(inputOf("ssssccc"))).not.toBeNull();
    expect(MOST_MIN_DAYS).toBe(7);
  });
  it("M6 全部の日が分からない：言わない", () => {
    expect(textOf(inputOf("xxxxxxx"))).toBeNull();
  });
  it("M7 1 か月：雪 1 日は 2 位にならない並びでも、数のとおり（くもり 12・晴れ 11・雨 7・雪 1）", () => {
    expect(textOf(inputOf("cscscscscscscscscscscsrrrrrrrcw"))).toBe("この31日間でいちばん多かったのは、くもりの日（12日）");
  });
});

describe("言葉の台帳の決まり", () => {
  const cases = ["sscsrsc", "sscccsr", "sssssscc" + "fex", "sssssccfex", "sssscc", "xxxxxxx", "ssscccx"];
  it("どの入力でも、成り立つ言い分けは 1 つ以下（互いに排他）", () => {
    for (const p of cases) expect(MOST_KIND_WORDS.filter((w) => judgeWord(w, mostKindStateOf(inputOf(p)), { baseDate: "2026-12-22" }).verdict === "satisfied").length, p).toBeLessThanOrEqual(1);
  });
  it("どの文も期間の日数と日数を残す。「少なくとも」は分からない日のある言い分けだけ", () => {
    for (const r of MOST_KIND_WORDS) {
      const t = r.forms.observed!;
      expect(t, r.id).toMatch(/\{days\}.*\{n\}/);
      expect(t.includes("少なくとも"), r.id).toBe(r.id === "most.atLeast");
    }
  });
  it("壊すと落ちる：日数の和が期間と合わなければ言わない", () => {
    const i = inputOf("sscsrsc");
    expect(textOf({ ...i, tally: { ...i.tally, expected: 8 } })).toBeNull();
  });
});
