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
    const t = renderPart(DayGlance, { store: storeWith(FIXED, { [D]: aggregateRecentDay(ten(), D).daily }), station: STATION, date: D, kind: "flash" });
    expect([t.match(/最高 (少なくとも [\d.]+)℃/)?.[1], t.match(/最低 ([\d.]+℃以下)/)?.[1], /以下℃/.test(t)]).toEqual(["少なくとも 12.4", "3.0℃以下", false]);
  });
});

// 締めの前の速報の値から、日のまとめの札で差を作らない（S2、#1121 で入れた DaySummaryCard の closingPending。試験の穴だった所、12/17）。
// 比べる相手の 12/16 は確定の値（最高 15.0・最低 5.0）。差を作れば +2.6・+2.0 になる。
import { DaySummaryCard } from "../../src/ui/DaySummaryCard";
import { day } from "../support/stage2Examples";

describe("日のまとめの札：締めの前の速報からは差を作らない", () => {
  it("12/16（確定）と 12/15（締めの前の速報）：最高・最低の差の欄が空", () => {
    const store = storeWith(FIXED, { [D]: aggregateRecentDay(ten(), D).daily, "2026-12-16": day("2026-12-16", "actual", 15, 5, 0) });
    const t = renderPart(DaySummaryCard as never, { store, station: STATION, ask: { date: "2026-12-16", other: D }, typhoons: [], onClose: () => undefined } as never);
    expect((t.match(/[+−-]\d+\.\d℃?/g) ?? []).join("／") || "（差なし）").toBe("（差なし）");
  });
});
