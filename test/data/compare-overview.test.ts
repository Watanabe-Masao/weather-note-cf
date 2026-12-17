// @vitest-environment jsdom
// 比較のまとめの概要（12/18 渡辺さん 案 A「概要｜表 で 1日と同じ形」、src/ui/CompareSummary.tsx Overview）：
// 札の数と差は表と同じ（同じ cells から）。差は矢印で言い（↑ 高い・多い、↓ 低い・少ない、＝ 同じ）、上の今日の答えがあるときは
// 同じ差（気温・降水）の札を出さない（同じ差を 2 か所で言わない）。
import { describe, expect, it, vi } from "vitest";
import { arrowDiff, CompareSummary } from "../../src/ui/CompareSummary";
import { renderPart } from "../support/renderPart";
import { day, STATION } from "../support/stage2Examples";
import { FIXED, storeWith } from "../support/store";

vi.mock("../../src/data/air", async (orig) => ({ ...(await orig<Record<string, unknown>>()), useAir: () => ({ r: null, unsupported: false }), useAirDays: () => new Map() }));

const A = "2026-11-03";
const B = "2025-11-03";
const store = storeWith(FIXED, { [A]: day(A, "actual", 20.0, 10.0, 0, { sun: 0.5, humidity: 62, wind: 2.9 }), [B]: day(B, "actual", 23.8, 13.9, 5.1, { sun: 3.3, humidity: 56, wind: 1.9 }) });
const draw = (face: "overview" | "table", top: unknown = null) =>
  renderPart(CompareSummary as never, { store, station: STATION, target: A, other: B, today: "2026-11-10", all: true, face, top } as never, null, (b) => (b.querySelector(face === "overview" ? ".cs-overview" : ".compare-summary") as HTMLElement | null)?.textContent ?? "");

describe("比較のまとめの概要：表と同じ数と差を矢印で", () => {
  it("差の書き方：+ は ↑、− は ↓、±0 は ＝、上限つき・比べられないはそのまま", () => {
    expect([arrowDiff("+2.7"), arrowDiff("−0.2"), arrowDiff("±0.0"), arrowDiff("±0"), arrowDiff("+7.9以上"), arrowDiff("—")]).toEqual(["↑ 2.7", "↓ 0.2", "＝", "＝", "↑ 7.9以上", "—"]);
  });
  it("気温・降水・日照・湿度・風速の札：数は対象日、下に比較日と矢印の差（表の差と同じ）", () => {
    const t = draw("overview");
    for (const s of ["20.0", "比較日 23.8", "↓ 3.8", "比較日 13.9", "↓ 3.9", "0.0", "比較日 5.1", "↓ 5.1", "比較日 3.3", "↓ 2.8", "比較日 56", "↑ 6", "比較日 1.9", "↑ 1.0"]) expect([s, t.includes(s)]).toEqual([s, true]);
    const table = draw("table");
    for (const d of ["−3.8", "−3.9", "−5.1", "−2.8", "+6", "+1.0"]) expect([d, table.includes(d)]).toEqual([d, true]);
  });
  it("上に今日の答えがあるときは、同じ差の札（気温・降水）を出さない", () => {
    const t = draw("overview", "今日の答え");
    expect(t.includes("比較日 23.8")).toBe(false);
    expect(t.includes("比較日 5.1")).toBe(false);
    expect(t.includes("比較日 3.3")).toBe(true);
  });
  it("表の面は今までの表（概要の札は無い）", () => {
    expect(renderPart(CompareSummary as never, { store, station: STATION, target: A, other: B, today: "2026-11-10", all: true, face: "table" } as never, null, (b) => String(b.querySelectorAll(".cs-overview").length))).toBe("0");
  });
});
