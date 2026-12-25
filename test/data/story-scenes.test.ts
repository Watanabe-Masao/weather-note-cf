// 満月の物語の絵本の場面（src/design/story/scenes.ts）の決まり（11/20 渡辺さん「このクオリティーを横展開」、
// docs/moon-story.md）。どの満月の場面を足しても、ここが同じ品質の決まりを確かめる。
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { BLUE_MOON, fullMoonInfo } from "../../shared/fullMoonNames";
import { STORY_SCENES } from "../../src/design/story/scenes";

const tale = (name: string) => (name === "ブルームーン" ? BLUE_MOON.tale : fullMoonInfo(name)?.tale);

/** 前からある分（増やさない。実機でなめらかに動いているので、そのまま）。 */
const HEAVY_BEAVER = 2;

describe("満月の物語の場面", () => {
  for (const [name, scene] of Object.entries(STORY_SCENES)) {
    describe(name, () => {
      const world = renderToStaticMarkup(createElement(scene.World));
      const win = renderToStaticMarkup(createElement(scene.Window));

      it("呼び名に物語があり、場面（コマ）の数は物語の文の数と同じ（一文が一コマ）", () => {
        expect(tale(name)?.lines.length).toBe(scene.beats);
      });
      it("場面の満月は一つで、今夜の情報の月へ引き継ぐ目印がある（StoryMoon）", () => {
        expect(world.match(/data-story-moon/g)?.length).toBe(1);
        expect(world.match(/data-story-disc/g)?.length).toBe(1);
      });
      // 2026-12-25：コールドムーンは、画面いっぱいの型抜きと色の重ね方が何枚も重なり、iPhone で 1 秒に 1〜5 回しか描けなかった。
      // Safari は、視点が動くたびにこれらを全部描き直す。光・影・ぼかしは先に絵へ焼き込むか、形をそのまま塗る（docs/moon-story.md）。
      it("毎コマの型抜き（mask）・ぼかし（filter）・色の重ね方（blend）を使わない（重い描き方）", () => {
        const heavy = (world.match(/ mask="| filter="|mix-blend-mode/g) ?? []).length;
        expect(heavy, "減ったら、この数も下げる").toBe({ ビーバームーン: HEAVY_BEAVER }[name] ?? 0);
      });
      it("絵に文字を描き込まない（文は画面の側で重ねる）", () => {
        expect(world).not.toMatch(/<text[\s>]/);
        expect(win).not.toMatch(/<text[\s>]/);
      });
      it("絵は 400×860 の縦長で画面を覆い、読み上げない", () => {
        expect(world).toMatch(/viewBox="0 0 400 860"/);
        expect(world).toMatch(/preserveAspectRatio="xMidYMid slice"/);
        expect(world).toMatch(/aria-hidden="true"/);
      });
      it("山と地面は、図形の平たい面で描く。描き込んだ遠景・雪原・尾根の絵を使わない（シリーズの描き方。12/22 渡辺さん）", () => {
        for (const svg of [world, win, scene.CoverArt ? renderToStaticMarkup(createElement(scene.CoverArt)) : ""]) {
          const names = [...svg.matchAll(/href="\/event\/story\/[a-z]+\/([a-z0-9-]+)\.webp/g)].map((m) => m[1]);
          expect(names.filter((n) => /^(far|ridge|snow|hill|valley|ground|mountain)/.test(n) || n === "middle")).toEqual([]);
        }
        expect(world.match(/<path/g)?.length ?? 0).toBeGreaterThan(8);
      });
      it("本のページの窓の絵と、窓から場面へつなぐ空の色がある", () => {
        expect(win).toMatch(/^<svg/);
        expect(scene.sky).toMatch(/^linear-gradient\(/);
      });
    });
  }
});
