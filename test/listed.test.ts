// 一覧に載っていた印（worker/src/listed.ts）：最初に見た時刻を 1 度だけ残し、120 日たったら消す。
// 初めて見た時刻は、届くまでの遅れ（最新情報の構想 L1、2026-12-18）を測る材料なので、30 日で消さない。

import { describe, expect, it } from "vitest";
import { noteListed } from "../worker/src/listed";
import { d1 } from "./d1";

const DAY = 86_400_000;
const rows = (db: ReturnType<typeof d1>) =>
  db.raw.prepare("SELECT source, item, seen_at FROM source_listed ORDER BY item").all() as { source: string; item: string; seen_at: string }[];

describe("一覧に載っていた印の保存", () => {
  it("最初に見た時刻を残し、あとの回で上書きしない", async () => {
    const db = d1();
    const t0 = Date.parse("2026-12-18T05:00:00Z");
    await noteListed(db, "forecast:VPFD51", ["2026-12-18T05:00:00+09:00"], t0);
    await noteListed(db, "forecast:VPFD51", ["2026-12-18T05:00:00+09:00"], t0 + 5 * 60_000);
    expect(rows(db)).toEqual([{ source: "forecast:VPFD51", item: "2026-12-18T05:00:00+09:00", seen_at: new Date(t0).toISOString() }]);
  });

  it("31 日・119 日前に見た印は残り、121 日前の印は消える", async () => {
    const db = d1();
    const now = Date.parse("2027-04-30T00:00:00Z");
    for (const [item, ago] of [["a31", 31], ["b119", 119], ["c121", 121]] as const) await noteListed(db, "radar:hrpns", [item], now - ago * DAY);
    await noteListed(db, "radar:hrpns", ["d0"], now);
    expect(rows(db).map((r) => r.item)).toEqual(["a31", "b119", "d0"]);
  });
});
