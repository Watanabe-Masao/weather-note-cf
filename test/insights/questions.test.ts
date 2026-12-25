// 4 つの問いの対応表（段2 工程8a、設計 第5版 柱1・7 章）。決まったこと（答えの項目・相手・押す回数）を固定の答えで守り、
// 答えの言い方の決まりを表の例文に当てる。表を写しただけの確かめ（問いの並び）は外した（12/14 段2 の試験の見直し J）。
// 主張とつながる確かめ（表が指す主張が作られ、画面の文字がその言葉と同じか）は、段3 で画面に置くときに作る（第 7 版 3 章の 7）。
import { describe, expect, it } from "vitest";
import { QUESTIONS } from "../../shared/claims/questions";
import { QUESTION_SAY } from "../support/questionSay";

describe("4 つの問いの対応表（段2 工程8a）", () => {
  it("今日の答えは最高・最低・雨の全部（12/14 渡辺さん）、この先は最高気温（J8）", () => {
    expect(QUESTIONS.find((q) => q.id === "today")?.claims.items).toEqual(["max", "min", "rain"]);
    expect(QUESTIONS.find((q) => q.id === "ahead")?.claims.items).toEqual(["max"]);
  });
  it("相手：今日・この先は前年の同じ日付、今月は前年同曜日、今年は暦（R3-01 の暦の差）", () => {
    expect(QUESTIONS.map((q) => q.claims.partner)).toEqual(["sameDate", "sameDate", "sameWeekday", "calendar"]);
  });
  it("押す回数の線（J5）：今日 0・この先 0・今月 1・今年 1", () => {
    expect(QUESTIONS.map((q) => q.taps)).toEqual([0, 0, 1, 1]);
  });
  for (const q of QUESTIONS.map(({ id }) => ({ id, ...QUESTION_SAY[id] })))
    it(`${q.name}：3 つの状態の言い方が、段 0 の決まりに合う`, () => {
      // 相手を段 0 で言う（前年の同じ日・前年同曜日・前年）。
      for (const s of Object.values(q.say)) expect(s, s).toMatch(/前年/);
      // 一部が足りないときは、比べられた範囲か「少なくとも」か「まだ決まっていません」を段 0 に置く（向きを全期間で言い切らない、L2）。
      expect(q.say.partial, q.say.partial).toMatch(/比べられた|少なくとも|まだ決まっていません/);
      // 比べられないときは大小を言わない。
      expect(q.say.none, q.say.none).not.toMatch(/高い|低い|多い|少ない/);
      expect(q.noneWhy.length).toBeGreaterThan(0);
      // 今日・この先は予報を含むので「見込み」（通常）。
      if (q.id === "today" || q.id === "ahead") expect(q.say.normal).toMatch(/見込み/);
    });
});
