// 空気のひとことの状態：その日の空気で、ふだんと違うところだけ（決まりの由来は src/airVerdict.ts の頭）。文は shared/words/airVerdict.ts。
// - 黄砂（CAMS の日最大）・PM2.5（日平均）は、手前 30 日の同じ 1 日の値の 90% を超えた日。多い時は、1 時間値の目安を超えた時。
// - PM2.5 は、介良局の実測が 20 時間以上あり、介良局の 1 日のふだんがあれば実測で。そうでなければ CAMS で。
// - 見通しは、気象庁の黄砂観測の区分で 5km 未満の観測の時（予報は入れない）。
import type { AirHour, MeasuredHour } from "../airQuality";
import { dayValue, type Usual } from "../airUsual";
import type { WeatherRow } from "../types";
import { meets, TH } from "../weatherThresholds";
import { dustHighHours, type HourSpan, hourSpansOf, isMany } from "./airSummary";

export type AirFactState =
  /** 黄砂がふだんより多い日：日最大と、ふだんの目安、多い時。 */
  | { key: "dust"; max: number; usual: number; many: HourSpan[] }
  /** PM2.5 がふだんより多い日：日平均と、ふだんの目安、多い時。実測（時は「h時台」）か CAMS か。CAMS なら、途中まである実測の最後の時台。 */
  | { key: "pm"; by: "measured"; mean: number; usual: number; many: HourSpan[] }
  | { key: "pm"; by: "cams"; mean: number; usual: number; many: HourSpan[]; measuredTo: number | null }
  | { key: "vis"; under: number; hours: HourSpan[] };
export interface AirVerdictState {
  facts: AirFactState[];
  /** facts が無いとき：両方を比べられて違いが無い（same）か、比べる値がそろっていない（unknown）か。 */
  quiet: "same" | "unknown" | null;
}

/** 実測の 1 時間の始まり（「h時台」）。 */
const startOf = (h: MeasuredHour) => h.hour - 1;
/** 介良局の実測の、値のある最後の「時台」（無ければ null）。 */
const lastMeasured = (hours: MeasuredHour[]): number | null => hours.filter((h) => h.pm2_5 != null).map(startOf).sort((a, b) => b - a)[0] ?? null;

export function airVerdictOf(cams: { hours: AirHour[]; usual?: Usual } | null, measured: { hours: MeasuredHour[]; usual?: Usual } | null, visRows: WeatherRow[] | null): AirVerdictState {
  const facts: AirFactState[] = [];
  const ch = cams?.hours ?? [];
  const camsUsual = cams?.usual?.days;

  const dust = dayValue(ch.map((h) => h.dust), "max");
  const dustUsual = camsUsual?.dust?.p90;
  const dustOk = dust != null && dustUsual != null;
  if (dustOk && dust > dustUsual) facts.push({ key: "dust", max: dust, usual: dustUsual, many: hourSpansOf(dustHighHours(ch, cams?.usual)) });

  const mh = measured?.hours ?? [];
  const measMean = dayValue(mh.map((h) => h.pm2_5), "mean");
  const measUsual = measured?.usual?.days?.pm2_5?.p90;
  const byMeasured = measMean != null && measUsual != null;
  const mean = byMeasured ? measMean : dayValue(ch.map((h) => h.pm2_5), "mean");
  const usual = byMeasured ? measUsual : camsUsual?.pm2_5?.p90;
  const pmOk = mean != null && usual != null;
  if (pmOk && mean > usual) {
    if (byMeasured) facts.push({ key: "pm", by: "measured", mean, usual, many: hourSpansOf(mh.filter((h) => isMany(h.pm2_5, measured?.usual?.items?.pm2_5)).map(startOf)) });
    else facts.push({ key: "pm", by: "cams", mean, usual, many: hourSpansOf(ch.filter((h) => isMany(h.pm2_5, cams?.usual?.items?.pm2_5)).map((h) => h.h)), measuredTo: lastMeasured(mh) });
  }

  const low = (visRows ?? []).filter((r) => r.type === "actual" && typeof r.visibility === "number" && meets(TH.visPoor, r.visibility) && r.n >= 0 && r.n < 24).map((r) => r.n);
  if (low.length) facts.push({ key: "vis", under: TH.visPoor.value, hours: hourSpansOf(low) });
  return { facts, quiet: facts.length ? null : pmOk && dustOk ? "same" : "unknown" };
}
