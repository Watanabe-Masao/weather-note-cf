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
  it.fails("S4-C1 時計が1時間戻ったあとの取得でも、新しい答えが採られる", async () => {
    const storage = await openStorage();
    const date = addDays(TODAY, -2);
    const ahead = NOW + 3_600_000; // 前の起動では時計が1時間進んでいた
    await storage.putDays([{ key: `47893/${date}`, station: "47893", date, row: { ...dailyRow(date, TODAY), max: 99, raw: { max: "99" } }, kind: "variable", source: "jma", savedAt: ahead, fetchedAt: ahead, fetchedAtByOrigin: { jma: ahead } }]);
    const api = fakeApi();
    const store = new WeatherStore({ storage, fetchJson: api.fetchJson, now: () => NOW });
    store.setView("47893", [date]);
    await store.idle();
    expect(api.calls.some((c) => c.startsWith("/api/daily"))).toBe(true); // 取り直してはいる
    expect(store.getDay("47893", date).row?.max).toBe(dailyRow(date, TODAY).max); // 今は 99 のまま
  });

  // S4-V1：古いタブ（同じ保存を開いたまま）があると、版を上げた新しいタブの DB を開く処理が待たされ続ける
  // （openStorage に時限が無く、古いタブも versionchange で閉じない）。新しいタブの起動が止まる。
  it.fails("S4-V1 古いタブが開いたままでも、版を上げたタブは 2 秒以内に DB を開ける（またはメモリーで続ける）", async () => {
    const old = await openStorage();
    await old.putDays([{ key: "k", station: "s", date: "2026-01-01", row: null, kind: "variable", source: "jma", savedAt: 1 }]);
    const next = openDB("weather-note", DATA_VERSION + 1, { upgrade(db) { if (!db.objectStoreNames.contains("x")) db.createObjectStore("x"); } });
    const r = await Promise.race([next.then(() => "opened"), new Promise((ok) => setTimeout(() => ok("timeout"), 2_000))]);
    expect(r).toBe("opened");
  });
});
