// 海面水温の注：本文で最初に触れた節に1つだけ。触れない記事・根拠の控えだけの記事には置かない（2026-12-28）。
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import type { LookbackArticle } from "../../shared/lookback";
import { seaNotePlace } from "../../src/ui/lookback/seaNote";

const made = JSON.parse(readFileSync("e2e/lookback-article.json", "utf8")).article as LookbackArticle;
const SEA = "土佐湾の海面水温は21.5℃でした。";

test("触れない記事と、根拠の控えだけの記事には置かない", () => {
  expect(seaNotePlace(made)).toBeNull();
  expect(seaNotePlace({ ...made, memo: [SEA] })).toBeNull();
});

test("最初に触れた節に置く", () => {
  const flow = { ...made, flow: [...made.flow, { h: "夜", p: SEA }] };
  expect(seaNotePlace(flow)).toBe("flow");
  expect(seaNotePlace({ ...flow, find: { ...made.find, p: [SEA] } })).toBe("find");
  expect(seaNotePlace({ ...flow, lead: SEA })).toBe("top");
  expect(seaNotePlace({ ...made, thinking: { q: "問い", idea: SEA, against: "合わない事実", unknown: "分からないこと" } })).toBe("thinking");
});
