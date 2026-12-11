import { describe, expect, it } from "vitest";
import type { WeatherRow } from "../../shared/types";
import { dayInputOf, insightDates, pairInputOf } from "../../src/data/insightInput";
import type { WeatherStore } from "../../src/data/store";

// まとめの文（気づき）の入力を表と同じ値から組む所（段1 比べ、rd-1a：比べの所で守られ方 0 だった）。
// 変種：読み込み中・取得失敗の日、資料不足の値、月末・年末・2/29 をまたぐ前後の日、30 日の中の欠け。

type View = { state: string; row?: WeatherRow | null };
const row = (date: string, more: Partial<WeatherRow> = {}): WeatherRow => ({ date, type: "actual", max: 12, min: 3, ...more }) as WeatherRow;
const storeOf = (days: Record<string, View>) => ({ getDay: (_s: string, d: string) => days[d] ?? { state: "empty" } }) as unknown as WeatherStore;

describe("前後の日（insightDates）", () => {
  it("前の 30 日と後の 30 日、見ている日は除く", () => {
    const ds = insightDates("2026-12-11");
    expect(ds).toHaveLength(60);
    expect(ds[0]).toBe("2026-11-11");
    expect(ds.at(-1)).toBe("2027-01-10");
    expect(ds).not.toContain("2026-12-11");
  });
  it("うるう年の 2/29 も 1 日として数える", () => {
    expect(insightDates("2028-03-01")).toContain("2028-02-29");
    expect(insightDates("2027-03-01")).not.toContain("2027-02-29");
  });
});

describe("1 日の入力（dayInputOf）", () => {
  it("読み込めた日だけを使う。読み込み中・取得失敗の日は無い（null）として扱う", () => {
    const s = storeOf({
      "2026-12-11": { state: "ready", row: row("2026-12-11") },
      "2026-12-10": { state: "empty" },
      "2026-12-12": { state: "error" },
    });
    const d = dayInputOf(s, "kochi", "2026-12-11", "2026-12-11", null);
    expect(d.row?.max).toBe(12);
    expect(d.prev).toBeNull();
    expect(d.next).toBeNull();
  });
  it("資料不足の値は文の材料から外す（表には出す、DS-10）", () => {
    const s = storeOf({ "2026-12-11": { state: "ready", row: row("2026-12-11", { quality: { max: "insufficient" } } as Partial<WeatherRow>) } });
    const d = dayInputOf(s, "kochi", "2026-12-11", "2026-12-11", null);
    expect(d.row?.max).toBeNull();
    expect(d.row?.min).toBe(3);
  });
  it("前後 30 日は、ある日だけ（欠けた日は詰める）", () => {
    const s = storeOf({ "2026-12-11": { state: "ready", row: row("2026-12-11") }, "2026-12-01": { state: "ready", row: row("2026-12-01") }, "2026-12-20": { state: "ready", row: row("2026-12-20") } });
    const d = dayInputOf(s, "kochi", "2026-12-11", "2026-12-11", "1号");
    expect(d.before.map((r) => r.date)).toEqual(["2026-12-01"]);
    expect(d.after.map((r) => r.date)).toEqual(["2026-12-20"]);
    expect(d.typhoon).toBe("1号");
  });
  it("年末をまたいでも、前の日・1週前は暦どおり", () => {
    const s = storeOf({ "2026-12-31": { state: "ready", row: row("2026-12-31") }, "2026-12-25": { state: "ready", row: row("2026-12-25") } });
    const d = dayInputOf(s, "kochi", "2027-01-01", "2027-01-01", null);
    expect(d.prev?.date).toBe("2026-12-31");
    expect(d.prevWeek?.date).toBe("2026-12-25");
  });
});

describe("比べの入力（pairInputOf）", () => {
  const s = storeOf({ "2026-12-11": { state: "ready", row: row("2026-12-11") }, "2025-12-11": { state: "ready", row: row("2025-12-11") } });
  it("両方の日の前後 3 日（7 日）を、無い日は null のまま並べる", () => {
    const p = pairInputOf(s, "kochi", "2026-12-11", "2025-12-11");
    expect(p.targetWeek).toHaveLength(7);
    expect(p.targetWeek[3]?.date).toBe("2026-12-11");
    expect(p.targetWeek[0]).toBeNull();
    expect(p.compareWeek[3]?.date).toBe("2025-12-11");
  });
  it("今日を渡したときだけ、呼び方を付ける（今日・昨日・明日・対象日）", () => {
    expect(pairInputOf(s, "kochi", "2026-12-11", "2025-12-11").targetName).toBeUndefined();
    expect(pairInputOf(s, "kochi", "2026-12-11", "2025-12-11", null, "2026-12-11").targetName).toBe("今日");
    expect(pairInputOf(s, "kochi", "2026-12-11", "2025-12-11", null, "2026-12-12").targetName).toBe("昨日");
    expect(pairInputOf(s, "kochi", "2026-12-11", "2025-12-11", null, "2026-12-20").targetName).toBe("対象日");
  });
  it("台風の組はそのまま渡す（分からないときは null）", () => {
    expect(pairInputOf(s, "kochi", "2026-12-11", "2025-12-11", { target: true, compare: false }).typhoon).toEqual({ target: true, compare: false });
    expect(pairInputOf(s, "kochi", "2026-12-11", "2025-12-11").typhoon).toBeNull();
  });
});
