// 今冬のいちばん低い最低気温との比べ（言葉の成立条件の共通仕様 第 3 版 10.4）の入力を、店の行から作る（順 8：画面へつなぐ）。
// 主張は正本（dayValueClaim・periodLowDiffClaim）が作る。ここは店から行と日を集めて渡すだけで、値を比べない・数え直さない。
// 期間は今冬の始まりから対象の日の前の日まで（seasonLowFrame）。冬でなければ言葉の条件（season.winter）が止める。
import { dayValueClaim } from "../../../shared/claims/day";
import { keyed } from "../../../shared/claims/keyText";
import { PERIOD_LOW_MEANING, periodLowDiffClaim, seasonLowFrame } from "../../../shared/claims/periodLow";
import { daysBetween } from "../../../shared/dates";
import type { MinLowInput } from "../../../shared/words/minLow";
import { aggregateOf } from "../../../shared/wpe/publicPeriod";
import { aggDayOf } from "../../bandRow";
import type { WeatherStore } from "../../data/store";

/** 対象の日の比べに要る日（今冬の始まり〜対象の日）。 */
export function minLowDates(date: string): string[] {
  const f = seasonLowFrame(date);
  return daysBetween(f.from, date);
}

/** 対象の日の最低と今冬のいちばん低い最低の比べの入力。読み込み中なら "loading"、対象の日の行が無ければ null。 */
export function minLowInputOf(store: WeatherStore, station: string, date: string): MinLowInput | "loading" | null {
  const dates = minLowDates(date);
  if (dates.some((d) => store.getDay(station, d).state === "empty")) return "loading";
  const row = store.getDay(station, date).row ?? null;
  if (!row) return null;
  const before = dates.filter((d) => d < date);
  if (!before.length) return null; // 今冬の始まりの日は比べる日が無い
  const days = before.map((d) => aggDayOf(store, station, d, store.getDay(station, d).row ?? null));
  return keyed(periodLowDiffClaim({ target: dayValueClaim(row, station, "min"), place: station, days }));
}

/** 今日と昨日の比べに要る日（昨日の比べの日は今日の分に含まれる。今冬の始まりの日の昨日は前の季節なので、冬の条件が止める）。 */
export const minLowNeed = (today: string): string[] => minLowDates(today);

/**
 * 今冬の線（札の図、12/19 渡辺さん「伝えたいことが主役」）：期間の日ごとの値は、比べと同じ入口・同じ日々（aggregateOf の period.lowestMin）が
 * 使った値（Finding.evidence）だけ。使わなかった日は null（線を切る）。最後に対象の日の見せる値（主張の pairA）。ここで値を選び直さない。
 */
export function winterLineOf(store: WeatherStore, station: string, date: string, input: MinLowInput): (number | null)[] | null {
  const dates = minLowDates(date).filter((d) => d < date);
  const target = input.claim.conds.pairA;
  if (!dates.length || typeof target !== "number") return null;
  const days = dates.map((d) => aggDayOf(store, station, d, store.getDay(station, d).row ?? null));
  const a = aggregateOf(PERIOD_LOW_MEANING, station, days, seasonLowFrame(date));
  const f = a.result && "finding" in a.result ? a.result.finding : undefined;
  if (!a.answer.ok || !f) return null;
  const used = new Map(f.evidence.map((e) => [e.t, e.v]));
  return [...dates.map((d) => used.get(d) ?? null), target];
}
