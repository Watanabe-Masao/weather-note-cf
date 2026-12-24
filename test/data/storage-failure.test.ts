// 端末の保存（IndexedDB）が読めない・書けないときも、天気の取得は進んで値が出る（2026-12-25）。
// 前は、保存の読み取りが失敗し続けると計画が止まり、日・時間・予報の取得が 1 本も出なかった。
import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { openStorage, type Storage } from "../../src/data/db";
import { reportStore } from "../../src/beta/reports";
import { WeatherStore } from "../../src/data/store";
import { fakeApi, NOW } from "./fake-api";

const KOCHI = "47893";
const DAY = "2025-06-15";
const broken = async (): Promise<never> => Promise.reject(new DOMException("Connection to Indexed Database server lost", "UnknownError"));

const unhandled: unknown[] = [];
const note = (e: unknown) => void unhandled.push(e);
beforeEach(() => {
  globalThis.indexedDB = new IDBFactory();
  unhandled.length = 0;
  process.on("unhandledRejection", note);
});
afterEach(() => void process.off("unhandledRejection", note));
const settle = () => new Promise((r) => setTimeout(r, 20));

function open(storage: Storage, api = fakeApi()) {
  const timers: (() => unknown)[] = [];
  const local = new Map<string, string>();
  const store = new WeatherStore({
    storage,
    fetchJson: api.fetchJson,
    now: () => NOW,
    setTimer: (fn) => timers.push(fn),
    clearTimer: () => {},
    localStore: { getItem: (k) => local.get(k) ?? null, setItem: (k, v) => void local.set(k, v) },
  });
  return { store, api, timers };
}
const show = async (store: WeatherStore) => {
  store.setView(KOCHI, [DAY]);
  await store.idle();
  await settle();
};

describe("保存が使えないとき", () => {
  it("読み取りがずっと失敗しても、取得して値が出る", async () => {
    const { store } = open({ ...(await openStorage()), getDays: broken, getHours: broken });
    await show(store);
    expect(store.getDay(KOCHI, DAY)).toMatchObject({ state: "ready" });
    expect(unhandled).toEqual([]);
  });

  it("読み書きが全部失敗しても、取得して値が出る", async () => {
    const real = await openStorage();
    const dead = { ...real, getDays: broken, getHours: broken, mergeDays: broken, mergeHours: broken, getMeta: broken, setMeta: broken, raiseMeta: broken, count: broken } as Storage;
    const { store } = open(dead);
    await store.start();
    await show(store);
    expect(store.getDay(KOCHI, DAY)).toMatchObject({ state: "ready" });
    expect(unhandled).toEqual([]);
  });

  it("時刻の覚え書きだけが書けないとき、届いた取得を失敗にしない", async () => {
    const { store, api } = open({ ...(await openStorage()), raiseMeta: broken });
    await show(store);
    expect(store.getDay(KOCHI, DAY)).toMatchObject({ state: "ready" });
    const n = api.calls.length;
    store.sync(); // 失敗に数えていれば error が残り、間をおいて取り直しになる
    await store.idle();
    expect(api.calls.length).toBe(n);
    expect(store.failures()).toEqual([]);
  });

  it("件数の数え直しが失敗しても、受け止められない失敗を残さない", async () => {
    const { store, timers } = open({ ...(await openStorage()), count: broken });
    await show(store);
    expect(timers.length).toBeGreaterThan(0);
    for (const t of timers) void t();
    await settle();
    expect(unhandled).toEqual([]);
  });

  it("一度だけの途切れなら、読み直して保存の値を使う（取り直さない）", async () => {
    const real = await openStorage();
    await show(open(real).store);
    let n = 0;
    const { store, api } = open({ ...real, getDays: (k) => (n++ === 0 ? broken() : real.getDays(k)) });
    await show(store);
    expect(store.getDay(KOCHI, DAY)).toMatchObject({ state: "ready" });
    expect(api.calls.filter((c) => c.includes("/api/daily"))).toEqual([]);
  });

  it("圏外で保存も読めなかったあと、保存が読めるようになれば、保存の値が出る", async () => {
    const real = await openStorage();
    await show(open(real).store);
    let ok = false;
    const offline = { ...fakeApi(), fetchJson: (async () => Promise.reject(new Error("offline"))) as ReturnType<typeof fakeApi>["fetchJson"] };
    const { store } = open({ ...real, getDays: (k) => (ok ? real.getDays(k) : broken()) }, offline);
    await show(store);
    expect(store.getDay(KOCHI, DAY).state).not.toBe("ready");
    ok = true;
    store.sync();
    await store.idle();
    expect(store.getDay(KOCHI, DAY)).toMatchObject({ state: "ready" });
  });
});

describe("IndexedDB の取引が途中で止まったとき（iPhone でアプリが裏に回ったときなど）", () => {
  // 読み取りを始めたあと、または値が届いたあとに取引を止める
  const abortOn = async (when: "asked" | "answered", run: () => Promise<unknown>) => {
    const names = ["get", "getAll", "getAllKeys", "count"] as const;
    const proto = IDBObjectStore.prototype as unknown as Record<string, (...a: unknown[]) => IDBRequest>;
    const kept = names.map((n) => proto[n]);
    names.forEach((n, i) => {
      proto[n] = function (this: IDBObjectStore, ...a: unknown[]) {
        const r = kept[i].apply(this, a);
        if (when === "asked") this.transaction.abort();
        else r.addEventListener("success", () => this.transaction.abort());
        return r;
      };
    });
    try {
      return await run().then(
        () => "ok",
        () => "failed",
      );
    } finally {
      await settle();
      names.forEach((n, i) => (proto[n] = kept[i]));
    }
  };
  const KEYS = [`${KOCHI}/${DAY}`, `${KOCHI}/2025-06-16`];
  const reads: [string, (s: Storage, keys?: string[]) => Promise<unknown>][] = [
    ["日の値", (s, keys = KEYS) => s.getDays(keys)],
    ["時間の値", (s, keys = KEYS) => s.getHours(keys)],
    ["覚え書き", (s) => s.getMeta("lastAt")],
    ["鍵の一覧", (s) => s.allDayKeys()],
    ["件数", (s) => s.count()],
    ["記録（肌感）", () => reportStore().all()],
  ];
  it.each(reads)("%s：値が届いたあとに止まっても値を使い、受け止められない失敗を残さない", async (_, read) => {
    const s = await openStorage();
    expect(await abortOn("answered", () => read(s, KEYS.slice(0, 1)))).toBe("ok");
    expect(unhandled).toEqual([]);
  });
  it.each(reads)("%s：届く前に止まっても、受け止められない失敗を残さない", async (_, read) => {
    const s = await openStorage();
    await abortOn("asked", () => read(s));
    expect(unhandled).toEqual([]);
  });
  it("書き込みは、止まったら失敗を返す（書けたことにしない）", async () => {
    const s = await openStorage();
    expect(await abortOn("asked", () => s.raiseMeta("t", 1))).toBe("failed");
    expect(unhandled).toEqual([]);
  });
});
