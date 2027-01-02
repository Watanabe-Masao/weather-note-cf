// 下書きの記事を本番に出さない見張り（scripts/reading-drafts.mjs、守り②）の読み方と比べ方。本物の dist は check の vite build のあとに見る。
// 見張りが空回りしない（印や目印を読めないまま通さない）ことと、下書き・公開の両方の向きで落ちることを確かめる。
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
// @ts-expect-error 型の無い .mjs
import { checkDist, equinoxDaysOf, markersOf, publishedOf, STORIES, storyOf } from "../../scripts/reading-drafts.mjs";

const markers = markersOf(readFileSync("src/reading/toji.ts", "utf8"), readFileSync("src/ui/todayAnswer/NearWords.tsx", "utf8"), readFileSync("src/reading/catalog.ts", "utf8"));
function dist(files: Record<string, string>) {
  const dir = mkdtempSync(join(tmpdir(), "rd-"));
  for (const [p, s] of Object.entries(files)) {
    mkdirSync(join(dir, p, ".."), { recursive: true });
    writeFileSync(join(dir, p), s);
  }
  return dir;
}

describe("下書きの記事を本番に出さない見張り", () => {
  it("今のファイルから、印と 4 つの目印が読める", () => {
    expect(publishedOf(readFileSync("src/reading/catalog.ts", "utf8"))).toBe(true);
    expect(Object.values(markers).every((v) => typeof v === "string" && v.length > 0)).toBe(true);
  });
  it("印が読めない・目印が読めないときは落とす（空回りしない）", () => {
    expect(publishedOf("export const TOJI_PUBLISHED = maybe;")).toBeNull();
    expect(checkDist(dist({ "client/a.js": "x" }), null, markers)).toHaveLength(1);
    expect(checkDist(dist({ "client/a.js": "x" }), false, { ...markers, 題: null })).toHaveLength(1);
  });
  it("下書き：題・本文・入口の字・塊の名前のどれかが dist にあれば落とす（\\u の書き方でも）", () => {
    expect(checkDist(dist({ "client/assets/index.js": "const a=1;" }), false, markers)).toEqual([]);
    expect(checkDist(dist({ "client/assets/x.js": `"${markers.題}"` }), false, markers)).toHaveLength(1);
    const esc = [...markers.本文].map((c: string) => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`).join("");
    expect(checkDist(dist({ "weather_note_cf/index.js": `"${esc}"` }), false, markers)).toHaveLength(1);
    expect(checkDist(dist({ "client/sw.js": "/assets/ReadingSheet-abc.js" }), false, markers)).toHaveLength(1);
  });
  it("公開：client に 4 つがそろっていなければ落とす（使う所の条件の外し忘れ）", () => {
    const all = `${markers.題}${markers.本文}${markers.入口の字}`;
    expect(checkDist(dist({ "client/assets/ReadingSheet-a.js": all }), true, markers)).toEqual([]);
    expect(checkDist(dist({ "client/assets/index.js": "x" }), true, markers)).toHaveLength(4);
  });
  it.each(STORIES as { ja: string; file: string; art: string; entryFile?: string }[])("$ja の回：公開中で、印と 5 つの目印（絵のファイルも）が読める。client に 1 つでも無ければ落とし、下書きに戻したら 1 つでもあれば落とす", (story) => {
    const r = storyOf(story, readFileSync("src/reading/catalog.ts", "utf8"), readFileSync(story.file, "utf8"), readFileSync(story.entryFile ?? "src/koyomi/SekkiLightPart.tsx", "utf8"));
    expect(r.published).toBe(true);
    expect(Object.keys(r.markers)).toHaveLength(5);
    expect(existsSync(`src/reading/art/${story.art}.webp`)).toBe(true);
    expect(checkDist(dist({ [`client/assets/${story.art}-abc.webp`]: "x" }), false, r.markers)).toHaveLength(1);
    for (const v of Object.values(r.markers) as (string | null)[]) {
      expect(v).toBeTruthy();
      expect(checkDist(dist({ "client/assets/x.js": `"${v}"` }), false, r.markers)).toHaveLength(1);
    }
    expect(checkDist(dist({ "client/assets/x.js": "x" }), false, r.markers)).toEqual([]);
    const all = Object.values(r.markers).map((v) => `"${v}"`);
    expect(checkDist(dist({ "client/assets/x.js": all.join() }), true, r.markers)).toEqual([]);
    for (let i = 0; i < all.length; i++) expect(checkDist(dist({ "client/assets/x.js": all.filter((_, k) => k !== i).join() }), true, r.markers)).toHaveLength(1);
  });
  it("春分の日と秋分の日の 1 枚：公開中で、印と 4 つの目印が読める。client に 1 つでも無ければ落とし、下書きに戻したら 1 つでもあれば落とす", () => {
    const [catalog, article, entry] = ["catalog.ts", "equinoxDays.ts", "EquinoxGo.tsx"].map((f) => readFileSync(`src/reading/${f}`, "utf8"));
    const r = equinoxDaysOf(catalog, article, entry);
    expect(r.published).toBe(true);
    for (const v of Object.values(r.markers) as (string | null)[]) {
      expect(v).toBeTruthy();
      expect(checkDist(dist({ "client/assets/x.js": `"${v}"` }), false, r.markers)).toHaveLength(1);
    }
    const all = Object.values(r.markers).map((v) => `"${v}"`);
    expect(checkDist(dist({ "client/assets/x.js": all.join() }), true, r.markers)).toEqual([]);
    for (let i = 0; i < all.length; i++) expect(checkDist(dist({ "client/assets/x.js": all.filter((_, k) => k !== i).join() }), true, r.markers)).toHaveLength(1);
  });
  it("catalog.ts の公開の印は、どれも見張りが見ている（話を足したときの足し忘れ）", () => {
    const keys = [...readFileSync("src/reading/catalog.ts", "utf8").matchAll(/export const (\w+)_PUBLISHED/g)].map((m) => m[1]);
    expect(keys.sort()).toEqual(["TOJI", "EQUINOX_DAYS", ...(STORIES as { key: string }[]).map((s) => s.key)].sort());
  });
});
