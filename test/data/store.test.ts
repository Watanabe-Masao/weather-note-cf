import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";
import { beforeEach, describe, expect, it } from "vitest";
import { addDays, daysBetween } from "../../shared/dates";
import { DATA_VERSION, memoryStorage, openStorage, type Storage } from "../../src/data/db";
import { FORECAST_DAYS, viewPlan } from "../../src/data/plan";
import { LIVE_EVERY, WeatherStore } from "../../src/data/store";
import { fakeApi, NOW, TODAY } from "./fake-api";

const KOCHI = "47893";

function makeStore(storage: Storage, api = fakeApi(), now = () => NOW) {
  const timers: { fn: () => void; ms: number }[] = [];
  const local = new Map<string, string>();
  const store = new WeatherStore({
    storage,
    fetchJson: api.fetchJson,
    now,
    setTimer: (fn, ms) => {
      const t = { fn, ms };
      timers.push(t);
      return t;
    },
    clearTimer: (t) => timers.splice(timers.indexOf(t as (typeof timers)[number]), 1),
    localStore: { getItem: (k) => local.get(k) ?? null, setItem: (k, v) => void local.set(k, v) },
  });
  return { store, api, timers, local };
}

const visible = (center: string) => daysBetween(addDays(center, -3), addDays(center, 3));

beforeEach(() => {
  // A fresh, empty IndexedDB for every test.
  globalThis.indexedDB = new IDBFactory();
});

describe("plan", () => {
  it("puts the month ahead in the direction of travel before the week behind", () => {
    const back = viewPlan(["2025-06-15"], -1, TODAY);
    expect(back.get("2025-06-15")).toBe(0);
    expect(back.get("2025-05-20")).toBe(1); // ahead when travelling into the past
    expect(back.get("2025-06-22")).toBe(2); // behind
    const forward = viewPlan(["2025-06-15"], 1, TODAY);
    expect(forward.get("2025-07-10")).toBe(1);
    expect(forward.get("2025-06-08")).toBe(2);
  });

  it("never plans beyond the forecast or before 1977", () => {
    const plan = viewPlan([TODAY], 1, TODAY);
    expect([...plan.keys()].every((d) => d <= addDays(TODAY, FORECAST_DAYS))).toBe(true);
    expect([...viewPlan(["1977-01-02"], -1, TODAY).keys()].every((d) => d >= "1977-01-01")).toBe(true);
  });
});

describe("acceptance criteria (spec 2.7)", () => {
  it("fills the seven visible days when the view first opens", async () => {
    const { store } = makeStore(await openStorage());
    store.setView(KOCHI, ["2025-06-15"]);
    await store.idle();
    for (const d of visible("2025-06-15")) expect(store.getDay(KOCHI, d)).toMatchObject({ state: "ready", kind: "fixed" });
  });

  it("returning to a range already seen makes no request", async () => {
    const { store, api } = makeStore(await openStorage());
    store.setView(KOCHI, ["2025-06-15"]);
    await store.idle();
    store.setView(KOCHI, ["2024-01-15"], -1);
    await store.idle();
    const before = api.calls.length;
    store.setView(KOCHI, ["2025-06-15"], 1);
    await store.idle();
    store.setView(KOCHI, ["2025-06-20"], 1);
    await store.idle();
    expect(api.calls.length).toBe(before);
  });

  it("after a restart, fixed data comes from storage with no request", async () => {
    const storage = await openStorage();
    const first = makeStore(storage);
    first.store.setView(KOCHI, ["2025-06-15"]);
    await first.store.idle();

    const second = makeStore(storage);
    await second.store.start();
    second.store.setView(KOCHI, ["2025-06-15"]);
    await second.store.idle();
    expect(second.api.calls).toEqual([]);
    expect(second.store.getDay(KOCHI, "2025-06-15").state).toBe("ready");
  });

  it("fetches variable data once per session, not on every visit", async () => {
    const { store, api } = makeStore(await openStorage());
    store.setView(KOCHI, [TODAY]);
    await store.idle();
    const firstRound = api.calls.length;
    expect(api.calls.some((c) => c.startsWith("/api/forecast"))).toBe(true);
    expect(api.calls.some((c) => c.includes("month=2026-11"))).toBe(true);

    store.setView(KOCHI, ["2026-09-01"], -1);
    await store.idle();
    const afterPast = api.calls.length;
    store.setView(KOCHI, [TODAY], 1);
    await store.idle();
    expect(api.calls.length).toBe(afterPast); // coming back to today: nothing refetched
    expect(firstRound).toBeGreaterThan(0);
  });

  it("refreshes variable data on the refresh button and when the date changes; fixed data only while being re-checked", async () => {
    let now = NOW;
    const { store, api } = makeStore(await openStorage(), fakeApi(), () => now);
    store.setView(KOCHI, ["2026-08-15"]);
    await store.idle();
    api.calls.length = 0;
    store.refresh();
    await store.idle();
    expect(api.calls.some((c) => c.includes("month=2026-08"))).toBe(false); // fixed, past its re-check period

    store.setView(KOCHI, [TODAY]);
    await store.idle();
    api.calls.length = 0;
    store.refresh();
    await store.idle();
    expect(api.calls.some((c) => c.startsWith("/api/forecast"))).toBe(true);
    // October is fixed but ended less than 30 days ago: checked again once per session (正本管理).
    expect(api.calls.some((c) => c.includes("month=2026-10"))).toBe(true);

    api.calls.length = 0;
    now += 86_400_000;
    api.today = addDays(TODAY, 1);
    expect(await store.checkDate()).toBe(true);
    await store.idle();
    expect(api.calls.some((c) => c.startsWith("/api/forecast"))).toBe(true);
    expect(store.today).toBe("2026-11-11");
  });

  it("holds screen updates during a gesture and delivers them once on release", async () => {
    const { store } = makeStore(await openStorage());
    let updates = 0;
    store.subscribe(() => updates++);
    store.hold(true);
    store.setView(KOCHI, ["2025-06-15"], -1);
    await store.idle();
    await Promise.resolve();
    expect(updates).toBe(0);
    expect(store.getDay(KOCHI, "2025-06-15").state).toBe("ready"); // data arrived, screen untouched
    store.hold(false);
    await Promise.resolve();
    expect(updates).toBe(1);
  });

  it("asks for the direction of travel first", async () => {
    const back = makeStore(await openStorage());
    back.store.setView(KOCHI, ["2025-06-15"], -1);
    await back.store.idle();
    expect(back.api.calls.slice(0, 2)).toEqual([
      `/api/daily?station=${KOCHI}&month=2025-06&v=${DATA_VERSION}&r=0`,
      `/api/daily?station=${KOCHI}&month=2025-05&v=${DATA_VERSION}&r=0`,
    ]);

    globalThis.indexedDB = new IDBFactory();
    const forward = makeStore(await openStorage());
    forward.store.setView(KOCHI, ["2025-06-28"], 1);
    await forward.store.idle();
    expect(forward.api.calls.slice(0, 2)).toEqual([
      `/api/daily?station=${KOCHI}&month=2025-06&v=${DATA_VERSION}&r=0`,
      `/api/daily?station=${KOCHI}&month=2025-07&v=${DATA_VERSION}&r=0`,
    ]);
  });

  it("keeps at most two JMA requests in flight", async () => {
    const { store, api } = makeStore(memoryStorage());
    store.setView(KOCHI, ["2025-06-15", "2024-06-15"], -1);
    store.prefetch(KOCHI, daysBetween("2023-06-01", "2023-06-30"));
    await store.idle();
    expect(api.calls.length).toBeGreaterThan(4);
    expect(api.maxInFlight).toBeLessThanOrEqual(3); // 2 JMA + 1 forecast at most
  });

  it("does not save a failed month, shows the error, and retries with backoff", async () => {
    const { store, api, timers } = makeStore(await openStorage());
    api.failing.add("month=2025-06");
    store.setView(KOCHI, ["2025-06-15"]);
    await store.idle();
    expect(store.getDay(KOCHI, "2025-06-15")).toMatchObject({ state: "error", row: null });
    expect(timers.map((t) => t.ms)).toContain(5_000);

    api.failing.clear();
    store.retryDay(KOCHI, "2025-06-15");
    await store.idle();
    expect(store.getDay(KOCHI, "2025-06-15").state).toBe("ready");
  });

  it("says what failed: the day, the request, when, when again, and who wanted it", async () => {
    let now = NOW;
    const { store, api } = makeStore(await openStorage(), fakeApi(), () => now);
    api.failing.add("month=2025-06");
    store.setView(KOCHI, ["2025-06-15"]);
    store.prefetch(KOCHI, ["2025-06-20"], "conditions");
    await store.idle();
    const list = store.failures();
    const day = list.find((f) => f.date === "2025-06-15")!;
    expect(day).toMatchObject({ station: KOCHI, hourly: false, at: NOW, task: expect.stringMatching(/^daily:.*2025-06/) });
    expect(day.message).toBeTruthy();
    expect(day.wantedBy).toContain("view");
    expect(day.retryAt).toBe(NOW + 5_000);
    expect(list.find((f) => f.date === "2025-06-20")!.wantedBy).toContain("conditions");
    expect(store.failedDays()).toBe(list.length);

    // A new day plans again from scratch: failures asked with the old date go with it.
    now += 86_400_000;
    api.today = addDays(TODAY, 1);
    await store.checkDate();
    expect(store.failures().filter((f) => f.at === NOW)).toEqual([]);
  });

  it("does not write or redraw when a refresh returns the same values", async () => {
    const { store } = makeStore(await openStorage());
    store.setView(KOCHI, [TODAY]);
    await store.idle();
    let updates = 0;
    store.subscribe(() => updates++);
    store.refresh();
    await store.idle();
    await Promise.resolve();
    expect(updates).toBe(0);
  });

  it("fills the two latest days from AMeDAS when the JMA table has not published them", async () => {
    const { store, api } = makeStore(await openStorage());
    store.setView(KOCHI, [TODAY]);
    await store.idle();
    expect(api.calls).toContain(`/api/recent?station=${KOCHI}&date=2026-11-09`);
    const y = store.getDay(KOCHI, "2026-11-09");
    expect(y.kind).toBe("variable");
    expect(y.row?.raw.sun).toBe("5.0");
  });
});

describe("hourly data", () => {
  it("fetches past days in runs of at most 14 days and keeps fixed days", async () => {
    const { store, api } = makeStore(await openStorage());
    store.wantHours(KOCHI, daysBetween("2025-06-01", "2025-06-20"));
    await store.idle();
    expect(api.calls.filter((c) => c.startsWith("/api/hourly"))).toEqual([
      `/api/hourly?station=${KOCHI}&from=2025-06-01&to=2025-06-14`,
      `/api/hourly?station=${KOCHI}&from=2025-06-15&to=2025-06-20`,
    ]);
    expect(store.getHours(KOCHI, "2025-06-10")).toMatchObject({ state: "ready", kind: "fixed" });

    api.calls.length = 0;
    store.wantHours(KOCHI, daysBetween("2025-06-01", "2025-06-20"));
    await store.idle();
    expect(api.calls).toEqual([]);
  });

  it("combines today's observed hours with forecast hours", async () => {
    const { store } = makeStore(await openStorage());
    store.wantHours(KOCHI, [TODAY]);
    await store.idle();
    const today = store.getHours(KOCHI, TODAY);
    expect(today.rows).toHaveLength(24);
    expect(today.rows.slice(0, 3).every((r) => r.type === "actual")).toBe(true);
    expect(today.rows[10].type).toBe("forecast");
  });
});

describe("requests are declared, not accumulated", () => {
  it("stops asking for hours once the hourly view closes", async () => {
    const { store, api } = makeStore(memoryStorage());
    store.setView(KOCHI, ["2025-06-15"]);
    store.wantHours(KOCHI, daysBetween("2025-06-10", "2025-06-12"));
    store.wantHours(KOCHI, []); // view closed before anything loaded
    await store.idle();
    expect(api.calls.some((c) => c.startsWith("/api/hourly"))).toBe(false);
  });

  it("replaces the previous prefetch instead of adding to it", async () => {
    const { store, api } = makeStore(memoryStorage());
    store.prefetch(KOCHI, daysBetween("2020-01-01", "2020-01-31"));
    store.prefetch(KOCHI, daysBetween("2021-01-01", "2021-01-31"));
    await store.idle();
    expect(api.calls.some((c) => c.includes("month=2020-01"))).toBe(false);
    expect(api.calls.some((c) => c.includes("month=2021-01"))).toBe(true);
  });

  it("keeps the table's and the sheet's hourly requests apart, and fetches them after the visible days", async () => {
    const { store, api } = makeStore(memoryStorage());
    store.setView(KOCHI, ["2025-06-15"]);
    store.wantHours(KOCHI, daysBetween("2025-06-12", "2025-06-18"), 2, "table");
    store.wantHours(KOCHI, [], 0, "sheet"); // closing the sheet must not cancel the table's request
    await store.idle();
    const hourly = api.calls.findIndex((c) => c.startsWith("/api/hourly"));
    expect(hourly).toBeGreaterThan(api.calls.indexOf(`/api/daily?station=${KOCHI}&month=2025-06&v=${DATA_VERSION}&r=0`));
    expect(store.getHours(KOCHI, "2025-06-15").state).toBe("ready");
  });

  it("forgets hourly requests when the station changes", async () => {
    const { store, api } = makeStore(memoryStorage());
    store.setView(KOCHI, ["2025-06-15"]);
    store.wantHours(KOCHI, ["2025-06-15"]);
    store.setView("47401", ["2025-06-15"]);
    await store.idle();
    expect(api.calls.some((c) => c.startsWith(`/api/hourly?station=${KOCHI}`))).toBe(false);
  });
});

describe("days that can never load", () => {
  it("reports days beyond the forecast or before 1977 as outside, not as loading", async () => {
    const { store } = makeStore(memoryStorage());
    // The forecast reaches today + FORECAST_DAYS (15): that day loads, the next one is outside.
    store.setView(KOCHI, [addDays(TODAY, FORECAST_DAYS)]);
    await store.idle();
    expect(store.getDay(KOCHI, addDays(TODAY, FORECAST_DAYS)).state).toBe("ready");
    expect(store.getDay(KOCHI, addDays(TODAY, FORECAST_DAYS + 1)).state).toBe("outside");
    expect(store.getDay(KOCHI, "1976-12-31").state).toBe("outside");
    expect(store.getHours(KOCHI, addDays(TODAY, FORECAST_DAYS + 2)).state).toBe("outside");
  });
});

describe("storage", () => {
  it("removes forecasts for days that are over", async () => {
    let now = NOW;
    const storage = await openStorage();
    const { store } = makeStore(storage, fakeApi(), () => now);
    store.setView(KOCHI, [TODAY]);
    await store.idle();
    expect((await storage.getDays([`${KOCHI}/${TODAY}`]))[0].source).toBe("forecast");

    now += 86_400_000;
    const next = makeStore(storage, fakeApi(addDays(TODAY, 1)), () => now);
    await next.store.start();
    // 起動では消さない（11/30 性能の分析の②）。消すのは最初の画面のあとに予約した片付け（test/data/prune.test.ts）。
    expect(await storage.getDays([`${KOCHI}/${TODAY}`])).toHaveLength(1);
    await next.store.pruneStored();
    expect(await storage.getDays([`${KOCHI}/${TODAY}`])).toEqual([]);
  });

  it("reports when saved data disappeared since the last session", async () => {
    const storage = await openStorage();
    const { store, local } = makeStore(storage);
    local.set(`weather-note:last-count:v${DATA_VERSION}`, "120");
    await store.start();
    expect((await store.report()).lostSince).toBe(120);
  });

  it("opens a real version-2 database: drops the old days and hours (no visibility), keeps meta, and fetches the hours again (11/25 review)", async () => {
    const { openDB } = await import("idb");
    const old = await openDB("weather-note", DATA_VERSION - 1, {
      upgrade(db) {
        for (const n of ["days", "hours", "meta"]) db.createObjectStore(n, { keyPath: "key" });
      },
    });
    // 前年同日の確定した時別：版2の形（視程が無い）。
    await old.put("hours", { key: `${KOCHI}/2025-06-15`, rows: [{ date: "2025-06-15", n: 1, type: "actual", provider: "JMA", raw: {}, quality: {}, temp: 20 }], kind: "fixed" });
    await old.put("meta", { key: "since", value: 123 });
    old.close();
    const storage = await openStorage();
    expect(await storage.getHours([`${KOCHI}/2025-06-15`])).toEqual([]);
    expect(await storage.getMeta("since")).toBe(123);
    const { store, api } = makeStore(storage);
    store.wantHours(KOCHI, ["2025-06-15"]);
    await store.idle();
    expect(api.calls.some((c) => c.startsWith("/api/hourly") && c.includes("2025-06-15"))).toBe(true);
    expect((await storage.getHours([`${KOCHI}/2025-06-15`])).length).toBe(1);
  });

  it("does not call a data-version change a loss", async () => {
    const storage = await openStorage();
    const { store, local } = makeStore(storage);
    local.set("weather-note:last-count", "120");
    await store.start();
    expect((await store.report()).lostSince).toBeNull();
  });

  it("clears everything and fetches again", async () => {
    const storage = await openStorage();
    const { store, api } = makeStore(storage);
    store.setView(KOCHI, ["2025-06-15"]);
    await store.idle();
    api.calls.length = 0;
    await store.clear();
    await store.idle();
    expect(api.calls.length).toBeGreaterThan(0);
    expect(store.getDay(KOCHI, "2025-06-15").state).toBe("ready");
  });
});

describe("today's hours", () => {
  it("asks today's observations and the forecasts again once they are 10 minutes old, and nothing else (refreshLive)", async () => {
    let now = NOW;
    const { store, api } = makeStore(await openStorage(), fakeApi(), () => now);
    store.setView(KOCHI, [TODAY]);
    store.wantHours(KOCHI, [TODAY]);
    await store.idle();
    api.calls.length = 0;
    now += LIVE_EVERY - 60_000;
    expect(store.refreshLive()).toBe(false);
    await store.idle();
    expect(api.calls).toEqual([]);
    now += 60_000;
    expect(store.refreshLive()).toBe(true);
    await store.idle();
    // 今日の観測、気象庁の予報（出典）、Open-Meteo の予報だけ。過去の日は取り直さない。
    expect([...api.calls].sort()).toEqual([`/api/current?station=${KOCHI}`, `/api/forecast-official?station=${KOCHI}`, `/api/forecast?station=${KOCHI}`].sort());
    // Asked once: right after, nothing more.
    expect(store.refreshLive()).toBe(false);
  });

  it("直近の日の速報で雨・日照が欠けている間は、今日の観測と同じ間隔で取り直す。そろったら取り直さない（12/16 日付をまたいだ直後の暫定表示）", async () => {
    let now = NOW;
    let closing = false; // 前の日の 24 時の観測が出たか
    const api = fakeApi();
    const recent: typeof api.fetchJson = async <T,>(path: string) => {
      const r = await api.fetchJson<T>(path);
      if (!path.startsWith("/api/recent") || closing) return r;
      const x = r as unknown as { daily: Record<string, unknown> };
      return { ...x, daily: { ...x.daily, rain: null, sun: null, raw: { ...(x.daily.raw as object), rain: "", sun: "" } } } as T;
    };
    const { store } = makeStore(await openStorage(), { ...api, fetchJson: recent }, () => now);
    store.setView(KOCHI, [TODAY]);
    await store.idle();
    const asked = () => api.calls.filter((c) => c.startsWith(`/api/recent?station=${KOCHI}&date=2026-11-09`)).length;
    expect([asked(), store.getDay(KOCHI, "2026-11-09").row?.sun ?? null]).toEqual([1, null]);
    closing = true;
    now += LIVE_EVERY;
    expect(store.refreshLive()).toBe(true);
    await store.idle();
    expect(asked()).toBe(2);
    expect(store.getDay(KOCHI, "2026-11-09").row?.raw.sun).toBe("5.0");
    // そろったので、次の間隔では速報を取り直さない。
    now += LIVE_EVERY;
    store.refreshLive();
    await store.idle();
    expect(asked()).toBe(2);
  });

  it("keep the forecast's radiation for observed hours, which have none", async () => {
    const { mergeHours } = await import("../../src/data/store");
    const forecast = [{ date: TODAY, n: 10, type: "forecast", provider: "Open-Meteo", solar: 420, raw: {}, quality: {} }];
    const observed = [{ date: TODAY, n: 10, type: "actual", provider: "JMA-amedas", temp: 18, raw: {}, quality: {} }];
    const [merged] = mergeHours(forecast as never, observed as never);
    expect(merged).toMatchObject({ type: "actual", temp: 18, solar: 420, origin: { solar: "forecast" } });
  });
});

describe("今日の最高・最低は観測を優先（2026-11-24 渡辺さん）", () => {
  it("ここまでの観測が予報を超えたら、表にも1日の画面にも同じ観測の値（getDay の行）。ほかの日は変えない", async () => {
    const api = fakeApi();
    const live: typeof api.fetchJson = async <T,>(path: string) => {
      const r = await api.fetchJson<T>(path);
      if (!path.startsWith("/api/current")) return r;
      const c = r as unknown as { rows: Record<string, unknown>[] };
      // 1時 40℃、2時 -5℃、3時 15℃：予報の最高（20〜26℃）より高く、最低（10〜14℃）より低い。
      return { ...c, rows: c.rows.map((x, i) => ({ ...x, temp: [40, -5, 15][i] })) } as T;
    };
    const { store } = makeStore(await openStorage(), { ...api, fetchJson: live });
    store.setView(KOCHI, [TODAY, addDays(TODAY, 1)]);
    store.wantHours(KOCHI, [TODAY]);
    await store.idle();
    const today = store.getDay(KOCHI, TODAY).row!;
    expect(today).toMatchObject({ type: "forecast", max: 40, min: -5, observed: { max: { v: 40, n: 1 }, min: { v: -5, n: 2 } } });
    expect((today.origin as Record<string, string>).max).toBe("observed");
    // 同じものなら同じ行（画面の再描画を増やさない）。
    expect(store.getDay(KOCHI, TODAY).row).toBe(today);
    // 明日は気象庁の予報のまま。
    expect(store.getDay(KOCHI, addDays(TODAY, 1)).row).toMatchObject({ max: 21, min: 12 });
  });
});

describe("正本管理 in the store", () => {
  it("drops answers to requests made before 保存データを消去", async () => {
    const api = fakeApi();
    const held: (() => void)[] = [];
    const slow: typeof api.fetchJson = async (path) => {
      await new Promise<void>((r) => held.push(r));
      return api.fetchJson(path);
    };
    const { store } = makeStore(await openStorage(), { ...api, fetchJson: slow });
    store.setView(KOCHI, ["2025-06-15"]);
    while (!held.length) await new Promise((r) => setTimeout(r, 1)); // a request is in flight
    store.setView(KOCHI, []); // nothing new is wanted
    await store.clear();
    held.forEach((r) => r()); // the old answers arrive after the clear
    await store.idle();
    expect(store.getDay(KOCHI, "2025-06-15").state).toBe("empty");
  });

  /** A stand-in API whose answers wait until released; each call records when it was made. */
  function gated() {
    const api = fakeApi();
    const held: { path: string; go: () => void }[] = [];
    const fetchJson: typeof api.fetchJson = async (path) => {
      await new Promise<void>((go) => held.push({ path, go }));
      return api.fetchJson(path);
    };
    const until = async (ok: () => boolean) => {
      for (let i = 0; i < 200 && !ok(); i++) await new Promise((r) => setTimeout(r, 1));
    };
    const releaseAll = () => held.splice(0).forEach((h) => h.go());
    /** Answer everything, including what the answers lead to, until the store is quiet. */
    // Quiet must last a while: after a clear or a refresh, the store plans its new requests only
    // once storage has answered, which on a slow machine (CI) comes a few ticks after the queue
    // first looks empty.
    const drain = async (store: WeatherStore) => {
      let quiet = 0;
      for (let i = 0; i < 1000 && quiet < 25; i++) {
        releaseAll();
        await new Promise((r) => setTimeout(r, 2));
        quiet = !held.length && store.queue.activeCount === 0 && !store.queue.pendingKeys.length ? quiet + 1 : 0;
      }
    };
    return { api: { ...api, fetchJson }, raw: api, held, until, releaseAll, drain };
  }

  it("asks again after a clear, so the screen fills without another touch", async () => {
    const g = gated();
    const { store } = makeStore(await openStorage(), g.api);
    store.setView(KOCHI, ["2025-06-15"]);
    await g.until(() => g.held.length > 0);
    const first = g.held[0].path;
    await store.clear(); // the view stays
    await g.drain(store); // the old answers arrive (and are dropped), then the new requests run
    expect(g.raw.calls.filter((c) => c === first).length).toBe(2); // asked again, not answered by the old one
    expect(store.getDay(KOCHI, "2025-06-15").state).toBe("ready");
  });

  it("does not let a request made before the refresh button answer the refresh", async () => {
    const g = gated();
    const { store } = makeStore(await openStorage(), g.api);
    store.setView(KOCHI, [addDays(TODAY, 10)]); // forecast days only: nothing else will ask again
    await g.until(() => g.held.some((h) => h.path.startsWith("/api/forecast?")));
    const forecasts = () => g.held.filter((h) => h.path.startsWith("/api/forecast?")).length;
    expect(forecasts()).toBe(1);
    store.refresh();
    await g.drain(store); // the old forecast answers after the refresh
    expect(g.raw.calls.filter((c) => c.startsWith("/api/forecast?")).length).toBe(2); // asked again
  });

  it("keeps the current station's screen apart from answers for the station left behind", async () => {
    const g = gated();
    const { store } = makeStore(await openStorage(), g.api);
    store.setView(KOCHI, ["2025-06-15"]);
    await g.until(() => g.held.length > 0);
    const OTHER = "47891";
    store.setView(OTHER, ["2025-06-15"]);
    await g.drain(store);
    // The old station's answer is kept under its own key (useful later) and the new one is complete.
    expect(store.getDay(OTHER, "2025-06-15").state).toBe("ready");
    expect(store.getDay(OTHER, "2025-06-15").row?.date).toBe("2025-06-15");
    expect(g.raw.calls.some((c) => c.includes(`station=${OTHER}`))).toBe(true);
    expect(store.getDay(KOCHI, "2025-06-15").state).toBe("ready");
  });

  it("never puts back data that a clear removed while it was being read", async () => {
    const storage = await openStorage();
    const first = makeStore(storage);
    first.store.setView(KOCHI, ["2025-06-15"]);
    await first.store.idle();

    let open!: () => void;
    const gate = new Promise<void>((r) => (open = r));
    const slowStorage: Storage = {
      ...storage,
      getDays: async (keys) => {
        const read = await storage.getDays(keys); // read before the clear ...
        await gate; // ... handed over after it
        return read;
      },
    };
    const g = gated();
    const { store } = makeStore(slowStorage, g.api);
    store.setView(KOCHI, ["2025-06-15"]);
    await new Promise((r) => setTimeout(r, 5));
    await store.clear();
    open();
    await new Promise((r) => setTimeout(r, 5));
    expect(store.getDay(KOCHI, "2025-06-15").state).toBe("empty"); // not the cleared copy
  });

  it("re-checks stored fixed data by today's rule: a day saved under the old 24-row count is fetched again", async () => {
    const storage = await openStorage();
    const date = "2025-06-15";
    const good = Array.from({ length: 24 }, (_, i) => ({ date, n: i + 1, type: "actual" as const, provider: "JMA", raw: {}, quality: {}, temp: 20 }));
    const broken = [...good.slice(0, 5), { ...good[4] }, ...good.slice(6)]; // 24 rows, hour 5 twice, hour 6 missing
    await storage.putHours([{ key: `${KOCHI}/${date}`, station: KOCHI, date, rows: broken, kind: "fixed", source: "jma", savedAt: 0 }]);
    const { store, api } = makeStore(storage);
    store.wantHours(KOCHI, [date]);
    await store.idle();
    expect(api.calls.some((c) => c.startsWith("/api/hourly") && c.includes(date))).toBe(true);
    const hours = store.getHours(KOCHI, date);
    expect(new Set(hours.rows.map((r) => r.n)).size).toBe(hours.rows.length);
    expect(hours.kind).toBe("fixed");
  });

  // 2026-12-01 渡辺さん：日をまたいだら、気象庁の時間別の表が出て置き換えるまで、アメダスの観測を出し続ける
  // （11/11 の「過ぎた日の残りの観測は出さない」を改めた。日付が変わった途端に昨日の時間ごとの値が全部「—」になっていた）。
  it("keeps showing a past day's AMeDAS observations while JMA's table is on its way", async () => {
    const storage = await openStorage();
    const yesterday = addDays(TODAY, -1);
    const row = { date: yesterday, n: 1, type: "actual" as const, provider: "JMA-amedas", raw: {}, quality: {}, temp: 5 };
    await storage.putHours([{ key: `${KOCHI}/${yesterday}`, station: KOCHI, date: yesterday, rows: [row], kind: "variable", source: "current", savedAt: 0 }]);
    const g = gated();
    const { store } = makeStore(storage, g.api);
    store.wantHours(KOCHI, [yesterday]);
    await g.until(() => g.held.length > 0);
    const h = store.getHours(KOCHI, yesterday);
    expect(h.state).toBe("ready"); // the same rule the pruning uses: AMeDAS hours are kept, only forecast hours go
    expect(h.state === "ready" ? h.rows[0].temp : null).toBe(5);
  });

  it("fetches a fixed day again when the corrections ledger lists it, and only that period", async () => {
    const storage = await openStorage();
    const first = makeStore(storage);
    first.store.setView(KOCHI, ["2025-06-15"]);
    await first.store.idle();
    expect(first.store.getDay(KOCHI, "2025-06-15").kind).toBe("fixed");

    const api = fakeApi();
    const store = new WeatherStore({
      storage,
      fetchJson: api.fetchJson,
      now: () => NOW,
      corrections: [{ id: 1, from: "2025-06-10", to: "2025-06-12", note: "test" }],
    });
    store.setView(KOCHI, ["2025-06-15"]);
    await store.idle();
    // 訂正の版が URL に入る（r=1）：ブラウザが1年持つ確定の答えでも、訂正があれば別の URL として取り直す（2026-11-25 レビュー）。
    expect(api.calls).toContain(`/api/daily?station=${KOCHI}&month=2025-06&v=${DATA_VERSION}&r=1`);
    expect(api.calls.some((c) => c.includes("month=2025-05"))).toBe(false); // outside the listed period
    expect(store.getDay(KOCHI, "2025-06-11").row).not.toBeNull();
  });
});

describe("保存の判定が、正本の管理の情報を落とさない（外部レビュー第4回・再審査 R4R-02）", () => {
  // 訂正の台帳に載った日を取り直し、値が同じだったとき：正本の判定（decideDay・decideHours）は版 1 の写しを採る。
  // 保存の判定が値だけを見ると、版 0 のまま残り、版が古いとして毎回取り直し、訂正のあとの逆戻りの守り（stale）も効かない。
  const ledger = [{ id: 1, from: "2025-06-10", to: "2025-06-12", note: "test" }];
  it("日：値が同じでも、訂正の版は保存される（画面は描き直さない）", async () => {
    const storage = await openStorage();
    const first = makeStore(storage);
    first.store.setView(KOCHI, ["2025-06-15"]);
    await first.store.idle();
    expect((await storage.getDays([`${KOCHI}/2025-06-11`]))[0]?.rev ?? 0).toBe(0);
    const api = fakeApi();
    const store = new WeatherStore({ storage, fetchJson: api.fetchJson, now: () => NOW, corrections: ledger });
    store.setView(KOCHI, ["2025-06-15"]);
    await store.idle();
    const shown = store.getDay(KOCHI, "2025-06-11").row;
    expect((await storage.getDays([`${KOCHI}/2025-06-11`]))[0]?.rev).toBe(1);
    // もう一度開いても、版が保存されているので取り直さない。
    const again = fakeApi();
    const next = new WeatherStore({ storage, fetchJson: again.fetchJson, now: () => NOW, corrections: ledger });
    next.setView(KOCHI, ["2025-06-15"]);
    await next.idle();
    expect(again.calls.some((c) => c.includes("month=2025-06"))).toBe(false);
    expect(shown).not.toBeNull();
  });
  it("時間：値が同じでも、訂正の版は保存される", async () => {
    const storage = await openStorage();
    const first = makeStore(storage);
    first.store.wantHours(KOCHI, ["2025-06-11"]);
    await first.store.idle();
    expect((await storage.getHours([`${KOCHI}/2025-06-11`]))[0]?.kind).toBe("fixed");
    const api = fakeApi();
    const store = new WeatherStore({ storage, fetchJson: api.fetchJson, now: () => NOW, corrections: ledger });
    store.wantHours(KOCHI, ["2025-06-11"]);
    await store.idle();
    expect(api.calls.some((c) => c.startsWith("/api/hourly") && c.includes("2025-06-11"))).toBe(true);
    expect((await storage.getHours([`${KOCHI}/2025-06-11`]))[0]?.rev).toBe(1);
  });
});

describe("取得の依頼の時刻（再審査 R4R-01-C・D）", () => {
  it("同じ時計の値でも、取得ごとに依頼の時刻が増える（同じ取得元・同じ時刻の写しを作らない）", async () => {
    const storage = await openStorage();
    const { store } = makeStore(storage); // 時計は止まっている（NOW のまま）
    store.setView(KOCHI, [TODAY]);
    await store.idle();
    const first = (await storage.getHours([`${KOCHI}/${TODAY}`]))[0];
    store.refresh();
    store.setView(KOCHI, [TODAY]);
    await store.idle();
    const second = (await storage.getHours([`${KOCHI}/${TODAY}`]))[0];
    expect(first?.fetchedAtByOrigin).toBeDefined();
    const key = Object.keys(second?.fetchedAtByOrigin ?? {})[0] as keyof NonNullable<typeof second>["fetchedAtByOrigin"];
    // 値が同じでも、取得元ごとの時刻は新しくなって保存される（09）。
    expect(second!.fetchedAtByOrigin![key]!).toBeGreaterThan(first!.fetchedAtByOrigin![key]!);
  });
});

describe("取得元ごとの時刻だけが変わったときの保存（外部レビュー第5回 R5-12）", () => {
  it("記録の依頼の時刻も値も同じで、取得元ごとの時刻だけが新しくなっても保存し、画面は描き直さない", async () => {
    const storage = await openStorage();
    const first = makeStore(storage);
    first.store.setView(KOCHI, [TODAY]);
    first.store.wantHours(KOCHI, [TODAY]);
    await first.store.idle();
    const key = `${KOCHI}/${TODAY}`;
    const before = (await storage.getHours([key]))[0]!;
    // 記録の依頼の時刻を先に進めておく（ほかの取得元の時刻で記録の時刻が決まっている状態）。取得元ごとの時刻はそのまま。
    const ahead = NOW + 10 * 365 * 24 * 3600_000;
    await storage.putHours([{ ...before, fetchedAt: ahead }]);
    const { store } = makeStore(storage);
    await store.start();
    let redraws = 0;
    store.wantHours(KOCHI, [TODAY]); // 保存した時間の記録を読んでから取る
    await store.idle();
    store.subscribe(() => redraws++);
    store.refresh();
    store.wantHours(KOCHI, [TODAY]);
    await store.idle();
    const after = (await storage.getHours([key]))[0]!;
    expect(after.fetchedAt).toBe(ahead);
    const origins = Object.keys(before.fetchedAtByOrigin ?? {});
    expect(origins.length).toBeGreaterThan(0);
    expect(origins.some((o) => (after.fetchedAtByOrigin?.[o] ?? 0) > (before.fetchedAtByOrigin?.[o] ?? 0))).toBe(true);
    expect(redraws, "値が同じなら描き直さない").toBe(0);
  });
});

describe("保存の前に、保存済みの記録を読む（外部レビュー第6回 R6-02）", () => {
  // 画面が時間を求めていない（wantHours なし）ときも、今日の観測の取得は今日の時間の記録を保存する。保存済みの記録をまだ読んで
  // いないと、正本の判定が「持っている記録なし」として行われ、保存済みの気象庁の値が速報で上書きされて消えていた。
  const k = `${KOCHI}/${TODAY}`;
  const jmaRows = () =>
    Array.from({ length: 24 }, (_, i) => ({ date: TODAY, n: i + 1, type: "actual", provider: "JMA", raw: { temp: "5.5" }, quality: {}, temp: 5.5, from: "jma" }) as unknown as import("../../shared/types").WeatherRow);
  const seed = async (storage: Storage) =>
    storage.putHours([{ key: k, station: KOCHI, date: TODAY, rows: jmaRows(), kind: "variable", source: "jma", savedAt: NOW - 1, fetchedAt: NOW - 1 }]);

  it("時間：新しい store で wantHours なしに今日の観測を取っても、保存済みの気象庁の値が残る", async () => {
    const storage = await openStorage();
    await seed(storage);
    const { store } = makeStore(storage);
    store.setView(KOCHI, [TODAY]);
    await store.idle();
    const saved = (await storage.getHours([k]))[0]!;
    const h1 = saved.rows.find((r) => r.n === 1)!;
    expect({ temp: h1.temp, from: h1.from, source: saved.source }).toEqual({ temp: 5.5, from: "jma", source: "jma" });
  });

  it("日：画面に出ていない日も、保存済みの記録と比べてから保存する（依頼の新しい保存済みの写しを、古い依頼の取得で置き換えない）", async () => {
    const storage = await openStorage();
    const first = makeStore(storage);
    // 月の表（10月）は、画面が求めていない 10/1 も保存する（画面が求める日は 11/8 の前後 17 日＝10/22 から）。
    // 12/4（段階4 工程2、S4-C1）：依頼の時刻は、保存から読んで見た記録の時刻より大きくする。なので「依頼の新しい保存済みの写し」は、
    // 画面が求めていない（store がまだ見ていない）日で作る（前は 11/1 で、画面が求める日だったので、見た時刻より新しい取得になる）。
    first.store.setView(KOCHI, ["2026-11-08"]);
    await first.store.idle();
    const key = `${KOCHI}/2026-10-01`;
    const held = (await storage.getDays([key]))[0]!;
    expect(held).toBeDefined();
    const future = NOW + 365 * 24 * 3600_000;
    const origin = held.kind === "fixed" ? "jma-fixed" : "jma";
    await storage.putDays([{ ...held, fetchedAt: future, fetchedAtByOrigin: { [origin]: future }, row: { ...held.row!, max: 99 } }]);
    const api = fakeApi();
    const { store } = makeStore(storage, api);
    store.setView(KOCHI, ["2026-11-08"]);
    await store.idle();
    expect(api.calls.some((c) => c.includes("month=2026-10"))).toBe(true);
    expect((await storage.getDays([key]))[0]?.row?.max).toBe(99);
  });

  // 第9回 R9-01 のあとは、保存の前の読み直しは保存の取引（mergeHours）の中。その取引が消去より遅れても、消去の前に頼んだ答えは書かない。
  it("保存の取引の前に保存データを消去しても、消した記録は戻らない", async () => {
    const storage = await openStorage();
    await seed(storage);
    let release: (() => void) | null = null;
    const gate = new Promise<void>((go) => (release = go));
    let blocked = false;
    const slow: Storage = {
      ...storage,
      mergeHours: async (records, decide) => {
        if (records.some((r) => r.key === k) && !blocked) {
          blocked = true;
          await gate;
          // 消去の前に頼んだ答えの取引：何も書かないこと（あとの取り直しで上書きされて見えなくなるので、ここで数える）。
          return storage.mergeHours(records, (stored, next) => {
            const m = decide(stored, next);
            if (m.write) staleWrites++;
            return m;
          });
        }
        return storage.mergeHours(records, decide);
      },
    };
    let staleWrites = 0;
    const { store } = makeStore(slow);
    store.setView(KOCHI, [TODAY]);
    for (let i = 0; i < 200 && !blocked; i++) await new Promise((r) => setTimeout(r, 1));
    expect(blocked).toBe(true);
    await store.clear();
    release!();
    await store.idle();
    const after = (await storage.getHours([k]))[0];
    // 消去のあとに取り直した今日の観測は保存されてよいが、消す前の気象庁の値（5.5）は戻らない。
    expect(after?.rows.find((r) => r.n === 1)?.temp).not.toBe(5.5);
    expect(staleWrites).toBe(0);
  });
});

describe("予報の出典：予報の日に気象庁の値を重ねる", () => {
  it("shows JMA's values on a forecast day, each marked as JMA's with the issue it came from", async () => {
    const { store } = makeStore(await openStorage());
    store.setView(KOCHI, [TODAY]);
    await store.idle();
    const tomorrow = store.getDay(KOCHI, addDays(TODAY, 1)).row!;
    expect([tomorrow.max, tomorrow.min, tomorrow.dayWeather, tomorrow.probability]).toEqual([21, 12, "晴時々曇", 30]);
    const origin = tomorrow.origin as Record<string, string>;
    expect([origin.max, origin.min, origin.dayWeather, origin.probability]).toEqual(["jma-forecast", "jma-forecast", "jma-forecast", "jma-forecast"]);
    expect((tomorrow.jmaSources as { max: { kind: string; issuedAt: string } }).max).toMatchObject({ kind: "VPFD51", issuedAt: `${TODAY}T11:00:00+09:00` });
    // 気象庁に無い項目（平均・雨の量）は Open-Meteo のまま。府県天気予報の日は信頼度を付けない。
    expect(origin.temp).toBeUndefined();
    expect(tomorrow.confidence).toBeNull();
    // 気象庁の値が無い日は Open-Meteo の行のまま。同じものを2度読むと同じ行（再描画を増やさない）。
    const later = store.getDay(KOCHI, addDays(TODAY, 3)).row!;
    expect(later.jmaSources).toBeUndefined();
    expect(store.getDay(KOCHI, addDays(TODAY, 1)).row).toBe(tomorrow);
  });

  it("オフラインで開き直しても、最後に取った気象庁の予報を取得時刻つきで使う（補完の値に切り替わらない。12/4 渡辺さん）", async () => {
    const storage = await openStorage();
    const first = makeStore(storage);
    first.store.setView(KOCHI, [TODAY]);
    await first.store.idle();
    const at = first.store.officialFetchedAt(KOCHI);
    expect(at).toBe(NOW);
    // 開き直し：気象庁の予報も Open-Meteo の予報も取れない（オフライン）。
    const api = fakeApi();
    api.failing.add("/api/forecast-official");
    api.failing.add("/api/forecast?");
    const next = makeStore(storage, api);
    next.store.setView(KOCHI, [TODAY]);
    await next.store.idle();
    const tomorrow = next.store.getDay(KOCHI, addDays(TODAY, 1)).row!;
    expect([tomorrow.max, tomorrow.min, (tomorrow.origin as Record<string, string>).max]).toEqual([21, 12, "jma-forecast"]);
    expect(next.store.officialFetchedAt(KOCHI)).toBe(NOW);
  });

  it("正常な応答でも値が1つも無いときは、最後に取れた有効な予報と元の取得時刻を残す（12/4 16:30 のレビュー）", async () => {
    const storage = await openStorage();
    const first = makeStore(storage);
    first.store.setView(KOCHI, [TODAY]);
    await first.store.idle();
    // 値の無い応答：日付はあるが、どの項目も無い。
    let now = NOW + 3_600_000;
    const empty = fakeApi();
    const fetchJson = empty.fetchJson;
    empty.fetchJson = (async (path: string) => {
      const r = await fetchJson<{ days?: { date: string }[] }>(path);
      if (!path.startsWith("/api/forecast-official")) return r;
      // 一時的に取れない（使える発表が無い）：available: false。
      return { ...r, available: false, days: (r.days ?? []).map((d) => ({ date: d.date, weather: null, max: null, min: null, popDay: null, pop6: [null, null, null, null], reliability: null })) };
    }) as typeof empty.fetchJson;
    const second = makeStore(storage, empty, () => now);
    second.store.setView(KOCHI, [TODAY]);
    await second.store.idle();
    expect(second.store.getDay(KOCHI, addDays(TODAY, 1)).row!.max).toBe(21);
    expect(second.store.officialFetchedAt(KOCHI)).toBe(NOW);
    // そのあとオフラインで開き直しても、補完の値に戻らない。
    const off = fakeApi();
    off.failing.add("/api/forecast-official");
    off.failing.add("/api/forecast?");
    const third = makeStore(storage, off, () => now);
    third.store.setView(KOCHI, [TODAY]);
    await third.store.idle();
    expect([third.store.getDay(KOCHI, addDays(TODAY, 1)).row!.max, third.store.officialFetchedAt(KOCHI)]).toEqual([21, NOW]);
    now = NOW;
  });

  it("取り消しなどで有効な予報が無くなった（使える発表はあるが値が無い）ときは、保存した予報を使わない（12/4 17:01 のレビュー）", async () => {
    const storage = await openStorage();
    const first = makeStore(storage);
    first.store.setView(KOCHI, [TODAY]);
    await first.store.idle();
    const gone = fakeApi();
    const fetchJson = gone.fetchJson;
    gone.fetchJson = (async (path: string) => {
      const r = await fetchJson<{ days?: { date: string }[] }>(path);
      if (!path.startsWith("/api/forecast-official")) return r;
      return { ...r, available: true, days: (r.days ?? []).map((d) => ({ date: d.date, weather: null, max: null, min: null, popDay: null, pop6: [null, null, null, null], reliability: null })) };
    }) as typeof gone.fetchJson;
    const second = makeStore(storage, gone);
    second.store.setView(KOCHI, [TODAY]);
    await second.store.idle();
    expect(second.store.getDay(KOCHI, addDays(TODAY, 1)).row!.max).toBe(20); // Open-Meteo の値
    expect(second.store.officialFetchedAt(KOCHI)).toBeNull();
    // そのあとオフラインで開き直しても、取り消された予報は戻らない。
    const off = fakeApi();
    off.failing.add("/api/forecast-official");
    off.failing.add("/api/forecast?");
    const third = makeStore(storage, off);
    third.store.setView(KOCHI, [TODAY]);
    await third.store.idle();
    expect(third.store.officialFetchedAt(KOCHI)).toBeNull();
    expect((third.store.getDay(KOCHI, addDays(TODAY, 1)).row?.origin as Record<string, string> | undefined)?.max).not.toBe("jma-forecast");
  });

  it("日付が進んで保存分がすべて期限切れなら、オフラインでも使わず、取得時刻も出さない", async () => {
    const storage = await openStorage();
    const first = makeStore(storage);
    first.store.setView(KOCHI, [TODAY]);
    await first.store.idle();
    const off = fakeApi();
    off.failing.add("/api/forecast-official");
    off.failing.add("/api/forecast?");
    const later = makeStore(storage, off, () => NOW + 10 * 86_400_000);
    later.store.setView(KOCHI, [addDays(TODAY, 10)]);
    await later.store.idle();
    expect(later.store.officialFetchedAt(KOCHI)).toBeNull();
  });
});

describe("start when the device's small storage fails (11/29 review)", () => {
  it("still starts and shows today when localStorage throws on write (quota) or read", async () => {
    const storage = await openStorage();
    const api = fakeApi();
    const store = new WeatherStore({
      storage,
      fetchJson: api.fetchJson,
      now: () => NOW,
      localStore: {
        getItem: () => {
          throw new Error("SecurityError");
        },
        setItem: () => {
          throw new DOMException("full", "QuotaExceededError");
        },
      },
    });
    await expect(store.start()).resolves.toBeUndefined();
    store.setView(KOCHI, [TODAY]);
    await store.idle();
    expect((await storage.getDays([`${KOCHI}/${TODAY}`])).length).toBe(1);
    expect((await store.report()).lostSince).toBeNull();
  });

  it("still starts when counting the saved data fails", async () => {
    const storage = await openStorage();
    const broken: Storage = { ...storage, count: async () => Promise.reject(new Error("idb")) };
    const { store } = makeStore(broken);
    await expect(store.start()).resolves.toBeUndefined();
  });
});
