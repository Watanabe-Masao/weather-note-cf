// 並べるの読み取り・まとめ・期間の図が要る日を、取得の置き場（store）に頼む。表は見えている列だけを頼むので（src/app/useStoreNeeds.ts）、
// 並べた日の全部は、全体の中の位置を言う面を開いている間だけ、あとの順で頼む。閉じたら取り下げる。
import { useEffect } from "react";
import { dayStateOf, hoursStateOf } from "../../data/dayStates";
import { Priority } from "../../data/plan";
import type { WeatherStore } from "../../data/store";

export function useLineDays(store: WeatherStore | null, station: string, days: readonly string[], hours = false, tag = "line-all") {
  const key = days.join();
  useEffect(() => {
    if (!store) return;
    const want = (list: string[]) => {
      store.prefetch(station, list, tag, Priority.Behind);
      store.wantHours(station, hours ? list : [], Priority.Prefetch, tag);
    };
    want(key ? key.split(",") : []);
    return () => want([]);
  }, [store, station, key, hours, tag]);
}

/** 並べた日のうち、まだ読み込んでいる日と、読めなかった日の数。読み込んでいる間は順位も平均も言わない（途中の数で言い切らない）。 */
export function lineWait(store: WeatherStore | null, station: string, days: readonly string[], hours = false): { waiting: number; failed: number } {
  const states = days.map((d) => {
    const day = dayStateOf(store, station, d);
    return day === "ready" && hours ? hoursStateOf(store, station, d) : day;
  });
  return { waiting: states.filter((s) => s === "loading").length, failed: states.filter((s) => s === "failed").length };
}
