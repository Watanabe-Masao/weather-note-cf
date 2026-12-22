// @vitest-environment jsdom
// 七十二候の糸（src/koyomi/KouIndex.tsx）を直に読む：糸の間隔（選んだ糸はとどまり、ほかを寄せる）と、頭・一覧・範囲の言い方。
import { describe, expect, it } from "vitest";
import { flushSync } from "react-dom";
import { renderPart } from "../support/renderPart";
import { KOU_NOTES } from "../../src/koyomi/kouNotes";
import { KOU_THREADS } from "../../src/koyomi/kouThreads";

// 試験の側は .tsx を型で読まない（kou-story.test と同じ読み方）。
const { KouIndex, lanesX } = (await import(/* @vite-ignore */ `../../src/koyomi/${"KouIndex"}.tsx`)) as { KouIndex: never; lanesX: (s: number) => number[] };
const props = { current: "乃東生", today: "2026-12-22", notes: KOU_NOTES, artOf: () => undefined, onOpen: () => {}, onTerm: () => {} };
const click = (b: HTMLElement, sel: string) => flushSync(() => (b.querySelector(sel) as HTMLElement).click());

describe("七十二候の糸", () => {
  it("糸の間隔：束は 14px おき。ほどくと選んだ糸の両側 28px・ほかは 7px に寄り、幅は変えない", () => {
    expect(lanesX(-1)).toEqual([0, 14, 28, 42, 56, 70, 84, 98, 112]);
    const x = lanesX(4);
    expect(x[4]).toBe(56); // 真ん中の糸は、もとの位置にとどまる
    expect([x[4] - x[3], x[5] - x[4], x[3] - x[2], x[6] - x[5]]).toEqual([28, 28, 7, 7]);
    for (let s = 0; s < KOU_THREADS.length; s++) {
      const xs = lanesX(s);
      expect(Math.min(...xs)).toBeGreaterThanOrEqual(0);
      expect(Math.max(...xs)).toBeLessThanOrEqual(112);
    }
  });
  it("頭は 9 本、いまの候の糸に印。何も選んでいなければ暗い候は無い", () => {
    const got = renderPart(KouIndex, props, null, (b) => JSON.stringify({
      heads: [...b.querySelectorAll(".koyomi-index-knot")].map((x) => x.getAttribute("aria-label")),
      now: [...b.querySelectorAll(".koyomi-index-knot[data-now]")].map((x) => x.getAttribute("aria-label")),
      dim: b.querySelectorAll(".koyomi-index-kou[data-dim]").length,
      rows: b.querySelectorAll(".koyomi-index-kou").length,
      lead: b.querySelector(".koyomi-index-lead")?.textContent,
    }));
    const g = JSON.parse(got);
    expect(g.heads).toEqual(KOU_THREADS.map((t) => `${t.name}の糸`));
    expect(g.now).toEqual(["芽と草の糸"]);
    expect([g.dim, g.rows]).toEqual([0, 72]);
    expect(g.lead).toBe("糸をほどくと、一年を通して何が移っていくかが見えます。");
  });
  it("ほどくと、その糸の候だけに見出しの一言と点から絵への線。「束に戻す」で戻る", () => {
    const open = renderPart(KouIndex, props, (b) => click(b, '.koyomi-index-knot[aria-label="獣と魚の糸"]'), (b) => JSON.stringify({
      sel: [...b.querySelectorAll(".koyomi-index-kou[data-sel]")].map((x) => x.getAttribute("data-name")),
      conn: b.querySelectorAll(".koyomi-index-conn").length,
      lead: b.querySelector(".koyomi-index-lead")?.textContent,
    }));
    expect(JSON.parse(open)).toEqual({ sel: ["熊蟄穴", "鱖魚群", "麋角解"], conn: 3, lead: "獣と魚3 の候　大雪から冬至まで" });
    const back = renderPart(KouIndex, props, (b) => {
      click(b, '.koyomi-index-knot[aria-label="獣と魚の糸"]');
      flushSync(() => ([...b.querySelectorAll(".koyomi-index-tonow")].find((x) => /束に戻す/.test(x.textContent ?? "")) as HTMLElement).click());
    }, (b) => String(b.querySelectorAll(".koyomi-index-kou[data-dim]").length));
    expect(back).toBe("0");
  });
  it("季節の境目は四立の前に 4 つ、暦の上ではと言う", () => {
    const t = renderPart(KouIndex, props, null, (b) => [...b.querySelectorAll(".koyomi-index-season")].map((x) => x.textContent).join("|"));
    expect(t).toBe("春暦の上では、ここから春|夏暦の上では、ここから夏|秋暦の上では、ここから秋|冬暦の上では、ここから冬");
  });
});
