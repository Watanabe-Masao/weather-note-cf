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
  /**
   * 外部レビュー第9回 R9-01・R9-02：鍵ごとに、保存にある記録を読み、`decide`（同期）で決め、書くものだけを書く。読む・決める・書くを
   * **同じ読み書きの取引の中で**行う。別のタブが間に書いた新しい値を、先に読んだ古い記録で判定して上書きしないため。
   * 返すのは、鍵ごとに決めた記録（書かなかったものも。`records` と同じ順）。
   */
  mergeDays(records: DayRecord[], decide: (stored: DayRecord | undefined, next: DayRecord) => Merged<DayRecord>): Promise<DayRecord[]>;
  mergeHours(records: HourRecord[], decide: (stored: HourRecord | undefined, next: HourRecord) => Merged<HourRecord>): Promise<HourRecord[]>;
  /** 第9回 R9-03：meta の数を、同じ取引の中で、保存の値より大きいときだけ書く（逆戻りしない）。 */
  raiseMeta(key: string, value: number): Promise<void>;
  /**
   * どこに保存しているか（段階4 工程2、S4-V1）：indexeddb／memory（IndexedDB が使えない）／blocked（古いタブに待たされて、
   * メモリーで続けている）／closed（新しい版に道を譲った。書かず、読みは空）。無ければ indexeddb か memory。
   */
  readonly mode?: StorageMode;
}

export type StorageMode = "indexeddb" | "memory" | "blocked" | "closed";

/** mergeDays・mergeHours の決め方の答え：手元に持つ記録と、保存に書く記録（書かないなら null）。 */
export interface Merged<R> {
  kept: R;
  write: R | null;
}

/** 数の meta を大きくするか（保存に数が無いか、小さいとき）。 */
const raises = (stored: unknown, value: number) => !(typeof stored === "number" && stored >= value);

export interface OpenOptions {
  /** DB の版（試験で版を上げた新しいタブを作るため）。ふだんは DATA_VERSION。 */
  version?: number;
  /** 古いタブに待たされたとき、メモリーの保存に切り替えるまでの時間（ms）。 */
  timeoutMs?: number;
  /** 新しい版がこの DB を開こうとして、こちらが道を譲った（接続を閉じた）とき。 */
  onClosed?: () => void;
}

/**
 * 取引の終わり（done）の失敗を、だれも待っていなくても受け止める（2026-12-25）。iPhone はアプリが裏に回ったときなどに取引を途中で
 * 止めることがあり、idb の読み取りの近道（db.get など）は done を待たないので、受け止められない失敗（AbortError: AbortError）になっていた。
 * 読み取りは、値が届いていれば使う（読むだけの取引が後で止まっても、値は変わらない）。書き込みは、これまでどおり done を待って失敗を返す。
 */
export function heard<T extends { done: Promise<void> }>(tx: T): T {
  tx.done.catch(() => {});
  return tx;
}

/** 古いタブに待たされたときに、メモリーの保存に切り替えるまで（S4-V1）。 */
export const OPEN_TIMEOUT_MS = 4_000;

/**
 * IndexedDB-backed storage. If IndexedDB is unavailable, falls back to memory only.
 * 段階4 工程2（S4-V1、12/4）：
 *  - 新しい版（DB の版が上）がこの DB を開こうとしたら、こちらは接続を閉じて道を譲り（`onClosed` で知らせる）、そのあとは書かない・読みは空。
 *  - こちらが古いタブ（閉じない、直す前の版）に待たされたら、`timeoutMs` でメモリーの保存に切り替える（mode: "blocked"）。起動を止めない。
 * 注：idb は大域の indexedDB を開く。`factory` は「有るか」にだけ使う（試験は大域を入れ替える）。
 */
export async function openStorage(factory: IDBFactory | undefined = globalThis.indexedDB, opts: OpenOptions = {}): Promise<Storage> {
  if (!factory) return memoryStorage();
  let db: IDBPDatabase | null = null;
  let closed = false;
  const yieldTo = () => {
    if (closed) return;
    closed = true;
    db?.close();
    opts.onClosed?.();
  };
  const opening = openDB(DB_NAME, opts.version ?? DATA_VERSION, {
    upgrade(database) {
      // Weather records are dropped and fetched again; meta (when saving began) survives,
      // so watching whether the browser keeps the data carries on across versions.
      for (const name of ["days", "hours"]) if (database.objectStoreNames.contains(name)) database.deleteObjectStore(name);
      database.createObjectStore("days", { keyPath: "key" });
      database.createObjectStore("hours", { keyPath: "key" });
      if (!database.objectStoreNames.contains("meta")) database.createObjectStore("meta", { keyPath: "key" });
    },
    blocking: yieldTo,
    terminated: yieldTo,
  });
  try {
    const timedOut = Symbol("timeout");
    const got = await Promise.race([opening, new Promise<typeof timedOut>((ok) => setTimeout(() => ok(timedOut), opts.timeoutMs ?? OPEN_TIMEOUT_MS))]);
    if (got === timedOut) {
      // あとで開けても使わない（こちらはメモリーで始めている）。開けたら閉じる。
      void opening.then((d) => d.close()).catch(() => undefined);
      return { ...memoryStorage(), mode: "blocked" };
    }
    db = got;
  } catch {
    return memoryStorage();
  }
  const open = db;
  const getMany = async <T>(store: "days" | "hours", keys: string[]) => {
    const { store: from } = heard(open.transaction(store));
    // async で包む：途中で止まった取引への次の頼みはその場で投げるので、先に頼んだ分も一緒に受け止める（下の書き込みも同じ）
    return (await Promise.all(keys.map(async (k) => from.get(k)))).filter(Boolean) as T[];
  };
  const putMany = async (store: "days" | "hours", records: unknown[]) => {
    if (!records.length) return;
    const tx = heard(open.transaction(store, "readwrite"));
    await Promise.all([...records.map(async (r) => tx.store.put(r)), tx.done]);
  };
  const deleteIf = async <T>(store: "days" | "hours", keys: string[], still: (r: T) => boolean) => {
    if (!keys.length) return 0;
    const tx = heard(open.transaction(store, "readwrite"));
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
  const mergeMany = async <R extends { key: string }>(store: "days" | "hours", records: R[], decide: (stored: R | undefined, next: R) => Merged<R>) => {
    if (!records.length) return [];
    const tx = heard(open.transaction(store, "readwrite"));
    const out: R[] = new Array(records.length);
    await Promise.all([
      ...records.map(async (r, i) => {
        const m = decide((await tx.store.get(r.key)) as R | undefined, r);
        out[i] = m.kept;
        if (m.write) await tx.store.put(m.write);
      }),
      tx.done,
    ]);
    return out;
  };
  const deleteMany = async (store: "days" | "hours", keys: string[]) => {
    if (!keys.length) return;
    const tx = heard(open.transaction(store, "readwrite"));
    await Promise.all([...keys.map(async (k) => tx.store.delete(k)), tx.done]);
  };
  const live: Storage = {
    getDays: (keys) => getMany<DayRecord>("days", keys),
    getHours: (keys) => getMany<HourRecord>("hours", keys),
    putDays: (r) => putMany("days", r),
    putHours: (r) => putMany("hours", r),
    deleteDays: (k) => deleteMany("days", k),
    deleteHours: (k) => deleteMany("hours", k),
    deleteDaysIf: (k, still) => deleteIf<DayRecord>("days", k, still),
    deleteHoursIf: (k, still) => deleteIf<HourRecord>("hours", k, still),
    allDayKeys: async () => (await heard(open.transaction("days")).store.getAllKeys()) as string[],
    allHourKeys: async () => (await heard(open.transaction("hours")).store.getAllKeys()) as string[],
    getMeta: async <T>(key: string) => ((await heard(open.transaction("meta")).store.get(key)) as Meta | undefined)?.value as T | undefined,
    setMeta: async (key, value) => {
      await open.put("meta", { key, value });
    },
    count: async () => ({ days: await heard(open.transaction("days")).store.count(), hours: await heard(open.transaction("hours")).store.count() }),
    mergeDays: (r, decide) => mergeMany<DayRecord>("days", r, decide),
    mergeHours: (r, decide) => mergeMany<HourRecord>("hours", r, decide),
    raiseMeta: async (key, value) => {
      const tx = heard(open.transaction("meta", "readwrite"));
      const got = (await tx.store.get(key)) as Meta | undefined;
      if (raises(got?.value, value)) await tx.store.put({ key, value });
      await tx.done;
    },
    clear: async () => {
      const tx = heard(open.transaction(["days", "hours", "meta"], "readwrite"));
      await Promise.all([
        tx.objectStore("days").clear(),
        tx.objectStore("hours").clear(),
        tx.objectStore("meta").clear(),
        tx.done,
      ]);
    },
  };
  // 道を譲ったあと（closed）は書かない・読みは空（閉じた接続に触れると投げるので、ここで止める）。
  const gone: Storage = {
    getDays: async () => [],
    getHours: async () => [],
    putDays: async () => undefined,
    putHours: async () => undefined,
    deleteDays: async () => undefined,
    deleteHours: async () => undefined,
    deleteDaysIf: async () => 0,
    deleteHoursIf: async () => 0,
    allDayKeys: async () => [],
    allHourKeys: async () => [],
    getMeta: async () => undefined,
    setMeta: async () => undefined,
    count: async () => ({ days: 0, hours: 0 }),
    clear: async () => undefined,
    mergeDays: async (r, decide) => r.map((x) => decide(undefined, x).kept),
    mergeHours: async (r, decide) => r.map((x) => decide(undefined, x).kept),
    raiseMeta: async () => undefined,
  };
  const pick = () => (closed ? gone : live);
  return {
    get mode(): StorageMode {
      return closed ? "closed" : "indexeddb";
    },
    getDays: (k) => pick().getDays(k),
    getHours: (k) => pick().getHours(k),
    putDays: (r) => pick().putDays(r),
    putHours: (r) => pick().putHours(r),
    deleteDays: (k) => pick().deleteDays(k),
    deleteHours: (k) => pick().deleteHours(k),
    deleteDaysIf: (k, still) => pick().deleteDaysIf(k, still),
    deleteHoursIf: (k, still) => pick().deleteHoursIf(k, still),
    allDayKeys: () => pick().allDayKeys(),
    allHourKeys: () => pick().allHourKeys(),
    getMeta: <T>(key: string) => pick().getMeta<T>(key),
    setMeta: (key, value) => pick().setMeta(key, value),
    count: () => pick().count(),
    clear: () => pick().clear(),
    mergeDays: (r, decide) => pick().mergeDays(r, decide),
    mergeHours: (r, decide) => pick().mergeHours(r, decide),
    raiseMeta: (key, value) => pick().raiseMeta(key, value),
  };
}

function merge<R extends { key: string }>(map: Map<string, R>, next: R, decide: (stored: R | undefined, next: R) => Merged<R>): R {
  const m = decide(map.get(next.key), next);
  if (m.write) map.set(m.write.key, m.write);
  return m.kept;
}

/** Used when IndexedDB is missing or blocked: the app still works, it just forgets on reload. */
export function memoryStorage(): Storage {
  const days = new Map<string, DayRecord>();
  const hours = new Map<string, HourRecord>();
  const meta = new Map<string, unknown>();
  return {
    mode: "memory",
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
    mergeDays: async (r, decide) => r.map((x) => merge(days, x, decide)),
    mergeHours: async (r, decide) => r.map((x) => merge(hours, x, decide)),
    raiseMeta: async (key, value) => {
      if (raises(meta.get(key), value)) meta.set(key, value);
    },
  };
}
