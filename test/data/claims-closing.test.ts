// 0 時の締めの前の速報（12/16 渡辺さん、段3 中の決まり①）：前の日の 24 時の観測（締め）がまだ無いと、worker/src/amedas.ts aggregateRecentDay は
// 最高・最低を 10 分ごとの観測から作り、品質を partial にする。気象庁の日の最高・最低は、10 分ごとより細かい観測の極値なので、
// 10 分ごとの観測の最高は日の最高の「少なくとも」、最低は「これ以下」。前は確定の値（fixed）として 1 日の最高・最低と同じ意味にしていた。
// 気象庁の表の「)」（準正常値、jma-tables.ts でも partial）は気象庁が出した日の値なので、確定のまま。答えは手で書いた。
import { describe, expect, it } from "vitest";
import { closingPending, dayValueClaim } from "../../shared/claims/day";
import { dayFlow } from "../../shared/insights/day";
import type { WeatherRow } from "../../shared/types";
import { aggregateRecentDay, type PointData } from "../../worker/src/amedas";
import { claimValueText } from "../../src/claimWords";

const ST = "47893";
const D = "2026-12-15";
/** 12/15 の 10 分ごとの観測（0:10〜23:50）。気温は 3〜12.4。24 時の締め（12/16 00:00）はまだ無い。 */
const ten = (): PointData => {
  const out: PointData = {};
  for (let m = 10; m < 24 * 60; m += 10) {
    const hh = String(Math.floor(m / 60)).padStart(2, "0");
    const mm = String(m % 60).padStart(2, "0");
    const t = m === 14 * 60 ? 12.4 : m === 6 * 60 ? 3 : 8;
    out[`20261215${hh}${mm}00`] = { temp: [t, 0], precipitation1h: [0, 0], sun1h: [0, 0] };
  }
  return out;
};
const closing = { temp: [7, 0], maxTemp: [12.6, 0], minTemp: [2.8, 0], precipitation24h: [0, 0], sun1h: [0, 0] };

describe("締めの前の速報の最高・最低は区間（最高は下限、最低は上限）", () => {
  const early = aggregateRecentDay(ten(), D).daily;
  it("入力の形：締めが無いと最高・最低は 10 分ごとの観測から、品質は partial", () => {
    expect([early.max, early.min, early.quality.max, early.quality.min, early.provider]).toEqual([12.4, 3, "partial", "partial", "JMA-recent"]);
  });
  it("最高は下限・最低は上限。観測の保証のまま（予報・今日ここまでの印は付かない）", () => {
    const c = (k: "max" | "min") => dayValueClaim(early, ST, k);
    expect([c("max").value.kind, c("min").value.kind, c("max").guarantee, c("max").marks, c("max").key.def]).toEqual(["lower", "upper", "observed", {}, "day.max"]);
  });
  it("画面の文字：最高は「少なくとも 12.4」、最低は「3.0以下」（12/16 上限の言い方。確定の数の形で言わない）", () => {
    expect([claimValueText(dayValueClaim(early, ST, "max"), 1), claimValueText(dayValueClaim(early, ST, "min"), 1)]).toEqual(["少なくとも 12.4", "3.0以下"]);
  });
  it("締めが来たら、気象庁の日の最高・最低（12.6・2.8）で確定", () => {
    const done = aggregateRecentDay({ ...ten(), "20261216000000": closing }, D).daily;
    expect([done.max, done.min, dayValueClaim(done, ST, "max").value.kind, dayValueClaim(done, ST, "min").value.kind]).toEqual([12.6, 2.8, "fixed", "fixed"]);
  });
  it("気象庁の表の「)」（準正常値）は確定のまま", () => {
    const table = { date: D, n: 15, type: "actual", provider: "JMA", raw: { max: "12.6 )" }, quality: { max: "partial", min: "partial" }, max: 12.6, min: 2.8, rain: 0 } as unknown as WeatherRow;
    expect([dayValueClaim(table, ST, "max").value.kind, dayValueClaim(table, ST, "min").value.kind]).toEqual(["fixed", "fixed"]);
  });
});

// 12/16 外部の点検 S2：締めの観測の極値が無いときは、144 点そろっていても確定にしない。最高と最低は別々に見る。差・順位に使わない。
describe("締めの観測に極値が無いとき・片方だけのとき（S2）", () => {
  const noExtremes = { temp: [7, 0], precipitation24h: [0, 0], sun1h: [0, 0] };
  it("締めの観測はあるのに最高・最低が無い：144 点でも partial（下限・上限）", () => {
    const d = aggregateRecentDay({ ...ten(), "20261216000000": noExtremes }, D).daily;
    expect([d.max, d.min, d.quality.max, d.quality.min, dayValueClaim(d, ST, "max").value.kind, dayValueClaim(d, ST, "min").value.kind]).toEqual([12.4, 3, "partial", "partial", "lower", "upper"]);
  });
  it("最高だけ締めにある：最高は確定、最低は上限のまま", () => {
    const d = aggregateRecentDay({ ...ten(), "20261216000000": { ...noExtremes, maxTemp: [12.6, 0] } }, D).daily;
    expect([d.quality.max, d.quality.min, dayValueClaim(d, ST, "max").value.kind, dayValueClaim(d, ST, "min").value.kind]).toEqual(["normal", "partial", "fixed", "upper"]);
  });
  it("closingPending：速報の partial だけ。表の「)」・確定・雨は入れない", () => {
    const early = aggregateRecentDay(ten(), D).daily;
    expect([closingPending(early, "max"), closingPending(early, "min"), closingPending(early, "rain"), closingPending({ provider: "JMA", quality: { max: "partial" } } as never, "max")]).toEqual([true, true, false, false]);
  });
  it("1 日前からの差の文：前の日の最高が締めの前（下限）なら、昨日との差を言わない", () => {
    const today = { date: "2026-12-16", n: 16, type: "forecast", provider: "JMA", raw: {}, quality: {}, max: 15, min: 6 } as unknown as WeatherRow;
    const said = (prev: WeatherRow) => dayFlow({ rest: null, date: "2026-12-16", today: "2026-12-16", row: today, prev, next: null, prevWeek: null, nextWeek: null, before: [], after: [] }).map((i) => i.text).join("");
    expect(said(aggregateRecentDay(ten(), D).daily)).not.toContain("昨日");
    expect(said(aggregateRecentDay({ ...ten(), "20261216000000": closing }, D).daily)).toContain("昨日");
  });
});
