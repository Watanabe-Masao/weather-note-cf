// @vitest-environment jsdom
// 読みものの入口（1/2 渡辺さん、札で「暦のページと話の終わりの両方」）。故障の想定：入口が消える・二重に出る、季節の話が日とずれる、押しても別の話が開く。
import { act, createElement, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ReadingShelf } from "../../src/koyomi/ReadingShelf";
import { GeshiSheet } from "../../src/reading/GeshiSheet";
import { ReadingSheet } from "../../src/reading/ReadingSheet";
import { RikkaSheet } from "../../src/reading/RikkaSheet";
import { RisshunSheet } from "../../src/reading/RisshunSheet";
import { RisshuSheet } from "../../src/reading/RisshuSheet";
import { RittouSheet } from "../../src/reading/RittouSheet";
import { ShubunSheet } from "../../src/reading/ShubunSheet";
import { ShunbunSheet } from "../../src/reading/ShunbunSheet";
import { ReadingShelf as LazyShelf } from "../../src/ui/lazyScreens";

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("matchMedia", (q: string) => ({ matches: false, media: q, addEventListener() {}, removeEventListener() {} }));
});
let root: Root | null = null;
const close = () => act(() => root?.unmount());
afterEach(() => {
  close();
  root = null;
});
const plain = (e: Element | null | undefined) => (e?.textContent ?? "").replaceAll("\u200b", "");
function open(el: ReactElement) {
  if (root) close();
  const host = document.createElement("div");
  document.body.replaceChildren(host);
  root = createRoot(host);
  act(() => root!.render(el));
}
const rows = () => [...document.body.querySelectorAll(".nw-read")].map((r) => [plain(r.querySelector(".nw-read-kicker")), plain(r.querySelector(".nw-read-title"))]);
const SORA = "空が、高くなるころ";
const MONO = "季節の、ものさし";
/** 季節の話の絵のファイルの頭。 */
const ART: Record<string, string> = { 立春: "risshun-", 春分: "shunbun-", 立夏: "rikka-", 夏至: "geshi-", 立秋: "risshu-", 秋分: "shubun-", 立冬: "rittou-", 冬至: "toji-" };

it("暦の並び：はじめはいまの季節の話（節気の日に替わり、次の 8 つの節気の前の日まで同じ）、次に季節の空、終わりに共通ページ", () => {
  const first = (today: string) => {
    open(createElement(ReadingShelf, { today }));
    const r = rows();
    expect(r.slice(1), today).toEqual([["季節の空", SORA], ["八つの話をつなぐページ", MONO]]);
    return r[0]![0]!.replace("いまの季節の話　", "");
  };
  // 日付は国立天文台の暦要項 2027 年（節気の日と、その前の日）
  const days: [string, string, string][] = [
    ["2027-02-04", "冬至", "立春"], ["2027-03-21", "立春", "春分"], ["2027-05-06", "春分", "立夏"], ["2027-06-21", "立夏", "夏至"],
    ["2027-08-08", "夏至", "立秋"], ["2027-09-23", "立秋", "秋分"], ["2027-11-08", "秋分", "立冬"], ["2027-12-22", "立冬", "冬至"],
  ];
  for (const [d, before, on] of days) {
    const eve = new Date(Date.parse(`${d}T00:00:00Z`) - 86400000).toISOString().slice(0, 10);
    expect([first(eve), first(d)], d).toEqual([before, on]);
  }
});

it("暦のページが使う、遅れて読む入口からも、同じ並びが出る", async () => {
  open(createElement(LazyShelf!, { today: "2027-01-02" }));
  await vi.waitFor(async () => {
    await act(async () => {});
    expect(rows().map((r) => r[0])).toEqual(["いまの季節の話　冬至", "季節の空", "八つの話をつなぐページ"]);
  }, { timeout: 15000 });
}, 20000);

/** i 番めの行を押し、その行の題の話が開くのを待つ。 */
async function press(i: number) {
  const title = rows()[i]![1]!;
  const before = document.body.querySelectorAll(".msheet").length;
  await act(async () => (document.body.querySelectorAll(".nw-read")[i] as HTMLButtonElement).click());
  await vi.waitFor(async () => {
    await act(async () => {});
    const sheets = [...document.body.querySelectorAll(".msheet")];
    expect(sheets, title).toHaveLength(before + 1);
    expect([...sheets.at(-1)!.querySelectorAll("h2")].map(plain), title).toContain(title);
  }, { timeout: 15000 });
}

it("並びを押すと、その行の題の話が開く（8 つの季節の話と、季節の空・共通ページ）。絵は 8 話でちがう", async () => {
  const arts = new Set<string>();
  for (const today of ["2027-01-10", "2027-02-10", "2027-03-25", "2027-05-10", "2027-06-25", "2027-08-10", "2027-09-25", "2027-11-10"]) {
    open(createElement(ReadingShelf, { today }));
    const src = document.body.querySelector(".nw-read img")!.getAttribute("src")!;
    const key = ART[rows()[0]![0]!.replace("いまの季節の話　", "")]!;
    expect(src, today).toContain(key);
    arts.add(src);
    await press(0);
  }
  expect(arts.size).toBe(8);
  for (const i of [1, 2]) {
    open(createElement(ReadingShelf, { today: "2027-01-02" }));
    await press(i);
  }
}, 60000);

it("話の中と終わりの 1 行を押すと、その題の話が開く", async () => {
  for (const i of [0, 1]) {
    open(createElement(GeshiSheet, { onClose: () => {} }));
    await vi.waitFor(async () => {
      await act(async () => {});
      expect(rows().map((r) => r[1])).toEqual([SORA, MONO]);
    }, { timeout: 15000 });
    await press(i);
  }
}, 60000);

it("話の終わり：8 話とも、問いのすぐあとに共通ページへの 1 行。季節の空へは夏至と秋分だけ。形（絵・題・分）は暦の並びと同じ", async () => {
  const shape = (title: string) => {
    const e = [...document.body.querySelectorAll(".nw-read")].filter((r) => plain(r.querySelector(".nw-read-title")) === title);
    return e.map((r) => [r.querySelector("img")?.getAttribute("src"), plain(r.querySelector(".nw-read-meta"))]);
  };
  open(createElement(ReadingShelf, { today: "2027-01-02" }));
  const [mono, sora] = [shape(MONO), shape(SORA)];
  expect([mono.length, sora.length, mono[0]![1], sora[0]![1]]).toEqual([1, 1, "約 12 分の読みもの", "約 5 分の読みもの"]);
  for (const Sheet of [ReadingSheet, RisshunSheet, ShunbunSheet, RikkaSheet, GeshiSheet, RisshuSheet, ShubunSheet, RittouSheet]) {
    open(createElement(Sheet, { onClose: () => {} }));
    await vi.waitFor(async () => {
      await act(async () => {});
      expect(plain(document.body.querySelector(".rd-after + .rd-read .nw-read-title")), Sheet.name).toBe(MONO);
    }, { timeout: 15000 });
    expect(shape(MONO), Sheet.name).toEqual(mono);
    expect(shape(SORA), Sheet.name).toEqual(Sheet === GeshiSheet || Sheet === ShubunSheet ? sora : []);
  }
}, 30000);
