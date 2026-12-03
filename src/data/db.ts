// Browser storage (IndexedDB). Everything here is a cache of what the API returned;
// clearing it only means the data is fetched again.

import { type IDBPDatabase, openDB } from "idb";
import type { WeatherRow } from "../../shared/types";

import { DATA_SHAPE } from "../../shared/versions";

/** The stored shape (shared with the edge cache keys): bumping it rebuilds both. Meta is kept. */
export const DATA_VERSION = DATA_SHAPE;
const DB_NAME = "weather-note";

export type Kind = "fixed" | "variable";

export interface DayRecord {
  key: string; // station/date
  station: string;
  date: string;
  row: WeatherRow | null; // null: the source answered but had no row for this day
  kind: Kind;
  source: "jma" | "recent" | "forecast";
  savedAt: number;
  /** When the request that brought it was made (正本管理: an older answer never wins). */
  fetchedAt?: number;
  /**
   * 取得元ごとの依頼の時刻（外部レビュー第4回・再審査 R4R-01）。新旧はこちらで比べる（欄の実際の取得元の時刻）。
   * 無い記録（旧い保存）は、取得元が1つなら fetchedAt、混ざっていれば分からない（authority.ts の originTimes）。
   */
  fetchedAtByOrigin?: OriginTimes;
  /** Corrections-ledger revision it reflects (shared/corrections.ts). */
  rev?: number;
}

/** 取得元（authority.ts の Origin）ごとの依頼の時刻。 */
export type OriginTimes = Partial<Record<string, number>>;

export interface HourRecord {
  key: string; // station/date
  station: string;
  date: string;
  rows: WeatherRow[];
  kind: Kind;
  source: "jma" | "current" | "forecast";
  savedAt: number;
  fetchedAt?: number;
  /** 取得元ごとの依頼の時刻（DayRecord と同じ）。 */
  fetchedAtByOrigin?: OriginTimes;
  rev?: number;
}

interface Meta {
  key: string;
  value: unknown;
}

export interface Storage {
  getDays(keys: string[]): Promise<DayRecord[]>;
  getHours(keys: string[]): Promise<HourRecord[]>;
  putDays(records: DayRecord[]): Promise<void>;
  putHours(records: HourRecord[]): Promise<void>;
  deleteDays(keys: string[]): Promise<void>;
  deleteHours(keys: string[]): Promise<void>;
  /**
   * 消す直前にもう一度読み、`still` が真の行だけを消す（同じ読み書きの取引の中で）。読んでから消すまでの間に、
   * 同じ鍵へ新しい観測が届いていても消さない（2026-11-30 性能の分析の②：地点・日付だけで後から消すと、
   * その間に届いた新しい行まで消すおそれ）。消した数を返す。
   */
  deleteDaysIf(keys: string[], still: (r: DayRecord) => boolean): Promise<number>;
  deleteHoursIf(keys: string[], still: (r: HourRecord) => boolean): Promise<number>;
  allDayKeys(): Promise<string[]>;
  allHourKeys(): Promise<string[]>;
  getMeta<T>(key: string): Promise<T | undefined>;
  setMeta(key: string, value: unknown): Promise<void>;
  count(): Promise<{ days: number; hours: number }>;
  clear(): Promise<void>;
}

/** IndexedDB-backed storage. If IndexedDB is unavailable, falls back to memory only. */
export async function openStorage(factory: IDBFactory | undefined = globalThis.indexedDB): Promise<Storage> {
  if (!factory) return memoryStorage();
  let db: IDBPDatabase;
  try {
    // idb uses the global indexedDB; tests install fake-indexeddb globally.
    db = await openDB(DB_NAME, DATA_VERSION, {
      upgrade(database) {
        // Weather records are dropped and fetched again; meta (when saving began) survives,
        // so watching whether the browser keeps the data carries on across versions.
        for (const name of ["days", "hours"]) if (database.objectStoreNames.contains(name)) database.deleteObjectStore(name);
        database.createObjectStore("days", { keyPath: "key" });
        database.createObjectStore("hours", { keyPath: "key" });
        if (!database.objectStoreNames.contains("meta")) database.createObjectStore("meta", { keyPath: "key" });
      },
    });
  } catch {
    return memoryStorage();
  }
  const getMany = async <T>(store: "days" | "hours", keys: string[]) => {
    const tx = db.transaction(store);
    const found = await Promise.all(keys.map((k) => tx.store.get(k)));
    await tx.done;
    return found.filter(Boolean) as T[];
  };
  const putMany = async (store: "days" | "hours", records: unknown[]) => {
    if (!records.length) return;
    const tx = db.transaction(store, "readwrite");
    await Promise.all([...records.map((r) => tx.store.put(r)), tx.done]);
  };
  const deleteIf = async <T>(store: "days" | "hours", keys: string[], still: (r: T) => boolean) => {
    if (!keys.length) return 0;
    const tx = db.transaction(store, "readwrite");
    let n = 0;
    await Promise.all([
      ...keys.map(async (k) => {
        const r = (await tx.store.get(k)) as T | undefined;
        if (r && still(r)) {
          await tx.store.delete(k);
          n++;
        }
      }),
      tx.done,
    ]);
    return n;
  };
  const deleteMany = async (store: "days" | "hours", keys: string[]) => {
    if (!keys.length) return;
    const tx = db.transaction(store, "readwrite");
    await Promise.all([...keys.map((k) => tx.store.delete(k)), tx.done]);
  };
  return {
    getDays: (keys) => getMany<DayRecord>("days", keys),
    getHours: (keys) => getMany<HourRecord>("hours", keys),
    putDays: (r) => putMany("days", r),
    putHours: (r) => putMany("hours", r),
    deleteDays: (k) => deleteMany("days", k),
    deleteHours: (k) => deleteMany("hours", k),
    deleteDaysIf: (k, still) => deleteIf<DayRecord>("days", k, still),
    deleteHoursIf: (k, still) => deleteIf<HourRecord>("hours", k, still),
    allDayKeys: async () => (await db.getAllKeys("days")) as string[],
    allHourKeys: async () => (await db.getAllKeys("hours")) as string[],
    getMeta: async <T>(key: string) => ((await db.get("meta", key)) as Meta | undefined)?.value as T | undefined,
    setMeta: async (key, value) => {
      await db.put("meta", { key, value });
    },
    count: async () => ({ days: await db.count("days"), hours: await db.count("hours") }),
    clear: async () => {
      const tx = db.transaction(["days", "hours", "meta"], "readwrite");
      await Promise.all([
        tx.objectStore("days").clear(),
        tx.objectStore("hours").clear(),
        tx.objectStore("meta").clear(),
        tx.done,
      ]);
    },
  };
}

/** Used when IndexedDB is missing or blocked: the app still works, it just forgets on reload. */
export function memoryStorage(): Storage {
  const days = new Map<string, DayRecord>();
  const hours = new Map<string, HourRecord>();
  const meta = new Map<string, unknown>();
  return {
    getDays: async (keys) => keys.flatMap((k) => (days.has(k) ? [days.get(k)!] : [])),
    getHours: async (keys) => keys.flatMap((k) => (hours.has(k) ? [hours.get(k)!] : [])),
    putDays: async (r) => r.forEach((x) => days.set(x.key, x)),
    putHours: async (r) => r.forEach((x) => hours.set(x.key, x)),
    deleteDays: async (k) => k.forEach((x) => days.delete(x)),
    deleteHours: async (k) => k.forEach((x) => hours.delete(x)),
    deleteDaysIf: async (k, still) => k.filter((x) => days.has(x) && still(days.get(x)!) && days.delete(x)).length,
    deleteHoursIf: async (k, still) => k.filter((x) => hours.has(x) && still(hours.get(x)!) && hours.delete(x)).length,
    allDayKeys: async () => [...days.keys()],
    allHourKeys: async () => [...hours.keys()],
    getMeta: async <T>(key: string) => meta.get(key) as T | undefined,
    setMeta: async (key, value) => {
      meta.set(key, value);
    },
    count: async () => ({ days: days.size, hours: hours.size }),
    clear: async () => {
      days.clear();
      hours.clear();
      meta.clear();
    },
  };
}
