// 0 時の締めの前の速報（12/16 渡辺さん、段3 中の決まり①）：前の日の 24 時の観測（締め）がまだ無いと、worker/src/amedas.ts aggregateRecentDay は
// 最高・最低を 10 分ごとの観測から作り、品質を partial にする。気象庁の日の最高・最低は、10 分ごとより細かい観測の極値なので、
// 10 分ごとの観測の最高は日の最高の「少なくとも」、最低は「これ以下」。前は確定の値（fixed）として 1 日の最高・最低と同じ意味にしていた。
// 気象庁の表の「)」（準正常値、jma-tables.ts でも partial）は気象庁が出した日の値なので、確定のまま。答えは手で書いた。
import { describe, expect, it } from "vitest";
import { dayValueClaim } from "../../shared/claims/day";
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
  it("画面の文字：最高は「少なくとも 12.4」、最低は上限の言い方が決まるまで見せない（「—」。確定の数の形で言わない）", () => {
    expect([claimValueText(dayValueClaim(early, ST, "max"), 1), claimValueText(dayValueClaim(early, ST, "min"), 1)]).toEqual(["少なくとも 12.4", "—"]);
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
