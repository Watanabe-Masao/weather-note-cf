// 候の話の下書きを本番に出さない見張り（scripts/kou-drafts.mjs）の読み方と比べ方。本物の dist は check の vite build のあとに見る。
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
// @ts-expect-error 型の無い .mjs
import { checkKouDist, kouMarkersOf, kouPublishedOf } from "../scripts/kou-drafts.mjs";

const notes = readFileSync(new URL("../src/koyomi/kouNotes.ts", import.meta.url), "utf8");
const distWith = (body: string) => {
  const d = mkdtempSync(join(tmpdir(), "kou-"));
  mkdirSync(join(d, "client"));
  writeFileSync(join(d, "client", "a.js"), body);
  return d;
};

describe("候の話の見張り", () => {
  it("今のファイルから印と目印（由来と気づきの本文）が読める", () => {
    expect(kouPublishedOf(notes)).not.toBeNull();
    expect(kouMarkersOf(notes).length).toBeGreaterThanOrEqual(6); // 冬至の 3 候 × 由来・気づき
    // 段の区切り（\n）は build で書き方が変わるので、目印は段に分けてある（分けないと見張りが空回りした）
    for (const m of kouMarkersOf(notes)) expect(m).not.toContain("\\n");
  });
  it("下書きの本文が build にあれば落とし、無ければ通す。公開なのに無ければ落とす", () => {
    const m = kouMarkersOf(notes);
    expect(checkKouDist(distWith(`x="${m[0]}"`), false, m).length).toBe(1);
    expect(checkKouDist(distWith("x=1"), false, m)).toEqual([]);
    expect(checkKouDist(distWith("x=1"), true, m).length).toBe(m.length);
    expect(checkKouDist(distWith("x=1"), null, m).length).toBe(1);
    expect(checkKouDist(distWith("x=1"), false, []).length).toBe(1);
  });
});
