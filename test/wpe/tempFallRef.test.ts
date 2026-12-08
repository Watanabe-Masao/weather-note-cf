// M3b-P02（12/8 #863 実装審査・設計審査④）：気温の下がり（temp.fallSharp@2）の計算は、Reference（いつもの上がり、ref.tempRiseNormal@2）の値に頼らない。
// 資産台帳の temp.change@2 → ref.tempRiseNormal@2 の依存は消さない（同じ演算の riseDev のため）。ここでは、表の値をすべて変えても、
// 気温の下がりの結果が変わらないこと（反証：頼っていれば変わる）と、同じ表の変更で riseDev は変わること（表の差し替えが効いていること）を確かめる。
import { describe, expect, it, vi } from "vitest";
import { hourly } from "./parity";

const temp = hourly("hour.temp", "temp", "℃", Array.from({ length: 26 }, (_, i) => (i === 8 ? 19 : i === 15 ? 18 : i === 17 ? 14 : i === 22 ? null : 15 + (i % 3) * 0.7)), "2026-12-04T22:00");
const target = { from: "2026-12-05T00:00", to: "2026-12-06T00:00" };

async function load(shift: number | null) {
  vi.resetModules();
  if (shift !== null)
    vi.doMock("../../shared/wpe/tempNormals", async (orig) => {
      const m = await orig<typeof import("../../shared/wpe/tempNormals")>();
      return { ...m, TEMP_RISE_NORMAL_W1: m.TEMP_RISE_NORMAL_W1.map((r) => r.map((v) => (v === null ? null : v + shift))) };
    });
  else vi.doUnmock("../../shared/wpe/tempNormals");
  const tf = await import("../../shared/wpe/tempFall");
  const reg = await import("../../shared/wpe/registry");
  return { fall: tf.runTempFall(temp, target), rise: reg.runNamed("temp.change@2", temp, { win: 1, x: 2 }) };
}

describe("気温の下がりは Reference に頼らない（M3b-P02）", () => {
  it("いつもの上がりの表をすべて ±5℃ ずらしても、気温の下がりの組・変化量・判定・わけは同じ。同じずらしで riseDev は変わる", async () => {
    const base = await load(null);
    for (const s of [5, -5]) {
      const alt = await load(s);
      expect(alt.fall.drops).toEqual(base.fall.drops);
      expect(alt.fall.counts).toEqual(base.fall.counts);
      expect(JSON.stringify(alt.rise)).not.toBe(JSON.stringify(base.rise));
    }
    expect(base.fall.counts.fall).toBe(1);
  });
});
