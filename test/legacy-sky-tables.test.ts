// 古い空の予報の表の見張り（2026-11-30 渡辺さん：「後で忘れた頃に重複としてごちゃごちゃにならなければ、消さずに残してよい」）。
// sky_forecast_history・sky_forecast_fetch_log は 11/27 までの表。中身は新しい表（sky_forecast_values・sky_forecast_receipts、
// 受信の ID は legacy:）へ一度だけ写した。消さずに残すが、読むのは写す処理（worker/src/skyHistory.ts）だけにする。
// ほかの所が古い表を読み始めたら、同じ値が2か所から出て食い違うので、ここで落とす。
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = join(__dirname, "..");
const files = (dir: string): string[] =>
  readdirSync(join(ROOT, dir)).flatMap((n) => {
    const p = join(dir, n);
    if (n === "node_modules") return [];
    return statSync(join(ROOT, p)).isDirectory() ? files(p) : /\.(ts|tsx)$/.test(n) ? [p] : [];
  });
const LEGACY = /\bsky_forecast_(history|fetch_log)\b/;

describe("古い空の予報の表（11/27 まで）", () => {
  it("読むのは、新しい表へ写す処理だけ", () => {
    const users = ["worker", "src", "shared"].flatMap(files).filter((p) => LEGACY.test(readFileSync(join(ROOT, p), "utf8")));
    expect(users).toEqual([join("worker", "src", "skyHistory.ts")]);
  });
  it("データの地図に「旧・読まない」と書いてある", () => {
    const map = readFileSync(join(ROOT, "docs", "data-map.md"), "utf8");
    expect(map).toContain("`sky_forecast_history`・`sky_forecast_fetch_log`（旧・11/27 まで。読まない・消さない）");
  });
});
