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
  /**
   * 値の対象時間（分、第3回 R3-04）：60＝前1時間の積算・平均、10＝前10分の平均、0＝その時刻の瞬間の値。
   * サンプリングの間隔（grain）とは別：毎時に取る「前10分の平均風速」は grain 1h・period 10。
   */
  period: number;
  /** 時刻の意味（第3回 R3-04）：end＝値の対象区間の終わり（気象庁の時別値・アメダスと同じ：12時の降水量は 11〜12時）。 */
  stamp: "end";
  /** 物理的に取り得る範囲（打ち切りの区間を切る、R2-03）。書かない端は無い。 */
  range?: { min?: number; max?: number };
  /** 許容範囲（高知の観測としてあり得る幅）。取得の契約の試験が、行に直した値をこれで確かめる（単位の取り違えを止める、R2 承認の注意①）。 */
  plausible: { min: number; max: number };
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
  /**
   * 換算（docs/engineering-principles.md「解析の取得の決まり」）：提供元の値が、変数と同じ量を別の単位・時間の意味で持つとき。
   * 換算は契約に書き、1か所で1回だけ（`factor` を掛ける。厳密に同じ量になる換算だけ。意味が違えば別の変数）。場所は `at`：
   *   - "row"：取得のコードが行に直すときに換算する（行の欄 `row` は、もう変数の単位。画面も同じ欄を読む）。
   *   - "series"：行は提供元の値のまま `row` の欄に持ち、系列に入れるときに shared/wpe/series.ts の valOfItem が換算する。
   * `unit`・`time` は提供元の単位と時間の意味、`ref` はその根拠（提供元の文書。確かめられなかったことは「未確認」と書く）。
   */
  convert?: { at: "row" | "series"; row: string; unit: string; time: TimeMeaning; factor: number; ref: string };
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
  /** 取得のコードが読むが、WPE の変数にしていない欄（天気・露点・突風 …）。読む欄が増えたのに契約に無ければ試験が落とす。 */
  others: readonly string[];
  /** 提供元が付ける品質の印のうち、この取得で出てくるもの。 */
  quality: readonly Quality[];
  /** 取得の仕様の版。取得の項目・単位・区切り・打ち切り・品質の扱いを変えたら上げる。 */
  spec: number;
  /** 取りに行く URL に必ず入る指定（単位など。値の範囲だけでは見逃す取り違えを止める：Open-Meteo の風速を m/s で）。 */
  request?: readonly string[];
  code: SourceCode;
}

export const VARS: readonly Variable[] = [
  { id: "day.max", label: "日最高気温", unit: "℃", nature: "continuous", time: "max", grain: "1d", period: 1440, stamp: "end", plausible: { min: -20, max: 45 } },
  { id: "day.min", label: "日最低気温", unit: "℃", nature: "continuous", time: "min", grain: "1d", period: 1440, stamp: "end", plausible: { min: -20, max: 45 } },
  { id: "day.temp", label: "日平均気温", unit: "℃", nature: "continuous", time: "mean", grain: "1d", period: 1440, stamp: "end", plausible: { min: -20, max: 45 } },
  // 日の降水量・日照時間（WPE M6 Phase 7 P0c：月・年の合計と日数の材料）。負にならない量（range.min 0）なので、欠けのある合計は下限にできる
  { id: "day.rain", label: "日降水量", unit: "mm", nature: "continuous", time: "sum", grain: "1d", period: 1440, stamp: "end", range: { min: 0 }, plausible: { min: 0, max: 1000 } },
  { id: "day.sun", label: "日照時間（日）", unit: "h", nature: "continuous", time: "sum", grain: "1d", period: 1440, stamp: "end", range: { min: 0 }, plausible: { min: 0, max: 24 } },
  { id: "hour.temp", label: "気温（毎時）", unit: "℃", nature: "continuous", time: "instant", grain: "1h", period: 0, stamp: "end", plausible: { min: -20, max: 45 } },
  { id: "hour.rain", label: "降水量（前1時間）", unit: "mm", nature: "continuous", time: "sum", grain: "1h", period: 60, stamp: "end", range: { min: 0 }, plausible: { min: 0, max: 200 } },
  { id: "hour.snow", label: "降雪（前1時間）", unit: "cm", nature: "continuous", time: "sum", grain: "1h", period: 60, stamp: "end", range: { min: 0 }, plausible: { min: 0, max: 100 } },
  { id: "hour.probability", label: "降水確率", unit: "%", nature: "continuous", time: "instant", grain: "1h", period: 0, stamp: "end", range: { min: 0, max: 100 }, plausible: { min: 0, max: 100 } },
  { id: "hour.humidity", label: "湿度（毎時）", unit: "%", nature: "continuous", time: "instant", grain: "1h", period: 0, stamp: "end", range: { min: 0, max: 100 }, plausible: { min: 0, max: 100 } },
  { id: "hour.visibility", label: "視程（毎時）", unit: "km", nature: "continuous", time: "instant", grain: "1h", period: 0, stamp: "end", range: { min: 0 }, plausible: { min: 0, max: 100 } },
  { id: "hour.wind", label: "風速（前10分平均、毎時）", unit: "m/s", nature: "continuous", time: "mean", grain: "1h", period: 10, stamp: "end", range: { min: 0 }, plausible: { min: 0, max: 80 } },
  { id: "hour.radiation", label: "全天日射量（前1時間）", unit: "MJ/㎡", nature: "continuous", time: "sum", grain: "1h", period: 60, stamp: "end", range: { min: 0 }, plausible: { min: 0, max: 5 } },
  { id: "hour.sun", label: "日照時間（前1時間）", unit: "h", nature: "continuous", time: "sum", grain: "1h", period: 60, stamp: "end", range: { min: 0, max: 1 }, plausible: { min: 0, max: 1 } },
  { id: "hour.pressure", label: "気圧（毎時）", unit: "hPa", nature: "continuous", time: "instant", grain: "1h", period: 0, stamp: "end", plausible: { min: 870, max: 1090 } },
  { id: "hour.feel", label: "肌感（推定、毎時）", unit: "肌感", nature: "continuous", time: "instant", grain: "1h", period: 0, stamp: "end", plausible: { min: -10, max: 10 } },
  { id: "hour.direction", label: "風向（毎時）", unit: "°", nature: "circular", time: "instant", grain: "1h", period: 10, stamp: "end", range: { min: 0, max: 360 }, plausible: { min: 0, max: 360 } },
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
    // 欄は行の名前（表の見出しは worker/src/jma-tables.ts の parseTable が見出しの文字で探す）。
    items: [
      { var: "day.max", field: "max" },
      { var: "day.min", field: "min" },
      { var: "day.temp", field: "temp" },
      { var: "day.rain", field: "rain" },
      { var: "day.sun", field: "sun" },
    ],
    others: ["humidity", "humidityMin", "wind", "windMax", "gust", "pressure", "rainHour", "snow", "snowDepth", "dayWeather", "nightWeather"],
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
      { "hour.temp": "temp", "hour.rain": "rain", "hour.snow": "snow", "hour.humidity": "humidity", "hour.wind": "wind", "hour.radiation": "radiation", "hour.sun": "sun", "hour.pressure": "pressure", "hour.direction": "direction" },
      [{ var: "hour.visibility", field: "visibility", censored: { bound: "atLeast", at: 20 } }],
    ),
    others: ["dew", "snowDepth", "weather"],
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
      { "hour.temp": "temp", "hour.rain": "precipitation1h", "hour.humidity": "humidity", "hour.wind": "wind", "hour.sun": "sun1h", "hour.pressure": "normalPressure" },
      [{
        var: "hour.direction",
        field: "windDirection",
        // 16方位の区分の中心の角度にする（0 は静穏で角度なし、calm）。区分を角度にした代表値を、同じ量（hour.direction）として扱う（12/7 渡辺さん承認、決まりの 2）。
        convert: { at: "row", row: "direction", unit: "16方位の番号（1 北北東 … 16 北）", time: "instant", factor: 22.5, ref: "気象庁アメダスの JSON の風向（16方位の番号）。公開の仕様書は無く未確認（worker/src/amedas.ts）" },
      }, {
        var: "hour.visibility",
        field: "visibility",
        censored: { bound: "atLeast", at: 20 },
        convert: { at: "row", row: "visibility", unit: "m", time: "instant", factor: 1 / 1000, ref: "気象庁アメダスの JSON の視程（m）。公開の仕様書は無く未確認（値 20000 と視程計の上限 約20 km が合う。worker/src/amedas.ts）" },
      }],
    ),
    // 天気の番号（日の最高・最低・24時間の降水は、日別の速報 jma.amedas.daily）。
    others: ["weather"],
    quality: ["normal", "partial"],
    spec: 2, // 2：視程の換算（m→km）を契約に書いた（12/6）
    code: { entry: ["worker/src/amedas.ts"], normalize: ["worker/src/amedas.ts"], select: SELECT },
  },
  {
    // 直近2日の日別の速報（気象庁の日別の表が出るまで）：アメダスの10分値から、日の最高・最低（その日の終わりの記録）と平均を作る。
    // 気温の立ち位置の順位にも入るので、日の変数の取得元として登録する（12/2 渡辺さん）。
    id: "jma.amedas.daily",
    label: "気象庁 アメダス（直近2日の日別の速報）",
    provider: "JMA-recent",
    grain: "1d",
    items: [
      { var: "day.max", field: "maxTemp" },
      { var: "day.min", field: "minTemp" },
      { var: "day.temp", field: "temp" },
    ],
    others: ["precipitation24h"],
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
      "hour.pressure": "pressure_msl",
      "hour.direction": "wind_direction_10m",
    }, [
      {
        var: "hour.sun",
        field: "sunshine_duration",
        convert: { at: "row", row: "sun", unit: "s", time: "sum", factor: 1 / 3600, ref: "Open-Meteo の文書：sunshine_duration は秒（日別・15分ごとの表。時別の表には記載が無く、時別の単位は未確認。値の上限 3600 と合う）" },
      },
      {
        var: "hour.visibility",
        field: "visibility",
        censored: { bound: "atLeast", at: 20 }, // 観測にそろえて 20 で止める（open-meteo.ts）
        // 換算のあと 0.1 km に丸めている（open-meteo.ts の normalizeForecast。数の正本 N2 とずれる：記録して保留）
        convert: { at: "row", row: "visibility", unit: "m", time: "instant", factor: 1 / 1000, ref: "Open-Meteo の文書：visibility は「Instant」、meters（2026-12-06 確認）" },
      },
      // 日射（12/6 渡辺さん「変数は1つ・換算を契約に」）：前1時間の平均 W/m² × 3600 s ÷ 10⁶ ＝ 前1時間の積算 MJ/㎡（気象庁の時別と同じ量・同じ区間）。
      // 行は W/m² のまま solar に入る（体感の推定・日の合計の予報の道が読む）。系列にするときだけ換算する。
      {
        var: "hour.radiation",
        field: "shortwave_radiation",
        convert: { at: "series", row: "solar", unit: "W/㎡", time: "mean", factor: 3600 / 1e6, ref: "Open-Meteo Forecast API の文書：shortwave_radiation は「Preceding hour mean」、W/m²（2026-12-06 確認）" },
      },
    ]),
    others: ["wind_gusts_10m", "cloud_cover", "cloud_cover_low", "cloud_cover_mid", "cloud_cover_high"],
    quality: ["normal"],
    spec: 2, // 2：日射を hour.radiation として契約に入れ、日照・視程の換算を契約に書いた（12/6）
    // 風速は m/s で受け取る（既定は km/h）。値の範囲では km/h の取り違えを見逃すので、URL の指定で確かめる。
    request: ["wind_speed_unit=ms", "timezone=Asia%2FTokyo"],
    code: { entry: ["worker/src/open-meteo.ts"], normalize: ["worker/src/open-meteo.ts", "src/dayDetail.ts"], select: SELECT },
  },
  {
    id: "estimate.feel",
    label: "肌感の推定（自前の計算）",
    provider: "estimate",
    grain: "1h",
    items: [{ var: "hour.feel", field: "feel" }],
    others: [],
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
