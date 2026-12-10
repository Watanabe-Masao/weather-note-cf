// ここ5年（shared/recent.ts、ui-11・Q21〜Q23）：過去5年の同じ日々の加重平均と、幅の言葉。
// 12/1 独立レビューの受け入れの試験（うるう日・項目ごとの欠測と資料不足・終わった日だけ・有効な年の数・丸め）を含む。
import { describe, expect, it } from "vitest";
import { compareDays, type RecentRow, recentCompare, recentLean, recentOf, recentPlace, RECENT_WEIGHTS_TEXT, yearsBack } from "../shared/recent";
import { REF_RECENT5 } from "../shared/wpe/reference";

type Day = { temp?: number | null; rain?: number | null; sun?: number | null; ins?: string[]; forecast?: boolean };
/** 日の行の表（無い日は null、読んでいる日は書かない＝undefined）。 */
const rowsOf = (days: Record<string, Day | null>) => (d: string): RecentRow | null | undefined => {
  if (!(d in days)) return undefined;
  const x = days[d];
  if (!x) return null;
  return { type: x.forecast ? "forecast" : "actual", quality: Object.fromEntries((x.ins ?? []).map((k) => [k, "insufficient"])), temp: x.temp ?? null, rain: x.rain ?? null, sun: x.sun ?? null };
};
/** 対象の日々と5年前までを、同じ値で埋める（over で日ごとに上書き）。 */
function world(days: string[], base: Day, over: Record<string, Day | null> = {}) {
  const out: Record<string, Day | null> = {};
  for (const d of days) for (let k = 0; k <= 5; k++) out[yearsBack(d, k)] = { ...base };
  return { ...out, ...over };
}

describe("ここ5年：重み・年の数", () => {
  it("k 年前の同じ月日", () => {
    expect(yearsBack("2026-11-10", 1)).toBe("2025-11-10");
    expect(yearsBack("2024-02-28", 4)).toBe("2020-02-28");
  });
  it("重みは去年 4・2年前 4・3年前 3・4年前 2・5年前 2（12/1、調査 #678）", () => {
    expect(RECENT_WEIGHTS_TEXT).toBe("去年 4・2年前 4・3年前 3・4年前 2・5年前 2");
    const r = recentOf([10, 20, 30, 40, 50])!;
    expect(r.v).toBeCloseTo((4 * 10 + 4 * 20 + 3 * 30 + 2 * 40 + 2 * 50) / 15);
    expect([r.lo, r.hi, r.sw]).toEqual([10, 50, 15]);
  });
  it("重みは詰め直さず、採用した年の重みの和で割る。3年に満たなければ出さない", () => {
    const r = recentOf([10, null, 30, null, 50])!;
    expect(r.v).toBeCloseTo((4 * 10 + 3 * 30 + 2 * 50) / 9);
    expect(r.sw).toBe(9);
    expect(r.years.map((y) => y.k)).toEqual([1, 3, 5]);
    expect(recentOf([10, null, null, null, 50])).toBeNull();
    // 20・40・60・80・100 は 52、去年だけ欠けると 63.64（重みは詰め直さない）
    expect(recentOf([20, 40, 60, 80, 100])!.v).toBeCloseTo(52, 6);
    expect(recentOf([null, 40, 60, 80, 100])!.v).toBeCloseTo(700 / 11, 6);
  });
  it("幅の端ちょうどは中", () => {
    expect([recentPlace(10, { lo: 10, hi: 12 }), recentPlace(12.1, { lo: 10, hi: 12 }), recentPlace(9.9, { lo: 10, hi: 12 })]).toEqual(["in", "above", "below"]);
  });
});

describe("比べる日（12/1 独立レビュー）", () => {
  it("今日と先の日は入れない。2/29 は、期間（とびの無い日々）なら入れ、選んだ日々（とびのある日々）なら外す（ref.recent5@3、暦の決まり 段 3）", () => {
    expect(compareDays(["2024-02-27", "2024-02-28", "2024-02-29"], "2024-03-05")).toEqual(["2024-02-27", "2024-02-28", "2024-02-29"]);
    expect(compareDays(["2026-11-29", "2026-11-30"], "2026-11-30")).toEqual(["2026-11-29"]);
    expect(compareDays(["2024-02-29"], "2024-03-01")).toEqual(["2024-02-29"]);
    expect(compareDays(["2024-02-22", "2024-02-29"], "2024-03-05")).toEqual(["2024-02-22"]);
  });
  it("2024年2/28・2/29（期間）：ほかの年は同じ期間の暦の日すべて。2023年は2/28を1回だけ（2回数えない）、2020年は2/29も入る", () => {
    const days = ["2024-02-28", "2024-02-29"];
    const w = world(days, { temp: 8, rain: 0, sun: 5 }, { "2023-02-28": { temp: 8, rain: 20, sun: 6 }, "2020-02-29": { temp: 8, rain: 7, sun: 6 } });
    const c = recentCompare(days, "2024-03-10", rowsOf(w))!;
    expect(c.days).toEqual(["2024-02-28", "2024-02-29"]);
    expect(c.rain.years[0].v).toBe(20); // 2023：2/28 だけ（40 ではない）
    expect(c.rain.years[3].v).toBe(7); // 2020：2/28（0）と 2/29（7）
  });
  it("日照の 1 日あたり（ref.recent5@4、段 3c・審査 L-05）：2 月は日数の違う年の合計を見ている年の日数に直す。雨は直さない", () => {
    const days = Array.from({ length: 28 }, (_, i) => `2025-02-${String(i + 1).padStart(2, "0")}`);
    const w = world(days, { temp: 8, rain: 1, sun: 5 }, { "2024-02-29": { temp: 8, rain: 30, sun: 5 }, "2020-02-29": { temp: 8, rain: 1, sun: 5 } });
    const c = recentCompare(days, "2025-03-10", rowsOf(w))!;
    expect(c.sun.years[0].v).toBeCloseTo((29 * 5 * 28) / 29, 9); // 145 時間を 28 日に直して 140
    expect(c.sun.years[1].v).toBe(140);
    expect(c.sun.scaledTo).toBe(28);
    expect(c.rain.years[0].v).toBe(28 + 30); // 雨は暦どおりの合計
    expect(c.rain.scaledTo).toBeUndefined();
    // 11 月（直す期間でない）は直さない
    const nov = Array.from({ length: 30 }, (_, i) => `2025-11-${String(i + 1).padStart(2, "0")}`);
    expect(recentCompare(nov, "2025-12-10", rowsOf(world(nov, { temp: 8, rain: 1, sun: 5 })))!.sun.scaledTo).toBeUndefined();
  });
  it("2/29 を除くと幅の言葉が変わる項目は、内訳を添える（①A、段 3c）", () => {
    const days = Array.from({ length: 29 }, (_, i) => `2024-02-${String(i + 1).padStart(2, "0")}`);
    // 2024 の 2/29 だけ大雨：暦どおりならどの年より多い、外すと幅の中
    const over: Record<string, { temp: number; rain: number; sun: number }> = { "2024-02-29": { temp: 8, rain: 50, sun: 5 }, "2020-02-29": { temp: 8, rain: 0, sun: 5 } };
    for (let k = 1; k <= 5; k++) over[`${2024 - k}-02-10`] = { temp: 8, rain: k * 2, sun: 5 };
    over["2024-02-10"] = { temp: 8, rain: 5, sun: 5 };
    const w = world(days.filter((d) => d !== "2024-02-29"), { temp: 8, rain: 0, sun: 5 }, over);
    const rows = rowsOf(w);
    const c = recentCompare(days, "2024-03-10", rows)!;
    const x = recentCompare(days, "2024-03-10", rows, { ...REF_RECENT5, selection: { ...REF_RECENT5.selection!, leapDay: "exclude" } })!;
    expect(recentLean(c, x).find((t) => t.startsWith("雨"))).toBe("雨は5年のどの年より多い（2/29 を除くと幅の中）");
    expect(recentLean(c).find((t) => t.startsWith("雨"))).toBe("雨は5年のどの年より多い");
  });
  it("2025年2月まるごと（2/1〜2/28、月の末日まで）：2024年は2/29まで入る（審査 L-02 の逆向き）", () => {
    const days = Array.from({ length: 28 }, (_, i) => `2025-02-${String(i + 1).padStart(2, "0")}`);
    const w = world(days, { temp: 8, rain: 1, sun: 5 }, { "2024-02-29": { temp: 8, rain: 30, sun: 5 }, "2020-02-29": { temp: 8, rain: 1, sun: 5 } });
    const c = recentCompare(days, "2025-03-10", rowsOf(w))!;
    expect(c.rain.years[0].v).toBe(28 + 30);
    expect(c.rain.years[1].v).toBe(28);
  });
  it("月の途中：今日の予報は入れない（終わった日にそろえる）", () => {
    const days = Array.from({ length: 30 }, (_, i) => `2026-11-${String(i + 1).padStart(2, "0")}`);
    const w = world(days, { temp: 14, rain: 10, sun: 6 }, { "2026-11-30": { temp: 14, rain: 80, sun: 0, forecast: true } });
    const c = recentCompare(days, "2026-11-30", rowsOf(w))!;
    expect(c.days.length).toBe(29);
    expect([c.rain.target, c.rain.recent!.v]).toEqual([290, 290]);
    expect(c.rain.diff).toBe(0);
  });
  it("12/31 当日：その日はまだ入れない", () => {
    const c = recentCompare(["2026-12-30", "2026-12-31"], "2026-12-31", rowsOf(world(["2026-12-30", "2026-12-31"], { temp: 7, rain: 0, sun: 5 })))!;
    expect(c.days).toEqual(["2026-12-30"]);
  });
});

describe("項目ごとにそろった年だけ（12/1 独立レビュー）", () => {
  const days = ["2026-11-01", "2026-11-02"];
  it("雨が [10, 欠測] の年は雨だけ外し、そろった気温は使う", () => {
    const w = world(days, { temp: 12, rain: 20, sun: 5 }, { "2025-11-01": { temp: 12, rain: 10, sun: 5 }, "2025-11-02": { temp: 12, rain: null, sun: 5 } });
    const c = recentCompare(days, "2026-11-10", rowsOf(w))!;
    expect(c.rain.years[0].v).toBeNull();
    expect(c.rain.recent!.years.map((y) => y.k)).toEqual([2, 3, 4, 5]);
    expect(c.rain.recent!.v).toBe(40);
    expect(c.temp.recent!.years.length).toBe(5);
  });
  it("見ている年の側に同じ欠測があれば、雨の差と幅は出さない（保留）", () => {
    const w = world(days, { temp: 12, rain: 20, sun: 5 }, { "2026-11-02": { temp: 12, rain: null, sun: 5 } });
    const c = recentCompare(days, "2026-11-10", rowsOf(w))!;
    expect([c.rain.target, c.rain.diff, c.rain.place]).toEqual([null, null, null]);
    expect(c.temp.diff).toBe(0);
  });
  it("0mm・0時間はそろった値（2日分として使う）", () => {
    const w = world(days, { temp: 12, rain: 0, sun: 0 }, { "2025-11-01": { temp: 12, rain: 10, sun: 0 } });
    const c = recentCompare(days, "2026-11-10", rowsOf(w))!;
    expect(c.rain.years[0].v).toBe(10);
    expect(c.sun.recent!.years.length).toBe(5);
  });
  it("値があっても資料不足なら、その項目のその年は使わない", () => {
    const w = world(days, { temp: 12, rain: 0, sun: 5 }, { "2025-11-02": { temp: 12, rain: 0, sun: 8, ins: ["sun"] } });
    const c = recentCompare(days, "2026-11-10", rowsOf(w))!;
    expect(c.sun.years[0].v).toBeNull();
    expect(c.temp.years[0].v).toBe(12);
  });
  it("日の行が無い日がある年は、全部の項目で使わない。読んでいる日があれば出さない", () => {
    const w = world(days, { temp: 12, rain: 0, sun: 5 }, { "2024-11-01": null });
    expect(recentCompare(days, "2026-11-10", rowsOf(w))!.temp.years[1].v).toBeNull();
    const loading = world(days, { temp: 12, rain: 0, sun: 5 });
    delete loading["2023-11-02"];
    expect(recentCompare(days, "2026-11-10", rowsOf(loading))).toBeNull();
  });
  it("気温が 1・3・5 年前、雨が 2・4・5 年前：分母は 9 と 8。雨だけで使った年も残る", () => {
    const w = world(days, { temp: 12, rain: 5, sun: 5 }, {
      "2025-11-01": { temp: 12, rain: null, sun: 5 },
      "2024-11-01": { temp: null, rain: 5, sun: 5 },
      "2023-11-01": { temp: 12, rain: null, sun: 5 },
      "2022-11-01": { temp: null, rain: 5, sun: 5 },
    });
    const c = recentCompare(days, "2026-11-10", rowsOf(w))!;
    expect(c.temp.recent!.years.map((y) => y.k)).toEqual([1, 3, 5]);
    expect(c.temp.recent!.sw).toBe(9);
    expect(c.rain.recent!.years.map((y) => y.k)).toEqual([2, 4, 5]);
    expect(c.rain.recent!.sw).toBe(8);
  });
});

describe("丸め・言葉（12/1 独立レビュー）", () => {
  const days = ["2026-11-01"];
  it("差は表示の桁で：雨 100.4 と 100 は ±0（画面と AI で同じ）", () => {
    const w = world(days, { temp: 12, rain: 100, sun: 5 }, { "2026-11-01": { temp: 12, rain: 100.4, sun: 5 } });
    expect(recentCompare(days, "2026-11-10", rowsOf(w))!.rain.diff).toBe(0);
  });
  it("3年で比べたら「比べられた3年」、5年なら「5年」", () => {
    const w = world(days, { temp: 12, rain: 50, sun: 5 }, {
      "2026-11-01": { temp: 12, rain: 110, sun: 5 },
      "2025-11-01": { temp: 12, rain: 20, sun: 5 },
      "2024-11-01": null,
      "2023-11-01": { temp: 12, rain: 60, sun: 5 },
      "2022-11-01": null,
      "2021-11-01": { temp: 12, rain: 100, sun: 5 },
    });
    const c = recentCompare(days, "2026-11-10", rowsOf(w))!;
    expect(recentLean(c)).toEqual(["気温は比べられた3年の幅の中", "雨は比べられた3年のどの年より多い", "日差しは比べられた3年の幅の中"]);
    const full = recentCompare(days, "2026-11-10", rowsOf(world(days, { temp: 12, rain: 50, sun: 5 })))!;
    expect(recentLean(full)[0]).toBe("気温は5年の幅の中");
  });
});
