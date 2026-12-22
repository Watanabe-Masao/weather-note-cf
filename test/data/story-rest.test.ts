// 満月の物語を途中で止めたとき、文が半分浮かんだまま残らない（12/22 iPhone の録画、渡辺さん「途中で止まりましたね」）。
// 秒で決める本のすべてで、場面のどこで止めても確かめる。字の濃さは、演出の字の時刻から別に計算する（textSpots の答えを写さない）。
import { describe, expect, it } from "vitest";
import { fullMoonInfo } from "../../shared/fullMoonNames";
import { STORY_SCENES } from "../../src/design/story/scenes";
import { directedPlan, segBeat, tateNum } from "../../src/ui/MoonStory";
import { restAt, textSpots } from "../../src/ui/storyRest";

const LEN = 5000; // 1 拍の px
for (const [name, scene] of Object.entries(STORY_SCENES)) {
  const book = fullMoonInfo(name)?.book;
  if (!scene.direction || !book) continue;
  describe(name, () => {
    const D = directedPlan(scene.direction!(book.pages.map((p) => p.lines.map((l) => tateNum(l))), book.titleEnd));
    const px = (i: number, t: number) => segBeat(D, i, t) * LEN;
    const spots = textSpots(D, D.times, px);
    /** y で見えている字の濃さ（0・1 でない＝浮かびかけ・消えかけ）。 */
    const shades = (y: number): number[] => {
      const out: number[] = [];
      const ramp = (a: number, b: number) => Math.min(1, Math.max(0, (y - a) / Math.max(1e-6, b - a)));
      D.times.forEach((t, i) => {
        const last = i === D.times.length - 1;
        for (const c of t.chars) {
          const [o0, o1] =
            c.out !== undefined
              ? [px(i, c.out), px(i, c.out + c.outFade!)]
              : last
                ? [px(i, t.fadeStart), px(i, t.fadeStart + D.pages[i].fadeOut)]
                : [px(i, t.total), px(i + 1, D.pages[i].fadeOut)];
          out.push(ramp(px(i, c.at), px(i, c.at + c.fade)) * (1 - ramp(o0, o1)));
        }
      });
      // 結末に独立して浮かぶ作品名（ビーバームーン）：文が消えきる → 間 → 浮かぶ → 残る → 消える
      if (D.title) {
        const i = D.times.length - 1;
        const t0 = D.times[i].fadeStart + D.pages[i].fadeOut + D.title.gap;
        const t1 = t0 + D.title.fadeIn + D.title.hold;
        out.push(ramp(px(i, t0), px(i, t0 + D.title.fadeIn)) * (1 - ramp(px(i, t1), px(i, t1 + D.title.fadeOut))));
      }
      return out;
    };
    const half = (y: number) => shades(y).filter((v) => v > 0.03 && v < 0.97).length;

    it("字が半分の所で止めても、落ち着いた所では、見えている字はどれも出きっている", () => {
      let tried = 0;
      for (let y = 0; y < D.pages.length * LEN; y += 7) {
        const r = restAt(spots, y);
        const at = r?.to ?? y;
        if (half(y)) tried++;
        expect(half(at), `y=${y} → ${at}`).toBe(0);
        // 進めた・戻したときは、必ず何かの文が見えている（文を消した所へは運ばない）
        if (r) expect(Math.max(...shades(at)), `y=${y}`).toBeGreaterThan(0.97);
      }
      expect(tried).toBeGreaterThan(50);
    });
    it("止めたのに長く進み続けない：文の無い所・出きった所では動かさず、進めるのは一区切りが出きるまで（2.5 秒まで）", () => {
      for (let y = 0; y < D.pages.length * LEN; y += 7) {
        const r = restAt(spots, y);
        const v = shades(y);
        if (!r) continue;
        expect(Math.max(...v), `y=${y}：文の無い所で動いた`).toBeGreaterThan(0);
        expect(r.seconds, `y=${y}：長く進み続ける`).toBeLessThanOrEqual(2.5);
        // 落ち着いた所から、もう一度は動かない
        expect(restAt(spots, r.to), `y=${y}`).toBeUndefined();
      }
    });
  });
}
