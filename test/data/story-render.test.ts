// @vitest-environment jsdom
// 満月の物語を、実際に描いた結果で確かめる（#527、#524 の独立コードレビュー「設定の値をなぞるだけのテストが多い」）。
// docs/moon-story-quality-standard.md 9 章「テストの独立性」：設定や計算を写さず、描いた字の箱・本物の gsap のタイムライン・
// MoonStory が使うのと同じ関数（directedCueAt・veilPlan・fitCaps）を通して確かめる。答えは本文と場面の決まりから手で書いた。
import gsap from "gsap";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { fullMoonInfo } from "../../shared/fullMoonNames";
import { plainText } from "../../src/design/story/direction";
import { STORY_SCENES } from "../../src/design/story/scenes";
import { directedCueAt, directedPlan, fitCaps, Letters, tateNum, veilPlan } from "../../src/ui/MoonStory";

const BOOKS = ["ビーバームーン", "コールドムーン", "ウルフムーン"] as const;
/** MoonStory と同じ作り方：1 行ずつ tateNum を通した文で演出を決め、ページの文は行を改行でつなぐ。 */
function bookOf(name: (typeof BOOKS)[number]) {
  const book = fullMoonInfo(name)!.book!;
  const scene = STORY_SCENES[name]!;
  const plan = directedPlan(scene.direction!(book.pages.map((p) => p.lines.map((l) => tateNum(l))), book.titleEnd));
  const lines = book.pages.map((p) => p.lines.join("\n"));
  return { book, scene, plan, lines };
}
function draw(el: ReturnType<typeof createElement>): HTMLElement {
  const host = document.createElement("div");
  host.innerHTML = renderToStaticMarkup(el);
  document.body.append(host);
  return host;
}

describe("字の箱（Letters を描く）：字の数と並びが、演出の字の時刻と同じ", () => {
  for (const name of BOOKS)
    it(name, () => {
      const { plan, lines } = bookOf(name);
      lines.forEach((t, i) => {
        const host = draw(createElement(Letters, { text: tateNum(t), plain: true }));
        const chs = [...host.querySelectorAll(".ms-ch")].map((c) => c.textContent);
        const want = [...plainText(tateNum(t))];
        if (chs.join("") !== want.join("")) throw new Error(`${name} ${i + 1}P：字の箱の並びが違う。出た：${chs.join("")}／要る：${want.join("")}`);
        if (chs.length !== plan.times[i].chars.length) throw new Error(`${name} ${i + 1}P：字の箱 ${chs.length} 個、字の時刻 ${plan.times[i].chars.length} 個`);
        host.remove();
      });
    });
  it("節に分けたページ（空の行）は節ごとに組み、字の番号は節をまたいで通し", () => {
    const host = draw(createElement(Letters, { text: "ふゆの、/よる。\n\nコールドムーン。", plain: true }));
    const secs = [...host.querySelectorAll(".ms-sec")];
    if (secs.length !== 2) throw new Error(`節 ${secs.length} 個`);
    if ([...host.querySelectorAll(".ms-ch")].map((c) => c.textContent).join("") !== "ふゆの、よる。コールドムーン。") throw new Error("節をまたいだ字の並びが違う");
    // 作品名の節には印、"/" は折る印（.ms-soft）で字の箱にしない
    if (!secs[1].hasAttribute("data-title")) throw new Error("作品名の節に data-title が無い");
    if (host.querySelectorAll(".ms-soft").length !== 1) throw new Error("折る印が 1 つでない");
  });
});

describe("折る印（.ms-soft.on）は縦書きの列だけ。動きを減らす設定の横書きでは付けない", () => {
  const caps = (writing: string) => {
    const host = document.createElement("div");
    host.innerHTML = `<div class="ms-caps"><p class="ms-cap" style="writing-mode:${writing}">${renderToStaticMarkup(createElement(Letters, { text: "ながいながい、/ながいよる。", plain: true }))}</p></div>`;
    document.body.append(host);
    fitCaps(host);
    const on = host.querySelectorAll(".ms-soft.on").length;
    host.remove();
    return on;
  };
  it("横書き（動きを減らす設定）：付けない", () => {
    const on = caps("horizontal-tb");
    if (on !== 0) throw new Error(`横書きで折る印が ${on} 個付いた`);
  });
  it("縦書きで列に収まらない行（列の高さ 0 → 4 字）：付ける（試験が空回りしていない対照）", () => {
    const on = caps("vertical-rl");
    if (on !== 1) throw new Error(`縦書きで折る印が ${on} 個（1 個要る）`);
  });
});

describe("字幕の後ろの沈め（veilPlan）", () => {
  it("captions の無い本・濃い字のページの無い本では、沈めを動かさない", () => {
    expect(veilPlan(undefined, 8)).toBeUndefined();
    expect(veilPlan({ 3: { tone: undefined } }, 8)).toBeUndefined();
    expect(veilPlan(STORY_SCENES["ビーバームーン"]!.captions, 8)).toBeUndefined();
  });
  it("コールドムーン：濃い字のページ（1〜3・9P）だけ沈めを消し、ほか（4〜8P）は元の濃さ", () => {
    expect(veilPlan(STORY_SCENES["コールドムーン"]!.captions, 9)).toEqual([0, 0, 0, null, null, null, null, null, 0]);
  });
  it("ウルフムーン：昼は濃い字、夕ぐれから先は空が暗いので、どのページも沈めを出さない", () => {
    expect(veilPlan(STORY_SCENES["ウルフムーン"]!.captions, 5)).toEqual([0, 0, 0, 0, 0]);
  });
});

describe("言葉の合図（directedCueAt）は、場面が受け付ける範囲にある（切り上げ・切り下げが起きない）", () => {
  // 場面の受け付ける範囲は、それぞれの buildBeats の cue の式（ビーバームーン：ページの頭 −0.25 〜 +0.95、
  // コールドムーン：−COLD_LEAD（0.22）〜 +0.74、ウルフムーン：ページの区間の中 −0.22 〜 +0.78）。
  const RANGE = { ビーバームーン: [-0.25, 0.95], コールドムーン: [-0.22, 0.74], ウルフムーン: [-0.22, 0.78] } as const;
  for (const name of BOOKS)
    it(name, () => {
      const { plan, lines, scene } = bookOf(name);
      const at = directedCueAt(plan, lines.map((l) => l), scene.cues, scene.pictureFirst);
      const [lo, hi] = RANGE[name];
      const bad: string[] = [];
      for (const [p, beats] of Object.entries(at)) {
        const i = Number(p);
        if (i >= 100) continue;
        scene.cues![i].forEach((w, k) => {
          const b = beats[k];
          if (!Number.isFinite(b)) bad.push(`${i + 1}P「${w}」：本文に無い`);
          else if (b < i + lo - 1e-9 || b > i + hi + 1e-9) bad.push(`${i + 1}P「${w}」：拍 ${b.toFixed(3)} が ${i + lo}〜${i + hi} の外`);
        });
      }
      if (bad.length) throw new Error(bad.join("\n"));
    });
});

describe("場面のタイムラインを本物の gsap で組み、進めて戻すと、初めと同じ姿に戻る（再生の可逆性）", () => {
  /** 0 の移動・1 倍・0 度は「動いていない」と同じ（gsap は戻したとき translate(0px) などを書き残す）。 */
  const still = (t: string) =>
    t
      .replace(/translate(?:3d|X|Y)?\((?:\s*0(?:px|%)?\s*,?)+\)/g, "")
      .replace(/scale(?:X|Y)?\((?:\s*1\s*,?)+\)/g, "")
      .replace(/rotate\(\s*0(?:deg)?\s*\)/g, "")
      .trim();
  const snap = (root: Element) =>
    [...root.querySelectorAll<HTMLElement>("*")].map((e) => {
      // 見えない（visibility: hidden）なら、濃さは見え方に効かない。濃さ 1・visible・inherit は書いていないのと同じ。
      const hidden = e.style.visibility === "hidden";
      const op = hidden || e.style.opacity === "1" ? "" : e.style.opacity;
      return `${e.getAttribute("class") ?? e.tagName}|${op}|${hidden ? "hidden" : ""}|${still(e.style.transform)}`;
    });
  for (const name of BOOKS)
    it(name, () => {
      const { plan, lines, scene } = bookOf(name);
      const host = draw(createElement(scene.World));
      const tl = gsap.timeline({ paused: true });
      scene.build(gsap as never, host, tl as never, false, directedCueAt(plan, lines, scene.cues, scene.pictureFirst));
      if (tl.duration() <= 0) throw new Error("タイムラインが空（場面の動きを組めていない）");
      // 初めの姿は、場面の頭のすぐ後（0.1 拍）で取る。拍 0 ちょうどの「その場で決める」動き（長さ 0）は、戻したときに
      // どちら側の姿になるかが gsap の決まりで変わるので、ここでは比べない（記録して保留、#527）。
      const head = 0.1 / Math.max(tl.duration(), 1);
      tl.progress(head);
      const start = snap(host);
      if (!start.length) throw new Error("動く要素が 1 つも無い");
      // 途中の拍まで進めると、姿は変わる（対照：戻したことを確かめる前に、進めて変わることを確かめる）
      tl.progress(0.6);
      if (snap(host).join("\n") === start.join("\n")) throw new Error("進めても姿が変わらない");
      tl.progress(1);
      tl.progress(head);
      const back = snap(host);
      const diff = start.map((s, i) => (s === back[i] ? null : `${s} → ${back[i]}`)).filter(Boolean);
      if (diff.length) throw new Error(`戻した姿が初めと違う（${diff.length} 件）：\n${diff.slice(0, 8).join("\n")}`);
      tl.kill();
      host.remove();
    });
});
