// 予報の移り変わりの上の枠の実績（全体レビュー FH-01）：「まだ」を使わず、わけを言う。
import { describe, expect, it } from "vitest";
import { actualLead, rainSlots } from "../../src/ui/forecastHistory/SplitHeader";

describe("実績のそろい具合の一言（FH-01）", () => {
  it("今日は「N時まで」。まだ 1 時間も無ければ、読み込み中か「観測はこれから」", () => {
    expect(actualLead("today", "ready", 14, 14)).toBe("14時まで");
    expect(actualLead("today", "loading", null, 0)).toBe("読み込み中");
    expect(actualLead("today", "none", null, 0)).toBe("観測はこれから");
  });
  it("過ぎた日：読み込み中・取れなかった・欠けた・記録が無い を分ける（「まだ」と言わない）", () => {
    expect(actualLead("past", "loading", null, 0)).toBe("読み込み中");
    expect(actualLead("past", "failed", null, 0)).toBe("時間ごとの値を取れませんでした");
    expect(actualLead("past", "ready", 23, 23)).toBe("23時間分（欠けあり）");
    expect(actualLead("past", "none", null, 0)).toBe("時間ごとの記録はありません");
    for (const st of ["loading", "failed", "ready", "none"] as const) expect(actualLead("past", st, null, 0)).not.toContain("まだ");
  });
});

describe("時間帯ごとの雨の実績", () => {
  const hours = (rain: (h: number) => number | null) => Array.from({ length: 24 }, (_, i) => ({ h: i + 1, precip: rain(i + 1) })) as unknown as Parameters<typeof rainSlots>[0];
  it("雨の値の無い時間が 1 つでもある時間帯は、そろっていない（0mm と数えない）", () => {
    const full = (rain: (h: number) => number | null) => rainSlots(hours(rain)).map((r) => r.full).join(",");
    expect(full(() => 0)).toBe("true,true,true,true");
    expect(full((h) => (h === 9 ? null : 0))).toBe("true,false,true,true");
    expect(rainSlots(hours((h) => (h === 7 ? 1.5 : 0))).map((r) => r.sum)).toEqual([0, 1.5, 0, 0]);
  });
});
