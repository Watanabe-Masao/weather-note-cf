// 夜の冷え方の札（shared/claims/nightFallCard.ts → shared/words/nightFallCard.ts）。
// 期待の文と点は手で書いた。今日は 12/9。ふだんの夜は 17 時 15.0℃、朝のいちばん低い 6 時が 10.0℃（下がり 5.0℃）、ほかの時刻は 12.0℃。
import { describe, expect, it } from "vitest";
import { addDays } from "../../shared/dates";
import { clockOf, dayOf, stationIdOf } from "../../shared/facts";
import { readPlotted } from "../../shared/plotted";
import { readSaid } from "../../shared/said";
import type { WeatherRow } from "../../shared/types";
import { nightFall } from "../../worker/src/cards/nightFall";

const TODAY = "2026-12-09";
/** over："日付/時" ごとの書き替え（null は値なし）。 */
const card = (over: Record<string, number | null>) => {
  const nights = Array.from({ length: 32 }, (_, i) => addDays(TODAY, i - 31)).flatMap((date) =>
    [1, 2, 3, 4, 5, 6, 7, 8, 9, 17, 18, 19, 20, 21, 22, 23, 24].map((n): WeatherRow => {
      const usual = n === 17 ? 15 : n === 6 ? 10 : 12;
      const key = `${date}/${n}`;
      return { date, n, type: "actual", provider: "JMA-recent", raw: {}, quality: {}, temp: key in over ? over[key] : usual };
    }),
  );
  const c = nightFall({ today: dayOf(TODAY), station: stationIdOf("47893")!, now: clockOf(Date.parse(`${TODAY}T09:20:00+09:00`)), recent: [], hours: [], nights, ten: [], ahead: [], past: [] });
  return c && { main: readSaid(c.main) + c.more.map(readSaid).join(""), basis: c.basis.map(readSaid), points: readPlotted(c.figure!).points };
};

describe("夜の冷え方の札", () => {
  it("NF1 前の 30 夜のどれよりも下がった朝：文・根拠・点（17 時から 9 時までの 17 個）", () => {
    const c = card({ "2026-12-08/17": 17.2, "2026-12-09/7": 5.5, "2026-11-22/6": 5.1 })!;
    expect(c.main).toBe("昨日17時から今朝7時までの下がりは11.7℃で、前の30日のどの夜よりも大きい");
    expect(c.basis).toEqual(["前の30日でいちばん大きい下がりは、11/22の朝までの9.9℃", "線＝1時間ごとの気温（速報値）"]);
    expect(c.points.map((p) => p.upTo)).toEqual([17, 18, 19, 20, 21, 22, 23, 24, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(c.points.filter((p) => p.mark)).toEqual([{ date: TODAY, v: 5.5, how: "observed", upTo: 7, mark: "top" }]);
  });
  it("NF2 同じ大きさ・小さい朝は出さず、0.1℃ 大きければ出す", () => {
    expect(card({})).toBeNull();
    expect(card({ "2026-12-09/6": 10.1 })).toBeNull();
    expect(card({ "2026-12-09/6": 9.9 })?.main).toBe("昨日17時から今朝6時までの下がりは5.1℃で、前の30日のどの夜よりも大きい");
  });
  it("NF3 比べるのは前の 30 夜まで：30 夜前がもっと下がっていれば出さず、31 夜前なら関係しない", () => {
    expect(card({ "2026-12-09/6": 9, "2026-11-09/6": 8 })).toBeNull();
    expect(card({ "2026-12-09/6": 9, "2026-11-08/6": 8 })).not.toBeNull();
  });
  it("NF4 今朝が 1 時間でも欠ける・前の夜が 1 つでも分からない・夜の途中が欠けるときは出さない", () => {
    const cold = { "2026-12-09/6": 5 };
    expect(card(cold)).not.toBeNull();
    expect(card({ ...cold, "2026-12-09/9": null })).toBeNull();
    expect(card({ ...cold, "2026-11-20/3": null })).toBeNull();
    expect(card({ ...cold, "2026-12-08/20": null })).toBeNull();
  });
  it("NF4b 前の夜の夕方が 1 時間でも欠けていれば、朝がそろっていても出さない", () => {
    for (const n of [17, 18, 19, 20, 21, 22, 23, 24]) expect(card({ "2026-12-09/6": 5, [`2026-11-20/${n}`]: null }), `${n}時`).toBeNull();
  });
  it("NF6 前の夜の底が夕方にあれば、そこまでの下がりと比べる", () => {
    expect(card({ "2026-12-09/6": 8, "2026-11-20/22": 7 })).toBeNull();
    expect(card({ "2026-12-09/6": 6.9, "2026-11-20/22": 7 })?.basis[0]).toBe("前の30日でいちばん大きい下がりは、11/21の朝までの8.0℃");
  });
  it("NF7 昨日の夕方が今朝のどの時刻よりも低い夜は出さない。今朝も同じ低さなら、今朝の時刻で言う", () => {
    expect(card({ "2026-12-09/6": 6, "2026-12-08/20": 5.9 })).toBeNull();
    expect(card({ "2026-12-09/6": 6, "2026-12-08/20": 6 })?.main).toContain("今朝6時までの下がりは9.0℃");
  });
  it("NF5 いちばん低い値が 2 つの時刻にあれば、先の時刻を言う", () => {
    expect(card({ "2026-12-09/5": 5, "2026-12-09/6": 5 })?.main).toContain("今朝5時までの下がりは10.0℃");
  });
});
