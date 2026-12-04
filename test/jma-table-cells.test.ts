// 気象庁の表の4つの空き方（R3-12、12/4 渡辺さん）：列が無い・空欄・欠測（× ・///）・セルが足りない。
// 取り込み（worker/src/jma-tables.ts）が何を残し、画面の理由（shared/availability.ts whyMissing）と体感モデルの材料
// （src/core/material）がそれをどう読むかを、通しで固定する。
// - 空欄・セルが足りない：まだ出ていないのか、観測していないのかを表から決められない → 判定できない
// - ×：欠測。///：観測値なし（欠測または観測していない、気象庁の凡例）
// - 列が無い：地点がその項目を観測していないという事実は、行からは古い保存の形（#509）と見分けられない。地点ごとの表で
//   「対象外」を決めるのは多地点にする前（R4-08）。それまでは空欄と同じ「判定できない」（言えることを言わないだけで、誤りは出ない）。
import { describe, expect, it } from "vitest";
import { whyMissing } from "../shared/availability";
import type { WeatherRow } from "../shared/types";
import { hourOf } from "../src/core";
import { parseTable } from "../worker/src/jma-tables";

/** 時間別の表（列は 時・気圧（現地・海面）・降水量・気温・露点・湿度・風向・風速・日照・全天日射量・天気・視程 の順。withVis=false で視程の列なし）。 */
function table(rows: string[][], withVis = true): string {
  const head = ["時", "気圧(hPa) 現地", "気圧(hPa) 海面", "降水量(mm)", "気温(℃)", "露点温度(℃)", "湿度(％)", "風向・風速(m/s) 風速", "風向・風速(m/s) 風向", "日照時間(h)", "全天日射量(MJ/㎡)", "天気", ...(withVis ? ["視程(km)"] : [])];
  const th = `<tr>${head.map((h) => `<th>${h}</th>`).join("")}</tr>`;
  const tds = rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("");
  return `<table id="tablefix1">${th}${tds}</table>`;
}
const full = (n: number, over: Partial<Record<number, string>> = {}) => {
  const r = [String(n), "1010.0", "1015.0", "0.0", "12.0", "5.0", "60", "2.0", "北", "0.5", "1.20", "晴", "20.0"];
  for (const [i, v] of Object.entries(over)) r[+i] = v as string;
  return r;
};
const rowsOf = (html: string): WeatherRow[] => parseTable(html, true).map((r) => ({ ...r, date: "2025-11-01", type: "actual", provider: "JMA" }) as WeatherRow);
const why = (field: string, r: WeatherRow) => whyMissing({ field, date: "2025-11-01", state: "ready", hoursState: "ready", rows: [r], hourly: true, station: "47893" });

describe("気象庁の表の4つの空き方（R3-12）", () => {
  it("空欄：値なし・元の文字は空・未公表の印 → 画面は判定できない、材料は blank", () => {
    const [r] = rowsOf(table([full(12, { 4: "" })]));
    expect(r.temp).toBeNull();
    expect(r.raw.temp).toBe("");
    expect(r.unpublished).toContain("temp");
    expect(why("temp", r)).toBe("undetermined");
    expect(hourOf(r, "47893")!.absent.temp).toBe("blank");
  });

  // × は欠測、/// は欠測または観測していない（気象庁の凡例。12/4 17:54 渡辺さんの訂正）。どちらも値は計算に入れない。
  it("× ・///：値なし・元の文字はそのまま・未公表にしない。画面は × が欠測、/// が観測値なし。材料はどちらも notObserved", () => {
    for (const [mark, reason] of [["×", "absent"], ["///", "unobserved"]] as const) {
      const [r] = rowsOf(table([full(12, { 4: mark })]));
      expect(r.temp).toBeNull();
      expect(r.raw.temp).toBe(mark);
      expect(r.unpublished).not.toContain("temp");
      expect(why("temp", r)).toBe(reason);
      expect(hourOf(r, "47893")!.absent.temp).toBe("notObserved");
    }
  });

  it("セルが足りない（行が途中で切れている）：空欄と同じ → 判定できない", () => {
    const [r] = rowsOf(table([full(12).slice(0, 4)]));
    expect(r.temp).toBeNull();
    expect(r.raw.temp).toBe("");
    expect(r.unpublished).toContain("temp");
    expect(why("temp", r)).toBe("undetermined");
    expect(hourOf(r, "47893")!.absent.temp).toBe("blank");
  });

  it("列が無い：欄は値なし・元の文字は空で、未公表にしない → 今は判定できない（対象外は地点ごとの表で、R4-08）", () => {
    const [r] = rowsOf(table([full(12).slice(0, 12)], false));
    expect("visibility" in r).toBe(true);
    expect(r.visibility).toBeNull();
    expect(r.raw.visibility).toBe("");
    expect(r.unpublished).not.toContain("visibility");
    expect(why("visibility", r)).toBe("undetermined");
  });

  it("文字の欄（天気）：空欄と × は元の文字で分かれる", () => {
    const [blank, cross] = rowsOf(table([full(12, { 11: "" }), full(13, { 11: "×" })]));
    expect([blank.weather, blank.raw.weather]).toEqual([null, ""]);
    expect([cross.weather, cross.raw.weather]).toEqual([null, "×"]);
  });
});
