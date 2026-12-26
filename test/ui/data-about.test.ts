// データの有無を伝える面の行（src/ui/dataAbout/lines.ts）：一覧から作り、わけを取り違えない。
import { expect, it } from "vitest";
import { HOLDINGS, holdingOn, SHOWN } from "../../shared/dataHoldings";
import { noneGroups, seenLines } from "../../src/ui/dataAbout/lines";

it("調べるためだけの物のほかは、全部に画面の名前がある。どこにも無い物には、わけの種類がある", () => {
  expect(HOLDINGS.filter((h) => !h.lookOnly && !h.brief).map((h) => h.id)).toEqual([]);
  expect(HOLDINGS.filter((h) => (h.spans.length === 0) !== (h.absent !== undefined)).map((h) => h.id)).toEqual([]);
  expect(SHOWN.some((h) => h.lookOnly)).toBe(false);
});
it("見た物は組ごとに 1 行。知らない id は出さない", () => {
  expect(seenLines(["obs-10min", "obs-hourly", "records", "naku-natta"])).toEqual(["高知の観測（1時間ごと・10分ごと）", "高知の観測史上の順位"]);
});
it("取れない物を、観測していない・保存を始める前・保存していない に分ける（12/8）", () => {
  const none = SHOWN.filter((h) => holdingOn(h, "2026-12-08", "2026-12-26").state === "none").map((h) => h.id);
  expect(noneGroups(none)).toEqual([
    { why: "観測していない", items: ["雲の量", "高知の真上の気温"] },
    { why: "保存を始める前だった", items: ["高知の真上の風（2026年12月23日から保存）", "雨の予測の絵（2026年12月17日から保存）", "予報モデルの上空の計算（2026年12月25日から保存）"] },
    { why: "保存していない", items: ["衛星の雲の画像"] },
  ]);
});
