// 変数の登録（WPE、外部レビュー ER-02・ER-05、2026-12-01）：系列が「何の値か」を持つ。演算は細かさだけでなく、
// 変数の時間の意味（瞬間・区間の合計・区間の平均・区間の最大・最小・円周量）と打ち切りで、受け付けるかを決める。
// 例：12時の気温（瞬間）と 12時までの1時間降水量（区間の合計）は、どちらも 1時間ごとだが、同じ演算に渡してよいとは限らない。
// from は、その値を作る取得のコード（adapter・正規化）。取得の仕様を変えたら spec を上げ、影響する演算を依存の図で辿る（ER-05）。
// 単位は画面の物差し（src/dayDetail.ts の MEASURED）と同じで、試験が見張る（test/wpe/vars.test.ts）。

/** 時間の意味。 */
export type VarKind = "instant" | "sum" | "mean" | "max" | "min" | "circular";
/** 観測・予報・推定（体感の推定など）。 */
export type VarOrigin = "obs" | "fc" | "est" | "obs+fc";

export interface VarDef {
  id: string;
  label: string;
  unit: string;
  kind: VarKind;
  grain: "10m" | "1h" | "1d";
  origin: VarOrigin;
  /** 打ち切り（D-06）：この数で止まる（視程の 20km＝それより遠くも 20）。 */
  censoredAt?: { atLeast?: number; below?: number };
  /** 取得の仕様の版。取得や正規化の意味を変えたら上げる。 */
  spec: number;
  /** その値を作る取得・正規化のコード。 */
  from: readonly string[];
}

const DAILY = ["worker/src/jma-tables.ts", "src/data/store.ts"];
const HOURLY = ["worker/src/jma-tables.ts", "worker/src/amedas.ts", "worker/src/open-meteo.ts", "src/data/store.ts", "src/dayDetail.ts"];

export const VARS: readonly VarDef[] = [
  { id: "day.max", label: "日最高気温", unit: "℃", kind: "max", grain: "1d", origin: "obs", spec: 1, from: DAILY },
  { id: "day.min", label: "日最低気温", unit: "℃", kind: "min", grain: "1d", origin: "obs", spec: 1, from: DAILY },
  { id: "day.temp", label: "日平均気温", unit: "℃", kind: "mean", grain: "1d", origin: "obs", spec: 1, from: DAILY },
  { id: "hour.temp", label: "気温（毎時）", unit: "℃", kind: "instant", grain: "1h", origin: "obs+fc", spec: 1, from: HOURLY },
  { id: "hour.rain", label: "降水量（前1時間）", unit: "mm", kind: "sum", grain: "1h", origin: "obs+fc", spec: 1, from: HOURLY },
  { id: "hour.snow", label: "降雪（前1時間）", unit: "cm", kind: "sum", grain: "1h", origin: "obs+fc", spec: 1, from: HOURLY },
  { id: "hour.probability", label: "降水確率", unit: "%", kind: "instant", grain: "1h", origin: "fc", spec: 1, from: HOURLY },
  { id: "hour.humidity", label: "湿度（毎時）", unit: "%", kind: "instant", grain: "1h", origin: "obs+fc", spec: 1, from: HOURLY },
  { id: "hour.visibility", label: "視程（毎時）", unit: "km", kind: "instant", grain: "1h", origin: "obs+fc", censoredAt: { atLeast: 20 }, spec: 1, from: HOURLY },
  { id: "hour.wind", label: "風速（前10分平均、毎時）", unit: "m/s", kind: "mean", grain: "1h", origin: "obs+fc", spec: 1, from: HOURLY },
  { id: "hour.radiation", label: "全天日射量（前1時間）", unit: "MJ/㎡", kind: "sum", grain: "1h", origin: "obs+fc", spec: 1, from: HOURLY },
  { id: "hour.sun", label: "日照時間（前1時間）", unit: "h", kind: "sum", grain: "1h", origin: "obs+fc", spec: 1, from: HOURLY },
  { id: "hour.pressure", label: "気圧（毎時）", unit: "hPa", kind: "instant", grain: "1h", origin: "obs+fc", spec: 1, from: HOURLY },
  { id: "hour.feel", label: "肌感（推定、毎時）", unit: "肌感", kind: "instant", grain: "1h", origin: "est", spec: 1, from: [...HOURLY, "src/core"] },
  { id: "hour.direction", label: "風向（毎時）", unit: "°", kind: "circular", grain: "1h", origin: "obs+fc", spec: 1, from: HOURLY },
];

export const varOf = (id: string): VarDef | undefined => VARS.find((v) => v.id === id);
