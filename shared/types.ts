// Shapes exchanged between the Worker and the app.

export type Quality = "normal" | "partial" | "insufficient" | "none" | "missing";

export interface Station {
  precNo: number;
  blockNo: string;
  name: string;
  prefecture: string;
  lat: [number, number];
  lon: [number, number];
}

/** One day (daily tables) or one hour (hourly tables) of JMA values. */
export interface WeatherRow {
  date: string;
  /** Day of month for daily rows, hour 1-24 for hourly rows. */
  n: number;
  type: "actual" | "forecast";
  provider: string;
  raw: Record<string, string>;
  quality: Record<string, Quality>;
  /** Columns that exist in the table but had no value yet (not yet published). */
  unpublished?: string[];
  /**
   * 取得元の表にあった数の列（気象庁の表だけ。12/6 外部審査 7-3）。列が無い欄も、値なし・元の文字は空になる（R4-08）ので、
   * 「列はあるが空欄（夜の日射など）」と「列が無い」を、行の形では見分けられない。これで見分ける。無い行（古い保存行・ほかの取得元）は「分からない」。
   */
  columns?: string[];
  provisional?: boolean;
  [field: string]: unknown;
}

export interface DailyMonthResponse {
  station: string;
  month: string;
  rows: WeatherRow[];
  /** Every day of the month is fixed and will not change. */
  fixed: boolean;
  source: string | null;
  fetchedAt: string;
}

export interface HourlyDay {
  date: string;
  rows: WeatherRow[];
  fixed: boolean;
  error?: string;
}

export interface HourlyResponse {
  station: string;
  days: HourlyDay[];
  fetchedAt: string;
}

export interface ApiError {
  error: string;
}

/** 値が無いわけの種類（言葉と説明は shared/availability.ts の NO_VALUE）。WPE の結果の型（shared/wpe/types.ts）も使う。 */
export type NoValueWhy = "outside" | "gone" | "absent" | "pending" | "failed" | "partial" | "undetermined" | "unobserved";
