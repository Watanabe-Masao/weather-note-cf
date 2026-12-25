// 物語の終わりでアプリが落ちた件（2026-12-25、iPhone の録画：ウルフムーンの額縁からあとがきへ移る所）：紙のページが持つ層を減らした形を守る。
// 層の数そのものは画面の試験でしか測れないので、ここでは、また増える書き方が戻っていないかを見る。
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { dropBlur } from "../../src/ui/storyInk";

const css = readFileSync("src/styles.css", "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const rule = (sel: string) => [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].filter((m) => m[1].split(",").some((s) => s.trim() === sel)).map((m) => m[2]).join(";");

describe("物語の紙のページは、重い層をためない", () => {
  it("滲みは浮かんでいる途中だけに残す（まだ出ていない字・出きった字からは外す）", () => {
    const at = (opacity: string) => ({ style: { opacity, filter: "blur(2px)" } }) as unknown as HTMLElement;
    const els = [at("0"), at("0.4"), at("1")];
    dropBlur(els);
    expect(els.map((e) => e.style.filter)).toEqual(["none", "blur(2px)", "none"]);
  });
  it("章の全体に filter をかけず、紙をずっと別の層にしておかない", () => {
    expect(rule(".ms-paper")).toContain("padding"); // 読み取りが効いているか
    expect(rule(".ms-text")).not.toMatch(/filter/);
    expect(rule(".ms-sheet") + rule(".ms-sheet-in")).not.toMatch(/will-change/);
  });
});
