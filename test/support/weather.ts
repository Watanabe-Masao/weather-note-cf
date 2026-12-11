// 試験用の天気のデータの共通の作り手（docs/test-quality.md「試験の層」、12/12 渡辺さん）。
// 「観測か予報か（type）」と「どこの値か（provider）」は既定を持たない。毎回必ず書く
// （既定があると、全部の試験の前提を黙って決めてしまうため）。ほかの欄も、書いたものだけが入る。
import type { Quality, WeatherRow } from "../../shared/types";

export type Kind = WeatherRow["type"];
export interface RowSpec {
  date: string;
  /** 日の行は日、時間の行は 1〜24 */
  n: number;
  type: Kind;
  provider: string;
  quality?: Record<string, Quality>;
  provisional?: boolean;
  [field: string]: unknown;
}

/** 行を 1 つ作る。type・provider は必須（既定なし） */
export const row = (spec: RowSpec): WeatherRow => ({ raw: {}, quality: {}, ...spec }) as WeatherRow;

/** 1 日の時間の行（1〜24 時）。値は時刻ごとの関数で。type・provider は必須 */
export const hours = (date: string, base: Omit<RowSpec, "date" | "n">, value: (n: number) => Record<string, unknown> = () => ({})): WeatherRow[] =>
  Array.from({ length: 24 }, (_, i) => row({ ...base, date, n: i + 1, ...value(i + 1) }));

// ---- 変種を作る道具（もとの行は変えない） ----
/** その欄を欠けにする（null） */
export const missing = (r: WeatherRow, field: string): WeatherRow => ({ ...r, [field]: null });
/** その欄を資料不足（気象庁の「]」）にする。値は残す */
export const insufficient = (r: WeatherRow, field: string): WeatherRow => ({ ...r, quality: { ...r.quality, [field]: "insufficient" } });

// ---- 日付の束（固定の値。計算で作らない） ----
export const LEAP_DAYS = ["2024-02-29", "2028-02-29"] as const;
export const MONTH_ENDS = ["2026-01-31", "2026-02-28", "2028-02-29", "2026-04-30", "2026-12-31"] as const;
export const YEAR_EDGES = [["2026-12-31", "2027-01-01"]] as const;
/** 日本時間の日付の境目（UTC で前の日の 15 時） */
export const JST_EDGES = [
  { utc: "2026-12-11T14:59:59Z", jst: "2026-12-11" },
  { utc: "2026-12-11T15:00:00Z", jst: "2026-12-12" },
  { utc: "2026-12-11T15:00:01Z", jst: "2026-12-12" },
] as const;
/** 欠けとして扱う値（0 は欠けではない） */
export const MISSING_VALUES = [null, undefined, Number.NaN, Number.POSITIVE_INFINITY] as const;
