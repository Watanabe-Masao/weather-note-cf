// 主張：寒暖差・最大風速・最大瞬間風速の、この月のここまでの中の順位（12/28 渡辺さんの札「この順で全部進める」の 3 番目。記事から出た型の候補）。
// 画面にはつながない（毎日の記事の材料が使う）。最高・最低・日照の順位は、WPE の演算 standing.rank が言う。
// 決まり（何が壊れるか、から）：
//   - 数えるのは月の 1 日からこの日まで。後の日は渡さない（渡されたら断る）。
//   - 値の無い日が 1 日でもあれば、何番目とは言わない（その日が上だったかもしれない）。
//   - 同じ値は同じ順位で、並んだ日数を返す。
import { daysBetween } from "../dates";
import { ranksOf } from "../wpe/ops/standing";
import { type DayValue, type RankList, topOf } from "./recentRank";

export type MonthTopItem = "range" | "windMax" | "gust";
export type MonthTopClaim = ({ kind: "ok"; item: MonthTopItem; from: string; date: string; v: number } & RankList) | { kind: "none"; why: "noValue" | "gap" };
/** valueOf：その日の値（見せる桁にそろえた物。無ければ null）。 */
export function monthTopOf(x: { date: string; item: MonthTopItem; valueOf: (date: string) => number | null }): MonthTopClaim {
  const v = x.valueOf(x.date);
  if (v === null) return { kind: "none", why: "noValue" };
  const from = `${x.date.slice(0, 7)}-01`;
  const days: DayValue[] = [];
  for (const d of daysBetween(from, x.date)) {
    const got = x.valueOf(d);
    if (got === null) return { kind: "none", why: "gap" };
    days.push([d, got]);
  }
  const { high, low, same } = ranksOf(days.map(([, y]) => y), v);
  return { kind: "ok", item: x.item, from, date: x.date, v, n: days.length, high, low, same: same - 1, top: topOf(days) };
}
