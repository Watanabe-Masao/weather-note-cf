// 試験用の保存の層（WeatherStore）の偽物の共通の作り手（docs/test-quality.md「試験の層」、12/12 段1 rd-1e）。
// 画面の部品や集計（statsOf・pairsOf・weekValue など）は、日の行だけでなく「読み込み中か・取れなかったか・確定か・いつ取ったか」で
// 答えを変える。だから、その 4 つは既定を持たない。毎回必ず書く（天気のデータの作り手の type・provider と同じ考え方）。
import type { WeatherRow } from "../../shared/types";
import type { WeatherStore } from "../../src/data/store";

/** 日の状態：ready（読めた。行が無ければ記録が無い）・empty（読み込み中）・error（取れなかった）・outside（範囲の外）。 */
export type DayState = "ready" | "empty" | "error" | "outside";

export interface FakeStoreSpec {
  /** 日付ごとの日の行。ここに無い日付は other の状態になる。 */
  days: Readonly<Record<string, WeatherRow | null>>;
  /** 日付ごとの状態の上書き（無ければ、days にある日は ready）。 */
  states?: Readonly<Record<string, DayState>>;
  /** days に無い日付の状態（必ず書く：記録の無い ready か、読み込み中の empty か、取れなかった error か）。 */
  other: DayState;
  /** 確定（fixed）か、変わりうる（variable）か。必ず書く。 */
  kind: "fixed" | "variable";
  /** 取った時刻（ms）。必ず書く。null なら取った時刻が分からない日（集計の入口は使わない）。日付ごとに変えるときは関数（例：その日の 3 日後）。 */
  fetchedAt: number | null | ((date: string) => number);
  /** 日付ごとの時間の行（無ければ時間の記録は empty）。 */
  hours?: Readonly<Record<string, readonly WeatherRow[]>>;
  /** 時間の行がこれから届くか（時間帯で絞ったときの読み込み中）。無ければ false。 */
  hoursComing?: boolean;
  /** 日付ごとの時間の値の状態の上書き（取れなかった error・読み込み中 empty）。 */
  hourStates?: Readonly<Record<string, "error" | "empty">>;
  /** 時間の記録の確定か（無ければ kind と同じ）。日の記録と時間の記録の確定が違うときを試す（12/15 意味の鍵の再審査 R12）。 */
  hoursKind?: "fixed" | "variable";
  /** 気象庁の予報の、日付ごとの値（X1：重ねる前の材料。無ければ null）。 */
  official?: Readonly<Record<string, unknown>>;
  /** 比べの側（X1）が時間の行を頼んだ日（無ければ、どの日も頼んでいない）。 */
  hoursAsked?: readonly string[];
  /** 今日の観測を取り直して成功した時刻（X1 の D1。無ければ null）。 */
  liveAt?: number | null;
  /** いちばん新しい 10 分ごとの観測（store.getLatest）。無ければ null。 */
  latest?: WeatherRow | null;
}

/** 偽物の保存の層を作る。getDay・getHours・hoursComing・rawDay・officialDay・hoursAskedBy と、何もしない wantDay・wantHours・subscribe を持つ。 */
export function fakeStore(spec: FakeStoreSpec): WeatherStore {
  if (!["fixed", "variable"].includes(spec.kind)) throw new Error(`fakeStore(): kind は "fixed" か "variable" を必ず書く（今は ${String(spec.kind)}）`);
  if (spec.fetchedAt !== null && typeof spec.fetchedAt !== "number" && typeof spec.fetchedAt !== "function") throw new Error("fakeStore(): fetchedAt を必ず書く（分からない日は null）");
  if (!["ready", "empty", "error", "outside"].includes(spec.other)) throw new Error(`fakeStore(): other を必ず書く（今は ${String(spec.other)}）`);
  const f = spec.fetchedAt;
  const at = (d: string) => (f === null ? {} : { fetchedAt: typeof f === "function" ? f(d) : f });
  const stateOf = (d: string): DayState => spec.states?.[d] ?? (d in spec.days ? "ready" : spec.other);
  return {
    getDay: (_station: string, date: string) => {
      const state = stateOf(date);
      return { date, state, row: state === "ready" ? (spec.days[date] ?? null) : null, kind: state === "ready" ? spec.kind : null, ...(state === "ready" ? at(date) : {}) };
    },
    getHours: (_station: string, date: string) => {
      const hs = spec.hourStates?.[date];
      if (hs) return { date, state: hs, rows: [], kind: null };
      const rows = spec.hours?.[date];
      return rows ? { date, state: "ready", rows: [...rows], kind: spec.hoursKind ?? spec.kind, ...at(date) } : { date, state: "empty", rows: [], kind: null };
    },
    hoursComing: () => spec.hoursComing ?? false,
    // 重ねる前の日の記録（X1）：偽物の日の行は、もともと重ねていない行として扱う。
    rawDay: (_station: string, date: string) => {
      const state = stateOf(date);
      const row = state === "ready" ? (spec.days[date] ?? null) : null;
      return { state, rec: state === "ready" ? { row, kind: spec.kind, source: row?.type === "forecast" ? "forecast" : "jma", ...at(date) } : null, liveAt: spec.liveAt ?? null };
    },
    officialDay: (_station: string, date: string) => spec.official?.[date] ?? null,
    hoursAskedBy: (_prefix: string, _station: string, date: string) => (spec.hoursAsked ?? []).includes(date),
    getLatest: () => spec.latest ?? null,
    wantDay: () => {},
    wantHours: () => {},
    subscribe: () => () => {},
  } as unknown as WeatherStore;
}

/** 行の並びから days を作る（行の date で引く。null の行は飛ばす）。 */
export const daysOf = (rows: readonly (WeatherRow | null)[]): Record<string, WeatherRow | null> => Object.fromEntries(rows.filter((r): r is WeatherRow => r != null).map((r) => [r.date, r]));

/**
 * 部品を描く試験の店（12/14 段2 の試験の見直し A：前は test/support/renderPart.ts に既定つきの 2 つ目の作り手があった）。
 * 確定か・取った時刻・行の無い日の状態は、呼ぶ所で必ず渡す（下の FIXED などを名前で選ぶ）。日の行・時間の行・状態の上書きは前と同じ並び。
 */
export function storeWith(
  spec: Pick<FakeStoreSpec, "kind" | "fetchedAt" | "other">,
  rows: Readonly<Record<string, WeatherRow>>,
  hours: Readonly<Record<string, readonly WeatherRow[]>> = {},
  opt: { days?: Readonly<Record<string, "error" | "empty">>; hourStates?: Readonly<Record<string, "error" | "empty">>; hoursComing?: boolean; hoursAsked?: readonly string[] } = {},
): WeatherStore {
  const states = Object.fromEntries(Object.entries(opt.days ?? {}).map(([d, s]) => [d, s] as const));
  const base = fakeStore({ days: rows, states, other: spec.other, kind: spec.kind, fetchedAt: spec.fetchedAt, hours, hourStates: opt.hourStates, hoursComing: opt.hoursComing, hoursAsked: opt.hoursAsked }) as unknown as Record<string, unknown>;
  // 部品はほかの呼び出し（prefetch・getLatest など）もする。描く試験では何もしない（取りに行かない）。
  const noop = () => undefined;
  return new Proxy(base, { get: (o, k: string) => (k in o ? o[k] : noop) }) as unknown as WeatherStore;
}

const DAY = 86_400_000;
/** 確定した行。取った時刻はその日の 3 日後（日本の日付の終わり＝UTC 15 時から）。行の無い日は「記録が無い」。 */
export const FIXED = { kind: "fixed", fetchedAt: (d: string) => Date.parse(`${d}T15:00:00Z`) + 3 * DAY, other: "ready" } as const satisfies Pick<FakeStoreSpec, "kind" | "fetchedAt" | "other">;
/** 変わりうる行（確定前）。取った時刻はその日の終わり。行の無い日は「記録が無い」。 */
export const VARIABLE = { kind: "variable", fetchedAt: (d: string) => Date.parse(`${d}T15:00:00Z`), other: "ready" } as const satisfies Pick<FakeStoreSpec, "kind" | "fetchedAt" | "other">;
