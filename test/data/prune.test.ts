// 保存した古い予報の片付け（2026-11-30 性能の分析の②）：起動の前に全件を読まず、最初の画面のあとに回す。
// 消す直前にもう一度判定し、その間に同じ鍵へ届いた気象庁の値は消さない。
import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";
import { beforeEach, describe, expect, it } from "vitest";
import { addDays } from "../../shared/dates";
import { type DayRecord, openStorage, type Storage } from "../../src/data/db";
import { PRUNE_DELAY_MS, WeatherStore } from "../../src/data/store";
import { fakeApi, NOW, TODAY } from "./fake-api";

const ST = "47893";
const day = (date: string, source: DayRecord["source"]): DayRecord =>
  ({ key: `${ST}/${date}`, station: ST, date, row: null, kind: source === "jma" ? "fixed" : "forecast", source, savedAt: NOW }) as DayRecord;

function makeStore(storage: Storage) {
  const timers: { fn: () => void; ms: number }[] = [];
  const timing: [string, number][] = [];
  const store = new WeatherStore({
    storage,
    fetchJson: fakeApi().fetchJson,
    now: () => NOW,
    setTimer: (fn, ms) => {
      const t = { fn, ms };
      timers.push(t);
      return t;
    },
    clearTimer: (t) => timers.splice(timers.indexOf(t as (typeof timers)[number]), 1),
    localStore: null,
    onTiming: (part, ms) => void timing.push([part, ms]),
  });
  return { store, timers, timing };
}

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory();
});

describe("保存した古い予報の片付け", () => {
  const past = addDays(TODAY, -3);
  const kept = addDays(TODAY, -4);

  it("起動では消さず、最初の画面のあと（予約した時間のあと）に消す", async () => {
    const storage = await openStorage();
    await storage.putDays([day(past, "forecast"), day(kept, "jma"), day(TODAY, "forecast")]);
    const { store, timers, timing } = makeStore(storage);
    await store.start();
    expect(await storage.count()).toMatchObject({ days: 3 });
    expect(timing.map((t) => t[0])).toEqual(["store"]);
    const t = timers.find((x) => x.ms === PRUNE_DELAY_MS)!;
    expect(t).toBeTruthy();
    expect(await store.pruneStored()).toEqual({ days: 1, hours: 0 });
    // 過ぎた日の予報だけが消え、気象庁の値と今日の予報は残る
    expect((await storage.allDayKeys()).sort()).toEqual([`${ST}/${kept}`, `${ST}/${TODAY}`].sort());
    expect(timing.map((x) => x[0])).toEqual(["store", "prune"]);
  });

  it("候補を選んでから消すまでの間に、同じ鍵へ気象庁の値が届いたら消さない", async () => {
    const base = await openStorage();
    await base.putDays([day(past, "forecast")]);
    // 消す取引の直前に、同じ日の気象庁の値が届く
    const racing: Storage = {
      ...base,
      deleteDaysIf: async (keys, still) => {
        await base.putDays([day(past, "jma")]);
        return base.deleteDaysIf(keys, still);
      },
    };
    const { store } = makeStore(racing);
    expect(await store.pruneStored()).toEqual({ days: 0, hours: 0 });
    expect(await base.getDays([`${ST}/${past}`])).toMatchObject([{ source: "jma" }]);
  });

  it("消すまでの間に何度起動・日付の変わり目が来ても、予約は1つだけ", async () => {
    const { store, timers } = makeStore(await openStorage());
    await store.start();
    await store.start();
    expect(timers.filter((x) => x.ms === PRUNE_DELAY_MS)).toHaveLength(1);
  });

  it("起動は、持続の願いと件数の見張りを待たない（12/1：iPhone でストアの準備が 170〜280ms）", async () => {
    const storage = await openStorage();
    let answer: (ok: boolean) => void = () => {};
    const store = new WeatherStore({
      storage,
      fetchJson: fakeApi().fetchJson,
      now: () => NOW,
      setTimer: () => 0,
      clearTimer: () => {},
      localStore: null,
      persist: () => new Promise<boolean>((r) => (answer = r)), // 答えが来ない
    });
    await store.start(); // 待たずに終わる
    const report = store.report();
    answer(true);
    expect((await report).persisted).toBe("granted"); // 設定の画面は、答えが来てから見せる
  });
});
