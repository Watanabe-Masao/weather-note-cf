// 起動の時間（src/startupTiming.ts）：管理者の「全部コピー」に付く行の書き方。
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { startupText } from "../../src/account/startupText";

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

describe("自前の上限（A03）", () => {
  it("端末から読んだ回で上限を越えたら添える。通信した回・上限の内は添えない", () => {
    const t = startupText([
      { at: "2026-12-01T09:00:00.000Z", mode: "compare", fcp: 400, view: 1300, jsKb: 0, jsCount: 5, sw: true },
      { at: "2026-12-01T08:59:00.000Z", mode: "day", fcp: 400, view: 1300, jsKb: 300, jsCount: 5, sw: true },
      { at: "2026-12-01T08:58:00.000Z", mode: "day", fcp: 300, view: 470, jsKb: 0, jsCount: 5, sw: true },
    ]).split("\n");
    expect(t[1]).toContain("数字が出るまで 1.30秒（上限 1.2秒を越えた）");
    expect(t[2]).not.toContain("上限");
    expect(t[3]).not.toContain("上限");
  });
});

describe("開いた画面（1日・比較）", () => {
  it("記録に画面の名前を添える（古い記録には無いので、そのまま）", () => {
    const t = startupText([
      { at: "2026-11-30T12:01:00.000Z", mode: "compare", fcp: 820, view: 1830, jsKb: 0, jsCount: 4, sw: true },
      { at: "2026-11-30T11:58:00.000Z", mode: "day", fcp: 820, view: 1830, jsKb: 0, jsCount: 4, sw: true },
    ]);
    expect(t).toContain("- 11-30 12:01（UTC）・比較：最初の描画");
    expect(t).toContain("- 11-30 11:58（UTC）・1日：最初の描画");
  });

  // 端末の保存と時計を、試験の中だけ用意する（試験は node で動く）。
  const saved = new Map<string, string>();
  beforeEach(() => {
    saved.clear();
    vi.resetModules();
    vi.useFakeTimers();
    vi.stubGlobal("localStorage", { getItem: (k: string) => saved.get(k) ?? null, setItem: (k: string, v: string) => saved.set(k, v) });
    vi.stubGlobal("navigator", {});
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  const fresh = () => import("../../src/startupTiming");

  it("開いた画面で数字が出たら、その画面として1回だけ記録する", async () => {
    const t = await fresh();
    t.startupView("compare");
    t.markFirstView("compare");
    t.markFirstView("day");
    vi.advanceTimersByTime(600);
    const list = t.readStartup();
    expect(list.length).toBe(1);
    expect(list[0].mode).toBe("compare");
  });

  it("ストアの準備と、あとの片付けの時間を、この起動の記録に足す（書いたあとに届いた片付けも）", async () => {
    const t = await fresh();
    t.startupView("day");
    t.noteStartup("store", 12);
    t.markFirstView("day");
    vi.advanceTimersByTime(600);
    t.noteStartup("prune", 34);
    expect(t.readStartup()[0]).toMatchObject({ storeMs: 12, pruneMs: 34 });
    expect(startupText()).toContain("・ストアの準備 12ms・後の片付け 34ms");
  });

  it("比較で開いた回：見ている日・比べる日の数字と、ほかの比べ方の先読みの始まりを足す（それぞれ最初の1回、rv-9）", async () => {
    const t = await fresh();
    vi.stubGlobal("performance", { now: () => 700, getEntriesByName: () => [], getEntriesByType: () => [] });
    t.startupView("compare");
    t.noteCompareStartup("target");
    t.noteCompareStartup("compare");
    t.markFirstView("compare");
    vi.advanceTimersByTime(600);
    vi.stubGlobal("performance", { now: () => 1750, getEntriesByName: () => [], getEntriesByType: () => [] });
    t.noteCompareStartup("prefetch", 58);
    t.noteCompareStartup("target");
    expect(t.readStartup()[0]).toMatchObject({ targetMs: 700, compareMs: 700, prefetchMs: 1750, prefetchDays: 58 });
    expect(startupText()).toContain("・見ている日の数字 0.70秒・比べる日の数字 0.70秒・ほかの比べ方の先読み 1.75秒から（58日）");
  });

  it("1日で開いた回には、比較の中身を足さない", async () => {
    const t = await fresh();
    vi.stubGlobal("performance", { now: () => 700, getEntriesByName: () => [], getEntriesByType: () => [] });
    t.startupView("day");
    t.noteCompareStartup("prefetch", 58);
    t.markFirstView("day");
    vi.advanceTimersByTime(600);
    expect(t.readStartup()[0].prefetchMs).toBeUndefined();
  });

  it("数字が出る前に別の画面へ移った回は、記録しない（移るまでの時間が入るため）", async () => {
    const t = await fresh();
    t.startupView("compare");
    t.markFirstView("day");
    t.markFirstView("compare");
    vi.advanceTimersByTime(600);
    expect(t.readStartup()).toEqual([]);
  });
});
