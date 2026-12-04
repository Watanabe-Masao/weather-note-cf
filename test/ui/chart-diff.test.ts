// 日のグラフの差の 1 文（src/ui/chartDiff.ts）：視程の上限（20 km で止まる＝「20 km以上」）は下の端として扱う。
// 時間ごとの表（src/dayDetail.ts の visibilityDiff）と同じ考え方：どちらも上限なら差は分からない、片方だけなら「少なくとも」。
import { describe, expect, it } from "vitest";
import { atLeastCapOf, diffSentence } from "../../src/ui/chartDiff";
import { censorOf } from "../../shared/wpe/vars";

describe("差の 1 文と打ち切りのある値（視程）", () => {
  const cap = atLeastCapOf("visibility");

  it("上限は取得元の打ち切りの仕様（censorOf）から取る。打ち切りの無い項目は無し", () => {
    expect(cap).toBe(censorOf("hour.visibility")!.at);
    expect(atLeastCapOf("temp")).toBeUndefined();
  });

  it("どちらも上限なら、差は分からない（「どちらも 20.0km」と言い切らない）", () => {
    expect(diffSentence("最小", "km", 20, 20, 1, "前年", false, cap)).toBe("最小はどちらも 20.0km以上で、差は分かりません");
  });

  it("片方だけ上限なら「少なくとも」（向きは値の順）", () => {
    expect(diffSentence("最小", "km", 20, 12, 1, "前年", false, cap)).toBe("最小は前年より 少なくとも 8.0km 長い");
    expect(diffSentence("最小", "km", 12, 20, 1, "先週", false, cap)).toBe("最小は先週より 少なくとも 8.0km 短い");
    expect(diffSentence("最小", "km", 20, 12, 1, "先週", true, cap)).toBe("最小は先週より 少なくとも 8.0km 長い見込み");
  });

  it("片方だけ上限で、もう片方が表の桁で上限と同じに見えるときは「同じか」", () => {
    expect(diffSentence("最小", "km", 20, 19.97, 1, "前年", false, cap)).toBe("最小は前年と同じか長い");
    expect(diffSentence("最小", "km", 19.97, 20, 1, "前年", false, cap)).toBe("最小は前年と同じか短い");
  });

  it("どちらも上限より下なら、これまでどおり", () => {
    expect(diffSentence("最小", "km", 15, 12, 1, "前年", false, cap)).toBe("最小は前年より 3.0km 長い");
    expect(diffSentence("最小", "km", 12, 12, 1, "前年", false, cap)).toBe("最小はどちらも 12.0km");
    expect(diffSentence("最小", "km", 20, null, 1, "前年", false, cap)).toBe("前年の最小を確認できず、差は出せません");
  });

  it("ほかの項目（上限を渡さない）は変わらない", () => {
    expect(diffSentence("最高", "℃", 20, 20, 1, "前年", false)).toBe("最高はどちらも 20.0℃");
    expect(diffSentence("最高", "℃", 20, 12, 1, "前年", false)).toBe("最高は前年より 8.0℃ 高い");
  });
});
