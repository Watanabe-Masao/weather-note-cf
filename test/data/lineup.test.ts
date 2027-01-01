// 並べる（src/lineup.ts、state.ts）：下の表に並ぶ日・真ん中の日・動かしたあとの状態。
// 見つけたい故障：並びの日のずれ（閏年・同じ曜日）、真ん中の日が無い日に止まる、並べるの操作が今日のページの相手まで動かす。
// 期待値は暦から手で書いた（lineDate から作らない）。
import { describe, expect, it } from "vitest";
import { weekdayOf } from "../../shared/holidays";
import { matchDate } from "../../src/compare";
import { dropLook, LINE_FIRST_DAY, LINE_OFF, lineDate, lineupOf, lookAt, nearSlots, stepLine, withLineMode } from "../../src/lineup";
import { shownCompare, toSaved, type ViewState, withLineup } from "../../src/state";

const LAST = "2027-01-06";
const view = ({ mode = "sameDate", ...p }: Partial<ViewState> = {}): ViewState => ({ station: "47893", target: "2026-12-31", compare: "2025-12-31", linked: true, mode: "sameDate", offset: -364, metric: "temp", sun: true, single: false, line: { ...LINE_OFF, on: true, mode }, ...p });
const sized = (v: ViewState, size: number): ViewState => ({ ...v, line: { ...v.line, size } });
const around = (v: ViewState) => {
  const l = lineupOf(v, LAST);
  const i = l.slots.findIndex((s) => s.date === l.look);
  return l.slots.slice(Math.max(0, i - 3), i + 4).map((s) => s.id);
};

describe("並ぶ日", () => {
  it("毎年の同じ日付：左が古く、右端が見ている日。真ん中は前の年", () => {
    expect(around(view())).toEqual(["2022-12-31", "2023-12-31", "2024-12-31", "2025-12-31", "2026-12-31"]);
    expect(lineupOf(view(), LAST).slots[0].id).toBe("2016-12-31");
    expect(lineupOf(sized(view(), 0), LAST).slots[0].id).toBe("1978-12-31");
  });
  it("毎年の同じ曜日：どの年も同じ曜日で、同じ日付から 4 日より離れない", () => {
    expect(around(view({ mode: "sameWeekday" }))).toEqual(["2022-12-29", "2023-12-28", "2025-01-02", "2026-01-01", "2026-12-31"]);
    const slots = lineupOf(sized(view({ mode: "sameWeekday" }), 0), LAST).slots;
    expect(new Set(slots.map((s) => weekdayOf(s.date!)))).toEqual(new Set(["木"]));
    slots.forEach((s, i) => {
      const same = Date.parse(`${2026 - (slots.length - 1 - i)}-12-31`);
      expect(Math.abs(Date.parse(s.date!) - same) / 86_400_000).toBeLessThanOrEqual(4);
    });
  });
  it("1日前・1週前・1週後", () => {
    expect(around(view({ mode: "yesterday" }))).toEqual(["2026-12-27", "2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31"]);
    expect(around(view({ mode: "lastWeek" }))).toEqual(["2026-12-03", "2026-12-10", "2026-12-17", "2026-12-24", "2026-12-31"]);
    expect(around(view({ mode: "nextWeek", target: "2026-12-17" }))).toEqual(["2026-12-17", "2026-12-24", "2026-12-31"]);
  });
  it("1 個目は、毎日の並びの比較日と同じ（比べ方 5 つ）", () => {
    for (const mode of ["sameDate", "sameWeekday", "yesterday", "lastWeek", "nextWeek"] as const)
      for (const d of ["2024-02-29", "2025-03-01", "2026-12-31"]) expect(lineDate(d, mode, 1), `${mode} ${d}`).toBe(matchDate(d, mode));
  });
  it("2 月 29 日：無い年は「日なし」の列で残し、真ん中はある年に置く。‹ › も飛ばす", () => {
    const v = view({ target: "2024-02-29" });
    const l = lineupOf(v, LAST);
    expect(around(v)).toEqual(["none-2017", "none-2018", "none-2019", "2020-02-29", "none-2021", "none-2022", "none-2023"]);
    expect(stepLine(l, -1)).toBe("2016-02-29");
    expect(stepLine(l, 1)).toBe("2024-02-29");
  });
  it("並びの端：1978 年より前は並べず、相手の無い日・まだ予報の無い週は真ん中なし", () => {
    expect(lineupOf(view({ target: "1978-06-01" }), LAST)).toMatchObject({ look: null, slots: [{ id: "1978-06-01" }] });
    expect(lineupOf(view({ target: "1980-02-29" }), LAST).look).toBeNull();
    expect(lineupOf(view({ mode: "nextWeek" }), LAST).look).toBeNull();
    expect(lineupOf(sized(view({ mode: "sameWeekday" }), 0), LAST).slots[0].date! >= LINE_FIRST_DAY).toBe(true);
  });
});

describe("並べる数", () => {
  it("もとの日を除いた数だけさかのぼる。見ている日が外れたら、並びの端に寄せる", () => {
    const v = lookAt(view(), "2018-12-31", LAST);
    expect(lineupOf(sized(v, 5), LAST)).toMatchObject({ look: "2021-12-31", slots: { length: 6 } });
    expect(lineupOf(sized(v, 30), LAST)).toMatchObject({ look: "2018-12-31", slots: { length: 31 } });
  });
  it("数の外の年をカレンダーで選ぶと、「日付を選ぶ」でなく、全部に広げてその年を真ん中に置く", () => {
    const v = lookAt(view(), "1990-12-31", LAST);
    expect([v.line.mode, v.line.size, lineupOf(v, LAST).look]).toEqual(["sameDate", 0, "1990-12-31"]);
  });
});

describe("動かす", () => {
  it("連動：対象日を動かすと、同じ離れ方のまま並べ直す。個別：並びは動かない", () => {
    const v = lookAt(view(), "2023-12-31", LAST);
    expect(shownCompare({ ...v, target: "2026-12-30" }, LAST)).toBe("2023-12-30");
    const own = { ...v, line: { ...v.line, linked: false, base: "2026-12-31" }, target: "2026-12-30" };
    expect(shownCompare(own, LAST)).toBe("2023-12-31");
  });
  it("並べるで日・比べ方を替えても、比べるの比較日と今日のページの相手は動かない", () => {
    const v = lookAt(withLineMode(view(), "lastWeek", LAST), "2018-02-06", LAST);
    expect(shownCompare(v, LAST)).toBe("2018-02-06");
    expect([v.linked, v.mode, v.offset, v.compare, v.target]).toEqual([true, "sameDate", -364, "2025-12-31", "2026-12-31"]);
    expect(shownCompare(withLineup(v, false), LAST)).toBe("2025-12-31");
    expect(shownCompare(withLineup(withLineup(v, false), true), LAST)).toBe("2018-02-06");
  });
  it("見ている日そのものも真ん中に置ける", () => expect(shownCompare(lookAt(view(), "2026-12-31", LAST), LAST)).toBe("2026-12-31"));
  it("比べ方を替えると、真ん中は 1 個目に戻る", () => expect(shownCompare(withLineMode(lookAt(view(), "2010-12-31", LAST), "lastWeek", LAST), LAST)).toBe("2026-12-24"));
  it("日付を選ぶ：いま見えている日から始め、足す・外すができ、最後の 1 日は外れない", () => {
    let v = withLineMode(lookAt(view(), "2010-12-31", LAST), "custom", LAST);
    expect(around(v)).toEqual(["2010-12-31", "2026-12-31"]);
    v = lookAt(v, "2018-02-06", LAST);
    expect(around(v)).toEqual(["2010-12-31", "2018-02-06", "2026-12-31"]);
    expect(shownCompare(v, LAST)).toBe("2018-02-06");
    v = dropLook(v, LAST);
    expect(around(v)).toEqual(["2010-12-31", "2026-12-31"]);
    expect(dropLook(v, LAST)).toBe(v);
  });
  it("毎年の並びのまま、並びに無い日をカレンダーで選ぶと、日付を選ぶに移る", () => {
    const v = lookAt(view(), "2018-02-06", LAST);
    expect([v.line.mode, shownCompare(v, LAST)]).toEqual(["custom", "2018-02-06"]);
  });
});

it("取得を頼むのは、見えている列の近くだけ", () => expect(nearSlots(lineupOf(view(), LAST), 2)).toEqual(["2023-12-31", "2024-12-31", "2025-12-31", "2026-12-31"]));
it("端末に覚えるのは、並べるを開いていたかと決まった比べ方だけ", () => {
  expect(toSaved(lookAt(view(), "2010-12-31", LAST), "2026-12-31", {})).toMatchObject({ lineup: { on: true, mode: "sameDate" } });
  expect(toSaved(view({ line: LINE_OFF }), "2026-12-31", {})).not.toHaveProperty("lineup");
});
