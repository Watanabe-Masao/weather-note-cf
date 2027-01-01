// 並べるの読み取り（src/lineupRead.ts・src/ui/chart/LinePlaces.tsx）：並べた日の全体の中の位置の言い方。
// 見つけたい故障：順位の向き・数え方のずれ、途中の数や変わりうる値での言い切り、測り方の違う年をまたいだ順位、題の数のずれ。
// 期待値は手で数えた。順位の計算そのものは WPE の試験（standing）が見る。
import { describe, expect, it } from "vitest";
import { LINE_OFF, lineupOf } from "../../src/lineup";
import { changeIn, lineTitle, othersOf, placeOf } from "../../src/lineupRead";
import { type PlaceRow, placeText } from "../../src/ui/chart/LinePlaces";

const say = (p: ReturnType<typeof placeOf>, more: Partial<PlaceRow> = {}) => placeText({ ...p, label: "", unit: "", digits: 1, color: "", forecast: false, soFar: false, early: false, ...more });

describe("位置の言葉", () => {
  it("近い側から数える・端は「いちばん」・同じ値は同じ順位", () => {
    expect(say(placeOf("max", 12, [10, 11, 13, 14, 15], 1, false))).toBe("6日中 低い方から3番目");
    expect(say(placeOf("min", 9, [1, 2, 3], 1, false))).toBe("4日中 いちばん高い");
    expect(say(placeOf("sun", 0, [0, 5, 9], 1, false))).toBe("4日中 いちばん短い（同じ値あり）");
  });
  it("表示の桁で比べる", () => expect(placeOf("max", 10.04, [10, 12, 13], 1, false).tie).toBe(true));
  it("値の無い日は数えず、3日に足りなければ言わない", () => {
    expect(placeOf("max", 12, [10, null, 13, 14], 1, false).of).toBe(4);
    expect(say(placeOf("max", 12, [10, null, 13], 1, false))).toBeNull();
  });
  it("雨が降らない日は順位でなく、雨の日（1mm以上）の数", () => {
    expect(say(placeOf("rain", 0, [0, 0.5, 1, 20], 1, false))).toBe("雨の日は4日のうち2日");
    expect(say(placeOf("rain", 5, [0, 0.5, 1, 20], 1, false))).toBe("5日中 多い方から2番目");
  });
  it("予報は見込み、今日ここまでの値は順位を言わない", () => {
    expect(say(placeOf("max", 12, [10, 13, 14], 1, false), { forecast: true })).toBe("4日中 低い方から2番目の見込み");
    expect(say(placeOf("max", 12, [10, 13, 14], 1, true), { soFar: true })).toBe("今日ここまでの値。順位はまだ決まらない");
  });
});

describe("空気", () => {
  it("視程が上限の20kmの日は、順位でなく20kmに届かない日の数。届かない日は悪い側から数える", () => {
    expect(say(placeOf("visibilityMin", 20, [20, 20, 14.4, 9], 1, false))).toBe("20kmに届かない日は4日のうち2日");
    expect(say(placeOf("visibilityMin", 12, [20, 20, 14.4, 9], 1, false))).toBe("5日中 悪い方から2番目");
  });
  it("PM2.5 は多い・少ないで言い、値の無い年は数えない", () => {
    expect(say(placeOf("pmMean", 4, [null, null, 11, 6, 9], 0, false), { forecast: true })).toBe("4日中 いちばん少ない見込み");
  });
});

describe("測り方の変わり目", () => {
  const days = ["2021-12-31", "2022-12-31", "2023-12-31"];
  it("風と日照は2023年3月をまたぐと順位を言わない。気温・雨はそのまま", () => {
    expect([changeIn("wind", "2026-12-31", days), changeIn("sun", "2026-12-31", days)]).toEqual(["2023-03-02", "2023-03-02"]);
    expect([changeIn("max", "2026-12-31", ["1980-12-31", ...days]), changeIn("rain", "2026-12-31", days)]).toEqual([null, null]);
    expect(changeIn("wind", "2026-12-31", ["2023-12-31", "2025-12-31"])).toBeNull();
    expect(say(placeOf("wind", 2, [1, 3, 4], 1, false, "2023-03-02"))).toBe("2023年3月に測り方が変わったので、順位は付けません");
  });
});

describe("題", () => {
  const at = (p: Partial<typeof LINE_OFF>, target = "2026-12-31") => lineupOf({ target, line: { ...LINE_OFF, on: true, ...p } }, "2027-01-06");
  const label = (d: string) => d;
  it("数は並べた年の数（その日の無い年も含む）。個別で対象日が離れたら、もとの日も言う", () => {
    expect(lineTitle("2026-12-31", at({}), "sameDate", label)).toBe("2026-12-31と、過去10年の同じ日付");
    expect(lineTitle("2024-02-29", at({}, "2024-02-29"), "sameDate", label)).toBe("2024-02-29と、過去10年の同じ日付");
    const own = at({ linked: false, base: "2026-12-31" }, "2026-12-20");
    expect(lineTitle("2026-12-20", own, "sameDate", label)).toBe("2026-12-20と、2026-12-31・過去10年の同じ日付");
    expect(othersOf(own, "2026-12-20")).toHaveLength(11);
    expect(lineTitle("2026-12-31", at({ mode: "nextWeek" }), "nextWeek", label)).toBe("2026-12-31と並べる日がまだありません");
  });
});
