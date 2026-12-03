// 段階3の差分の試験（計画 v0.4 3.8、外部レビュー第5回 R5-10）。
// 段階3A・3B（構造の変更）で、正本の判定の答えが基準（test/data/baseline/authority.base.ts、段階2の完了審査の対象の写し）と
// 1 つも変わらないことを確かめる。比べるのは記録の中身すべて：採用値・欠けの状態（未公表・×）・品質・元の文字・出どころ（行・欄）・
// 版・取得元ごとの時刻・fetchedAt・確定か。KV-01・02 の形も含めて、前後で同じであること（限界を直すなら意味の変更の PR）。
// 種は固定。性質の試験と違い「仕様と比べる」のではなく「前の実装と比べる」ので、今の挙動を正しいと言うものではない。
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import * as now from "../../src/data/authority";
import type { DayRecord, HourRecord } from "../../src/data/db";
import type { WeatherRow } from "../../shared/types";
import * as base from "./baseline/authority.base";

const DATE = "2026-11-10";
type Src = "jma-fixed" | "jma" | "amedas" | "forecast";
const FIELDS = ["temp", "humidity", "solar", "sun", "weather"] as const;

/** 欄の状態：値・空・×・欄なし・未公表。 */
const cell = fc.oneof(
  { arbitrary: fc.integer({ min: -5, max: 30 }).map((v) => ({ v: v as number | string | null, s: "value" })), weight: 4 },
  { arbitrary: fc.constantFrom("晴れ", "曇", "雨").map((v) => ({ v: v as number | string | null, s: "value" })), weight: 1 },
  { arbitrary: fc.constantFrom("null", "x", "absent", "pending").map((s) => ({ v: null as number | string | null, s })), weight: 3 },
);
const quality = fc.constantFrom(undefined, "normal", "partial", "insufficient");
const rowOf = (src: Src, n: number | undefined, cells: Record<string, { v: number | string | null; s: string }>, q: Record<string, string | undefined>): WeatherRow => {
  const r: Record<string, unknown> = { date: DATE, ...(n ? { n } : {}), type: src === "forecast" ? "forecast" : "actual", provider: src === "amedas" ? "AMeDAS" : src === "forecast" ? "OM" : "JMA", raw: {}, quality: {} };
  const unpublished: string[] = [];
  for (const f of FIELDS) {
    const c = cells[f];
    if (c.s === "absent") continue;
    r[f] = c.v;
    if (c.s === "x") (r.raw as Record<string, string>)[f] = "×";
    else if (c.v != null) (r.raw as Record<string, string>)[f] = String(c.v);
    if (c.s === "pending") unpublished.push(f);
    if (q[f] && c.v != null) (r.quality as Record<string, string>)[f] = q[f]!;
  }
  if (unpublished.length) r.unpublished = unpublished;
  return r as WeatherRow;
};
const cells = fc.record(Object.fromEntries(FIELDS.map((f) => [f, cell])) as Record<(typeof FIELDS)[number], typeof cell>);
const quals = fc.record(Object.fromEntries(FIELDS.map((f) => [f, quality])) as Record<(typeof FIELDS)[number], typeof quality>);
const src = fc.constantFrom<Src>("jma-fixed", "jma", "amedas", "forecast");
const time = fc.constantFrom(0, 1000, 1001, 1002, 1003, 1005);
const rev = fc.constantFrom(0, 0, 1, 2);

/** 時間の記録の候補：気象庁は 24 時間そろった表か、欠けた表。速報・予報はいくつかの時間。 */
const hourCand = fc.tuple(src, time, rev, cells, quals, fc.subarray([1, 2, 3, 24], { minLength: 1 }), fc.boolean(), cells).map(([s, t, r, c, q, hours, whole, c2]): HourRecord => {
  const ns = s === "jma" || s === "jma-fixed" ? (whole ? Array.from({ length: 24 }, (_, i) => i + 1) : hours) : hours;
  const rows = ns.map((n) => rowOf(s, n, n === 2 ? c2 : c, q));
  return { key: `47893/${DATE}`, station: "47893", date: DATE, rows, kind: s === "jma-fixed" ? "fixed" : "variable", source: s === "amedas" ? "current" : s === "forecast" ? "forecast" : "jma", savedAt: t, fetchedAt: t, ...(r ? { rev: r } : {}) };
});
const dayCand = fc.tuple(src, time, rev, cells, quals, fc.boolean()).map(([s, t, r, c, q, noRow]): DayRecord => ({
  key: `47893/${DATE}`,
  station: "47893",
  date: DATE,
  row: noRow ? null : rowOf(s, undefined, c, q),
  kind: s === "jma-fixed" ? "fixed" : "variable",
  source: s === "amedas" ? "recent" : s === "forecast" ? "forecast" : "jma",
  savedAt: t,
  fetchedAt: t,
  ...(r ? { rev: r } : {}),
}));

const json = (x: unknown) => JSON.stringify(x);
const OPTS = { seed: 20261204, numRuns: 3000 };

describe("段階3の差分の試験：基準の実装と答えが同じ（R5-10）", () => {
  it("時間の記録（decideHours）：届いた順に1つずつ合わせた各時点の記録が、基準と同じ", () => {
    fc.assert(
      fc.property(fc.array(hourCand, { minLength: 1, maxLength: 5 }), (cs) => {
        let a: HourRecord | undefined;
        let b: HourRecord | undefined;
        for (const x of cs) {
          a = now.decideHours(a, structuredClone(x));
          b = base.decideHours(b, structuredClone(x));
          expect(json(a)).toBe(json(b));
        }
      }),
      OPTS,
    );
  });

  it("日の記録（decideDay）：同じ", () => {
    fc.assert(
      fc.property(fc.array(dayCand, { minLength: 1, maxLength: 5 }), (cs) => {
        let a: DayRecord | undefined;
        let b: DayRecord | undefined;
        for (const x of cs) {
          a = now.decideDay(a, structuredClone(x));
          b = base.decideDay(b, structuredClone(x));
          expect(json(a)).toBe(json(b));
        }
      }),
      OPTS,
    );
  });

  it("合わせ済みの記録どうしを合わせ直す道も、同じ", () => {
    fc.assert(
      fc.property(fc.array(hourCand, { minLength: 2, maxLength: 4 }), fc.array(hourCand, { minLength: 1, maxLength: 3 }), (xs, ys) => {
        const fold = (impl: typeof now | typeof base, cs: HourRecord[]) => cs.reduce<HourRecord | undefined>((h, x) => impl.decideHours(h, structuredClone(x)), undefined)!;
        expect(json(now.decideHours(fold(now, xs), fold(now, ys)))).toBe(json(base.decideHours(fold(base, xs), fold(base, ys))));
      }),
      { ...OPTS, numRuns: 1000 },
    );
  });

  it("基準と今の実装が、同じ関数を出している（比べる相手がそろっている）", () => {
    // 構造の変更で関数を足したり分けたりしたら、ここで分かる。比べる関数を見直してから、この試験を直す。
    expect(Object.keys(base).sort()).toEqual(Object.keys(now).sort());
  });
});
