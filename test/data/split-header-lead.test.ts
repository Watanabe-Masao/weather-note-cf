// 予報の移り変わりの上の枠の実績（全体レビュー FH-01）：「まだ」を使わず、わけを言う。
import { describe, expect, it } from "vitest";
import { actualLead } from "../../src/ui/forecastHistory/SplitHeader";

describe("実績のそろい具合の一言（FH-01）", () => {
  it("今日は「N時まで」。まだ 1 時間も無ければ、読み込み中か「観測はこれから」", () => {
    expect(actualLead("today", "ready", 14, 14)).toBe("14時まで");
    expect(actualLead("today", "loading", null, 0)).toBe("読み込み中");
    expect(actualLead("today", "none", null, 0)).toBe("観測はこれから");
  });
  it("過ぎた日：読み込み中・取得できなかった・欠けた・記録が無い を分ける（「まだ」と言わない）", () => {
    expect(actualLead("past", "loading", null, 0)).toBe("読み込み中");
    expect(actualLead("past", "failed", null, 0)).toBe("時間ごとの値を取得できませんでした");
    expect(actualLead("past", "ready", 23, 23)).toBe("23時間分（欠けあり）");
    expect(actualLead("past", "none", null, 0)).toBe("時間ごとの記録はありません");
    for (const st of ["loading", "failed", "ready", "none"] as const) expect(actualLead("past", st, null, 0)).not.toContain("まだ");
  });
});
