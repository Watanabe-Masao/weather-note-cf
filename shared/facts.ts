// 状態の層へ渡す事実の、小さな型。状態を作る関数が受け取ってよいのは、取得した値の型と、ここにある物だけ（test/layers の state.facts）。
// 線の値・真偽・状態の名前は、事実ではないのでここに足さない：線は状態の層の側が持つ。

/** 日本時間の日（YYYY-MM-DD）。 */
export type Day = string;
/** 観測地点の番号（shared/stations.json の blockNo）。 */
export type StationId = string;
/** 時刻（1970 年からのミリ秒）。今の時刻は呼ぶ側から渡す。 */
export type Clock = number;

/** 今日ここまでの観測の最高。まだ無ければ null。 */
export interface SoFarMax {
  soFar: number | null;
}
/** 待っている台風の知らせの 1 行（本番の表 typhoon_notify_log）。number は台風の番号（2632 など）。 */
export interface TyphoonWaiting {
  number: string;
  kind: string;
  found_at: Clock;
  detail: string;
}
