// 台風の文（src/data/dayComment.ts typhoonSentence）。一言の本体（dayComment）は 2026-11-30 に消した：
// 一言は、まとめと同じ候補（shared/insights）から作る（test/insights/insights.test.ts）。
import { describe, expect, it } from "vitest";
import { typhoonSentence } from "../../src/data/dayComment";

describe("台風の文", () => {
  it("暴風域・強風域に入った日、暴風警戒域に入る予報。台風でなければ無い", () => {
    expect(typhoonSentence({ number: 15, area: "storm" })).toBe("台風15号の暴風域に入った日。");
    expect(typhoonSentence({ number: 15, area: "gale" })).toBe("台風15号の強風域に入った日。");
    expect(typhoonSentence({ number: 30, area: "warning" })).toBe("台風30号の暴風警戒域に入る予報（気象庁）。");
    expect(typhoonSentence(null)).toBeNull();
  });
});
