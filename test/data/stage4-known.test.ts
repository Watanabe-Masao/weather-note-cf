// 段階4 工程2 の反例（外部レビュー第8回 R8-06：本番の変更の前に、期待値と反例を具体にする）。
// どちらも今の main で起きることを確かめた。直すまでは「既知の違反」（it.fails：期待どおりに落ちる。直ったら落ちなくなって知らせる）。
// 番号は Project「段階4_工程2_古い版と時計の設計」。
import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";
import { openDB } from "idb";
import { beforeEach, describe, expect, it } from "vitest";
import { addDays } from "../../shared/dates";
import { DATA_VERSION, openStorage } from "../../src/data/db";
import { WeatherStore } from "../../src/data/store";
import { dailyRow, fakeApi, NOW, TODAY } from "./fake-api";

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory();
});

describe("段階4 工程2 の既知の違反", () => {
  // S4-C1：端末の時計が戻ったあとの取得が、保存済みの（前の時計で付けた）依頼の時刻に負けて、古い値が出続ける。
  // 12/4 直した（依頼の時刻を、保存済みの時刻より必ず大きくする）。既知の違反から外した。
  it("S4-C1 時計が1時間戻ったあとの取得でも、新しい答えが採られる", async () => {
    const storage = await openStorage();
    const date = addDays(TODAY, -2);
    const ahead = NOW + 3_600_000; // 前の起動では時計が1時間進んでいた
    await storage.putDays([{ key: `47893/${date}`, station: "47893", date, row: { ...dailyRow(date, TODAY), max: 99, raw: { max: "99" } }, kind: "variable", source: "jma", savedAt: ahead, fetchedAt: ahead, fetchedAtByOrigin: { jma: ahead } }]);
    const api = fakeApi();
    const store = new WeatherStore({ storage, fetchJson: api.fetchJson, now: () => NOW });
    store.setView("47893", [date]);
    await store.idle();
    expect(api.calls.some((c) => c.startsWith("/api/daily"))).toBe(true); // 取り直してはいる
    expect(store.getDay("47893", date).row?.max).toBe(dailyRow(date, TODAY).max); // 直す前は 99 のまま
  });

  // S4-V1：古いタブ（同じ保存を開いたまま）があると、版を上げた新しいタブの DB を開く処理が待たされ続けていた
  // （openStorage に時限が無く、古いタブも versionchange で閉じない）。12/4 直した：古いタブは閉じる。既知の違反から外した。
  it("S4-V1 古いタブが開いたままでも、版を上げたタブは 2 秒以内に DB を開ける", async () => {
    const old = await openStorage();
    await old.putDays([{ key: "k", station: "s", date: "2026-01-01", row: null, kind: "variable", source: "jma", savedAt: 1 }]);
    const next = openDB("weather-note", DATA_VERSION + 1, { upgrade(db) { if (!db.objectStoreNames.contains("x")) db.createObjectStore("x"); } });
    const r = await Promise.race([next.then(() => "opened"), new Promise((ok) => setTimeout(() => ok("timeout"), 2_000))]);
    expect(r).toBe("opened");
  });

  // S4-C1 の続き：前の起動の依頼の時刻を覚えていて、保存から読む前の取得（画面が求めていない日の月の取得など）でも負けない。
  it("S4-C1b 開き直した直後の取得の依頼の時刻は、前の起動で保存した依頼の時刻より大きい", async () => {
    const storage = await openStorage();
    const ahead = NOW + 3_600_000;
    const first = new WeatherStore({ storage, fetchJson: fakeApi().fetchJson, now: () => ahead });
    first.setView("47893", [addDays(TODAY, -2)]);
    await first.idle();
    const saved = Math.max(...(await storage.getDays(await storage.allDayKeys())).map((r) => r.fetchedAt ?? 0));
    expect(saved).toBeGreaterThanOrEqual(ahead);
    // 時計が戻った端末で開き直し、別の月（保存から読んでいない日）を取る
    const second = new WeatherStore({ storage, fetchJson: fakeApi().fetchJson, now: () => NOW });
    second.setView("47893", ["2025-06-15"]);
    await second.idle();
    const june = await storage.getDays(["47893/2025-06-15"]);
    expect(june[0]?.fetchedAt ?? 0).toBeGreaterThan(saved);
  });

  it("S4-V1b 古いタブは、新しい版に道を譲ったら、そのことを知らせ、保存に書かない（読みは空）", async () => {
    let told = 0;
    const old = await openStorage(undefined, { onClosed: () => told++ });
    await old.putDays([{ key: "k", station: "s", date: "2026-01-01", row: null, kind: "variable", source: "jma", savedAt: 1 }]);
    const next = await openDB("weather-note", DATA_VERSION + 1, { upgrade(db) { if (!db.objectStoreNames.contains("x")) db.createObjectStore("x"); } });
    expect(told).toBe(1);
    await expect(old.putDays([{ key: "k2", station: "s", date: "2026-01-02", row: null, kind: "variable", source: "jma", savedAt: 1 }])).resolves.toBeUndefined();
    await expect(old.getDays(["k"])).resolves.toEqual([]);
    next.close();
  });

  it("S4-V1c 新しいタブは、古いタブ（直す前の版で閉じない）に待たされたら、数秒でメモリーの保存に切り替えて知らせる", async () => {
    // 直す前の版の古いタブ：versionchange を聞かない接続
    const stale = await openDB("weather-note", DATA_VERSION, { upgrade(db) { for (const n of ["days", "hours", "meta"]) if (!db.objectStoreNames.contains(n)) db.createObjectStore(n, { keyPath: "key" }); } });
    stale.onversionchange = null;
    const t0 = Date.now();
    const s = await openStorage(undefined, { version: DATA_VERSION + 1, timeoutMs: 300 });
    expect(Date.now() - t0).toBeLessThan(2_000);
    expect(s.mode).toBe("blocked");
    await s.putDays([{ key: "k", station: "s", date: "2026-01-01", row: null, kind: "variable", source: "jma", savedAt: 1 }]);
    expect(await s.getDays(["k"])).toHaveLength(1); // メモリーで続ける
    stale.close();
  });
});

describe("新しい版が入ったら、古いコードは保存に書かない（12/4 ②）", () => {
  it("store.stopWriting のあとは、取得した値を画面に出しても、保存には書かない", async () => {
    const storage = await openStorage();
    // 保存の中身で比べる（書き込みの入口は #791 で mergeDays・mergeHours・raiseMeta に変わった。呼び出しを数えると素通りしうる）。
    const dump = async () => JSON.stringify({ d: await storage.getDays(await storage.allDayKeys()), h: await storage.getHours(await storage.allHourKeys()), at: await storage.getMeta("lastAt"), saved: await storage.getMeta("lastSavedAt") });
    const before = await dump();
    const store = new WeatherStore({ storage, fetchJson: fakeApi().fetchJson, now: () => NOW });
    store.stopWriting("新しい版");
    expect(store.writesStopped).toBe("新しい版");
    const date = addDays(TODAY, -2);
    store.setView("47893", [date]);
    store.wantHours("47893", [date]);
    await store.idle();
    expect(store.getDay("47893", date).row).not.toBeNull();
    expect(await dump()).toBe(before);
  });
});
