// The weather data store (spec chapter 2).
//
// Two kinds of data:
//   fixed    – 3+ days old with the full JMA record. Fetched once, kept forever.
//   variable – everything else. Fetched at most once per session; a new session starts on
//              reload, when the date changes, or when the user presses refresh.
//
// Four rules:
//   1. A day already seen is never fetched again (memory, then IndexedDB).
//   2. The direction of travel is fetched first (plan.ts).
//   3. While a gesture is in progress, nothing on screen changes: notifications are held.
//   4. Navigating never refreshes variable data; only missing days are fetched.
//      Today's observations are the one exception to "once per session": while the app is on
//      screen they are asked again when they are LIVE_EVERY old (refreshLive), so an app left open
//      or brought back from the background does not keep showing the afternoon as forecast.

import { auditStorage, type StorageAudit } from "./storageAudit";
import { addDays, daysBetween, FIRST_DAY, jstToday, lastDayOfMonth, monthOf } from "../../shared/dates";
import { type Correction, CORRECTIONS, correctionRev } from "../../shared/corrections";
import { inRevalidation, isFixedDay, isFixedHourlyDay } from "../../shared/fixed";
import type { DailyMonthResponse, HourlyResponse, WeatherRow } from "../../shared/types";
import { decideDay, decideHours, fillFrom } from "./authority";
import type { ForecastOfficialResponse } from "../../shared/forecastHistory";
import type { OfficialDay } from "../../shared/jmaOfficial";
import { overlayObserved } from "./observed";
import { hasOfficial, overlayOfficial } from "./official";
import { DATA_VERSION, type DayRecord, type HourRecord, type Kind, type Merged, type Storage, type StorageMode } from "./db";
import { type Direction, isRecent, lastDay, Priority, sourceFor, viewPlan } from "./plan";
import { RequestQueue } from "./queue";

export const RETRY_DELAYS = [5_000, 30_000, 120_000];
export const MAX_HOURLY_SPAN = 14;
/** How old today's observations may get while the app is on screen (AMeDAS updates every 10 minutes). */
export const LIVE_EVERY = 10 * 60_000;
/**
 * What refreshLive asks again: today's observations, JMA's latest forecasts (their values on the
 * forecast days, 2026-11-23) and the Open-Meteo forecast (shared by the server for 30 minutes).
 */
const LIVE_KEYS = ["current:", "official:", "forecast:"];
/** 直近の日の速報で、そろうまで取り直す項目（recentGap）：24 時の観測が出るまで空になるもの。 */
const RECENT_FIELDS = ["rain", "sun"] as const;
// Per data version: a version change empties the store on purpose, which is not a loss.
const LAST_COUNT_KEY = `weather-note:last-count:v${DATA_VERSION}`;
/** 保存した中で最も新しい依頼の時刻（meta）。開き直しても依頼の時刻を戻さないため（段階4 工程2、S4-C1）。 */
const LAST_AT_KEY = "lastAt";

export type FetchJson = <T>(path: string) => Promise<T>;

export interface DayView {
  date: string;
  /**
   * empty: not loaded yet (show a skeleton) · ready: loaded (row null = the source has no record) ·
   * error: the last request failed · outside: before 1977 or after the last forecast day (never loads).
   */
  state: "empty" | "ready" | "error" | "outside";
  row: WeatherRow | null;
  kind: Kind | null;
  error?: string;
  /** When the held copy was fetched (ms). */
  fetchedAt?: number;
}

export interface HourView {
  date: string;
  state: "empty" | "ready" | "error" | "outside";
  rows: WeatherRow[];
  kind: Kind | null;
  error?: string;
  /** When the held copy was fetched (ms). */
  fetchedAt?: number;
}

interface Failed {
  message: string;
  /** When it failed (ms). */
  at: number;
  /** The request that failed (daily:…, hourly:…, recent:…, forecast:…, current:…). */
  task: string;
}

export interface Failure extends Failed {
  station: string;
  date: string;
  /** Hourly values (else the day's values). */
  hourly: boolean;
  /** When it will be tried again on its own (ms), or null. */
  retryAt: number | null;
  /** Who wanted it: "view" (the days on screen), "view-ahead", or an owner (sheet, conditions, hour-average, …). */
  wantedBy: string[];
}

export interface StorageReport {
  days: number;
  hours: number;
  firstSavedAt: number | null;
  lastSavedAt: number | null;
  persisted: "granted" | "denied" | "unsupported";
  /** Set when the stored data was found empty although the last session had saved some. */
  lostSince: number | null;
}

export interface StoreOptions {
  storage: Storage;
  fetchJson: FetchJson;
  now?: () => number;
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (id: unknown) => void;
  localStore?: Pick<globalThis.Storage, "getItem" | "setItem"> | null;
  persist?: () => Promise<boolean>;
  /** The corrections ledger (default: shared/corrections.ts; tests pass their own). */
  corrections?: Correction[];
  /** 起動の時間の記録へ渡す（src/startupTiming.ts）：ストアの準備（start）と、後に回した片付けの長さ（ms）。 */
  onTiming?: (part: "store" | "prune", ms: number) => void;
}

/** 保存した古い予報の片付けは、最初の画面のあとに回す（2026-11-30 性能の分析の②）。 */
export const PRUNE_DELAY_MS = 5_000;

interface Task {
  key: string;
  channel: "jma" | "forecast";
  priority: number;
  days: string[]; // day keys the task fills, for error reporting
  /** `at`: when the request was made; `gen`: the store generation it belongs to. */
  run: (ctx: RunContext) => Promise<void>;
}

interface RunContext {
  at: number;
  gen: number;
  session: number;
}

const dayKey = (station: string, date: string) => `${station}/${date}`;
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export class WeatherStore {
  private days = new Map<string, DayRecord>();
  private hours = new Map<string, HourRecord>();
  private looked = new Set<string>(); // day/hour keys already looked up in storage
  private fresh = new Set<string>(); // task keys completed in this session
  private freshAt = new Map<string, number>(); // when each was asked (for refreshLive)
  /**
   * 気象庁の予報の日ごとの値（/api/forecast-official）：地点ごと、日付ごと（src/data/official.ts）。日の記録には保存しないが、
   * 最後に取ったものを取得時刻つきで端末の meta に残し、取れないとき（オフラインで開き直した）はそれを使う（12/4 渡辺さん：
   * オフラインで開き直すと府県予報の最高・最低が補完の値に切り替わっていた）。
   */
  private official = new Map<string, Map<string, OfficialDay>>();
  /** 気象庁の予報を取った時刻（地点ごと、ms）。 */
  private officialAt = new Map<string, number>();
  /** getDay が重ねた行（同じ記録・同じ気象庁の値なら同じ行を返す：画面の再描画を増やさない）。 */
  private overlaid = new Map<string, { row: WeatherRow; day: OfficialDay; out: WeatherRow }>();
  /** getDay が今日に観測を重ねた行（同じ行・同じ時間の記録なら同じ行、src/data/observed.ts）。 */
  private observedMemo = new Map<string, { row: WeatherRow | null; hours: WeatherRow[]; out: WeatherRow | null }>();
  private errors = new Map<string, Failed>(); // "d:" / "h:" + key -> what failed, when, by which request
  private blocked = new Map<string, { until: number; attempt: number }>(); // task key -> retry state
  private timers = new Set<unknown>();
  private listeners = new Set<() => void>();
  private holding = false;
  private dirty = false;
  private scheduled = false;
  private latest = new Map<string, WeatherRow>(); // station -> latest observation today
  private view: { station: string; centers: string[]; direction: Direction } | null = null;
  private extra = new Map<string, Map<string, { station: string; priority: number }>>(); // owner -> dayKey -> request
  private hourRequests = new Map<string, Map<string, number>>(); // owner -> hour dayKey -> priority
  private persisted: StorageReport["persisted"] = "unsupported";
  private lostSince: number | null = null;
  /** 起動の補助（持続の願い・件数の見張り）が済むまで。report() はこれを待つ。 */
  private aux: Promise<void> = Promise.resolve();
  private countTimer: unknown = null;

  readonly queue = new RequestQueue();
  today: string;
  /** Number of network requests started (for tests and the check page). */
  requests = 0;
  /** Bumped by 保存データを消去: answers to requests made before it are dropped. */
  private gen = 0;
  /**
   * Bumped by the refresh button, a new day and a clear: answers to requests made before it are
   * still saved (正本管理 decides) but do not count as this session's fetch, so the day is asked again.
   */
  private session = 0;

  private storage: Storage;
  private fetchJson: FetchJson;
  private now: () => number;
  private setTimer: (fn: () => void, ms: number) => unknown;
  private clearTimer: (id: unknown) => void;
  private localStore: StoreOptions["localStore"];
  private persist?: () => Promise<boolean>;
  private corrections: Correction[];
  /** The last request time handed out (strictly increasing). */
  private lastAt = 0;
  /**
   * 前の起動で保存した、最も新しい依頼の時刻を読み終えるまで（段階4 工程2、S4-C1）。依頼の時刻は、端末の時計が戻っても、
   * 保存済みの時刻より必ず大きくする（前は store を作るたびに 0 から始まり、時計が戻ると新しい取得が「古い」と判定されて負け続けた）。
   */
  private clockReady: Promise<void>;
  private onTiming?: (part: "store" | "prune", ms: number) => void;
  private pruneTimer: unknown = null;

  constructor(options: StoreOptions) {
    this.storage = options.storage;
    this.fetchJson = options.fetchJson;
    this.now = options.now ?? Date.now;
    this.setTimer = options.setTimer ?? ((fn, ms) => setTimeout(fn, ms));
    this.clearTimer = options.clearTimer ?? ((id) => clearTimeout(id as number));
    this.localStore = options.localStore ?? null;
    this.persist = options.persist;
    this.corrections = options.corrections ?? CORRECTIONS;
    this.onTiming = options.onTiming;
    this.today = jstToday(this.now());
    this.clockReady = this.storage.getMeta<number>(LAST_AT_KEY).then(
      (t) => this.seeAt(t),
      () => undefined, // 読めなければ、保存から読んだ記録の時刻だけで進める（hydrate）
    );
  }

  // ---- lifecycle -------------------------------------------------------------------------

  /** Ask the browser to keep our data, note whether stored data vanished, and remove past forecasts later. */
  async start(): Promise<void> {
    const t0 = performance.now();
    // 古い予報の片付けは、起動の前に全件を読まない（2026-11-30 性能の分析の②：保存が増えるほど最初の画面が遅れた）。
    // 画面に出さないのは読み出しの判定（obsoleteDay・obsoleteHours）が受け持ち、消すのは最初の画面のあとに回す。
    this.pruneMemory();
    // 持続の願いと、保存した件数の見張りは補助なので、起動では待たない（12/1：iPhone で「ストアの準備」が 170〜280ms、
    // その中身がこの2つだった）。件数を数える取引は、ここで先に始めるので、このあとの保存より前の数を数える
    // （IndexedDB は始めた順に取引を進める）。失敗しても起動は続ける（11/29 レビュー：端末の保存領域が一杯で
    // 件数が書けないと、起動ごと止まって天気の値が「—」のままになった）。結果は設定のデータの保守（report）で見る。
    const counted = this.storage.count().then(
      ({ days }) => {
        const previous = Number(this.readLocal(LAST_COUNT_KEY) ?? 0);
        if (previous > 0 && days === 0) this.lostSince = previous;
        this.writeLocal(LAST_COUNT_KEY, String(days));
      },
      () => {
        // 数えられないときは、消えたかどうかを言わない
      },
    );
    const persisted = this.persist
      ? this.persist().then(
          (ok) => void (this.persisted = ok ? "granted" : "denied"),
          () => void (this.persisted = "denied"),
        )
      : Promise.resolve();
    this.aux = Promise.all([counted, persisted]).then(() => undefined);
    this.onTiming?.("store", Math.round(performance.now() - t0));
    this.schedulePrune();
  }

  /** 端末の小さな保存（localStorage）。読めない・書けない（一杯・使えない）ときは無いものとして続ける。 */
  private readLocal(key: string): string | null {
    try {
      return this.localStore?.getItem(key) ?? null;
    } catch {
      return null;
    }
  }
  private writeLocal(key: string, value: string): void {
    try {
      this.localStore?.setItem(key, value);
    } catch {
      // 件数は消えたかどうかを見張るための補助。書けなくても天気の表示は続ける
    }
  }

  subscribe(fn: () => void): () => void {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  /** Rule 3: hold screen updates while a finger is down; release flushes once. */
  hold(on: boolean): void {
    this.holding = on;
    if (!on && this.dirty) this.emit();
  }

  /** Start a new session for variable data (refresh button). Fixed data is untouched. */
  refresh(): void {
    this.newSession();
    this.fresh.clear();
    this.errors.clear();
    this.blocked.clear();
    this.sync();
  }

  /**
   * Today's observations, asked again once they are LIVE_EVERY old (2026-11-23: an app opened at
   * 15時 and brought back at 18時 still showed 15〜18時 as forecast). Only the observations: the
   * forecast and the past stay once per session. Call when the app becomes visible and once a
   * minute while it is on screen; it asks nothing when they are newer.
   */
  refreshLive(): boolean {
    const now = this.now();
    let stale = false;
    for (const key of [...this.fresh]) {
      if (!LIVE_KEYS.some((p) => key.startsWith(p)) && !this.recentGap(key)) continue;
      if (now - (this.freshAt.get(key) ?? 0) < LIVE_EVERY) continue;
      this.fresh.delete(key);
      stale = true;
    }
    if (stale) this.sync();
    return stale;
  }

  /**
   * 直近の日の速報（recent:）がまだ欠けているか（12/16 渡辺さん、日付をまたいだ直後の暫定表示）。0 時を過ぎた直後は、前の日の
   * 24 時の観測がまだ出ていないので、雨と日照の日の値が空になる。速報は 1 回のセッションに 1 回しか取らなかったので、0 時の観測が
   * 出たあとも空のまま残った。欠けている間は、今日の観測と同じ間隔（LIVE_EVERY）で取り直す。そろえば取り直さない。
   */
  private recentGap(key: string): boolean {
    if (!key.startsWith("recent:")) return false;
    const [, station, date] = key.split(":");
    if (!station || !date || !isRecent(date, this.today)) return false;
    const row = this.days.get(dayKey(station, date))?.row;
    return !!row && RECENT_FIELDS.some((k) => row[k] == null);
  }

  /** Call when the app becomes visible and once a minute: a new day starts a new session. */
  async checkDate(): Promise<boolean> {
    const today = jstToday(this.now());
    if (today === this.today) return false;
    this.today = today;
    this.newSession();
    this.fresh.clear();
    // Failures from before the day changed were asked with the old date (a 速報 for a day the
    // server no longer serves): the new day plans again from scratch, so they go with it.
    this.errors.clear();
    this.blocked.clear();
    this.latest.clear();
    this.official.clear();
    this.officialAt.clear();
    this.overlaid.clear();
    this.pruneMemory();
    this.schedulePrune();
    this.emit();
    this.sync();
    return true;
  }

  /** Requests already running belong to the old session: new ones must not join them. */
  private newSession(): void {
    this.session++;
    this.queue.detachStarted();
  }

  async clear(): Promise<void> {
    this.gen++;
    this.newSession();
    for (const t of this.timers) this.clearTimer(t);
    this.timers.clear();
    this.queue.retain(() => false);
    await this.storage.clear();
    this.days.clear();
    this.hours.clear();
    this.looked.clear();
    this.fresh.clear();
    this.errors.clear();
    this.blocked.clear();
    this.latest.clear();
    this.official.clear();
    this.officialAt.clear();
    this.overlaid.clear();
    this.writeLocal(LAST_COUNT_KEY, "0");
    this.lostSince = null;
    this.emit();
    this.sync();
  }

  /**
   * 端末の保存の点検（段階4 工程0、外部レビュー第8回 R8-06）：古い形・すでにある食い違いを読むだけで数える。
   * 書き換え・消去・描き直しはしない。管理者ページの「運用」から呼ぶ。
   */
  audit(stations: string[]): Promise<StorageAudit> {
    return auditStorage(this.storage, stations, this.today);
  }

  async report(): Promise<StorageReport> {
    await this.aux;
    const counts = await this.storage.count();
    return {
      ...counts,
      firstSavedAt: (await this.storage.getMeta<number>("firstSavedAt")) ?? null,
      lastSavedAt: (await this.storage.getMeta<number>("lastSavedAt")) ?? null,
      persisted: this.persisted,
      lostSince: this.lostSince,
    };
  }

  // ---- what the screen asks for ----------------------------------------------------------

  // Everything the screen asks for is declared, not accumulated: each call replaces the previous
  // request of its kind, so closed views and old stations stop costing requests.

  /** The current view: one centre (linked or one side) or two (both sides). */
  setView(station: string, centers: string[], direction: Direction = 0): void {
    if (this.view && this.view.station !== station) {
      this.extra.clear();
      this.hourRequests.clear();
    }
    this.view = { station, centers, direction };
    this.sync();
  }

  /**
   * Extra days to have ready, declared by one part of the screen (`owner`): the comparison presets
   * when idle, or 条件から選ぶ. Replaces that owner's previous request; [] cancels it.
   */
  prefetch(station: string, dates: string[], owner = "presets", priority: number = Priority.Prefetch): void {
    const wanted = new Map(
      dates.filter((d) => this.inRange(d)).map((d) => [dayKey(station, d), { station, priority }] as const),
    );
    if (wanted.size) this.extra.set(owner, wanted);
    else this.extra.delete(owner);
    this.sync();
  }

  /**
   * Hourly data wanted by one part of the screen (`owner`, e.g. the table's feel row or the sheet).
   * Replaces that owner's previous request; [] withdraws it. Owners do not cancel each other.
   */
  wantHours(station: string, dates: string[], priority: number = Priority.Visible, owner = "sheet"): void {
    const wanted = new Map(dates.filter((d) => this.inRange(d)).map((d) => [dayKey(station, d), priority] as const));
    if (wanted.size) this.hourRequests.set(owner, wanted);
    else this.hourRequests.delete(owner);
    this.sync();
  }

  /** その日の時間の行を、名前が prefix で始まる持ち主が頼んでいるか（X1 の D2：比べの側が自分の頼みを持つ）。 */
  hoursAskedBy(prefix: string, station: string, date: string): boolean {
    const k = dayKey(station, date);
    return [...this.hourRequests].some(([owner, req]) => owner.startsWith(prefix) && req.has(k));
  }

  /** All owners' hour requests, keeping the highest priority for each day. */
  private get hourWants(): Map<string, number> {
    const out = new Map<string, number>();
    for (const requests of this.hourRequests.values())
      for (const [k, p] of requests) if (!out.has(k) || out.get(k)! > p) out.set(k, p);
    return out;
  }

  /** Days that can have data: from 1977 to the last forecast day. */
  inRange(date: string): boolean {
    return date >= FIRST_DAY && date <= lastDay(this.today);
  }

  getDay(station: string, date: string): DayView {
    if (!this.inRange(date)) return { date, state: "outside", row: null, kind: null };
    const k = dayKey(station, date);
    const rec = this.days.get(k);
    // 取得時刻も返す（時間の行の getHours と同じ。WPE M6 Phase 7 P5a の前：集計の入口は取得時刻の分からない日を使わない）。
    if (rec) return { date, state: "ready", row: this.withObserved(k, date, this.withOfficial(k, station, date, rec.row)), kind: rec.kind, ...(rec.fetchedAt === undefined ? {} : { fetchedAt: rec.fetchedAt }) };
    const error = this.errors.get("d:" + k)?.message;
    return { date, state: error ? "error" : "empty", row: null, kind: null, error };
  }

  /** 予報の日の行に気象庁の値を重ねる（src/data/official.ts）。同じものなら前と同じ行。 */
  private withOfficial(k: string, station: string, date: string, row: WeatherRow | null): WeatherRow | null {
    if (!row || row.type !== "forecast") return row;
    const day = this.official.get(station)?.get(date);
    if (!day) return row;
    const memo = this.overlaid.get(k);
    if (memo && memo.row === row && memo.day === day) return memo.out;
    const out = overlayOfficial(row, day);
    this.overlaid.set(k, { row, day, out });
    return out;
  }

  /** 今日だけ：ここまでの観測が予報の最高・最低を超えていたら観測の値に（観測を優先、2026-11-24）。同じものなら前と同じ行。 */
  private withObserved(k: string, date: string, row: WeatherRow | null): WeatherRow | null {
    if (date !== this.today || !row || row.type !== "forecast") return row;
    const hours = this.hours.get(k)?.rows;
    if (!hours?.length) return row;
    const memo = this.observedMemo.get(k);
    if (memo && memo.row === row && memo.hours === hours) return memo.out;
    const out = overlayObserved(row, hours);
    this.observedMemo.set(k, { row, hours, out });
    return out;
  }

  /** 気象庁の予報の、ある日の値（出どころつき）。無ければ null。 */
  /** いま重ねている気象庁の予報を取った時刻（ms）。まだ無ければ null。 */
  officialFetchedAt(station: string): number | null {
    return this.officialAt.get(station) ?? null;
  }

  /** 重ねる前の日の記録（X1 PR 1、src/data/x1/values.ts）：気象庁の予報も今日の観測も重ねない。liveAt は今日の観測を取り直して成功した時刻。 */
  rawDay(station: string, date: string): { state: DayView["state"]; rec: DayRecord | null; liveAt: number | null } {
    const rec = this.inRange(date) ? (this.days.get(dayKey(station, date)) ?? null) : null;
    const state = !this.inRange(date) ? "outside" : rec ? "ready" : this.errors.has("d:" + dayKey(station, date)) ? "error" : "empty";
    return { state, rec, liveAt: this.fresh.has(`current:${station}`) ? (this.freshAt.get(`current:${station}`) ?? null) : null };
  }

  officialDay(station: string, date: string): OfficialDay | null {
    return this.official.get(station)?.get(date) ?? null;
  }

  getHours(station: string, date: string): HourView {
    if (!this.inRange(date)) return { date, state: "outside", rows: [], kind: null };
    const k = dayKey(station, date);
    const rec = this.hours.get(k);
    if (rec) return { date, state: "ready", rows: rec.rows, kind: rec.kind, fetchedAt: rec.fetchedAt };
    const error = this.errors.get("h:" + k)?.message;
    return { date, state: error ? "error" : "empty", rows: [], kind: null, error };
  }

  /**
   * Whether a day's hours that are not here yet are still coming this session (2026-11-20, the moon
   * calendar's "読み込んでいます"): a day from today on comes with the forecast, which carries only its
   * first few days, so once the forecast is in, a later day has no hours to wait for.
   */
  hoursComing(station: string, date: string): boolean {
    if (!this.inRange(date)) return false;
    const k = dayKey(station, date);
    if (this.hours.has(k) || this.errors.has("h:" + k)) return false;
    return date >= this.today ? !this.fresh.has(`forecast:${station}`) : !this.fresh.has(`hour:${station}:${date}`);
  }

  /**
   * 今日から先の1時間ごとの予報（/api/forecast）の様子：このセッションで届いた・取りに行っている途中・失敗してやり直し待ち
   * （2026-11-24 渡辺さんの共有したレビュー：朝に観測だけ先に届くと、今日の時間はそろって見えるが、このあとの予報はまだ）。
   */
  forecastState(station: string): "ready" | "loading" | "error" {
    const key = `forecast:${station}`;
    if (this.fresh.has(key)) return "ready";
    return this.blocked.has(key) ? "error" : "loading";
  }

  getLatest(station: string): WeatherRow | null {
    return this.latest.get(station) ?? null;
  }

  /**
   * What failed, for the sheet behind the status bar: the day, daily or hourly values, the request
   * and its message, when, when it will be tried again, and which parts of the screen wanted it.
   */
  failures(): Failure[] {
    const out: Failure[] = [];
    const visible = this.view ? viewPlan(this.view.centers, this.view.direction, this.today) : new Map<string, number>();
    for (const [key, f] of this.errors) {
      const hourly = key.startsWith("h:");
      const k = key.slice(2);
      const station = k.slice(0, k.indexOf("/"));
      const date = k.slice(k.indexOf("/") + 1);
      const wantedBy: string[] = [];
      if (hourly) {
        for (const [owner, req] of this.hourRequests) if (req.has(k)) wantedBy.push(owner);
      } else {
        if (this.view?.station === station && visible.has(date)) wantedBy.push(visible.get(date) === Priority.Visible ? "view" : "view-ahead");
        for (const [owner, req] of this.extra) if (req.has(k)) wantedBy.push(owner);
      }
      out.push({ station, date, hourly, message: f.message, at: f.at, task: f.task, retryAt: this.blocked.get(f.task)?.until ?? null, wantedBy });
    }
    return out.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : Number(a.hourly) - Number(b.hourly)));
  }

  /** Days whose daily or hourly values failed to load (for the status bar). */
  failedDays(): number {
    return new Set([...this.errors.keys()].map((k) => k.slice(2))).size;
  }

  /** The status bar's 再試行, and coming back online: try every failed request again now. */
  retryAll(): void {
    this.errors.clear();
    this.blocked.clear();
    this.emit();
    this.sync();
  }

  /** Tap on a failed cell: try again now. */
  retryDay(station: string, date: string): void {
    const k = dayKey(station, date);
    this.errors.delete("d:" + k);
    this.errors.delete("h:" + k);
    for (const [task] of this.blocked) if (task.split(":")[1] === station) this.blocked.delete(task);
    this.emit();
    this.sync();
  }

  // ---- planning --------------------------------------------------------------------------

  private wantedDays(): Map<string, { station: string; date: string; priority: number }> {
    const out = new Map<string, { station: string; date: string; priority: number }>();
    const put = (station: string, date: string, priority: number) => {
      const k = dayKey(station, date);
      const old = out.get(k);
      if (!old || old.priority > priority) out.set(k, { station, date, priority });
    };
    if (this.view) {
      for (const [date, p] of viewPlan(this.view.centers, this.view.direction, this.today))
        put(this.view.station, date, p);
    }
    for (const requests of this.extra.values())
      for (const [k, v] of requests) put(v.station, k.slice(k.indexOf("/") + 1), v.priority);
    return out;
  }

  private syncing: Promise<void> | null = null;
  private again = false;

  /** Work out which requests are needed now and queue them. Safe to call often. */
  sync(): void {
    if (this.syncing) {
      this.again = true;
      return;
    }
    this.syncing = this.plan().finally(() => {
      this.syncing = null;
      if (this.again) {
        this.again = false;
        this.sync();
      }
    });
  }

  /** Resolves when no request is queued or running (for tests and the check page). */
  async idle(): Promise<void> {
    for (;;) {
      await this.syncing;
      await new Promise((r) => setTimeout(r, 0));
      if (!this.syncing && this.queue.pendingKeys.length === 0) return;
      await Promise.race([this.syncing, new Promise((r) => setTimeout(r, 5))]);
    }
  }

  private async plan(): Promise<void> {
    await this.hydrate([...this.wantedDays().keys()], [...this.hourWants.keys()]);
    // The screen may have declared something new while storage was read: plan from the latest
    // declaration, and leave days whose storage lookup is not done yet to the next round.
    const wanted = this.wantedDays();
    const hourWants = this.hourWants;
    const looked = (k: string) => this.looked.has(k) || this.days.has(k);
    const lookedHour = (k: string) => this.looked.has("h:" + k) || this.hours.has(k);

    const tasks = new Map<string, Task>();
    const addTask = (t: Task) => {
      const old = tasks.get(t.key);
      if (!old) tasks.set(t.key, t);
      else old.priority = Math.min(old.priority, t.priority);
    };

    for (const [k, { station, date, priority }] of wanted) {
      if (!looked(k)) continue;
      if (this.days.get(k)?.kind === "fixed" && !this.recheck(this.days.get(k)!)) continue;
      const source = sourceFor(date, this.today);
      if (source.kind === "forecast") {
        addTask(this.forecastTask(station, priority));
        addTask(this.officialTask(station, priority));
        if (date === this.today && priority === Priority.Visible) addTask(this.currentTask(station, priority));
        continue;
      }
      const month = this.monthTask(station, source.month, priority);
      if (!this.fresh.has(month.key)) {
        addTask(month);
        continue;
      }
      // The month is up to date; the two latest days may still need the AMeDAS summary.
      const row = this.days.get(k)?.row;
      if (isRecent(date, this.today) && (!row || (row.unpublished?.length ?? 0) > 0))
        addTask(this.recentTask(station, date, priority));
    }

    // Hourly requests: past days in runs of up to 14, today from observations, later from the forecast.
    const pastHours = new Map<string, { date: string; priority: number }[]>();
    for (const [k, priority] of hourWants) {
      if (!lookedHour(k)) continue;
      const station = k.slice(0, k.indexOf("/"));
      const date = k.slice(k.indexOf("/") + 1);
      if (this.hours.get(k)?.kind === "fixed" && !this.recheck(this.hours.get(k)!)) continue;
      if (date > this.today) {
        addTask(this.forecastTask(station, priority));
      } else if (date === this.today) {
        addTask(this.forecastTask(station, priority));
        addTask(this.currentTask(station, priority));
      } else if (!this.fresh.has(`hour:${station}:${date}`)) {
        // 直近2日は、気象庁の時間別の表が出るまでアメダスの速報で埋める（同じ取得は日の値の速報と1つにまとまる）。
        if (isRecent(date, this.today) && this.hours.get(k)?.source !== "jma") addTask(this.recentTask(station, date, priority));
        const list = pastHours.get(station) ?? [];
        list.push({ date, priority });
        pastHours.set(station, list);
      }
    }
    for (const [station, list] of pastHours) {
      list.sort((a, b) => (a.date < b.date ? -1 : 1));
      let run: typeof list = [];
      const flush = () => {
        if (run.length) addTask(this.hourlyTask(station, run[0].date, run.at(-1)!.date, Math.min(...run.map((r) => r.priority))));
        run = [];
      };
      for (const item of list) {
        const prev = run.at(-1);
        if (prev && (addDays(prev.date, 1) !== item.date || run.length >= MAX_HOURLY_SPAN)) flush();
        run.push(item);
      }
      flush();
    }

    // Drop queued requests nobody wants any more; start the rest (unless waiting to retry).
    this.queue.retain((key) => tasks.has(key));
    const now = this.now();
    for (const t of tasks.values()) {
      if (this.fresh.has(t.key)) continue; // rule 4: at most once per session
      const wait = this.blocked.get(t.key);
      if (wait && wait.until > now) continue;
      this.queue.add(t.key, t.channel, t.priority, () => this.execute(t)).catch(() => {});
    }
  }

  /**
   * Fixed is not "never changes" (正本管理): fixed data is fetched again once per session while
   * still in its re-check period, and whenever the corrections ledger lists its day after it was
   * saved. The month/day request itself is still made at most once per session (rule 4).
   */
  private recheck(r: { station: string; date: string; rev?: number }): boolean {
    return inRevalidation(r.date, this.today) || correctionRev(r.station, r.date, r.date, this.corrections) > (r.rev ?? 0);
  }

  private async hydrate(dayKeys: string[], hourKeys: string[]): Promise<void> {
    const dk = dayKeys.filter((k) => !this.looked.has(k) && !this.days.has(k));
    const hk = hourKeys.filter((k) => !this.looked.has("h:" + k) && !this.hours.has(k));
    if (!dk.length && !hk.length) return;
    const gen = this.gen;
    const [days, hours] = await Promise.all([this.storage.getDays(dk), this.storage.getHours(hk)]);
    // Read before 保存データを消去 finished: what was read is gone, never put it back.
    if (gen !== this.gen) return;
    dk.forEach((k) => this.looked.add(k));
    hk.forEach((k) => this.looked.add("h:" + k));
    // 保存から読んだ記録の依頼の時刻も見る（meta に時刻が無い、前の版で保存した記録のため。S4-C1）。
    for (const r of days) this.seeRecord(r);
    for (const r of hours) this.seeRecord(r);
    let changed = false;
    for (const r of days) {
      if (obsoleteDay(r, this.today) || this.days.has(r.key)) continue;
      this.days.set(r.key, checkedDay(r, this.today));
      changed = true;
    }
    for (const r of hours) {
      if (obsoleteHours(r, this.today) || this.hours.has(r.key)) continue;
      this.hours.set(r.key, checkedHours(r, this.today));
      changed = true;
    }
    if (changed) this.emit();
  }

  // ---- tasks -----------------------------------------------------------------------------

  /** 保存済みの依頼の時刻を見たら、次の依頼の時刻をそれより大きくする（時刻は増えるだけ。推し量った時刻は書かない）。 */
  private seeAt(t: number | null | undefined): void {
    if (typeof t === "number" && Number.isFinite(t) && t > this.lastAt) this.lastAt = t;
  }

  /**
   * 新旧は取得元ごとの依頼の時刻で比べる（R4R-01）ので、見るのもそれ。取得元ごとの時刻の無い古い記録（L1）だけ、記録の fetchedAt を見る
   * （記録の fetchedAt は互換と表示のためで、取得元ごとの時刻より先に進んでいることがある）。
   */
  private seeRecord(r: { fetchedAt?: number; fetchedAtByOrigin?: Partial<Record<string, number>> }): void {
    if (!r.fetchedAtByOrigin) return this.seeAt(r.fetchedAt);
    for (const t of Object.values(r.fetchedAtByOrigin)) this.seeAt(t);
  }

  /**
   * 新しい版が入った（Service Worker が受け持った、または新しい版が DB を開いた）ので、開き直すまで保存に書かない
   * （12/4 ②・S4-V1）。古いコードの決まりで書いた値が、新しい版の保存に混ざらないため。取得した値は画面には出す（メモリーだけ）。
   * 理由は画面の知らせに使う。
   */
  stopWriting(reason: string): void {
    if (this.writesStopped) return;
    this.writesStopped = reason;
    const s = this.storage;
    const no = async () => undefined;
    this.storage = { ...s, putDays: no, putHours: no, setMeta: no, deleteDays: no, deleteHours: no, deleteDaysIf: async () => 0, deleteHoursIf: async () => 0, clear: no, raiseMeta: no, mergeDays: async (rs, d) => rs.map((r) => d(undefined, r).kept), mergeHours: async (rs, d) => rs.map((r) => d(undefined, r).kept), mode: s.mode };
    this.emit();
  }

  /** 保存に書くのを止めた理由（止めていなければ null）。 */
  writesStopped: string | null = null;

  /** 保存の場所（db.ts の StorageMode）。blocked：古いタブに待たされて、メモリーで続けている。 */
  get storageMode(): StorageMode | undefined {
    return this.storage.mode;
  }

  private async execute(task: Task): Promise<void> {
    this.requests++;
    await this.clockReady;
    // 依頼の時刻は取得ごとに増やす：時計が同じ値でも、同じ取得元・同じ時刻の写しを作らない（再審査 R4R-01-D）。
    // 新しさの判定（freshAt）は時計の時刻のまま。
    const wall = this.now();
    this.lastAt = Math.max(wall, this.lastAt + 1);
    const ctx: RunContext = { at: this.lastAt, gen: this.gen, session: this.session };
    try {
      await task.run(ctx);
      // Started before a clear (result dropped) or a refresh (saved, but not this session's):
      // the new session asks again on its own.
      if (ctx.gen !== this.gen || ctx.session !== this.session) return;
      this.fresh.add(task.key);
      this.freshAt.set(task.key, wall);
      this.blocked.delete(task.key);
      // Clear only this kind's failures: a day's hours arriving says nothing about its daily row.
      const kind = task.key.startsWith("hourly:") ? "h:" : "d:";
      for (const k of task.days) this.errors.delete(kind + k);
      // A finished month can reveal follow-up work (the AMeDAS fill for the latest days).
      if (task.key.startsWith("daily:")) this.sync();
    } catch (e) {
      if (ctx.gen !== this.gen || ctx.session !== this.session) return; // an old session's failure
      const message = (e as Error)?.message || "取得できませんでした";
      const failed: Failed = { message, at: this.now(), task: task.key };
      for (const k of task.days) this.errors.set((task.key.startsWith("hourly:") ? "h:" : "d:") + k, failed);
      const attempt = (this.blocked.get(task.key)?.attempt ?? 0) + 1;
      const delay = RETRY_DELAYS[Math.min(attempt, RETRY_DELAYS.length) - 1];
      this.blocked.set(task.key, { until: this.now() + delay, attempt });
      const timer = this.setTimer(() => {
        this.timers.delete(timer);
        this.sync();
      }, delay);
      this.timers.add(timer);
      this.emit();
    }
  }

  private monthTask(station: string, month: string, priority: number): Task {
    const key = `daily:${station}:${month}`;
    const days = daysBetween(`${month}-01`, addDays(`${month}-01`, 30))
      .filter((d) => monthOf(d) === month)
      .map((d) => dayKey(station, d));
    return {
      key,
      channel: "jma",
      priority,
      days,
      run: async (ctx) => {
        // 版（v）と訂正の版（r）を URL に入れる（2026-11-25 レビュー）：確定した月はブラウザが1年そのまま使う（immutable）ので、
        // 行の形や訂正が変わったら URL を変えないと、ブラウザが古い答えを使い続ける。
        const data = await this.fetchJson<DailyMonthResponse>(
          `/api/daily?station=${station}&month=${month}&v=${DATA_VERSION}&r=${correctionRev(station, `${month}-01`, lastDayOfMonth(month), this.corrections)}`,
        );
        const byDate = new Map(data.rows.map((r) => [r.date, r]));
        const records: DayRecord[] = [];
        for (const k of days) {
          const date = k.slice(k.indexOf("/") + 1);
          if (date >= this.today) continue;
          // AMeDAS values already filling still-unpublished columns are kept by the 正本管理 rules.
          const row = byDate.get(date) ?? null;
          const fixed = row && isFixedDay(row, this.today);
          records.push(this.dayRecord(ctx, station, date, row, fixed ? "fixed" : "variable", "jma"));
        }
        await this.saveDays(records, ctx);
      },
    };
  }

  private recentTask(station: string, date: string, priority: number): Task {
    return {
      key: `recent:${station}:${date}`,
      channel: "jma",
      priority,
      days: [dayKey(station, date)],
      run: async (ctx) => {
        const data = await this.fetchJson<{ daily?: WeatherRow; rows?: WeatherRow[] }>(
          `/api/recent?station=${station}&date=${date}`,
        );
        if (!data.daily) throw new Error("速報データがありません");
        // Fills only the columns JMA has not published yet (正本管理: AMeDAS ranks below JMA).
        await this.saveDays([this.dayRecord(ctx, station, date, data.daily, "variable", "recent")], ctx);
        // 同じ答えの時間ごとの観測も残す（12/1 渡辺さん：日をまたいだ直後、昨日の最後の時間までアメダスで埋める）。
        // 気象庁の時間別の表が来れば、時間ごとに置き換わる（decideHours。気象庁が上）。
        if (data.rows?.length) await this.saveHours([this.hourRecord(ctx, station, date, data.rows, "variable", "current")], ctx);
      },
    };
  }

  private forecastTask(station: string, priority: number): Task {
    const dates = daysBetween(this.today, addDays(this.today, 7));
    return {
      key: `forecast:${station}`,
      channel: "forecast",
      priority,
      days: dates.map((d) => dayKey(station, d)),
      run: async (ctx) => {
        const data = await this.fetchJson<{ rows: WeatherRow[]; hourlyRows: WeatherRow[] }>(
          `/api/forecast?station=${station}`,
        );
        await this.saveDays(
          data.rows.filter((r) => r.date >= this.today).map((r) => this.dayRecord(ctx, station, r.date, r, "variable", "forecast")),
          ctx,
        );
        const byDate = new Map<string, WeatherRow[]>();
        for (const r of data.hourlyRows ?? []) {
          if (r.date < this.today) continue;
          byDate.set(r.date, [...(byDate.get(r.date) ?? []), r]);
        }
        // Observed hours (today) keep winning over forecast hours: decided hour by hour on save.
        const records = [...byDate].map(([date, rows]) => this.hourRecord(ctx, station, date, rows, "variable", "forecast"));
        await this.saveHours(records, ctx);
      },
    };
  }

  /**
   * 気象庁の予報の日ごとの値（予報の出典、2026-11-23）。日の記録には保存せず、getDay が予報の日に重ねる。
   * 失敗しても日の「取れなかった」にはしない（days: []）：Open-Meteo の値がそのまま出る。
   */
  private officialTask(station: string, priority: number): Task {
    return {
      key: `official:${station}`,
      channel: "forecast",
      priority,
      days: [],
      run: async (ctx) => {
        // まだ重ねていなければ、最後に取ったもの（端末の meta）を先に使う。取れればすぐ新しいものに替わる。
        if (!this.official.has(station)) {
          const kept = await this.storage.getMeta<{ at: number; days: OfficialDay[] }>(`official:${station}`).catch(() => undefined);
          if (ctx.gen !== this.gen || ctx.session !== this.session) return;
          // 今日から先の、値のある日だけ。日付が進んで全部が期限切れなら使わず、取得時刻も出さない（12/4 レビュー）。
          const live = (kept?.days ?? []).filter((d) => d.date >= this.today && hasOfficial(d));
          if (live.length && !this.official.has(station)) {
            this.official.set(station, new Map(live.map((d) => [d.date, d])));
            this.officialAt.set(station, kept!.at);
            this.emit();
          }
        }
        const data = await this.fetchJson<ForecastOfficialResponse>(`/api/forecast-official?station=${station}`);
        if (ctx.gen !== this.gen || ctx.session !== this.session) return;
        const days = data?.supported ? data.days : [];
        // 一時的に取れない（API が available: false：使える発表が1つも無い）ときは、最後に取れた有効な予報と元の取得時刻を残す
        // （12/4 16:30 のレビュー）。発表はあるのに値が無いのは、取り消しなどで有効な予報が無いので、残さない・保存からも消す
        // （12/4 17:01 のレビュー：前は両方を同じに扱い、取り消された予報を残していた）。値のある応答で無くなった日も戻さない。
        const valid = days.some((d) => hasOfficial(d));
        if (data?.supported && data.available === false && this.official.get(station)?.size) return;
        const at = this.now();
        // 取得時刻は、重ねる値があるときだけ（無いのに「◯時に取得」と知らせない）。
        if (valid) {
          this.officialAt.set(station, at);
          void this.storage.setMeta(`official:${station}`, { at, days }).catch(() => undefined);
        } else {
          this.officialAt.delete(station);
          if (data?.supported && data.available !== false) void this.storage.setMeta(`official:${station}`, { at, days: [] }).catch(() => undefined);
        }
        const old = this.official.get(station);
        const next = new Map(days.map((d) => [d.date, old?.get(d.date) && JSON.stringify(old.get(d.date)) === JSON.stringify(d) ? old.get(d.date)! : d]));
        const same = old && old.size === next.size && [...next].every(([d, v]) => old.get(d) === v);
        if (same) return;
        this.official.set(station, next);
        this.emit();
      },
    };
  }

  private currentTask(station: string, priority: number): Task {
    const date = this.today;
    return {
      key: `current:${station}`,
      channel: "jma",
      priority,
      days: [dayKey(station, date)],
      run: async (ctx) => {
        const data = await this.fetchJson<{ rows: WeatherRow[]; latest: WeatherRow | null }>(
          `/api/current?station=${station}`,
        );
        if (data.latest && ctx.session === this.session && ctx.gen === this.gen && !same(this.latest.get(station), data.latest)) {
          this.latest.set(station, data.latest);
          this.emit();
        }
        // Observed hours replace forecast hours; the forecast still lends solar radiation (AMeDAS has none).
        await this.saveHours([this.hourRecord(ctx, station, date, data.rows ?? [], "variable", "current")], ctx);
      },
    };
  }

  private hourlyTask(station: string, from: string, to: string, priority: number): Task {
    const dates = daysBetween(from, to);
    return {
      key: `hourly:${station}:${from}:${to}`,
      channel: "jma",
      priority,
      days: dates.map((d) => dayKey(station, d)),
      run: async (ctx) => {
        const data = await this.fetchJson<HourlyResponse>(`/api/hourly?station=${station}&from=${from}&to=${to}`);
        const records: HourRecord[] = [];
        let failed: string | null = null;
        for (const day of data.days) {
          const k = dayKey(station, day.date);
          const current = ctx.gen === this.gen && ctx.session === this.session;
          if (day.error) {
            if (current) this.errors.set("h:" + k, { message: day.error, at: this.now(), task: `hourly:${station}:${from}:${to}` });
            failed = day.error;
            continue;
          }
          const fixed = day.fixed && isFixedHourlyDay(day.date, day.rows, this.today);
          records.push(this.hourRecord(ctx, station, day.date, day.rows, fixed ? "fixed" : "variable", "jma"));
          if (current) this.fresh.add(`hour:${station}:${day.date}`);
        }
        await this.saveHours(records, ctx);
        if (failed) throw new Error(failed);
      },
    };
  }

  // ---- saving ----------------------------------------------------------------------------

  private dayRecord(ctx: RunContext, station: string, date: string, row: WeatherRow | null, kind: Kind, source: DayRecord["source"]): DayRecord {
    // 訂正の版は気象庁の表の写しだけに付ける（外部レビュー第4回 R4-02・再審査 R4R-03）。
    const rev = source === "jma" ? correctionRev(station, date, date, this.corrections) : 0;
    return { key: dayKey(station, date), station, date, row, kind, source, savedAt: this.now(), fetchedAt: ctx.at, ...(rev ? { rev } : {}) };
  }

  private hourRecord(ctx: RunContext, station: string, date: string, rows: WeatherRow[], kind: Kind, source: HourRecord["source"]): HourRecord {
    const rev = source === "jma" ? correctionRev(station, date, date, this.corrections) : 0;
    return { key: dayKey(station, date), station, date, rows, kind, source, savedAt: this.now(), fetchedAt: ctx.at, ...(rev ? { rev } : {}) };
  }

  /**
   * Every write goes through the 正本管理 rules (authority.ts): the record kept is decided from the
   * held one and the new one. Values that changed are saved and redrawn. When only the bookkeeping
   * the rules need changed (the correction version `rev`, the request times `fetchedAt`・`fetchedAtByOrigin`), the record
   * is saved without a redraw, keeping the shown values as they were (外部レビュー第4回・再審査 R4R-02：
   * 値だけを見ていたので、訂正の版が上がっても値が同じだと版 0 のまま残り、毎回取り直し、古い版への逆戻りの守りも効かなかった).
   * Results of requests made before the last 保存データを消去 are dropped.
   */
  /**
   * 保存の判定（正本管理）を、保存にある最新の記録と比べて行う。外部レビュー第6回 R6-02（保存済みでまだ読んでいない記録）、
   * 段階4 工程3 S4-T1（もう読んだ記録でも、別のタブがあとから頼んだ取得の値を保存していることがある）に加えて、
   * 第9回 R9-01（12/5）：最新を読む・判定する・書くを**同じ読み書きの取引の中で**行う（`mergeDays`・`mergeHours`）。読み直しと
   * 書き込みの間に別のタブが書いた新しい値を、先に読んだ古い記録で判定して上書きしないため。
   * 第9回 R9-02（12/5 渡辺さん、案A）：判定の元は保存にある記録だけ。保存に無いのは、別のタブが消去した・古い予報を片付けた・
   * まだ一度も保存していない、のどれかなので、こちらの記憶（消す前の値かもしれない）を混ぜない。記憶を元にするのは、保存に書くのを
   * 止めている（stopWriting）ときだけ（そのときは記憶が手元の最新）。古い予報は元にしない・確定は今の決まりで確かめ直す（hydrate と同じ）。
   * 消去の前に頼んだ取得の答えは捨てる（gen）。
   */
  private async saveRecords<R extends DayRecord | HourRecord>(
    records: R[],
    ctx: RunContext,
    k: {
      mem: Map<string, R>;
      looked: (key: string) => string;
      decide: (old: R | undefined, next: R) => R;
      obsolete: (r: R, today: string) => boolean;
      checked: (r: R, today: string) => R;
      values: (r: R) => unknown;
      withValues: (r: R, from: R) => R;
      merge: (rs: R[], decide: (stored: R | undefined, next: R) => Merged<R>) => Promise<R[]>;
    },
  ): Promise<void> {
    if (ctx.gen !== this.gen) return;
    for (const r of records) this.looked.add(k.looked(r.key));
    const differs = (a: R, b: R) => a.kind !== b.kind || a.source !== b.source || !same(k.values(a), k.values(b));
    let wrote = false;
    let kept: R[];
    if (this.writesStopped) kept = records.map((r) => k.decide(k.mem.get(r.key), r));
    else {
      kept = await k.merge(records, (stored, r) => {
        // 取引が始まる前に消去された（取引がどれだけ遅れても）：消去の前に頼んだ答えは書かない。
        if (ctx.gen !== this.gen) return { kept: stored ?? r, write: null };
        if (stored) this.seeRecord(stored);
        const base = stored && !k.obsolete(stored, this.today) ? k.checked(stored, this.today) : undefined;
        const next = k.decide(base, r);
        // 保存：保存にある記録から値か管理の情報が変わったら書く（管理の情報だけなら、値は保存のまま。R4R-02）。
        const write = !base || differs(base, next) ? next : bookkeepingChanged(base, next) ? k.withValues(next, base) : null;
        if (write) wrote = true;
        return { kept: write ?? base ?? next, write };
      });
      // 取引の間に消去された（取引は消去の前に始まっているので、書いた値は消去で消える）。記憶にも入れない。
      if (ctx.gen !== this.gen) return;
    }
    let shown = false;
    for (const next of kept) {
      // 画面：こちらの記憶から値が変わったら描き直す（別のタブが保存した値に合わせるときも）。
      const mem = k.mem.get(next.key);
      if (!mem || differs(mem, next)) {
        k.mem.set(next.key, next);
        shown = true;
      } else if (bookkeepingChanged(mem, next)) k.mem.set(next.key, k.withValues(next, mem));
    }
    if (shown) this.emit();
    if (wrote) await this.noteSaved();
  }

  private saveDays(records: DayRecord[], ctx: RunContext): Promise<void> {
    return this.saveRecords(records, ctx, {
      mem: this.days,
      looked: (key) => key,
      decide: decideDay,
      obsolete: obsoleteDay,
      checked: checkedDay,
      values: (r) => r.row,
      withValues: (r, from) => ({ ...r, row: from.row }),
      merge: (rs, decide) => this.storage.mergeDays(rs, decide),
    });
  }

  private saveHours(records: HourRecord[], ctx: RunContext): Promise<void> {
    return this.saveRecords(records, ctx, {
      mem: this.hours,
      looked: (key) => "h:" + key,
      decide: decideHours,
      obsolete: obsoleteHours,
      checked: checkedHours,
      values: (r) => r.rows,
      withValues: (r, from) => ({ ...r, rows: from.rows }),
      merge: (rs, decide) => this.storage.mergeHours(rs, decide),
    });
  }

  private async noteSaved(): Promise<void> {
    const at = this.now();
    if (!(await this.storage.getMeta<number>("firstSavedAt"))) await this.storage.setMeta("firstSavedAt", at);
    await this.storage.setMeta("lastSavedAt", at);
    // 最も新しい依頼の時刻を残す（開き直しても戻さない。S4-C1）。別のタブが先に大きい時刻を書いていれば小さくしない。
    // 読むのと書くのは同じ取引の中で（第9回 R9-03：別々だと、間に別のタブが書いた大きい時刻を小さい値で上書きしうる）。
    await this.storage.raiseMeta(LAST_AT_KEY, this.lastAt);
    if (this.localStore && !this.countTimer) {
      this.countTimer = this.setTimer(async () => {
        this.countTimer = null;
        const { days } = await this.storage.count();
        this.writeLocal(LAST_COUNT_KEY, String(days));
      }, 2_000);
    }
  }

  /** 記憶の中の古い予報を外す（すぐ済む。画面に出さないため）。 */
  private pruneMemory(): void {
    for (const [k, r] of this.days) if (obsoleteDay(r, this.today)) this.days.delete(k);
    for (const [k, r] of this.hours) if (obsoleteHours(r, this.today)) this.hours.delete(k);
  }

  /** 保存した古い予報の片付けを、少しあとに1回だけ（重ねて頼まれたら前の予約を取り消す）。 */
  private schedulePrune(): void {
    if (this.pruneTimer != null) this.clearTimer(this.pruneTimer);
    this.pruneTimer = this.setTimer(() => {
      this.pruneTimer = null;
      void this.pruneStored().catch(() => {
        // 次の起動でまた片付ける（片付けは補助で、画面は読み出しの判定で古い予報を出さない）
      });
    }, PRUNE_DELAY_MS);
  }

  /**
   * 保存した古い予報を消す。鍵の日付で候補を絞り、読んで判定し、**消す直前にもう一度**同じ判定をしてから消す
   * （deleteDaysIf・deleteHoursIf）。候補を選んでから消すまでの間に、同じ鍵へ気象庁の値が届いていれば消さない。
   * 判定の日付は、消す時点の today（日付が変わっていたら新しい日で判定する）。
   */
  async pruneStored(): Promise<{ days: number; hours: number }> {
    const t0 = performance.now();
    const today = this.today;
    const past = (k: string) => k.slice(k.indexOf("/") + 1) < today;
    const dayKeys = (await this.storage.getDays((await this.storage.allDayKeys()).filter(past))).filter((r) => obsoleteDay(r, today)).map((r) => r.key);
    const days = await this.storage.deleteDaysIf(dayKeys, (r) => obsoleteDay(r, this.today));
    const hourKeys = (await this.storage.getHours((await this.storage.allHourKeys()).filter(past))).filter((r) => obsoleteHours(r, today)).map((r) => r.key);
    const hours = await this.storage.deleteHoursIf(hourKeys, (r) => obsoleteHours(r, this.today));
    this.onTiming?.("prune", Math.round(performance.now() - t0));
    return { days, hours };
  }

  private emit(): void {
    if (this.holding) {
      this.dirty = true;
      return;
    }
    this.dirty = false;
    if (this.scheduled) return;
    this.scheduled = true;
    queueMicrotask(() => {
      this.scheduled = false;
      for (const fn of this.listeners) fn();
    });
  }
}

/** The bookkeeping the 正本管理 rules read changed (not the values): the correction version or the request time. */
function bookkeepingChanged(old: Pick<DayRecord, "rev" | "fetchedAt" | "fetchedAtByOrigin">, kept: Pick<DayRecord, "rev" | "fetchedAt" | "fetchedAtByOrigin">): boolean {
  return (old.rev ?? 0) !== (kept.rev ?? 0) || (old.fetchedAt ?? 0) !== (kept.fetchedAt ?? 0) || JSON.stringify(old.fetchedAtByOrigin ?? {}) !== JSON.stringify(kept.fetchedAtByOrigin ?? {});
}

/** Fill columns the JMA table has not published yet with AMeDAS values (正本管理: kept for callers). */
export function mergeRecent(base: WeatherRow | null, recent: WeatherRow): WeatherRow {
  return base ? fillFrom(base, "jma", recent, "amedas") : recent;
}

/** Observed hours replace forecast hours with the same hour; the forecast lends solar radiation. */
export function mergeHours(forecast: WeatherRow[], observed: WeatherRow[]): WeatherRow[] {
  const date = (observed[0] ?? forecast[0])?.date ?? "";
  const held: HourRecord = { key: "", station: "", date, rows: forecast, kind: "variable", source: "forecast", savedAt: 0 };
  const next: HourRecord = { ...held, rows: observed, source: "current" };
  return decideHours(held, next).rows;
}

// ---- what stored data is still worth (one rule for reading back and for pruning) ----------

/** A day kept only for its forecast, once the day is over: nothing left to show. */
export function obsoleteDay(r: Pick<DayRecord, "source" | "date">, today: string): boolean {
  return r.source === "forecast" && r.date < today;
}

/**
 * Hours of a past day kept only for the forecast: nothing left to show. アメダスの観測（source "current"）は残す：
 * 日付が変わっても、気象庁の時間別の表が出て時間ごとに置き換える（decideHours）まで、昨日の観測を出し続ける
 * （2026-12-01 0:03 渡辺さんの実機：日をまたいだ途端に昨日の時間ごとの気温が全部「—」になった。気象庁の表は
 * まだ出ておらず、アメダスの観測を先に捨てていたため）。
 */
export function obsoleteHours(r: Pick<HourRecord, "source" | "date">, today: string): boolean {
  return r.source === "forecast" && r.date < today;
}

/**
 * Stored "fixed" data is checked again by today's rule when read back: data saved under an older,
 * weaker rule (before hours were checked one by one) is treated as not fixed, so it is fetched again
 * and the 正本管理 rules decide.
 */
export function checkedDay(r: DayRecord, today: string): DayRecord {
  return r.kind === "fixed" && !(r.source === "jma" && isFixedDay(r.row, today)) ? { ...r, kind: "variable" } : r;
}

export function checkedHours(r: HourRecord, today: string): HourRecord {
  return r.kind === "fixed" && !(r.source === "jma" && isFixedHourlyDay(r.date, r.rows, today)) ? { ...r, kind: "variable" } : r;
}
