// @vitest-environment jsdom
// ウルフムーンの場面の芯（Project「ウルフムーン_絵コンテと本文」v0.4・「ウルフムーン_実装計画」v0.2）を、本物の gsap で組んだ
// 場面の、途中の時刻の姿で確かめる（動きの書き方でなく、見えるものを見る）。
//   ・月と遠吠えに因果を持たせない（月が見えてくる 3 ページでは誰も頭を上げない／声の間、月は動かず濃さも変わらない／月は左、口は右）
//   ・声は 4 ページの中で始まって終わる　・群れはいつも 6 頭　・5 ページは谷 → 2 頭 → 谷（案②、12/22 決定）
import gsap from "gsap";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { fullMoonInfo } from "../../shared/fullMoonNames";
import { STORY_SCENES } from "../../src/design/story/scenes";
import { HOWL_ORDER, LOWER_ORDER } from "../../src/design/story/WolfWorld";
import { directedCueAt, directedPlan, segBeat, tateNum } from "../../src/ui/MoonStory";

const book = fullMoonInfo("ウルフムーン")!.book!;
const scene = STORY_SCENES["ウルフムーン"]!;
const plan = directedPlan(scene.direction!(book.pages.map((p) => p.lines.map((l) => tateNum(l)))));
const lines = book.pages.map((p) => p.lines.join("\n"));
const cueAt = directedCueAt(plan, lines, scene.cues, scene.pictureFirst);
let host: HTMLElement;
let tl: gsap.core.Timeline;

/** 要素と、その親のどれかが見えなければ 0。 */
function seen(sel: string): number {
  let v = 1;
  for (let e = host.querySelector<HTMLElement>(sel); e && e !== host; e = e.parentElement) {
    if (e.style.visibility === "hidden") return 0;
    const o = e.style.opacity || e.getAttribute("opacity");
    if (o) v *= Number(o);
  }
  return v;
}
const at = (beat: number) => tl.time(beat);
const wolves = HOWL_ORDER;
const howling = () => wolves.filter((k) => seen(`.ww-howl-${k}`) > 0.5);
const moon = () => host.querySelector(".ww-moon")!.getAttribute("transform");
/** ページの区間（文が消えはじめるまで）の頭と終わりの拍。 */
const segEnd = (i: number) => segBeat(plan, i, plan.times[i].fadeStart);

beforeAll(() => {
  host = document.createElement("div");
  host.innerHTML = renderToStaticMarkup(createElement(scene.World));
  document.body.append(host);
  tl = gsap.timeline({ paused: true });
  scene.build(gsap as never, host, tl as never, false, cueAt);
});
afterAll(() => {
  tl.kill();
  host.remove();
});

describe("ウルフムーンの場面", () => {
  it("声（遠吠えの姿）は 4 ページの中だけ：1〜3・5 ページのどの時刻にも無く、4 ページの終わりまでに全員が頭を下ろす", () => {
    for (let b = 0; b <= 5; b += 0.01) {
      at(b);
      if (b <= segEnd(2) || b >= segEnd(3)) expect(howling(), `拍 ${b.toFixed(2)}`).toEqual([]);
    }
  });
  it("頭を上げるのは b が最初、a が最後。a が加わって全員になってから作品名が出て、そのあと一頭ずつ下ろす", () => {
    const order: string[] = [];
    const down: string[] = [];
    let before: string[] = [];
    for (let b = segEnd(2); b <= segEnd(3); b += 0.001) {
      at(b);
      const now = howling();
      order.push(...now.filter((k) => !before.includes(k)));
      down.push(...before.filter((k) => !now.includes(k as never)));
      // 一度に二頭が替わらない（ひとつ、またひとつ）
      expect(Math.abs(now.length - before.length)).toBeLessThanOrEqual(1);
      before = now;
    }
    expect(order).toEqual(wolves);
    expect(order[0]).toBe("b");
    expect(order.at(-1)).toBe("a");
    expect(down).toEqual(LOWER_ORDER);
    at(cueAt[3][4]);
    expect(howling()).toHaveLength(6);
  });
  it("声の間、月は動かず、濃さも変わらない（月と声を結びつけない）", () => {
    const states = new Set<string>();
    for (let b = cueAt[3][0] + 0.05; b <= segEnd(3); b += 0.01) {
      at(b);
      states.add(`${moon()}|${seen(".ww-moon").toFixed(2)}|${host.querySelector<HTMLElement>(".ww-moon-tint")!.style.opacity}`);
    }
    expect([...states]).toHaveLength(1);
  });
  it("3 ページの月は昇らない：位置はそのまま、斜面が下がって見えてくる。文「そのむこうに」より先", () => {
    const y = () => Number(gsap.getProperty(host.querySelector(".ww-climb"), "y"));
    at(cueAt[102][0] + 0.03);
    const [m0, y0] = [moon(), y()];
    at(cueAt[2][1]);
    expect(moon()).toBe(m0);
    expect(y0).toBeLessThan(-150);
    expect(y()).toBeCloseTo(0, 0);
    // 1 行目（群れは、谷から尾根へ。）を読んでいる間は、月（上の端 y 466）はまだ尾根の線（560＋斜面）のうしろ。
    at(segBeat(plan, 2, plan.times[2].chars[0].out!));
    expect(560 + y()).toBeLessThan(466);
  });
  it("月は画面の左、遠吠えの口は右を向く（視線の先に月を置かない）", () => {
    at(cueAt[3][4]);
    const mx = Number(/translate\((\S+)/.exec(moon()!)![1]);
    for (const k of wolves) {
      const img = host.querySelector(`.ww-howl-${k}`)!;
      const puff = Number(host.querySelector(`.ww-puff-${k}`)!.getAttribute("cx"));
      // 息（口の先）は、体の真ん中より右＝右を向いている（左右を返していない）
      expect(img.closest("[transform]")).toBeNull();
      expect(puff).toBeGreaterThan(Number(img.getAttribute("x")) + 74 * 0.55);
    }
    expect(mx).toBeLessThan(200);
  });
  it("群れはいつも 6 頭：昼の谷・尾根・夜の谷（寄りそう 2 頭は一枚の絵）", () => {
    const n = (sel: string) => host.querySelectorAll(sel).length;
    expect(n('.ww-vd image[href*="/rest-"]')).toBe(6);
    expect(n("[data-wolf-walk]")).toBe(6);
    expect(n("[data-wolf-stand]")).toBe(6);
    expect(n('.ww-vn image[href*="/rest-"]') + 2 * n('.ww-vn image[href*="/pair-"]')).toBe(6);
    // 2 ページ：若いオオカミは、休む姿と雪をほる姿が同時に見えない
    for (const k of [0, 2, 3]) {
      at(cueAt[1][k] + 0.02);
      expect(seen(".ww-digger")).toBeGreaterThan(0.95);
      expect(seen(".ww-rest-a")).toBeLessThan(0.05);
    }
  });
  it("5 ページ：谷から始まり、「まるくなります」で 2 頭に寄っていて、文が消えてから引き、額縁の前に 1 ページと同じ広さに戻る", () => {
    const zoom = () => Number(gsap.getProperty(host.querySelector(".ww-vn .ww-l-mid"), "scaleX"));
    const T = plan.times[4];
    at(cueAt[4][0]);
    expect(zoom()).toBeCloseTo(1, 2);
    at(cueAt[4][2]);
    expect(zoom()).toBeGreaterThan(2.3);
    at(segBeat(plan, 4, T.fadeStart));
    const held = zoom();
    expect(held).toBeGreaterThan(2.3);
    const frameAt = segBeat(plan, 4, T.fadeStart + plan.pages[4].fadeOut + plan.frameGap!);
    at(frameAt);
    expect(zoom()).toBeCloseTo(1, 1);
    // 文が消えたあと、額縁が入るまで絵だけの時間（引く動き＋止まった谷）が 4 秒以上
    expect(plan.frameGap).toBeGreaterThanOrEqual(4);
  });
});
