// 起動の時間（src/startupTiming.ts）：管理者の「全部コピー」に付く行の書き方。
import { describe, expect, it } from "vitest";
import { startupText } from "../../src/startupTiming";

describe("起動の時間の行", () => {
  it("記録が無いときは、そう書く", () => {
    expect(startupText([])).toContain("まだ記録がありません");
  });
  it("新しい順に、最初の描画・数字が出るまで・JS の量（端末からなら通信なし）", () => {
    const t = startupText([
      { at: "2026-11-30T12:01:00.000Z", fcp: 820, view: 1830, jsKb: 0, jsCount: 4, sw: true },
      { at: "2026-11-30T11:58:00.000Z", fcp: 1400, view: 3120, jsKb: 388.5, jsCount: 4, sw: false },
    ]);
    expect(t.split("\n")).toEqual([
      "この端末の起動の時間（新しい順、端末にだけ5回分）",
      "- 11-30 12:01（UTC）：最初の描画 0.82秒・数字が出るまで 1.83秒・JS 4本 通信なし（端末から）",
      "- 11-30 11:58（UTC）：最初の描画 1.40秒・数字が出るまで 3.12秒・JS 4本 388.5kB 通信・Service Worker なし（初めて／更新直後）",
    ]);
  });
});
