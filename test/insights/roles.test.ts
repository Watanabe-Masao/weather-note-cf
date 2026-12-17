// 書くものの種類（段2 工程9）：どの気づきの kind にも種類があり、決まった振り分けになっている。kind を足して種類を書き忘れたら落ちる。
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { roleOf } from "../../shared/insights/roles";

const DIR = join(__dirname, "../../shared/insights");
const kinds = [...new Set(readdirSync(DIR).filter((f) => f.endsWith(".ts")).flatMap((f) => [...readFileSync(join(DIR, f), "utf8").matchAll(/kind: "((?:day|pair|week|issue)\.[a-zA-Z.]+)"/g)].map((m) => m[1])))].sort();

describe("書くものの種類（段2 工程9）", () => {
  it("どの kind にも種類がある（kind を足したら roles.ts にも足す）", () => {
    expect(kinds.length).toBeGreaterThan(20);
    expect(kinds.filter((k) => roleOf(k, "2026-12-13", "2026-12-13") == null)).toEqual([]);
    expect(roleOf("day.monthRank.max", "2026-12-13", "2026-12-13")).toBe("view");
  });
  it("台風・強風は今日と先の日だけ緊急。過ぎた日は基本", () => {
    expect([roleOf("day.wind", "2026-12-13", "2026-12-13"), roleOf("day.typhoon", "2026-12-14", "2026-12-13"), roleOf("day.wind", "2026-12-12", "2026-12-13")]).toEqual(["urgent", "urgent", "basic"]);
  });
  it("前後との比べ：前も先も基本（先は 12/14 渡辺さん、前は 12/17 渡辺さん E3：X1 の比べはいつも言う）。次の日の朝の冷え込みは更新", () => {
    expect([roleOf("day.flowBack", "d", "d"), roleOf("day.flowAhead", "d", "d"), roleOf("day.nextMorning", "d", "d")]).toEqual(["basic", "basic", "update"]);
  });
  it("比べの条件（曜日・祝日・値の種類）と比較日の天気・雨は基本", () => {
    expect(["pair.weekday", "pair.holiday", "pair.quality", "pair.sky", "pair.rain"].map((k) => roleOf(k, "d", "d"))).toEqual(["basic", "basic", "basic", "basic", "basic"]);
  });
});
