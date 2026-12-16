// @vitest-environment jsdom
// 締めの前の速報の最低は、ひと目の札で「3.0℃以下」（12/16 外部の点検の回答 B ⑤）。最高は「少なくとも 12.4℃」。答えは手で書いた。
import { describe, expect, it } from "vitest";
import { aggregateRecentDay, type PointData } from "../../worker/src/amedas";
import { DayGlance } from "../../src/ui/DayGlance";
import { renderPart } from "../support/renderPart";
import { FIXED, storeWith } from "../support/store";
import { STATION } from "../support/stage2Examples";

const D = "2026-12-15";
const ten = (): PointData => {
  const out: PointData = {};
  for (let m = 10; m < 24 * 60; m += 10) {
    const hh = String(Math.floor(m / 60)).padStart(2, "0");
    const mm = String(m % 60).padStart(2, "0");
    out[`20261215${hh}${mm}00`] = { temp: [m === 14 * 60 ? 12.4 : m === 6 * 60 ? 3 : 8, 0], precipitation1h: [0, 0], sun1h: [0, 0] };
  }
  return out;
};

describe("ひと目の札：締めの前の速報", () => {
  it("最高は「少なくとも 12.4℃」、最低は「3.0℃以下」（単位のあとに「以下」。「℃」を二重に書かない）", () => {
    const t = renderPart(DayGlance, { store: storeWith(FIXED, { [D]: aggregateRecentDay(ten(), D).daily }), station: STATION, date: D, kind: "速報" });
    expect([t.match(/最高 (少なくとも [\d.]+)℃/)?.[1], t.match(/最低 ([\d.]+℃以下)/)?.[1], /以下℃/.test(t)]).toEqual(["少なくとも 12.4", "3.0℃以下", false]);
  });
});
