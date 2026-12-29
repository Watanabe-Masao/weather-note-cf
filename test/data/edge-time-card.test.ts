// いつもと違う時間に出た日の札（shared/claims/edgeTimeCard.ts → shared/weight/edgeTimeCard.ts → shared/words/edgeTimeCard.ts）。
// 期待の文と点は手で書いた。今日は 11/29、話すのは 11/28。ふだんの 10 分は 15℃ で、書いた時刻だけ別の値。
import { describe, expect, it } from "vitest";
import { edgeHoursOf } from "../../shared/claims/tenMinutes";
import { clockOf, dayOf, type PastDay, stationIdOf, type TenDay } from "../../shared/facts";
import { readPlotted } from "../../shared/plotted";
import { readSaid } from "../../shared/said";
import { EDGES } from "../../src/ui/todayAnswer/pastCard";
import { type PointData, tenDayOf } from "../../worker/src/amedas";
import type { SaidCard } from "../../worker/src/cards/card";
import { edgeMax } from "../../worker/src/cards/edgeMax";
import { edgeMin } from "../../worker/src/cards/edgeMin";

/** "HH:MM" の 10 分ごとの気温を書き替えた 1 日。 */
const ten = (over: Record<string, number | null>, o: Partial<TenDay>): TenDay => {
  const temps = Array.from({ length: 144 }, () => 15 as number | null);
  for (const [t, v] of Object.entries(over)) temps[(+t.slice(0, 2) * 60 + +t.slice(3)) / 10 - 1] = v;
  return { date: "2026-11-28", temps, max: null, min: null, ...o };
};
const facts = (day: TenDay, daily?: Partial<PastDay>) => ({
  today: dayOf("2026-11-29"),
  station: stationIdOf("47893")!,
  now: clockOf(Date.parse("2026-11-29T09:00:00+09:00")),
  recent: [],
  hours: [],
  nights: [],
  ten: [day],
  ahead: [],
  past: daily ? [{ date: "2026-11-28", max: null, min: null, rain: null, sun: null, from: "table" as const, ...daily }] : [],
});
const main = (c: SaidCard | null) => c && readSaid(c.main) + c.more.map(readSaid).join("");
const basis = (c: SaidCard | null) => c?.basis.map(readSaid);
const marks = (c: SaidCard | null) => readPlotted(c!.figure!).points.flatMap((p) => (p.mark ? [`${p.upTo} ${p.v} ${p.mark}`] : []));
const LINE = "線＝10分ごとの気温（速報値）";

describe("いつもと違う時間に出た日の札", () => {
  it("ET1 最低が夜に出た日：文・根拠・点（144 個と、最後に日の最低）", () => {
    const c = edgeMin(facts(ten({ "05:10": 13.3, "23:40": 8 }, { min: { v: 7.9, at: "23:38" } })));
    expect(main(c)).toBe("昨日の最低7.9℃は、朝ではなく23時38分ごろに出た");
    expect(basis(c)).toEqual(["朝（0〜9時）でいちばん低かったのは13.3℃", LINE]);
    expect(readPlotted(c!.figure!).points).toHaveLength(145);
    expect(marks(c)).toEqual(["310 13.3 part", "1418 7.9 top"]);
  });
  it("ET2 最高が未明に出た日。ちょうどの時刻は「1時」と言う", () => {
    const day = (at: string) => facts(ten({ "01:00": 20.3, "11:00": 17.3 }, { max: { v: 20.4, at } }));
    expect(main(edgeMax(day("00:57")))).toBe("昨日の最高20.4℃は、日中ではなく0時57分ごろに出た");
    expect(main(edgeMax(day("01:00")))).toBe("昨日の最高20.4℃は、日中ではなく1時ごろに出た");
    expect(basis(edgeMax(day("01:00")))).toEqual(["日中（9〜18時）でいちばん高かったのは17.3℃", LINE]);
  });
  it("ET3 差が 2.0℃ なら出し、1.9℃ なら出さない", () => {
    const day = (v: number) => facts(ten({ "05:00": 10 }, { min: { v, at: "22:05" } }));
    expect(main(edgeMin(day(8)))).toBe("昨日の最低8.0℃は、朝ではなく22時5分ごろに出た");
    expect(edgeMin(day(8.1))).toBeNull();
  });
  it("ET4 時間帯の端（9時・18時）の値は、時間帯の中に数える。端の外の 10 分は数えない", () => {
    expect(basis(edgeMax(facts(ten({ "09:00": 17 }, { max: { v: 20, at: "02:00" } }))))![0]).toContain("17.0℃");
    expect(basis(edgeMax(facts(ten({ "18:00": 17, "18:10": 17.5 }, { max: { v: 20, at: "02:00" } }))))![0]).toContain("17.0℃");
    expect(edgeMin(facts(ten({}, { min: { v: 5, at: "09:00" } }))), "ちょうど 9 時は朝の中").toBeNull();
  });
  it("ET5 出さない日：時刻が 0:00（どちらの端か決まらない）・10 分が 1 つ欠けた・締めの前・日ごとの値と違う", () => {
    const min = { v: 7.9, at: "23:38" };
    expect(edgeMin(facts(ten({}, { min: { v: 7.9, at: "00:00" } })))).toBeNull();
    expect(edgeMin(facts(ten({ "00:10": 8, "24:00": 8 }, { min: { v: 7.9, at: "00:00" } }))), "両方の端と近い").toBeNull();
    expect(edgeMin(facts(ten({ "12:00": null }, { min })))).toBeNull();
    expect(edgeMin(facts(ten({}, {})))).toBeNull();
    expect(edgeMin(facts(ten({}, { min }), { min: 7.8 }))).toBeNull();
    expect(edgeMin(facts(ten({}, { min }), { min: 7.9 }))).not.toBeNull();
  });
  it("ET5b 記録の 0:00 が一日の終わりのこと（24 時の気温と近く、0:10 とは離れている）なら、24 時と言う", () => {
    const c = edgeMin(facts(ten({ "24:00": 8.6 }, { min: { v: 8.5, at: "00:00" } })));
    expect(main(c)).toBe("昨日の最低8.5℃は、朝ではなく24時ごろに出た");
    expect(marks(c).at(-1)).toBe("1440 8.5 top");
    expect(edgeMin(facts(ten({ "24:00": 9.1 }, { min: { v: 8.5, at: "00:00" } }))), "0.6℃ 離れている").toBeNull();
  });
  it("ET6 出た時刻が無いときは、日の値と同じ 10 分の時刻で言う。朝にも夜にも同じ値があれば出さない", () => {
    const min = { v: 7.9, at: null };
    expect(main(edgeMin(facts(ten({ "22:30": 7.9 }, { min }))))).toBe("昨日の最低7.9℃は、朝ではなく22時30分ごろに出た");
    expect(edgeMin(facts(ten({ "22:30": 7.9, "06:00": 7.9 }, { min })))).toBeNull();
  });
  it("ET6b 10 分ごとの気温が、日の最高より高い（最低より低い）日は出さない。同じ値なら出す", () => {
    const max = { v: 20, at: "01:00" };
    expect(edgeMax(facts(ten({ "01:00": 20, "12:00": 25 }, { max })))).toBeNull();
    expect(edgeMin(facts(ten({ "05:00": 3 }, { min: { v: 8, at: "23:00" } })))).toBeNull();
    expect(edgeMax(facts(ten({ "01:00": 20 }, { max })))).not.toBeNull();
  });
  it("ET7 画面の帯は、文の時間帯と同じ", () => {
    expect([EDGES.edgeMax.from, EDGES.edgeMax.to]).toEqual(Object.values(edgeHoursOf("max")));
    expect([EDGES.edgeMin.from, EDGES.edgeMin.to]).toEqual(Object.values(edgeHoursOf("min")));
  });
  it("ET8 気象庁の記録から：24:00 は次の日の 0:00 の記録。時刻は世界時を日本時間に。印の付いた値は欠け", () => {
    const data = {
      "20261128001000": { temp: [13.4, 0] },
      "20261128002000": { temp: [13.2, 5] },
      "20261129000000": { temp: [8.1, 0], maxTemp: [22.3, 0], maxTempTime: { hour: 2, minute: 58 }, minTemp: [7.9, 0], minTempTime: { hour: 14, minute: 38 } },
    } as unknown as PointData;
    const d = tenDayOf(data, "2026-11-28");
    expect([d.temps.length, d.temps[0], d.temps[1], d.temps[143]]).toEqual([144, 13.4, null, 8.1]);
    expect([d.max, d.min]).toEqual([{ v: 22.3, at: "11:58" }, { v: 7.9, at: "23:38" }]);
    expect(tenDayOf({}, "2026-11-28").max).toBeNull();
  });
});
