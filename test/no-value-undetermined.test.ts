// 値が無い理由「判定できない」（R3-04・R3-11、12/4 渡辺さん）。
// 気象庁の表の空欄は、まだ出ていないのか、観測していないのかを表からは決められない。取り込みが空欄から立てる未公表の印
// （unpublished）も、空欄だったことしか言わないので「まだ」の証拠にしない。元の表に × ・/// があれば「欠測」。
// 日付（今日か過去か）でも、取得した日でも決めない。未公表の印は、取り直しの条件・確定の判定・値の採用に使うので、残す。
import { describe, expect, it } from "vitest";
import { NO_VALUE, noValueName, whyMissing } from "../shared/availability";
import { isFixedDay } from "../shared/fixed";
import { fillFrom } from "../src/data/authority";
import { wxMissing, wxMissingDetail } from "../src/ui/wxMissing";
import type { WeatherRow } from "../shared/types";

const day = (date: string, extra: Record<string, unknown> = {}): WeatherRow => ({ date, n: 1, type: "actual", provider: "JMA", raw: {}, quality: {}, ...extra });
const hour = (date: string, n: number, extra: Record<string, unknown> = {}): WeatherRow => ({ date, n, type: "actual", provider: "JMA", raw: {}, quality: {}, ...extra });
const ready = (field: string, date: string, rows: WeatherRow[], hourly = false) =>
  whyMissing({ field, date, state: "ready", hoursState: hourly ? "ready" : undefined, rows, hourly, station: "47893" });

describe("理由「判定できない」", () => {
  it("7つ目の理由として名前と説明がある", () => {
    expect(NO_VALUE.undetermined.label).toBe("判定できない");
    expect(NO_VALUE.undetermined.note).toContain("まだ出ていないのか");
  });

  it("空欄（未公表の印つき）は、今日でも過去でも「判定できない」（日付で「まだ」にしない）", () => {
    const blank = (date: string) => day(date, { sun: null, raw: { sun: "" }, unpublished: ["sun"] });
    expect(ready("sun", "2026-12-04", [blank("2026-12-04")])).toBe("undetermined");
    expect(ready("sun", "2026-11-20", [blank("2026-11-20")])).toBe("undetermined");
  });

  it("古い保存の未公表の印だけ（元の文字なし）でも「まだ」と断定しない", () => {
    expect(ready("sun", "2026-11-24", [day("2026-11-24", { sun: null, unpublished: ["sun"] })])).toBe("undetermined");
  });

  it("空欄（印なし）も「判定できない」", () => {
    expect(ready("pressure", "2026-11-20", [day("2026-11-20", { pressure: null, raw: { pressure: "" } })])).toBe("undetermined");
  });

  // 12/4 17:54 渡辺さんの訂正：気象庁の凡例で /// は「欠測または観測していない」。× だけが欠測。
  it("元の表に × があれば「欠測」、/// は「観測値なし」（日の値の欄では「統計値なし」）", () => {
    expect(ready("pressure", "2026-11-20", [day("2026-11-20", { pressure: null, raw: { pressure: "×" }, quality: { pressure: "missing" } })])).toBe("absent");
    expect(ready("pressure", "2026-12-04", [day("2026-12-04", { pressure: null, raw: { pressure: "///" }, quality: { pressure: "missing" } })])).toBe("unobserved");
    expect(noValueName("unobserved")).toBe("観測値なし");
    expect(noValueName("unobserved", { stat: true })).toBe("統計値なし");
    expect(NO_VALUE.unobserved.note).toContain("欠測または未観測");
    // ほかの理由は、日の値の欄でも名前は同じ
    expect(noValueName("absent", { stat: true })).toBe("欠測");
  });

  it("× と /// が混ざれば、はっきり欠測と言える × が先", () => {
    const rows = [hour("2026-11-20", 12, { radiation: null, raw: { radiation: "///" } }), hour("2026-11-20", 13, { radiation: null, raw: { radiation: "×" } })];
    expect(ready("radiation", "2026-11-20", rows, true)).toBe("absent");
  });

  it("/// と空欄が混ざれば「観測値なし」（記号のある方を言う）", () => {
    const rows = [hour("2026-11-20", 12, { radiation: null, raw: { radiation: "" } }), hour("2026-11-20", 13, { radiation: null, raw: { radiation: "///" } })];
    expect(ready("radiation", "2026-11-20", rows, true)).toBe("unobserved");
  });

  it("時間別：昼の空欄と × が混ざれば「欠測」（明示された欠測が先）", () => {
    const rows = [hour("2026-11-20", 12, { radiation: null, raw: { radiation: "" } }), hour("2026-11-20", 13, { radiation: null, raw: { radiation: "×" } })];
    expect(ready("radiation", "2026-11-20", rows, true)).toBe("absent");
  });

  it("時間別の日射・日照：夜の空欄は理由のある空欄（判定できないに数えない）、昼の空欄は「判定できない」", () => {
    // 高知の 11/20：2時は夜、12時は昼。
    const night = hour("2026-11-20", 2, { radiation: null, raw: { radiation: "" } });
    const noon = hour("2026-11-20", 12, { radiation: null, raw: { radiation: "" } });
    // 夜の空欄しか無く、値が出ないわけが他にある（資料不足）→ 欠測のまま（判定できないにしない）
    const rough = hour("2026-11-20", 13, { radiation: 1.2, raw: { radiation: "1.2]" }, quality: { radiation: "insufficient" } });
    expect(ready("radiation", "2026-11-20", [night, rough], true)).toBe("absent");
    expect(ready("radiation", "2026-11-20", [night, noon], true)).toBe("undetermined");
  });

  it("今までどおり：項目が無い行は取得失敗、始まる前は対象外", () => {
    expect(ready("visibility", "2025-11-08", [day("2025-11-08", { temp: 15 })], true)).toBe("failed");
    expect(ready("visibility", "1989-03-31", [day("1989-03-31", { visibility: null })], true)).toBe("outside");
  });
});

describe("天気の印も同じ基準（日付で「まだ」にしない）", () => {
  it("空欄・行なし・未公表の印は、今日でも過去でも「判定できない」", () => {
    expect(wxMissing([hour("2026-12-04", 3, { weather: null, raw: { weather: "" } })], [3])).toBe("undetermined");
    expect(wxMissing([hour("2026-11-20", 3, { weather: null, raw: { weather: "" } })], [3])).toBe("undetermined");
    expect(wxMissing([], [3, 4])).toBe("undetermined");
    expect(wxMissing([hour("2026-11-20", 3, { unpublished: ["weather"] })], [3])).toBe("undetermined");
  });

  it("元の表に × があれば「欠測」、/// は「観測値なし」", () => {
    expect(wxMissing([hour("2026-11-20", 3, { weather: null, raw: { weather: "×" } })], [3])).toBe("absent");
    expect(wxMissing([hour("2026-12-04", 3, { weather: null, raw: { weather: "///" } })], [3, 4])).toBe("unobserved");
  });

  it("番号が届いて文字にできないときは、観測の欠測と言わない", () => {
    const r = hour("2026-12-02", 1, { raw: { weatherCode: "4" } });
    expect(wxMissing([r], [1])).toBe("undetermined");
    const detail = wxMissingDetail([r], [1], "undetermined");
    expect(detail).toContain("番号 4");
    expect(detail).toContain("変換できない");
    expect(detail).not.toContain("欠測");
  });

  it("説明：空欄は決められないこと、欠測は ×、観測値なしは ///（欠測または未観測）", () => {
    expect(wxMissingDetail([hour("2026-11-20", 3)], [3], "undetermined")).toContain("決められません");
    expect(wxMissingDetail([hour("2026-11-20", 3)], [3], "absent")).toContain("欠測（×）");
    expect(wxMissingDetail([hour("2026-11-20", 3)], [3], "unobserved")).toContain("欠測または未観測");
  });
});

describe("未公表の印の、ほかの使い道は変わらない", () => {
  it("確定の判定：未公表の欄がある日の行は確定にしない", () => {
    const row = day("2026-11-20", { dayWeather: "晴", sun: null, raw: { sun: "" }, unpublished: ["sun"] });
    expect(isFixedDay(row, "2026-12-04")).toBe(false);
    expect(isFixedDay({ ...row, unpublished: [] }, "2026-12-04")).toBe(true);
  });

  it("後から値が届けば、その値を採り、未公表の印は外れる", () => {
    const old = day("2026-12-03", { sun: null, raw: { sun: "" }, unpublished: ["sun"] });
    const next = day("2026-12-03", { sun: 5.2, raw: { sun: "5.2" }, quality: { sun: "normal" }, unpublished: [] });
    const out = fillFrom(old, "jma", next, "jma");
    expect(out.sun).toBe(5.2);
    expect(out.unpublished ?? []).not.toContain("sun");
  });
});
