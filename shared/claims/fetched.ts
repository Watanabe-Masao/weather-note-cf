// 状態：記録・予報の届き具合（読み込み中・取れなかった・無い・ある）。店の記録からどれかを決めるのは src/data/dayStates.ts、文は shared/words/fetched.ts。

/** 1 日の状態（S-03）：loading＝まだ読み込んでいない、failed＝取得に失敗、none＝記録・予報が無い（範囲の外も）、ready＝ある。 */
export type OneState = "loading" | "failed" | "none" | "ready";

/** 値が無いときの、何が・どう無いか。future は今日より先の日（記録でなく予報）。 */
export interface Missing {
  state: "failed" | "none";
  what: "day" | "hours";
  future: boolean;
}
/** 読み込み中とある日は null（読み込み中は骨組みや「…」のまま）。 */
export const missingOf = (state: OneState, what: Missing["what"], future: boolean): Missing | null => (state === "failed" || state === "none" ? { state, what, future } : null);

/** ひと目のグラフに描く値が無いとき：読み込み中・届き具合のわけ・記録はあるがその項目の値が無い。 */
export type ChartEmpty = { kind: "loading" } | { kind: "missing"; of: Missing } | { kind: "noValue"; air: boolean };
export function chartEmptyOf(state: OneState, future: boolean, air: boolean): ChartEmpty {
  if (state === "loading") return { kind: "loading" };
  const of = missingOf(state, "hours", future);
  return of ? { kind: "missing", of } : { kind: "noValue", air };
}

/** 空気（CAMS）の値が無いとき：取れなかった・届いたが値が無い・読み込み中。 */
export type AirMiss = "failed" | "noValue" | "loading";
export const airMissOf = (failed: boolean, arrived: boolean): AirMiss => (failed ? "failed" : arrived ? "noValue" : "loading");

/** 肌感の欄に値が無いとき：この先の日・中心がまだ決まらない・読み込み中・履歴不足。 */
export type ComfortMiss = "later" | "unknownCentre" | "loading" | "shortHistory";

/** 天気の印が無い時刻のわけ：番号は届いたがまだ確かめていない・欠測（×）・欠測または未観測の記号（///）・空欄。 */
export type WxMiss = { kind: "codes"; codes: readonly string[] } | { kind: "absent" | "unobserved" | "blank" };
