// 本の終わりに画面を覆った空の色（.ms-dive-wrap）の消え方（#525、12/01 渡辺さん）。
// 前はスクロールに合わせて場面の拍 0〜0.3 で消えていたので、窓のあと朗読の速さで約 5.6 秒、淡い白い画面が続き、
// その上に 1 ページ目の字が先に出ていた。決まり「場面は止まるとすぐに溶けて現れる、何も無い時間をはさまない」に戻し、
// 場面の頭に着いたら DIVE_FADE_SEC 秒で溶かす。覆いが消えきってから字が出る（絵が先、字があと）。
// 画面での確かめ（場面の頭からの覆いの濃さと最初の字の時刻）は PR のコメント。
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { fullMoonInfo } from "../../shared/fullMoonNames";
import { STORY_SCENES } from "../../src/design/story/scenes";
import { DIVE_FADE_SEC, directedPlan } from "../../src/ui/MoonStory";

const directed = Object.entries(STORY_SCENES).flatMap(([name, scene]) => {
  const book = fullMoonInfo(name)?.book;
  if (!scene?.direction || !book) return [];
  return [{ name, plan: directedPlan(scene.direction(book.pages.map((p) => p.lines), book.titleEnd)) }];
});

describe("場面へ入るときの覆い（.ms-dive-wrap）", () => {
  it("溶かす秒は 0.3〜0.5 秒（12/01 の決め）", () => {
    expect(DIVE_FADE_SEC).toBeGreaterThanOrEqual(0.3);
    expect(DIVE_FADE_SEC).toBeLessThanOrEqual(0.5);
  });

  it("秒で決める本は、どれも 1 ページ目の最初の字より先に覆いが消えきる", () => {
    expect(directed.map((d) => d.name).sort()).toEqual(["ウルフムーン", "コールドムーン", "ビーバームーン"]);
    for (const { name, plan } of directed) {
      const first = Math.min(...plan.times[0].chars.map((c) => c.at));
      expect(DIVE_FADE_SEC, name).toBeLessThan(first);
    }
  });

  // 構造の見張り（見た目の動き）。数の守りには数えない（12/12 rd-1e 弱い試験の仕分け 5、目的を書いて残す）。
  it("覆いは場面のタイムライン（スクロール）では動かさない（時間で溶かす1か所だけ）", () => {
    const src = readFileSync("src/ui/MoonStory.tsx", "utf8");
    // 場面のある本で、world（場面のタイムライン）が .ms-dive-wrap を動かしていないこと。
    expect(src).not.toMatch(/world\s*\.\s*(fromTo|to|set)\(\s*["']\.ms-dive-wrap/);
    // 時間で溶かす所は1か所（場面の頭の ScrollTrigger）。場面の無い満月の book.to はそのまま。
    expect(src.match(/duration:\s*DIVE_FADE_SEC/g)?.length).toBe(1);
  });
});
