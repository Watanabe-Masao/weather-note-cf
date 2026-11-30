// 日をまたいだ直後（12/1 渡辺さん）：気象庁の時間別の表がまだ出ていない昨日は、アメダスの速報（/api/recent）の
// 時間ごとの観測で埋める。表が出れば時間ごとに置き換わる（decideHours）。
import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";
import { beforeEach, describe, expect, it } from "vitest";
import { addDays } from "../../shared/dates";
import { openStorage } from "../../src/data/db";
import { type FetchJson, WeatherStore } from "../../src/data/store";
import { fakeApi, NOW, TODAY } from "./fake-api";

const ST = "47893";
const Y = addDays(TODAY, -1);

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory();
});

describe("昨日の時間ごとの値（気象庁の表が出る前）", () => {
  it("アメダスの速報の時間ごとの観測で、最後の時間まで埋める", async () => {
    const base = fakeApi();
    const calls: string[] = [];
    const fetchJson = async (path: string) => {
      calls.push(path);
      // 気象庁の時間別の表はまだ（昨日の分が無い）
      if (path.startsWith("/api/hourly")) return { station: ST, days: [{ date: Y, error: "まだ公開されていません", rows: [], fixed: false }], fetchedAt: "" };
      if (path.startsWith(`/api/recent?station=${ST}&date=${Y}`)) {
        const r = (await base.fetchJson(path)) as { daily: object };
        return { ...r, rows: [23, 24].map((n) => ({ date: Y, n, type: "actual", provider: "JMA-amedas", raw: {}, quality: {}, temp: 10 + n / 100 })) };
      }
      return base.fetchJson(path);
    };
    const store = new WeatherStore({ storage: await openStorage(), fetchJson: fetchJson as FetchJson, now: () => NOW, localStore: null });
    store.wantHours(ST, [Y]);
    await store.idle();
    expect(calls.some((c) => c.startsWith(`/api/recent?station=${ST}&date=${Y}`))).toBe(true);
    const h = store.getHours(ST, Y);
    expect(h.state === "ready" ? h.rows.map((r) => r.n) : []).toEqual([23, 24]);
  });
});
