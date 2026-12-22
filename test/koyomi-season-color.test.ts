// 暦の季節と色の対応は src/koyomi/seasonColor.ts の 1 か所（12/22 暦のページ UI の見直し：輪・帯・ます・上の糸・七十二候の糸に別々にあった）。
// 暦の中で季節の色の変数を直に書いたら落ちる（色の値を替えたとき、取り残される所を作らない）。
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { SEASON_ARCS, SEASON_VAR } from "../src/koyomi/seasonColor";

const DIR = join(__dirname, "../src/koyomi");
const files = readdirSync(DIR).filter((f) => /\.(tsx?|css)$/.test(f));

describe("暦の季節の色", () => {
  it("季節の色の変数（--season-spring など）を書くのは seasonColor.ts だけ", () => {
    const hit = files.filter((f) => f !== "seasonColor.ts" && /--season-(spring|summer|autumn|winter)\b/.test(readFileSync(join(DIR, f), "utf8")));
    expect(hit).toEqual([]);
  });
  it("4 つの季節に 1 つずつ、別の色", () => {
    expect(Object.keys(SEASON_VAR)).toEqual(["春", "夏", "秋", "冬"]);
    expect(new Set(Object.values(SEASON_VAR)).size).toBe(4);
  });
  it("輪の弧は四立から次の四立まで（立春 315° から、90° ずつ）", () => {
    expect(SEASON_ARCS).toEqual([
      { s: "春", from: 315, to: 45 },
      { s: "夏", from: 45, to: 135 },
      { s: "秋", from: 135, to: 225 },
      { s: "冬", from: 225, to: 315 },
    ]);
  });
});
