// 重ねて開いた物の順番（src/ui/escLayers.ts、2026-12-24 コールドムーンの独立検証）。Esc を自分で聞く部品が増えると、手前と後ろが
// 一緒に閉じる形がまた入るので、聞く所そのものも見張る。
import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { closeTop, isTopTrap, pushLayer } from "../../src/ui/escLayers";

describe("重ねて開いた物の順番", () => {
  it("Esc はいちばん手前だけを閉じ、外れたら次が手前になる", () => {
    const closed: string[] = [];
    const sheet = pushLayer({ close: () => closed.push("説明") });
    const story = pushLayer({ close: () => (closed.push("物語"), story()) }); // 閉じるとその場で外れる
    closeTop();
    expect(closed).toEqual(["物語"]);
    closeTop();
    expect(closed).toEqual(["物語", "説明"]);
    sheet();
    closeTop();
    expect(closed).toHaveLength(2);
  });

  it("Tab を回すのは、手前から見て初めの、中で回す物（吹き出しは飛ばす）", () => {
    const [a, b] = [{}, {}] as HTMLElement[];
    const offs = [pushLayer({ close() {}, trap: () => a }), pushLayer({ close() {}, trap: () => b }), pushLayer({ close() {} })];
    expect([isTopTrap(a), isTopTrap(b)]).toEqual([false, true]);
    offs.reverse().forEach((f) => f());
    expect(isTopTrap(a)).toBe(false);
  });

  it("Esc を聞くのは escLayers.ts の 1 か所だけ", () => {
    const files = readdirSync("src", { recursive: true, encoding: "utf8" }).filter((f) => /\.tsx?$/.test(f));
    expect(files.length).toBeGreaterThan(100);
    expect(files.filter((f) => /["']Esc(ape)?["']/.test(readFileSync(`src/${f}`, "utf8"))).map((f) => f.replaceAll("\\", "/"))).toEqual(["ui/escLayers.ts"]);
  });
});
