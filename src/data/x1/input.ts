// X1 PR 5a：端末が店から、前後の日との比べの材料（shared/x1/near.ts X1Input）を作る。比べに要る時間の行は、比べの側が自分で頼む（D2）。
// 画面の文はまだこの材料を読まない（PR 5b で dayFlow が読む）。
import { useEffect } from "react";
import { sidesWanted, sideKey, type X1Input } from "../../../shared/x1/near";
import { question } from "../../../shared/x1/question";
import type { Got } from "../../../shared/x1/types";
import { Priority } from "../plan";
import type { WeatherStore } from "../store";
import { sideValue } from "./compare";

/** 時間の行の頼みの持ち主の名前の頭（部品ごとに 1 つ：x1:day・x1:card。部品どうしで頼みを消し合わない）。 */
export const X1_OWNER = "x1:";

/** 比べに時間の行が要る日（1〜T 時の最高を作る日）。 */
export const x1HourDates = (station: string, seen: string, today: string, now: number): string[] =>
  sidesWanted(station, seen, today, now)
    .filter((s) => s.ask === "T")
    .map((s) => s.date);

/**
 * 見ている日の比べに要る時間の行を頼む（D2）。部品が消えたら頼みを取り下げる。時が変わると T と要る日が変わるので、時ごとに頼み直す。
 * 頼みは後回しの順（Priority.Prefetch）：見ている日の表の読み込みを先にする（12/17 #1130 で、先に取りに行くと画面の操作が抜けた。rd-23）。
 */
export function useX1Hours(store: WeatherStore | null, part: string, station: string, seen: string, today: string, hour: number): void {
  useEffect(() => {
    if (!store) return;
    const owner = `${X1_OWNER}${part}`;
    store.wantHours(station, x1HourDates(station, seen, today, Date.now()), Priority.Prefetch, owner);
    return () => store.wantHours(station, [], Priority.Prefetch, owner);
  }, [store, part, station, seen, today, hour]);
}

/** 店の材料から、比べの材料を作る。読み取りの時点は now。 */
export function x1InputOf(store: WeatherStore, station: string, seen: string, today: string, now: number): X1Input {
  const sides = new Map<string, Got>();
  const questions = ([-7, -1, 1, 7] as const).map((off) => question(station, seen, off, today, now));
  for (const { date, ask } of sidesWanted(station, seen, today, now)) {
    const q = questions.find((x) => (x.later === date || x.earlier === date) && (ask === "F" ? x.how === "forecast" : ask === "T" ? x.quantity.q === "upToT" : x.how === "observed" && x.quantity.q === "day"));
    if (!q) continue;
    const raw = store.rawDay(station, date);
    const h = store.getHours(station, date);
    const hours = { state: h.state, rows: h.rows, coming: store.hoursComing(station, date), requested: store.hoursAskedBy(X1_OWNER, station, date) };
    sides.set(sideKey(date, ask), sideValue(q, date, today, { raw: { state: raw.state, rec: raw.rec }, official: store.officialDay(station, date), hours, liveAt: raw.liveAt }, now));
  }
  return { station, now, readAt: now, sides };
}
