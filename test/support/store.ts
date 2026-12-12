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
  /** 取った時刻（ms）。必ず書く。null なら取った時刻が分からない日（集計の入口は使わない）。 */
  fetchedAt: number | null;
  /** 日付ごとの時間の行（無ければ時間の記録は empty）。 */
  hours?: Readonly<Record<string, readonly WeatherRow[]>>;
  /** 時間の行がこれから届くか（時間帯で絞ったときの読み込み中）。無ければ false。 */
  hoursComing?: boolean;
}

/** 偽物の保存の層を作る。getDay・getHours・hoursComing と、何もしない wantDay・wantHours・subscribe を持つ。 */
export function fakeStore(spec: FakeStoreSpec): WeatherStore {
  if (!["fixed", "variable"].includes(spec.kind)) throw new Error(`fakeStore(): kind は "fixed" か "variable" を必ず書く（今は ${String(spec.kind)}）`);
  if (spec.fetchedAt !== null && typeof spec.fetchedAt !== "number") throw new Error("fakeStore(): fetchedAt を必ず書く（分からない日は null）");
  if (!["ready", "empty", "error", "outside"].includes(spec.other)) throw new Error(`fakeStore(): other を必ず書く（今は ${String(spec.other)}）`);
  const at = spec.fetchedAt === null ? {} : { fetchedAt: spec.fetchedAt };
  const stateOf = (d: string): DayState => spec.states?.[d] ?? (d in spec.days ? "ready" : spec.other);
  return {
    getDay: (_station: string, date: string) => {
      const state = stateOf(date);
      return { date, state, row: state === "ready" ? (spec.days[date] ?? null) : null, kind: state === "ready" ? spec.kind : null, ...(state === "ready" ? at : {}) };
    },
    getHours: (_station: string, date: string) => {
      const rows = spec.hours?.[date];
      return rows ? { date, state: "ready", rows: [...rows], kind: spec.kind, ...at } : { date, state: "empty", rows: [], kind: null };
    },
    hoursComing: () => spec.hoursComing ?? false,
    wantDay: () => {},
    wantHours: () => {},
    subscribe: () => () => {},
  } as unknown as WeatherStore;
}

/** 行の並びから days を作る（行の date で引く。null の行は飛ばす）。 */
export const daysOf = (rows: readonly (WeatherRow | null)[]): Record<string, WeatherRow | null> => Object.fromEntries(rows.filter((r): r is WeatherRow => r != null).map((r) => [r.date, r]));
