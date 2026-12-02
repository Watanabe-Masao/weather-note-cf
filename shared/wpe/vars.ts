// 変数の意味と、取得の仕様（WPE、外部レビュー 12/1 ER-02・ER-05、12/2 第2回 R2-01・R2-02）。
//
// 2つを別の型にする（R2-01）：
//   Variable       … 物理量の意味：id・標準の単位・値の性質・時間の意味・細かさ・物理的な範囲。取得元が変わっても変わらない。
//   SourceContract … 取得・提供の仕様：取得元・取得する項目（変数）・時間の区切り・品質と打ち切りの仕様・版・取得のコード。
//                    視程の 20km 止めは、視程という物理量ではなく、提供元（視程計の上限）の仕様。
// 観測・予報・推定の別は、変数ではなく系列の性質（Series.origin）。
//
// 値の性質と時間の意味は別の軸（R2-02）：風向は「円周量」で、時間の意味は「瞬間」（毎時の正時の前10分の代表）。
// 演算は2つの軸それぞれで受け付けるものを持つ（op.ts）。新しい気象要素を足しても、型を増やさない。
//
// 単位は画面の物差し（src/dayDetail.ts の MEASURED）と同じで、試験が見張る（test/wpe/meaning.test.ts）。
// 取得のコード（SourceContract.code）は、影響をたどる道具（test/wpe/impact.ts）と、未登録の取得経路の見張りが読む。

import type { Quality } from "../types";

/** 値の数学的な性質。 */
export type ValueNature = "continuous" | "circular" | "category";
/** 時間の意味（その値がどの時間の何か）。 */
export type TimeMeaning = "instant" | "sum" | "mean" | "max" | "min";
/** 系列の細かさ。 */
export type Grain = "10m" | "1h" | "1d";

export interface Variable {
  id: string;
  label: string;
  /** 標準の単位。 */
  unit: string;
  nature: ValueNature;
  time: TimeMeaning;
  grain: Grain;
  /** 物理的に取り得る範囲（打ち切りの区間を切る、R2-03）。書かない端は無い。 */
  range?: { min?: number; max?: number };
}

/**
 * 打ち切りの向き（R2-03）：境界を含むかを名前で分ける。
 *   atLeast 以上（[v, …)）・above より上（(v, …)）・atMost 以下（(…, v]）・below 未満（(…, v)）
 */
export type Bound = "atLeast" | "above" | "atMost" | "below";

/** 取得の仕様の1つの項目：どの変数を、どの欄から、どう止まるか。 */
export interface SourceItem {
  var: string;
  /** 提供元の欄の名前（取得のコードが読む物）。 */
  field: string;
  /** 打ち切り：提供元がこの数で止める（視程計の 20km：それより遠くも 20）。 */
  censored?: { bound: Bound; at: number };
}

/** 取得のコードの役割（R2 第2回 5章①：正本の選び方・欠測の補い方の変更も、下流への影響として出す）。 */
export interface SourceCode {
  /** 外へ取りに行くコード（取得の入口）。 */
  entry: readonly string[];
  /** 提供元の形を行（WeatherRow）に直すコード。 */
  normalize: readonly string[];
  /** 正本の選び方・欠測の補い方（複数の取得元から1つを選ぶ・埋める）。 */
  select?: readonly string[];
}

export interface SourceContract {
  id: string;
  label: string;
  /** 提供元（src/sourceTag.ts と同じ言葉）。 */
  provider: string;
  grain: Grain;
  items: readonly SourceItem[];
  /** 提供元が付ける品質の印のうち、この取得で出てくるもの。 */
  quality: readonly Quality[];
  /** 取得の仕様の版。取得の項目・単位・区切り・打ち切り・品質の扱いを変えたら上げる。 */
  spec: number;
  code: SourceCode;
}

export const VARS: readonly Variable[] = [
  { id: "day.max", label: "日最高気温", unit: "℃", nature: "continuous", time: "max", grain: "1d" },
  { id: "day.min", label: "日最低気温", unit: "℃", nature: "continuous", time: "min", grain: "1d" },
  { id: "day.temp", label: "日平均気温", unit: "℃", nature: "continuous", time: "mean", grain: "1d" },
  { id: "hour.temp", label: "気温（毎時）", unit: "℃", nature: "continuous", time: "instant", grain: "1h" },
  { id: "hour.rain", label: "降水量（前1時間）", unit: "mm", nature: "continuous", time: "sum", grain: "1h", range: { min: 0 } },
  { id: "hour.snow", label: "降雪（前1時間）", unit: "cm", nature: "continuous", time: "sum", grain: "1h", range: { min: 0 } },
  { id: "hour.probability", label: "降水確率", unit: "%", nature: "continuous", time: "instant", grain: "1h", range: { min: 0, max: 100 } },
  { id: "hour.humidity", label: "湿度（毎時）", unit: "%", nature: "continuous", time: "instant", grain: "1h", range: { min: 0, max: 100 } },
  { id: "hour.visibility", label: "視程（毎時）", unit: "km", nature: "continuous", time: "instant", grain: "1h", range: { min: 0 } },
  { id: "hour.wind", label: "風速（前10分平均、毎時）", unit: "m/s", nature: "continuous", time: "mean", grain: "1h", range: { min: 0 } },
  { id: "hour.radiation", label: "全天日射量（前1時間）", unit: "MJ/㎡", nature: "continuous", time: "sum", grain: "1h", range: { min: 0 } },
  { id: "hour.sun", label: "日照時間（前1時間）", unit: "h", nature: "continuous", time: "sum", grain: "1h", range: { min: 0, max: 1 } },
  { id: "hour.pressure", label: "気圧（毎時）", unit: "hPa", nature: "continuous", time: "instant", grain: "1h" },
  { id: "hour.feel", label: "肌感（推定、毎時）", unit: "肌感", nature: "continuous", time: "instant", grain: "1h" },
  { id: "hour.direction", label: "風向（毎時）", unit: "°", nature: "circular", time: "instant", grain: "1h", range: { min: 0, max: 360 } },
];

export const varOf = (id: string): Variable | undefined => VARS.find((v) => v.id === id);

// 正本の選び方・欠測の補い方（取得元をまたぐ）。どの取得元の値も、ここを通って画面と演算に届く。
const SELECT = ["src/data/store.ts", "src/data/authority.ts"];
const HOURLY_ITEMS = (fields: Record<string, string>, extra: SourceItem[] = []): SourceItem[] => [...Object.entries(fields).map(([v, field]) => ({ var: v, field })), ...extra];

export const SOURCES: readonly SourceContract[] = [
  {
    id: "jma.daily",
    label: "気象庁 過去の気象データ（日別値）",
    provider: "JMA",
    grain: "1d",
    items: [
      { var: "day.max", field: "最高気温" },
      { var: "day.min", field: "最低気温" },
      { var: "day.temp", field: "平均気温" },
    ],
    quality: ["normal", "partial", "insufficient", "none"],
    spec: 1,
    code: { entry: ["worker/src/jma-tables.ts"], normalize: ["worker/src/jma-tables.ts"], select: SELECT },
  },
  {
    id: "jma.hourly",
    label: "気象庁 過去の気象データ（時別値）",
    provider: "JMA",
    grain: "1h",
    items: HOURLY_ITEMS(
      { "hour.temp": "気温", "hour.rain": "降水量", "hour.snow": "降雪", "hour.humidity": "湿度", "hour.wind": "風速", "hour.radiation": "全天日射量", "hour.sun": "日照時間", "hour.pressure": "海面気圧", "hour.direction": "風向" },
      [{ var: "hour.visibility", field: "視程", censored: { bound: "atLeast", at: 20 } }],
    ),
    quality: ["normal", "partial", "insufficient", "none"],
    spec: 1,
    code: { entry: ["worker/src/jma-tables.ts"], normalize: ["worker/src/jma-tables.ts"], select: SELECT },
  },
  {
    id: "jma.amedas",
    label: "気象庁 アメダス（最新の観測、直近2日の速報）",
    provider: "JMA-amedas",
    grain: "1h",
    items: HOURLY_ITEMS(
      { "hour.temp": "temp", "hour.rain": "precipitation1h", "hour.humidity": "humidity", "hour.wind": "wind", "hour.sun": "sun1h", "hour.pressure": "normalPressure", "hour.direction": "windDirection" },
      [{ var: "hour.visibility", field: "visibility", censored: { bound: "atLeast", at: 20 } }],
    ),
    quality: ["normal", "partial"],
    spec: 1,
    code: { entry: ["worker/src/amedas.ts"], normalize: ["worker/src/amedas.ts"], select: SELECT },
  },
  {
    id: "open-meteo",
    label: "Open-Meteo（予報・補完）",
    provider: "Open-Meteo",
    grain: "1h",
    items: HOURLY_ITEMS({
      "hour.temp": "temperature_2m",
      "hour.rain": "precipitation",
      "hour.snow": "snowfall",
      "hour.probability": "precipitation_probability",
      "hour.humidity": "relative_humidity_2m",
      "hour.wind": "wind_speed_10m",
      "hour.radiation": "shortwave_radiation",
      "hour.sun": "sunshine_duration",
      "hour.pressure": "pressure_msl",
      "hour.direction": "wind_direction_10m",
    }, [{ var: "hour.visibility", field: "visibility", censored: { bound: "atLeast", at: 20 } }]), // 観測にそろえて 20 で止める（open-meteo.ts）
    quality: ["normal"],
    spec: 1,
    code: { entry: ["worker/src/open-meteo.ts"], normalize: ["worker/src/open-meteo.ts", "src/dayDetail.ts"], select: SELECT },
  },
  {
    id: "estimate.feel",
    label: "肌感の推定（自前の計算）",
    provider: "estimate",
    grain: "1h",
    items: [{ var: "hour.feel", field: "feel" }],
    quality: ["normal"],
    spec: 1,
    code: { entry: [], normalize: ["src/core", "src/dayDetail.ts"], select: SELECT },
  },
];

export const sourceOf = (id: string): SourceContract | undefined => SOURCES.find((s) => s.id === id);

/** 変数を出す取得元。 */
export const sourcesOf = (varId: string): SourceContract[] => SOURCES.filter((s) => s.items.some((i) => i.var === varId));

/** 取得元の打ち切りの仕様（取得元を書かなければ、その変数を出すどれかの取得元のもの）。 */
export function censorOf(varId: string, source?: string): SourceItem["censored"] | undefined {
  const items = (source ? SOURCES.filter((s) => s.id === source) : SOURCES).flatMap((s) => s.items.filter((i) => i.var === varId && i.censored));
  return items[0]?.censored;
}

/** 取得元の、すべての取得のコード（役割を問わず）。 */
export const codeOf = (s: SourceContract): string[] => [...new Set([...s.code.entry, ...s.code.normalize, ...(s.code.select ?? [])])];
