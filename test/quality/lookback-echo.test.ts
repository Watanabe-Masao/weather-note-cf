// 仮説の問い・所感の結びのくり返しの印（scripts/lookback-echo.mjs、決まり：docs/lookback.md 2-2 章）。
// 見つけたい故障：間の空いた日を「続いた」と数える、線の1日手前で付ける、結びでなく途中の文を読む。
import { describe, expect, it } from "vitest";
// @ts-expect-error 型の無い .mjs
import { echoesOf } from "../../scripts/lookback-echo.mjs";

type Art = { date: string; form: number; sou: { q: string } | null; ahead: { note: string } };
const art = (day: number, q: string | null, note = "雨が先に来ました。", form = 2): Art => ({ date: `2026-12-${String(day).padStart(2, "0")}`, form, sou: q === null ? null : { q }, ahead: { note } });
const WHY = "昼に乾いたのはなぜ？";
const marks = (arts: Art[]) => (echoesOf(arts.at(-1), new Map(arts.map((a) => [a.date, a]))) as { where: string; msg: string }[]);

describe("同じ形のくり返しの印", () => {
  it("問いは4日目から付き、続いた日数と前の日の文を出す", () => {
    expect(marks([1, 2, 3].map((d) => art(d, WHY)))).toEqual([]);
    const [m, ...rest] = marks([1, 2, 3, 4, 5].map((d) => art(d, WHY)));
    expect(rest).toEqual([]);
    expect(m.where).toBe("sou.q");
    expect(m.msg).toContain("5日続いている");
    expect(m.msg).toContain(`2026-12-04「${WHY}」`);
  });
  it("違う形の日・仮説の無い日・記事の無い日・前の構成の日で切れる", () => {
    for (const gap of [art(3, "雲はどの高さに？"), art(3, null), null, art(3, WHY, undefined, 1)]) {
      expect(marks([art(1, WHY), art(2, WHY), ...(gap ? [gap] : []), art(4, WHY), art(5, WHY)])).toEqual([]);
    }
  });
  it("結びは3日目から、最後の文だけで見る", () => {
    expect(marks([1, 2, 3].map((d) => art(d, null, "雨が多い月です。次の晴れが気になっています。"))).map((m) => m.where)).toEqual(["ahead.note"]);
    expect(marks([1, 2, 3].map((d) => art(d, null, "雨が多いと感じます。次の日は晴れました。")))).toEqual([]);
  });
});
