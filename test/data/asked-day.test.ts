// 頼んだ日と違う日付の行を断る（PR 1278 の外部レビューの勧め）。どの画面も店（src/data/store.ts）から行を受け取るので、店の入口で確かめる。
// 違う日の行は、値として出ない・ほかの日の正しい値を消さない・取れなかった日として取り直せる、の 3 つを見る。
import { describe, expect, it } from "vitest";
import { addDays } from "../../shared/dates";
import type { WeatherRow } from "../../shared/types";
import { type DayRecord, type HourRecord, memoryStorage, type Storage } from "../../src/data/db";
import { unreadable } from "../../src/data/fetchJson";
import { WeatherStore } from "../../src/data/store";
import { fakeApi, NOW, TODAY } from "./fake-api";

const KOCHI = "47893";
const YESTERDAY = addDays(TODAY, -1);
const LAST_YEAR = "2025-06-15";
const shifted = <T extends { date: string }>(rows: T[]): T[] => rows.map((r) => ({ ...r, date: addDays(r.date, -1) }));

/** path が start で始まる答えだけを変える（bad.on の間だけ）。 */
function storeWith(start: string, change: (body: never) => unknown, storage: Storage = memoryStorage()) {
  const api = fakeApi();
  const bad = { on: true };
  const fetchJson: typeof api.fetchJson = async <T,>(path: string) => {
    const r = await api.fetchJson<T>(path);
    return bad.on && path.startsWith(start) ? (change(r as never) as T) : r;
  };
  const store = new WeatherStore({ storage, fetchJson, now: () => NOW, setTimer: () => 0, clearTimer: () => {}, localStore: { getItem: () => null, setItem: () => {} } });
  return { store, bad, api, storage };
}

describe("届いた行の日が、頼んだ日と違う", () => {
  it("昨日の速報に別の日の行が入っていたら、その値を昨日の値にしない", async () => {
    const { store, storage } = storeWith("/api/recent", (r: { daily: WeatherRow; rows: WeatherRow[] }) => ({ ...r, daily: { ...shifted([r.daily])[0], sun: 99, raw: { ...r.daily.raw, sun: "99" } } }));
    store.setView(KOCHI, [TODAY]);
    await store.idle();
    // 気象庁の表の昨日は、日照だけがまだ出ていない（fake-api）。別の日の日照で埋めない。ほかの値は残る。
    expect(store.getDay(KOCHI, YESTERDAY)).toMatchObject({ state: "ready", row: { date: YESTERDAY, sun: null } });
    const [kept] = await storage.getDays([`${KOCHI}/${YESTERDAY}`]);
    expect(kept.row).toMatchObject({ date: YESTERDAY, sun: null });
  });

  it("今日の観測に昨日の行が届いたら（0 時をまたいだ瞬間）、今日の時間の値にも「いま」の値にもしない", async () => {
    const { store, api } = storeWith("/api/current", (r: { rows: WeatherRow[]; latest: WeatherRow }) => ({ rows: shifted(r.rows).map((x) => ({ ...x, temp: 99 })), latest: { ...r.latest, temp: 99 } }));
    api.failing.add("/api/forecast"); // 予報の時間が先に届いていない（重ねる相手が無い）とき
    store.setView(KOCHI, [TODAY]);
    store.wantHours(KOCHI, [TODAY]);
    await store.idle();
    expect(store.getHours(KOCHI, TODAY).rows).toEqual([]);
    expect(store.getLatest(KOCHI)).toBeNull();
  });

  it("時間別の表に別の日の行が 1 つでも混ざった日は、取れなかった日にして、ほかの日はそのまま出す。直れば取り直せる", async () => {
    const next = addDays(LAST_YEAR, 1);
    const { store, bad } = storeWith("/api/hourly", (r: { days: { date: string; rows: WeatherRow[] }[] }) => ({
      ...r,
      days: r.days.map((d) => (d.date === LAST_YEAR ? { ...d, rows: [...shifted(d.rows.slice(0, 1)), ...d.rows.slice(1)] } : d)),
    }));
    store.setView(KOCHI, [LAST_YEAR]);
    store.wantHours(KOCHI, [LAST_YEAR, next]);
    await store.idle();
    expect(store.getHours(KOCHI, LAST_YEAR)).toMatchObject({ state: "error", rows: [], error: unreadable().message });
    expect(store.getHours(KOCHI, next)).toMatchObject({ state: "ready", kind: "fixed" });
    bad.on = false;
    store.retryDay(KOCHI, LAST_YEAR);
    await store.idle();
    expect(store.getHours(KOCHI, LAST_YEAR)).toMatchObject({ state: "ready", kind: "fixed" });
  });
});

describe("保存してある行の日が、記録の日と違う", () => {
  const record = async (): Promise<{ day: DayRecord; hours: HourRecord }> => {
    const { store, storage } = storeWith("/none", (r) => r);
    store.setView(KOCHI, [LAST_YEAR]);
    store.wantHours(KOCHI, [LAST_YEAR]);
    await store.idle();
    const k = `${KOCHI}/${LAST_YEAR}`;
    return { day: (await storage.getDays([k]))[0], hours: (await storage.getHours([k]))[0] };
  };

  it("確定の印が付いていても使わず、取り直した行に替える（日ごと）", async () => {
    const { day } = await record();
    const storage = memoryStorage();
    await storage.putDays([{ ...day, row: { ...shifted([day.row!])[0], max: 99 } }]);
    const { store, api } = storeWith("/none", (r) => r, storage);
    api.failing.add("/api/daily");
    store.setView(KOCHI, [LAST_YEAR]);
    await store.idle();
    expect(store.getDay(KOCHI, LAST_YEAR)).toMatchObject({ state: "error", row: null });
    api.failing.clear();
    store.retryDay(KOCHI, LAST_YEAR);
    await store.idle();
    expect(store.getDay(KOCHI, LAST_YEAR)).toMatchObject({ state: "ready", kind: "fixed", row: { date: LAST_YEAR, max: day.row!.max } });
    expect((await storage.getDays([day.key]))[0].row).toMatchObject({ date: LAST_YEAR, max: day.row!.max });
  });

  it("時間の行は、その日の行だけを使う", async () => {
    const { hours } = await record();
    const storage = memoryStorage();
    await storage.putHours([{ ...hours, rows: [...hours.rows.slice(0, 23), { ...shifted([hours.rows[23]])[0], temp: 99 }] }]);
    const { store, api } = storeWith("/none", (r) => r, storage);
    api.failing.add("/api/hourly");
    store.setView(KOCHI, [LAST_YEAR]);
    store.wantHours(KOCHI, [LAST_YEAR]);
    await store.idle();
    const { rows } = store.getHours(KOCHI, LAST_YEAR);
    expect(rows).toHaveLength(23);
    expect(rows.filter((r) => r.date !== LAST_YEAR || r.temp === 99)).toEqual([]);
  });
});
