// 1 日の値の出どころの種類と、その言葉（表・日ごと・要約・今日のページで同じ）。比べる表の中にあると、今日のページが表ごと読むので分けた（12/25）。
import type { WeatherStore } from "../data/store";
import { sourceKindOf, type SourceTag } from "../../shared/claims/source";
import { sourceKindWord, sourceTag, sourceTitle } from "../sourceTag";

export function kindLabel(store: WeatherStore | null, station: string, date: string) {
  const day = store?.getDay(station, date);
  if (day?.state !== "ready" || !day.row) return "";
  // The source only (one meaning per row, src/sourceTag.ts): the rain chance has its own row under 降水.
  return sourceTag(day.row, day.kind);
}

/** 表の列の出どころ：「予報」「観測」の言葉で、細かい種類と説明は title と札の説明（ⓘ）に（12/18 初見の予行）。 */
export function KindWord({ tag }: { tag: SourceTag | "" }) {
  return tag ? <span title={sourceTitle(tag)}>{sourceKindWord(sourceKindOf(tag))}</span> : null;
}
