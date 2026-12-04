// 段階3の差分の試験（計画 v0.4 3.8、外部レビュー第5回 R5-10）。
// 段階3A・3B（構造の変更）で、正本の判定の答えが基準（test/data/baseline/authority.base.ts、段階2の完了審査の対象の写し）と
// 1 つも変わらないことを確かめる。比べるのは記録の中身すべて：採用値・欠けの状態（未公表・×）・品質・元の文字・出どころ（行・欄）・
// 版・取得元ごとの時刻・fetchedAt・確定か。KV-01・02 の形も含めて、前後で同じであること（限界を直すなら意味の変更の PR）。
// 種は固定。性質の試験と違い「仕様と比べる」のではなく「前の実装と比べる」ので、今の挙動を正しいと言うものではない。
// 運用（外部レビュー第7回 R7-07）：段階3A・3B の間は、基準の写し（baseline/authority.base.ts）も、基準が頼る共通の判定
// （shared/fixed.ts の hasAllHours など）の意味も変えない。変える必要が出たら構造の変更の PR から分け、基準を取り直す。
// 比べ方は JSON の文字列（欄の順番まで同じ）と、そのまま返したかどうか（参照の同一性）。undefined・欄なし・NaN の区別は JSON では
// 見えないので、欠けの状態の意味を変える段階3C では、欄の有無を直接比べる試験を使う（R7-08）。
// 段階3C（意味の変更）の間は、変える道を候補から外して、変えない道が基準と同じことを確かめ続ける（計画 3.8、12/4）。
// 外したもの：予報の天気の文と番号（R7-11）：予報の写しの天気の欄、予報の天気（forecastWeather）、天気・予報の天気の出どころが予報の欄。
// 3C で別の意味を変えるときは、その道もここで外してから変える。基準の写しは 3C が終わったら消す。
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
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
    if (src === "forecast" && f === "weather") continue; // 3C で変える道（R7-11）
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
/** 基準を取ったときの shared/fixed.ts（R7-07）。 */
const FIXED_SHA = "0475373b60518aea";
const OPTS = { seed: 20261204, numRuns: 3000 };

describe("段階3の差分の試験：基準の実装と答えが同じ（R5-10）", () => {
  it("時間の記録（decideHours）：届いた順に1つずつ合わせた各時点の記録が、基準と同じ", () => {
    fc.assert(
      fc.property(fc.array(hourCand, { minLength: 1, maxLength: 5 }), (cs) => {
        let a: HourRecord | undefined;
        let b: HourRecord | undefined;
        for (const x of cs) {
          const [pa, pb] = [a, b];
          a = now.decideHours(a, structuredClone(x));
          b = base.decideHours(b, structuredClone(x));
          expect(json(a)).toBe(json(b));
          expect(a === pa, "持っている記録をそのまま返したか（参照の同一性、R7-06）").toBe(b === pb);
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
          const [pa, pb] = [a, b];
          a = now.decideDay(a, structuredClone(x));
          b = base.decideDay(b, structuredClone(x));
          expect(json(a)).toBe(json(b));
          expect(a === pa, "持っている記録をそのまま返したか（参照の同一性、R7-06）").toBe(b === pb);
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

  it("日の記録の合わせ直しの道も、同じ（R7-04）", () => {
    fc.assert(
      fc.property(fc.array(dayCand, { minLength: 2, maxLength: 4 }), fc.array(dayCand, { minLength: 1, maxLength: 3 }), (xs, ys) => {
        const fold = (impl: typeof now | typeof base, cs: DayRecord[]) => cs.reduce<DayRecord | undefined>((d, x) => impl.decideDay(d, structuredClone(x)), undefined)!;
        expect(json(now.decideDay(fold(now, xs), fold(now, ys)))).toBe(json(base.decideDay(fold(base, xs), fold(base, ys))));
      }),
      { ...OPTS, numRuns: 1000 },
    );
  });

  it("fillFrom を直接呼ぶ道（store の mergeRecent）：答え・そのまま返すか・入力を書き換えないか が基準と同じ（R7-05・R7-06）", () => {
    const origin = fc.constantFrom<Src>("jma-fixed", "jma", "amedas", "forecast");
    // 天気の欄の出どころは予報にしない・予報の天気は持たせない（3C で変える道、R7-11）。
    const originMap = fc.option(fc.dictionary(fc.constantFrom(...FIELDS), origin, { maxKeys: 3 }), { nil: undefined }).map((om) => {
      if (om?.weather === "forecast") delete om.weather;
      return om;
    });
    const rowWith = fc.tuple(origin, cells, quals, originMap).map(([o, c, q, om]) => {
      const r = rowOf(o, undefined, c, q);
      if (om && Object.keys(om).length) r.origin = om as Record<string, string>;
      return { o, r };
    });
    const newer = fc.option(fc.subarray<Src>(["jma-fixed", "jma", "amedas", "forecast"]), { nil: undefined });
    fc.assert(
      fc.property(rowWith, fc.option(rowWith, { nil: null }), newer, (b0, f0, nw) => {
        const run = (impl: typeof now | typeof base) => {
          const b = structuredClone(b0.r);
          const f = f0 ? structuredClone(f0.r) : null;
          const before = json([b, f]);
          const out = impl.fillFrom(b, b0.o, f, f0?.o ?? "amedas", nw ? new Set(nw) : undefined);
          return { out: json(out), same: out === b, untouched: json([b, f]) === before };
        };
        const a = run(now);
        const z = run(base);
        expect(a.out).toBe(z.out);
        expect(a.same, "採る欄が無ければ base そのものを返す（R7-06）").toBe(z.same);
        expect(a.untouched, "入力の行を書き換えない（R7-06）").toBe(true);
        expect(z.untouched).toBe(true);
        if (!f0) expect(a.same).toBe(true);
      }),
      OPTS,
    );
  });

  it("基準が頼る共通の判定（shared/fixed.ts）を、段階3A・3B の間は変えていない（R7-07）", () => {
    // 基準と今の実装は同じ hasAllHours を使うので、ここを変えると両方が同じ向きに変わり、差分の試験が見逃す。
    // 変える必要が出たら、構造の変更の PR から分け、基準を取り直してから、この数を直す。
    const sha = createHash("sha256").update(readFileSync("shared/fixed.ts")).digest("hex").slice(0, 16);
    expect(sha).toBe(FIXED_SHA);
  });

  it("基準と今の実装が、同じ関数を出している（比べる相手がそろっている）", () => {
    // 構造の変更で関数を足したり分けたりしたら、ここで分かる。比べる関数を見直してから、この試験を直す。
    // 段階3B で足した・消したもの（意味は変えない）：freshness（依頼の時刻の比べ方を1か所に）、completeness（使われていなかった）。
    const added = ["freshness"];
    const removed = ["completeness"];
    expect(Object.keys(base).filter((k) => !removed.includes(k)).sort()).toEqual(Object.keys(now).filter((k) => !added.includes(k)).sort());
  });
});
