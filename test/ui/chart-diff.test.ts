// 日のグラフの差の 1 文（src/ui/chartDiff.ts）：視程の上限（20 km で止まる＝「20 km以上」）は下の端として扱う。
// 時間ごとの表（src/dayDetail.ts の visibilityDiff）と同じ考え方：どちらも上限なら差は分からない、片方だけなら「少なくとも」。
import { describe, expect, it } from "vitest";
import { atLeastCapOf, diffSentence, tableCells } from "../../src/ui/chartDiff";
import { hourlyExtreme } from "../../src/chartMetrics";
import { signedDiff } from "../../src/design/format";
import type { WeatherRow } from "../../shared/types";
import { censorOf } from "../../shared/wpe/vars";

describe("差の 1 文と打ち切りのある値（視程）", () => {
  const cap = atLeastCapOf("visibility");

  it("上限は取得元の打ち切りの仕様（censorOf）から取る。打ち切りの無い項目は無し", () => {
    expect(cap).toBe(censorOf("hour.visibility")!.at);
    expect(atLeastCapOf("temp")).toBeUndefined();
  });

  it("どちらも上限なら、差は分からない（「どちらも 20.0km」と言い切らない）", () => {
    expect(diffSentence("最小視程", "km", 20, 20, 1, "前年", false, cap)).toBe("最小視程は両日とも20 km以上。差は分かりません");
  });

  it("片方だけ上限なら「少なくとも」（向きは値の順）", () => {
    expect(diffSentence("最小視程", "km", 20, 12, 1, "前年", false, cap)).toBe("最小視程は、前年より少なくとも8.0 km長い");
    expect(diffSentence("最小視程", "km", 12, 20, 1, "先週", false, cap)).toBe("最小視程は、先週より少なくとも8.0 km短い");
    expect(diffSentence("最小視程", "km", 20, 12, 1, "先週", true, cap)).toBe("最小視程は、先週より少なくとも8.0 km長い見込み");
    // 下限は切り上げない：20 km以上と 12.04 km の差は少なくとも 7.96 km なので 7.9（12/4 レビュー）。
    expect(diffSentence("最小視程", "km", 20, 12.04, 1, "前年", false, cap)).toBe("最小視程は、前年より少なくとも7.9 km長い");
  });

  it("上限かは丸める前の値で見る：19.97 km は上限ではない（両日とも 20 km以上と言わない）", () => {
    // 20以上 > 19.97 なので向きは分かる。差の大きさは表の桁で言えない（12/4 19:51 渡辺さん：「同じか」は言わない。表は「長い（差は不明）」）。
    expect(diffSentence("最小視程", "km", 20, 19.97, 1, "前年", false, cap)).toBe("最小視程は前年より長い（差は分かりません）");
    expect(diffSentence("最小視程", "km", 19.97, 20, 1, "前年", false, cap)).toBe("最小視程は前年より短い（差は分かりません）");
    // 日の最小・最大は、打ち切りのある値（視程）だけ丸めずに渡す。
    const hours = Array.from({ length: 24 }, (_, i) => ({ date: "2026-11-10", n: i + 1, type: "actual", provider: "JMA", raw: {}, quality: {}, visibility: i === 5 ? 19.97 : 20 }) as unknown as WeatherRow);
    expect(hourlyExtreme(hours, "visibility", "min")).toBe(19.97);
  });

  it("値の表も同じ判定：上限は「20以上」、どちらも上限なら差は「不明」、片方だけなら下の端どうしを切り捨て", () => {
    expect(tableCells(20, 20, 1, signedDiff, cap)).toEqual({ a: "20以上", b: "20以上", diff: "不明" });
    expect(tableCells(20, 12.04, 1, signedDiff, cap)).toEqual({ a: "20以上", b: "12.0", diff: "+7.9以上" });
    expect(tableCells(12, 20, 1, signedDiff, cap)).toEqual({ a: "12.0", b: "20以上", diff: "−8.0以下" });
    expect(tableCells(15, 12, 1, signedDiff, cap)).toEqual({ a: "15.0", b: "12.0", diff: "+3.0" });
    expect(tableCells(20, 12, 1, signedDiff)).toEqual({ a: "20.0", b: "12.0", diff: "+8.0" });
  });

  it("どちらも上限より下なら、これまでどおり", () => {
    expect(diffSentence("最小", "km", 15, 12, 1, "前年", false, cap)).toBe("最小は前年より 3.0km 長い");
    expect(diffSentence("最小", "km", 12, 12, 1, "前年", false, cap)).toBe("最小はどちらも 12.0km");
    expect(diffSentence("最小", "km", 20, null, 1, "前年", false, cap)).toBe("前年の最小を確認できず、差は出せません");
  });

  it("ほかの項目（上限を渡さない）は変わらない", () => {
    expect(diffSentence("最高", "℃", 20, 20, 1, "前年", false)).toBe("最高はどちらも 20.0℃");
    expect(diffSentence("最高", "℃", 20, 12, 1, "前年", false)).toBe("最高は前年より 8.0℃ 高い");
  });

  it("観測の方法が違う日どうし（目視と自動）：1文も差を言わない（12/4 19:51 渡辺さん）", () => {
    expect(diffSentence("最小視程", "km", 20, 12, 1, "前年", false, cap, true)).toBe("最小視程は、観測の方法が違う日どうしなので比べません");
  });

  it("日のグラフは、表と1文に観測の方法の違いを渡す（comparable）", async () => {
    const { readFileSync } = await import("node:fs");
    const src = readFileSync(new URL("../../src/ui/Chart.tsx", import.meta.url), "utf8");
    expect(src).toMatch(/comparable\(/);
    expect(src).toMatch(/apart/);
  });
});
