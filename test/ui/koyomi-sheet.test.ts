// @vitest-environment jsdom
// 暦のカレンダー（src/koyomi/KoyomiSheet.tsx、12/21）と見出しの下の暦の 1 行（HeadLine）を描いて確かめる。
// 決まり：暦の季節には「暦の上では」を付ける（shared/koyomiSeason.ts）。節気の名前は「二十四節気」と並べて天気に読ませない（12/21 渡辺さん）。気温の数は出さない。
import { describe, expect, it } from "vitest";
import { renderPart } from "../support/renderPart";

// 部品は .tsx なので、型の確かめ（tsc）が JSX を読まない試験の側からは後から読む（comparisons.test.ts と同じ）。
const KoyomiSheet = (await import(/* @vite-ignore */ `../../src/koyomi/${"KoyomiSheet"}.tsx`)).KoyomiSheet as never;
const noop = () => {};

describe("暦のカレンダー", () => {
  it("今の節気・次の節気まで・前後の節気・2 つの季節を言い、気温の数は出さない", () => {
    const t = renderPart(KoyomiSheet, { today: "2026-12-21", onClose: noop });
    expect(t).toMatch(/2026年12月21日・暦の上では\s*仲冬/);
    expect(t).toContain("明日は冬至");
    expect(t).toMatch(/大雪\s*12\/7\s*冬至\s*12\/22\s*小寒\s*1\/5/);
    expect(t).toMatch(/暦の季節\s*仲冬\s*気象の季節\s*冬/);
    expect(t).toMatch(/大雪は 12\/7 から 12\/21 まで/);
    expect(t).not.toMatch(/℃/);
  });
  it("節気の日は「今日から」、間の日は「あと N 日で」", () => {
    expect(renderPart(KoyomiSheet, { today: "2026-12-22", onClose: noop })).toContain("今日から。次は1/5の小寒");
    expect(renderPart(KoyomiSheet, { today: "2026-12-28", onClose: noop })).toContain("あと8日で小寒");
  });
  it("吹き出しの言葉は「食い違う」と言わず、意味を言う（12/21 渡辺さん）。四季の境目は日数の比べ", () => {
    const t = renderPart(KoyomiSheet, { today: "2026-12-21", onClose: noop });
    expect(t).not.toContain("食い違");
    expect(t).toMatch(/春\s*2\/4 立春\s*→?\s*3\/1\s*25日/);
    expect(t).toContain("24〜27 日ほど早く");
  });
  it("日の吹き出し（2 月の行を Enter ＝ 2/4 立春）：一言・2 つの季節の始まりと終わり・立春の意味", () => {
    const t = renderPart(
      KoyomiSheet,
      { today: "2026-12-21", onClose: noop },
      (body) => {
        const feb = body.querySelectorAll(".koyomi-grid-row")[1];
        feb.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
      },
      (body) => body.querySelector(".float-note")?.textContent ?? "",
    );
    expect(t).toContain("2月4日（水）");
    expect(t).toContain("暦は春を迎え、気象の季節はまだ冬。");
    expect(t).toMatch(/暦の季節\s*初春\s*2月4日 立春から/);
    expect(t).toMatch(/気象の季節\s*冬\s*2月28日まで/);
    expect(t).toContain("立春は暖かくなった日ではなく、太陽の一年の動きをもとに");
  });
  it("4 段の見出し（現在地・全体像・詳しく見る・季節を知る）と読みものの入口", () => {
    const t = renderPart(KoyomiSheet, { today: "2026-12-21", onClose: noop });
    expect(t).toMatch(/01\s*現在地[\s\S]*02\s*全体像[\s\S]*03\s*詳しく見る[\s\S]*04\s*季節を知る/);
    expect(t).toContain("空の読みもの");
  });
  it("365 日のますに今日の印、暦が先に進んだ日 101、節気の名前を押すとその日と時刻と暦の季節の始まり", () => {
    const t = renderPart(
      KoyomiSheet,
      { today: "2026-12-21", onClose: noop },
      (body) => {
        expect(body.querySelector("[data-today]")?.getAttribute("data-date")).toBe("2026-12-21");
        expect(body.querySelectorAll("[data-differ]")).toHaveLength(101);
        const shokan = [...body.querySelectorAll(".koyomi-term-btn")].find((b) => b.textContent === "小寒");
        (shokan as HTMLElement).click();
      },
      (body) => body.querySelector(".float-note")?.textContent ?? "",
    );
    expect(t).toContain("小寒");
    expect(t).toContain("1/5 17:23");
    expect(t).toContain("暦の上では晩冬の始まり");
  });
});

