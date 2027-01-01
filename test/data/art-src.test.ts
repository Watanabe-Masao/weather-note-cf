// 使っている絵には、元の画像がある。元の画像は非公開の weather-note-art-src にあり、CI からは見えないので、
// 一覧（scripts/art-src-list.json、scripts/art-src-list.ts が書く）と照らす。一覧が本物と合っているかは、ここでは確かめられない。
import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import list from "../../scripts/art-src-list.json";
import { EVENT_ART, EVENT_ART_THEMES, type EventArtKey } from "../../src/design/eventAssets";
import { STORY_ASSETS } from "../../src/design/story/storyAssets";

const has = (f: string) => Object.hasOwn(list, f);

describe("元の画像の一覧", () => {
  it("見出しの絵（3テーマ）と四角い絵の元が、全部ある", () => {
    const keys = (Object.keys(EVENT_ART) as EventArtKey[]).filter((k) => EVENT_ART[k]);
    expect(keys.length).toBeGreaterThan(0);
    const want = keys.flatMap((k) => [...EVENT_ART_THEMES.map((t) => `event/${k}-${t}.png`), ...(EVENT_ART[k]!.icon ? [`event/${k}-icon.png`] : [])]);
    expect(want.filter((f) => !has(f))).toEqual([]);
  });

  it("物語の絵の元が、全部ある（file の無い物は、満月ごとの sheet.png）", () => {
    const want = Object.entries(STORY_ASSETS).flatMap(([moon, a]) => Object.values(a).map((x) => x.file ?? `story/${moon}/sheet.png`));
    expect(want.length).toBeGreaterThan(0);
    expect([...new Set(want)].filter((f) => !has(f))).toEqual([]);
  });

  it("元の画像を、このリポジトリに置かない（置き場は weather-note-art-src）", () => {
    expect(existsSync("design-src")).toBe(false);
  });
});
