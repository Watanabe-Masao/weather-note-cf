// 日の記録の状態の数え方（全体レビュー S-02・S-03・FH-01）：読み込み中・取れなかった・記録が無い・そろった、を分ける。
// 保存の層の決まり（store.ts の DayView）：empty＝まだ読み込んでいない、ready で row が null＝提供元に記録が無い、error＝直近の取得に失敗、
// outside＝範囲の外（読み込まない）。「読み込み中」と言ってよいのは empty の日だけ（失敗・記録なしを読み込み中と言わない）。
import { NO_VALUE, whyMissing } from "../../shared/availability";
import type { WeatherStore } from "./store";

export interface DayStateCounts {
  /** まだ読み込んでいない日。 */
  loading: number;
  /** 直近の取得に失敗した日。 */
  failed: number;
  /** 読み込んだが、提供元に記録が無い日（範囲の外も含む）。 */
  none: number;
  /** 記録のある日。 */
  ready: number;
}

export function dayStateCounts(store: WeatherStore | null, station: string, days: readonly string[]): DayStateCounts {
  const c: DayStateCounts = { loading: 0, failed: 0, none: 0, ready: 0 };
  for (const d of days) {
    const v = store?.getDay(station, d);
    if (!v || v.state === "empty") c.loading++;
    else if (v.state === "error") c.failed++;
    else if (v.state === "ready" && v.row) c.ready++;
    else c.none++;
  }
  return c;
}

/** 状態の 1 行（年・月の概要の下）：読み込み中があれば読み込み中だけを言い、終わってから取れなかった日・記録の無い日を言う。何も無ければ null。 */
export function dayStateNote(c: DayStateCounts, total: number): string | null {
  if (c.loading > 0) return `記録を読み込んでいます（${total - c.loading}/${total}日）。`;
  // 言い方（12/12 渡辺さん J2・行の無い日）：取れなかった日は「取れなかった」、行の無い日は「記録が見つからない」（無いとは言い切らない：判定できない、S-05）。
  const parts = [c.failed ? `取れなかった日 ${c.failed}日` : "", c.none ? `記録が見つからない日 ${c.none}日` : ""].filter(Boolean);
  return parts.length ? `${parts.join("・")}があります（欠けとして数えています）。` : null;
}

/** 1 日の状態（S-03）：loading＝まだ読み込んでいない、failed＝取得に失敗、none＝記録・予報が無い（範囲の外も）、ready＝ある。 */
export type OneState = "loading" | "failed" | "none" | "ready";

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

/** 値の無いときの言い方（読み込み中は null：骨組みや「…」のまま）。future は今日より先の日（記録でなく予報）。 */
export function missingText(state: OneState, what: "day" | "hours", future: boolean): string | null {
  const thing = what === "day" ? (future ? "この日の予報" : "この日の記録") : future ? "時間ごとの予報" : "時間ごとの値";
  // 12/12 渡辺さん：取得失敗の文は「取れませんでした」（J2）。行の無い過ぎた日は無いと言い切らず「見つかりません」（正本 whyMissing の判定できない、S-05）。
  // 先の日（予報）で行が無いのは予報の範囲の外（対象外）なので「ありません」のまま。
  if (state === "failed") return `${thing}を取れませんでした`;
  if (state === "none") return future ? `${thing}はありません` : `${thing}が見つかりません（まだ出ていないのか、観測していないのかは分かりません）`;
  return null;
}

/**
 * 時間ごとの記録から作る値（ひと目の札の気圧・見通しなど）が無いときの短い言い方（状態の見せ方 S9、12/12 渡辺さん J1）。
 * 読み込み中は「読み込み中」。それ以外は無いわけの正本（whyMissing）の名前（取得失敗・欠測・観測値なし・判定できない・対象外）。
 * 前は「値なし」で、無いわけを言っていなかった。
 */
export function hoursFieldWord(store: WeatherStore | null, station: string, date: string, field: string, today: string): string {
  const state = hoursStateOf(store, station, date);
  if (state === "loading") return "読み込み中";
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
  return why ? NO_VALUE[why].label : "読み込み中";
}
