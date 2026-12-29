// 寒暖差・日照・湿りの端の日の札（shared/claims/spreadCard.ts → shared/words/spreadCard.ts）。
// 期待の文と数は手で書いた。今日は 12/9、話すのは 12/8。比べるのは表（shared/seasonSpread.ts、2021-11〜2026-10）の 11/23〜12/23：
//   寒暖差 3.4〜14.5℃（155 日）・日照 0〜9.9 時間（155 日）・露点の平均 −6.6〜16.8℃（154 日）。
import { describe, expect, it } from "vitest";
import { clockOf, dayOf, type PastDay, stationIdOf } from "../../shared/facts";
import { readPlotted } from "../../shared/plotted";
import { readSaid } from "../../shared/said";
import type { WeatherRow } from "../../shared/types";
import type { CardFacts, SaidCard } from "../../worker/src/cards/card";
import { spreadDew } from "../../worker/src/cards/spreadDew";
import { spreadRange } from "../../worker/src/cards/spreadRange";
import { spreadSun } from "../../worker/src/cards/spreadSun";

const facts = (day: Partial<PastDay>, dew: (number | null)[] = [], station = "47893"): CardFacts => ({
  today: dayOf("2026-12-09"),
  station: stationIdOf(station)!,
  now: clockOf(Date.parse("2026-12-09T09:00:00+09:00")),
  recent: [],
  hours: dew.map((v, i): WeatherRow => ({ date: "2026-12-08", n: i + 1, type: "actual", provider: "JMA-recent", raw: {}, quality: {}, dew: v })),
  nights: [],
  ten: [],
  ahead: [],
  past: [{ date: "2026-12-08", max: null, min: null, rain: null, sun: null, from: "table", ...day }],
});
const read = (c: SaidCard | null) => c && { main: readSaid(c.main) + c.more.map(readSaid).join(""), basis: c.basis.map(readSaid), points: readPlotted(c.figure!).points };
const day = (v: number | null, n = 24) => Array.from({ length: n }, () => v);

describe("寒暖差・日照・湿りの端の日の札", () => {
  it("SP1 寒暖差：どの日よりも大きい・小さい日。点は相手の日の全部と、最後に昨日", () => {
    const c = read(spreadRange(facts({ max: 16.1, min: 1.5 })))!;
    expect(c.main).toBe("昨日の最高と最低の差14.6℃は、最近5年のこの時季のどの日よりも大きい");
    expect(c.basis).toEqual(["点＝最近5年の11/23〜12/23の、日ごとの最高と最低の差（155日）"]);
    expect(c.points).toHaveLength(156);
    expect(c.points.at(-1)).toEqual({ date: "2026-12-08", v: 14.6, how: "observed" });
    expect(read(spreadRange(facts({ max: 8.3, min: 5 })))?.main).toBe("昨日の最高と最低の差3.3℃は、最近5年のこの時季のどの日よりも小さい");
  });
  it("SP2 端と同じ値・内側の日は出さない", () => {
    expect(spreadRange(facts({ max: 16, min: 1.5 }))).toBeNull();
    expect(spreadRange(facts({ max: 8.4, min: 5 }))).toBeNull();
    expect(spreadRange(facts({ max: 15, min: 5 }))).toBeNull();
  });
  it("SP3 日照：長い側だけ。0 時間の日は出さない", () => {
    expect(read(spreadSun(facts({ sun: 10 })))?.main).toBe("昨日の日照10.0時間は、最近5年のこの時季のどの日よりも長い");
    expect(spreadSun(facts({ sun: 9.9 }))).toBeNull();
    expect(spreadSun(facts({ sun: 0 }))).toBeNull();
  });
  it("SP4 湿り：露点の一日の平均で、乾いた側と湿った側", () => {
    const dry = read(spreadDew(facts({}, day(-6.7))))!;
    expect(dry.main).toBe("昨日の空気は、最近5年のこの時季のどの日よりも乾いていた");
    expect(dry.basis).toEqual(["点＝最近5年の11/23〜12/23の、日ごとの露点の平均（154日）。低いほど空気の水分が少ない"]);
    expect(read(spreadDew(facts({}, day(16.9))))?.main).toBe("昨日の空気は、最近5年のこの時季のどの日よりも湿っていた");
    expect(spreadDew(facts({}, day(-6.6)))).toBeNull();
  });
  it("SP5 値が無い・露点が 24 時間そろわない・表の無い地点は出さない", () => {
    expect(spreadRange(facts({ max: 20, min: null }))).toBeNull();
    expect(spreadSun(facts({}))).toBeNull();
    expect(spreadDew(facts({}, day(-9, 23)))).toBeNull();
    expect(spreadDew(facts({}, [...day(-9, 23), null]))).toBeNull();
    expect(spreadRange(facts({ max: 20, min: 1 }, [], "47662"))).toBeNull();
  });
});
