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
const shift = (sel: string, axis = "y") => Number(gsap.getProperty(host.querySelector(sel), axis));
/** 平たい面（path）の、いちばん下の y（絶対座標の M・L・C だけで描いている）。 */
const bottom = (e: Element) => Math.max(...[...e.getAttribute("d")!.matchAll(/(-?[\d.]+)[ ,]+(-?[\d.]+)/g)].map((m) => Number(m[2])));
/** ページ i の区間の頭から sec 秒の拍。 */
const sec = (i: number, t: number) => segBeat(plan, i, t);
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
    const y = () => shift(".ww-climb") + shift(".ww-crest");
    at(cueAt[102][0] + 0.03);
    const [m0, y0] = [moon(), y()];
    at(cueAt[2][1]);
    expect(moon()).toBe(m0);
    // 初めは、尾根の線（560＋斜面）が月の上の端（466）よりずっと上にある。
    expect(560 + y0).toBeLessThan(440);
    expect(y()).toBeCloseTo(0, 0);
    // 1 行目（群れは、谷から尾根へ。）を読んでいる間は、月（上の端 y 466）はまだ尾根の線（560＋斜面）のうしろ。
    at(segBeat(plan, 2, plan.times[2].chars[0].out!));
    expect(560 + y()).toBeLessThan(466);
    // 月より先に、月のまわりの光だけを見せない。
    expect(seen(".ww-moon-glow")).toBe(0);
    at(cueAt[2][1] + 0.1);
    expect(seen(".ww-moon-glow")).toBeCloseTo(1, 1);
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
  it("3 ページは見えた時から歩いている（止まった群れを見せない）。横の動きが縦より大きく、雪は画面の下まである（12/22 外部レビュー 1・2・7）", () => {
    const T = plan.times[2];
    const x = () => shift(".ww-walk", "x");
    const topAt = T.chars.findIndex((c) => c.at > T.chars[0].out!);
    let last = Number.NaN;
    // 尾根が見えきってから、のぼりきる 1 秒前まで、0.5 秒ごとに必ず進む（6 単位＝体の 1 割より多く）
    for (let t = T.textStart - plan.pages[2].intro + 0.3; t < T.chars[topAt].at - 2; t += 0.5) {
      at(sec(2, t));
      if (!Number.isNaN(last)) expect(x() - last, `${t.toFixed(1)} 秒`).toBeGreaterThan(4);
      last = x();
      for (const e of host.querySelectorAll("[data-ridge-snow]")) expect(bottom(e) + shift(".ww-climb") + shift(".ww-crest")).toBeGreaterThan(860);
    }
    at(sec(2, T.textStart - plan.pages[2].intro));
    const [x0, y0] = [x(), shift(".ww-walk")];
    expect(host.querySelectorAll("[data-ridge-snow]")).toHaveLength(2);
    expect(Math.abs(x0)).toBeGreaterThan(2 * Math.abs(y0));
  });
  it("立つ群れと眠る群れは、同時に見えない。声がやんで作品名も消えたあと、群れだけを 1.5 秒以上見せる（外部レビュー 3・4）", () => {
    for (let b = 3.5; b <= 4.6; b += 0.002) {
      at(b);
      expect(Math.min(seen(".ww-standers"), seen("[data-wolf-pair]")), `拍 ${b.toFixed(3)}`).toBeLessThan(0.02);
      if (seen(".ww-standers") > 0.02 && b > 3.79) expect(seen(".ww-vn")).toBeLessThan(0.2);
    }
    // 2→3 ページ：大きく見えている若いオオカミは、斜面に隠れきってから、歩く群れが出る
    for (let b = 1.75; b <= 2.1; b += 0.002) {
      at(b);
      expect(Math.min(seen(".ww-walkers"), 1 - seen(".ww-ridge")), `拍 ${b.toFixed(3)}`).toBeLessThan(0.02);
      // 歩く群れが見えてきたら、斜面の上に昼の山は残っていない（12/22 実機の録画）
      if (seen(".ww-walkers") > 0.2) expect(seen(".ww-vd .ww-l-far"), `拍 ${b.toFixed(3)}`).toBeLessThan(0.02);
    }
    // 4 ページの文が消えきった時刻から 1.5 秒：まだ全員が立ち、誰も頭を上げていない
    const gone = plan.pages[3].fadeOut;
    for (const t of [0.1, 1.5]) {
      at(sec(4, gone + t));
      expect(howling()).toEqual([]);
      expect(seen(".ww-standers")).toBeGreaterThan(0.98);
    }
  });
  it("頭を下ろす時刻は、作品名の出る時刻と独立（作品名を動かしても変わらない）。間は等しくない（外部レビュー 5）", () => {
    const downs = (cue: Record<number, number[]>) => {
      const h = document.createElement("div");
      h.innerHTML = renderToStaticMarkup(createElement(scene.World));
      const t = gsap.timeline({ paused: true });
      scene.build(gsap as never, h, t as never, false, cue);
      const got = wolves.map((k) => t.getChildren().filter((c) => (c.targets?.() ?? []).some((e: Element) => e.classList?.contains(`ww-stand-${k}`))).at(-1)!.startTime());
      t.kill();
      return got;
    };
    // gsap は文書の中の要素を選ぶので、組み直したものも host の要素を指す。比べるのは始まりの時刻だけ。
    const a = downs(cueAt);
    const b = downs({ ...cueAt, 3: [...cueAt[3].slice(0, 4), cueAt[3][4] - 0.03] });
    expect(b).toEqual(a);
    const gaps = [...a].sort((p, q) => p - q).flatMap((v, i, all) => (i ? [v - all[i - 1]] : []));
    expect(Math.max(...gaps)).toBeGreaterThan(1.5 * Math.min(...gaps));
  });
  it("5 ページで寄っても引いても、月は動かない（外部レビュー 12）", () => {
    const where = () => {
      let y = 0;
      for (let e = host.querySelector(".ww-moon")!.parentElement; e && e !== host; e = e.parentElement) y += Number(gsap.getProperty(e, "y")) || 0;
      return `${moon()}|${y}`;
    };
    at(cueAt[4][0]);
    const w = where();
    at(cueAt[4][2]);
    expect(where()).toBe(w);
    at(4.99);
    expect(where()).toBe(w);
  });
  it("月が見えてくる間、群れの背は尾根の線より下（月と群れの間に線が見える。再審査 A）", () => {
    const T = plan.times[2];
    const crest = () => 556 + shift(".ww-climb") + shift(".ww-crest");
    let checked = 0;
    for (let t = T.textStart; t < T.total; t += 0.05) {
      at(sec(2, t));
      // 月（真ん中 y 492・半径 26）の上の端が出てから、下の端が出きるまで
      if (crest() < 466 || crest() > 518) continue;
      checked++;
      // いちばん高い群れ（奥の列、足 y 570、背の高さ 34）
      expect(570 - 34 + shift(".ww-climb") + shift(".ww-crest") + shift(".ww-walk"), `${t.toFixed(2)} 秒`).toBeGreaterThan(crest());
    }
    expect(checked).toBeGreaterThan(5);
  });
  it("姿の替わる間は短い：頭が二つ見える（2 ページ）・歩く姿と立つ姿が重なる（3 ページ）のは、どれも 0.2 秒より短い（再審査 C・D）", () => {
    const both = (a: string, b: string, page: number) => {
      let n = 0;
      for (let t = 0; t < plan.times[page].total; t += 0.01) {
        at(sec(page, t));
        if (Math.min(seen(a), seen(b)) > 0.1) n += 0.01;
      }
      return n;
    };
    expect(both(".ww-dig", ".ww-bury", 1)).toBeLessThan(0.2);
    expect(both(".ww-bury", ".ww-lift", 1)).toBeLessThan(0.2);
    for (const k of wolves) expect(both(`.ww-go-${k}`, `.ww-at-${k}`, 2), k).toBeLessThan(0.2);
  });
  it("眠る群れは、谷と一緒に現れる（誰もいない谷のあとから浮かび出ない。再審査 B）", () => {
    for (let b = 3.8; b < 4.4; b += 0.005) {
      at(b);
      expect(seen("[data-wolf-pair]")).toBeCloseTo(seen(".ww-vn .ww-l-mid"), 5);
    }
  });
  it("月が置き場所を変えるとき、月のほとんど見えない空は 0.5 秒より短い（外部レビュー 8）", () => {
    for (const i of [3, 4]) {
      let dark = 0;
      for (let t = 0; t < plan.times[i].textStart; t += 0.02) {
        at(sec(i, t));
        if (seen(".ww-moon") < 0.3) dark += 0.02;
      }
      expect(dark, `${i + 1} ページ`).toBeLessThan(0.5);
      expect(dark).toBeGreaterThan(0);
    }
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
  it("描く負荷：場面が替わりきったら、上の層に隠れた空と尾根は描かせない（どのページでも、描く空は 1 枚・雪の斜面は 1 枚まで）", () => {
    const skies = ["day", "dusk", "eve", "night"].map((k) => `.ww-sky-${k}`);
    // 各ページの文が出はじめてから、次のページへ移りはじめるまで
    for (let i = 0; i < 5; i++)
      for (const b of [cueAt[i][0], (cueAt[i][0] + segEnd(i)) / 2, segEnd(i)]) {
        at(b);
        expect(skies.filter((k) => seen(k) > 0), `${i + 1} ページ 拍 ${b.toFixed(2)}`).toHaveLength(1);
        expect([".ww-ridge-dusk", ".ww-ridge-eve"].filter((k) => seen(k) > 0).length).toBeLessThanOrEqual(1);
        expect([".ww-vd", ".ww-ridge", ".ww-vn"].filter((k) => seen(k) > 0)).toHaveLength(1);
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
