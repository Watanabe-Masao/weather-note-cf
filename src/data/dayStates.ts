// 日の記録の状態の数え方（全体レビュー S-02・S-03・FH-01）：読み込み中・取れなかった・記録が無い・そろった、を分ける。
// 保存の層の決まり（store.ts の DayView）：empty＝まだ読み込んでいない、ready で row が null＝提供元に記録が無い、error＝直近の取得に失敗、
// outside＝範囲の外（読み込まない）。「読み込み中」と言ってよいのは empty の日だけ（失敗・記録なしを読み込み中と言わない）。
import { whyMissing } from "../../shared/availability";
import type { OneState } from "../../shared/claims/fetched";
import type { UnknownWhy } from "../../shared/claims/types";
import { claimWhyName } from "../../shared/claims/why";
import type { WeatherStore } from "./store";

export function dayStateOf(store: WeatherStore | null, station: string, date: string): OneState {
  const v = store?.getDay(station, date);
  if (!v || v.state === "empty") return "loading";
  if (v.state === "error") return "failed";
  return v.state === "ready" && v.row ? "ready" : "none";
}

/** 時間ごとの状態：まだ届いていなくても、この先も届かない日（hoursComing が false）は読み込み中にしない（EventSheet・HourCompare と同じ見方）。 */
export function hoursStateOf(store: WeatherStore | null, station: string, date: string): OneState {
  const h = store?.getHours(station, date);
  if (!h || !store) return "loading";
  if (h.state === "error") return "failed";
  if (h.state === "empty") return store.hoursComing(station, date) ? "loading" : "none";
  return h.state === "ready" && h.rows.length ? "ready" : "none";
}

/**
 * 時間ごとの記録から作る値（ひと目の札の気圧・見通しなど）が無いわけ（状態の見せ方 S9、12/12 渡辺さん J1）。
 * 読み込み中は loading。それ以外は無いわけの正本（whyMissing）の名前（取得失敗・欠測・観測値なし・判定できない・対象外）。
 * 前は「値なし」で、無いわけを言っていなかった。
 */
export function hoursFieldWhy(store: WeatherStore | null, station: string, date: string, field: string, today: string): UnknownWhy {
  const state = hoursStateOf(store, station, date);
  if (state === "loading") return "loading";
  const day = store?.getDay(station, date);
  const h = store?.getHours(station, date);
  const why = whyMissing({
    field,
    date,
    station,
    state: day?.state ?? "empty",
    // この先も届かない日（hoursStateOf が none）は、行の無い日として正本に渡す（読み込み中にしない）。
    hoursState: state === "failed" ? "error" : "ready",
    rows: h?.state === "ready" ? h.rows : [],
    hourly: true,
    forecast: date > today,
  });
  return why ?? "loading";
}
/** そのわけの名前（「欠測」「読み込み中」など）。 */
export const hoursFieldWord = (store: WeatherStore | null, station: string, date: string, field: string, today: string): string => claimWhyName(hoursFieldWhy(store, station, date, field, today));
