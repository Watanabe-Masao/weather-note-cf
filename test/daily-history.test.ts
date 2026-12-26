// 日ごとの記録の表（worker/src/dailyHistory.ts、12/11 道B）：気象庁の過去の表（日別）を月ごとに D1 と R2 に残す。
// ページは test/fixtures/daily.html（2025-11 の高知の実物）。ほかの月には同じページを渡し、日がそろわないときに入れないことを見る。
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { Station } from "../shared/types";
import { collectDailyHistory, dailyHistoryKey, historyMonths, historyOrder } from "../worker/src/dailyHistory";
import type { Bucket } from "../worker/src/r2Archive";
import { d1 } from "./d1";

const KOCHI: Station = { precNo: 74, blockNo: "47893", name: "高知", prefecture: "高知県", lat: [33, 34], lon: [133, 32] };
const NAHA: Station = { precNo: 91, blockNo: "47936", name: "那覇", prefecture: "沖縄県", lat: [26, 12], lon: [127, 41] };
const NOV = readFileSync(new URL("./fixtures/daily.html", import.meta.url), "utf8");

function bucket() {
  const files = new Map<string, Uint8Array>();
  const b: Bucket = {
    async put(key, value) {
      files.set(key, new Uint8Array(value instanceof Uint8Array ? value : new Uint8Array(value)));
    },
    async get(key) {
      const f = files.get(key);
      return f ? { arrayBuffer: async () => f.slice().buffer } : null;
    },
  };
  return { b, files };
}

describe("取る月と順", () => {
  it("1978-01 から、最後の日が確定まで待つ日数より前の月まで", () => {
    const m = historyMonths("2026-12-11");
    expect(m[0]).toBe("1978-01");
    expect(m[m.length - 1]).toBe("2026-11");
    expect(historyMonths("2026-12-02").at(-1)).toBe("2026-10"); // 11/30 から 3 日たっていない
  });
  it("今の季節の月を新しい年から先に", () => {
    const o = historyOrder(historyMonths("2026-12-11"), "2026-12-11");
    expect(o.slice(0, 4)).toEqual(["2026-02", "2026-01", "2025-12", "2025-02"]);
    expect(o.indexOf("2026-11")).toBeGreaterThan(o.indexOf("1978-01"));
  });
});

describe("1 回の起動", () => {
  it("2025-11 のページを読んで入れ、原文を R2 に残す。日がそろわない月（同じページを別の月に渡した）は入れず理由を残す。高知のほかは取らない", async () => {
    const db = d1();
    const { b, files } = bucket();
    const asked: string[] = [];
    const get = async (url: string) => {
      asked.push(url);
      return { ok: true, status: 200, text: async () => NOV };
    };
    // 今日を 2025-12-20 に：季節の月（12・1・2）が先なので、2025-11 は後ろ。1 回目は冬の 6 か月を試す（30 日ではない月が混ざる）。
    const now = Date.parse("2025-12-20T00:00:00Z");
    const r1 = await collectDailyHistory(db, b, [KOCHI, NAHA], now, get);
    expect(asked.every((u) => u.includes("block_no=47893"))).toBe(true);
    expect(r1.fetched + r1.failed).toBe(6);
    const log = await db.prepare("SELECT month, ok, error FROM daily_history_fetch_log ORDER BY month").all<{ month: string; ok: number; error: string | null }>();
    // 30 日の月は無い（12・1・2 月）ので、どれも「日がそろわない」
    expect(log.results.every((x) => x.ok === 0 && /日がそろわない/.test(x.error ?? ""))).toBe(true);
    expect((await db.prepare("SELECT COUNT(*) AS n FROM daily_history").first<{ n: number }>())?.n).toBe(0);
    // 11 月だけを取らせる：失敗した月は 6 時間あけるので、1 時間ごとに起動すると先へ進み、季節の月（144）のあとで 2025-11 に届く
    const now2 = Date.parse("2025-12-20T00:00:00Z");
    const only = async (url: string) => {
      asked.push(url);
      return url.includes("year=2025&month=11") ? { ok: true, status: 200, text: async () => NOV } : { ok: false, status: 404, text: async () => "" };
    };
    for (let i = 0; i < 40; i++) await collectDailyHistory(db, b, [KOCHI], now2 + i * 3_600_000, only);
    const rows = await db.prepare("SELECT date, max, fixed FROM daily_history WHERE station = '47893' ORDER BY date").all<{ date: string; max: number; fixed: number }>();
    expect(rows.results.length).toBe(30);
    expect(rows.results[0]).toMatchObject({ date: "2025-11-01", max: 22.7 });
    expect(files.has(dailyHistoryKey("47893", "2025-11"))).toBe(true);
  });
});

describe("季節の各年の値（/api/season-history の中身）", () => {
  it("冬は 12 月の年でまとめ、資料不足の印を持つ。表が空なら supported: false", async () => {
    const { seasonHistoryOf } = await import("../worker/src/dailyHistory");
    const db = d1();
    expect((await seasonHistoryOf(db, "47893", 12)).supported).toBe(false);
    const put = (date: string, max: number | null, q: Record<string, string> = {}) =>
      db
        .prepare("INSERT INTO daily_history (station, date, temp, max, min, rain, sun, row, fixed, parser, fetched_at) VALUES ('47893', ?, NULL, ?, NULL, NULL, NULL, ?, 1, 1, 'x')")
        .bind(date, max, JSON.stringify({ date, quality: q }))
        .run();
    await put("2024-12-01", 18.1);
    await put("2025-01-15", 10.2, { max: "insufficient" });
    await put("2025-03-01", 15.0); // 春なので冬には入らない
    await put("2025-12-01", 17.0);
    const r = await seasonHistoryOf(db, "47893", 12);
    expect(r.years?.map((y) => y.year)).toEqual([2024, 2025]);
    expect(r.years?.[0].days).toEqual([
      ["12-01", 18.1, null, null, 0],
      ["01-15", 10.2, null, null, 1],
    ]);
    // 降水量は、頼まれたときだけ最後に付く（資料不足の印は 8）
    await db.prepare("UPDATE daily_history SET rain = 32.5, row = ? WHERE date = '2024-12-01'").bind(JSON.stringify({ quality: { rain: "insufficient" } })).run();
    expect((await seasonHistoryOf(db, "47893", 12)).years?.[0].days[0]).toEqual(["12-01", 18.1, null, null, 0]);
    expect((await seasonHistoryOf(db, "47893", 12, true)).years?.[0].days).toEqual([
      ["12-01", 18.1, null, null, 8, 32.5],
      ["01-15", 10.2, null, null, 1, null],
    ]);
  });
});
