// 月・年の雨の入口（shared/claims/periodRain.ts、実装計画 PR 2、渡辺さんの方針 12/15 14:44「計画が問いを決め、演算が答えと根拠を一緒に返す」）。
// 計画と、計画の日ごとの入力だけから、単独の値・組の差・主張を作る。出来合いの差は受けない。答えは手で書いた（反証は実装計画 03 の R05・R07・R08・R11）。
import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { claimKeyText, monthRainClaims, yearRainClaims } from "../../shared/claims/period";
import { planFor, type ComparePlan } from "../../shared/claims/plan";
import { periodRainOf, type PeriodRainInput } from "../../shared/claims/periodRain";
import type { WeatherRow } from "../../shared/types";
import { type AggDay, pairDiffWithOnlyOf } from "../../shared/wpe/publicPeriod";
import { aggDayOf, rowIn } from "../../src/bandRow";
import type { WeatherStore } from "../../src/data/store";
import { pairsOf, pairsWithOnlyOf, statsOf } from "../../src/ui/MonthReview";
import { FIXED, storeWith } from "../support/store";
import { day, MONTH_DAYS, monthRows, STATION, yearRows } from "../support/stage2Examples";

/** 店から、計画の日ごとの入力を作る（画面がこれから使う形。PR 3・4 で src に置く）。 */
const inputOf = (store: WeatherStore, plan: ComparePlan): PeriodRainInput => {
  const parts = plan.bands ? new Set(plan.bands as never[]) : null;
  const side = (ds: readonly string[]) => ds.map((d) => aggDayOf(store, STATION, d, rowIn(store, STATION, d, parts), parts));
  return { a: side(plan.a), b: side(plan.b), onlyA: side(plan.onlyA), onlyB: side(plan.onlyB), bands: plan.bands, loading: { a: false, b: false } };
};
const summary = (cs: { key: Parameters<typeof claimKeyText>[0]; value: unknown; conds: unknown; marks: unknown }[]) => cs.map((c) => JSON.stringify([claimKeyText(c.key), c.value, c.conds, c.marks]));

describe("ふつうの入力では、前の道（集計・組の差を別々に作って渡す）と同じ主張", () => {
  it("月（2025/11、11/8 の雨が無い）", () => {
    const store = storeWith(FIXED, monthRows("2025-11-08"));
    const plan = planFor("sameWeekday", MONTH_DAYS);
    const pr = pairsOf(store, STATION, plan.a, plan.b);
    const was = monthRainClaims({ place: STATION, grain: "month", plan, a: statsOf(store, STATION, plan.a), b: statsOf(store, STATION, plan.b), pair: pr.rain, short: pr.short?.rain, refused: pr.refused?.rain });
    const now = periodRainOf({ place: STATION, grain: "month", plan }, inputOf(store, plan)).claims;
    // 前の道には無い欄（12/15 再審査 3 回目 K4-04）：外した日とわけ。ここだけ外して前の道と比べ、わけは別に確かめる。
    const { excluded, ...rest } = now[0]!.conds;
    expect(excluded).toEqual([{ date: "2025-11-08", why: "その項目の値が無い" }]);
    summary([{ ...now[0]!, conds: rest }, ...now.slice(1)]).forEach((x, i) => expect(x).toBe(summary(was)[i]));
  });
  it("年（2024 年と 2023 年、2/29 は 20mm）", () => {
    const store = storeWith(FIXED, yearRows());
    const days = Array.from({ length: 366 }, (_, i) => new Date(Date.UTC(2024, 0, 1 + i)).toISOString().slice(0, 10));
    const plan = planFor("calendar", days);
    const pr = pairsWithOnlyOf(store, STATION, plan.a, plan.b, plan.onlyA, plan.onlyB);
    const B = [...plan.b, ...plan.onlyB].sort();
    const was = yearRainClaims({ place: STATION, grain: "year", plan, a: statsOf(store, STATION, days), b: statsOf(store, STATION, B), pair: pr.rain, short: pr.short?.rain, refused: pr.refused?.rain });
    const now = periodRainOf({ place: STATION, grain: "year", plan }, inputOf(store, plan)).claims;
    summary(now).forEach((x, i) => expect(x).toBe(summary(was)[i]));
  });
});

describe("計画と入力を結び付ける（K3-02、R05）", () => {
  const store = storeWith(FIXED, monthRows(null));
  const plan = planFor("sameWeekday", ["2025-11-01", "2025-11-02"]);
  const ok = inputOf(store, plan);
  const throws = (f: () => unknown) => {
    try {
      f();
      return "通った";
    } catch (e) {
      return String(e).replace(/^Error: /, "");
    }
  };
  it("計画の日の入力なら作る", () => expect(periodRainOf({ place: STATION, grain: "month", plan }, ok).claims.length).toBe(3));
  it("別の日（11/5〜6）の入力は断る", () => {
    const other = inputOf(store, planFor("sameWeekday", ["2025-11-05", "2025-11-06"]));
    expect(throws(() => periodRainOf({ place: STATION, grain: "month", plan }, other))).toBe("雨の入口：a の日が計画の日と違う");
  });
  it("B だけ別の日の入力も断る", () => expect(throws(() => periodRainOf({ place: STATION, grain: "month", plan }, { ...ok, b: [...ok.b].reverse() }))).toBe("雨の入口：b の日が計画の日と違う"));
  it("札の日と行の日が違う入力は断る（K4-07 (a)）", () => {
    const bad = { ...ok, a: ok.a.map((d, i) => (i === 0 ? { ...d, row: { ...(d.row as WeatherRow), date: "2026-11-05" } } : d)) };
    expect(throws(() => periodRainOf({ place: STATION, grain: "month", plan }, bad))).toBe(`雨の入口：a の ${ok.a[0]!.date} の行が別の日（2026-11-05）`);
  });
  it("別の時間帯の入力は断る", () => expect(throws(() => periodRainOf({ place: STATION, grain: "month", plan }, { ...ok, bands: ["morning"] }))).toBe("雨の入口：時間帯が計画と違う"));
  it("粒度と比べ方が合わない（月の計画を年で）は断る", () => expect(throws(() => periodRainOf({ place: STATION, grain: "year", plan }, ok))).toBe("雨の入口：粒度と比べ方が合わない（月は前年同曜日、年は暦の前年）"));
  it("出来合いの差は受けない（入力の形に差の欄が無い）", () => expect(Object.keys(ok).sort()).toEqual(["a", "b", "bands", "loading", "onlyA", "onlyB"]));
});

describe("組の差の採否（R07・R08・R11）", () => {
  const FETCHED = Date.parse("2026-12-01T00:00:00Z");
  const agg = (date: string, rain: number | null, o: Partial<AggDay> = {}): AggDay => ({ date, row: day(date, "actual", 10, 2, rain as never), fixed: true, fetchedAt: FETCHED, ...o });
  it("R07：片側を足す入口は、両側の使った日を別々に持つ（共通 9 対 9、2/29 などの片側の日を足して 10 対 9）", () => {
    const ds = Array.from({ length: 11 }, (_, i) => `2026-11-${String(i + 1).padStart(2, "0")}`);
    // A＝11/2〜11（11/2 は 99）、B＝11/1〜10（11/1 は欠測）、ほかは 1mm。A の片側の日 11/12 は 1mm。A の 11/2 は相手（B の 11/1）が欠けて組から外れる。
    // B の 11/2 は組に入るので、両側の日を 1 つの集まりにすると、A の 11/2（99）が暦の差だけに戻ってしまう（前は 109 対 9）。
    const r = pairDiffWithOnlyOf("period.rainTotal", STATION, { a: ds.slice(1).map((d, i) => agg(d, i === 0 ? 99 : 1)), b: ds.slice(0, 10).map((d, i) => agg(d, i === 0 ? null : 1)) }, { a: [agg("2026-11-12", 1)], b: [] }, { now: "2026-12-02T09:00" }).result;
    expect(r && "d" in r ? [r.a, r.b, r.pairs, r.only?.matched.a, r.only?.matched.b] : r).toEqual([10, 9, 9, 9, 9]);
  });
  it("R07 の別ケース（K4-06）：確定前の印は側ごと。B だけ確定前で使わなかった 11/3 は、A の確定の 11/3 を確定前にしない", () => {
    const ds = Array.from({ length: 11 }, (_, i) => `2026-11-${String(i + 1).padStart(2, "0")}`);
    const ins = (d: string) => ({ fixed: false, row: { ...day(d, "actual", 10, 2, 5 as never), quality: { rain: "insufficient" } } as unknown as WeatherRow });
    // A＝11/2〜11 はみな確定・1mm。B＝11/1〜10 は 11/3 だけ確定前で資料不足（使わない）、ほかは確定・1mm。
    const r = pairDiffWithOnlyOf("period.rainTotal", STATION, { a: ds.slice(1).map((d) => agg(d, 1)), b: ds.slice(0, 10).map((d) => (d === "2026-11-03" ? agg(d, 5, ins(d)) : agg(d, 1))) }, { a: [], b: [] }, { now: "2026-12-02T09:00" }).result;
    expect(r && "d" in r ? r.used.provisional : r).toEqual([]);
  });
  it("R07 の別ケース（K4-06）：B だけ確定前で使った 11/3 は 1 つだけ（A の確定の 11/3 と重ねて 2 つにしない）", () => {
    const ds = Array.from({ length: 11 }, (_, i) => `2026-11-${String(i + 1).padStart(2, "0")}`);
    const r = pairDiffWithOnlyOf("period.rainTotal", STATION, { a: ds.slice(1).map((d) => agg(d, 1)), b: ds.slice(0, 10).map((d) => agg(d, 1, d === "2026-11-03" ? { fixed: false } : {})) }, { a: [], b: [] }, { now: "2026-12-02T09:00" }).result;
    expect(r && "d" in r ? r.used.provisional : r).toEqual(["2026-11-03"]);
  });
  it("R08：組が足りない月（30 組中 4 組が欠け）は、差を出さず、判明した採用の組を残す", () => {
    const rows = monthRows(null);
    for (const d of ["2025-11-01", "2025-11-02", "2025-11-03", "2025-11-04"]) rows[d] = day(d, "actual", 18, 10, null as never);
    const store = storeWith(FIXED, rows);
    const plan = planFor("sameWeekday", MONTH_DAYS);
    const r = periodRainOf({ place: STATION, grain: "month", plan }, inputOf(store, plan));
    expect([r.pair, r.short?.pairs, r.short?.expected, r.short?.used.a.length, r.short?.used.a.includes("2025-11-01")]).toEqual([null, 26, 30, 26, false]);
  });
  it("R08：取得の時刻が分からない日ばかりなら「断った」（組が足りないと分ける）", () => {
    const store = storeWith({ ...FIXED, fetchedAt: null }, monthRows(null));
    const plan = planFor("sameWeekday", MONTH_DAYS);
    const r = periodRainOf({ place: STATION, grain: "month", plan }, inputOf(store, plan));
    expect([r.pair, r.short, !!r.refused, r.claims[2]?.value.why]).toEqual([null, undefined, true, "refused"]);
  });
  it("R11：年の組が足りなければ、2/29 を足して差を作らない。単独の値には 2/29 も入る", () => {
    const rows: Record<string, WeatherRow> = {};
    for (let i = 0; i < 10; i++) {
      const a = `2024-02-${String(19 + i).padStart(2, "0")}`;
      const b = `2023-02-${String(19 + i).padStart(2, "0")}`;
      rows[a] = day(a, "actual", 10, 2, i < 2 ? (null as never) : 0);
      rows[b] = day(b, "actual", 10, 2, 0);
    }
    rows["2024-02-29"] = day("2024-02-29", "actual", 10, 2, 20);
    const store = storeWith(FIXED, rows);
    const plan = planFor("calendar", [...Object.keys(rows).filter((d) => d.startsWith("2024"))].sort());
    const r = periodRainOf({ place: STATION, grain: "year", plan }, inputOf(store, plan));
    expect([r.pair, r.short?.pairs, r.short?.expected, r.a.rain]).toEqual([null, 8, 10, 20]);
  });
});

// 古い入口を本番から外す（実装計画 1d）：計画と、別に計算した単独の値・組の差を、別々の引数で受ける入口（monthRainClaims・yearRainClaims）は、
// 雨の入口（periodRainOf）の中からだけ呼ぶ。画面や別の所から呼ぶと、計画と結果の結び付きを入口で確かめずに主張を作れてしまう。
// 読み込みの名前で見る（12/15 再審査 3 回目 K4-07 (b)：前は「名前＋(」を探したので、別名で読み込んで呼ぶ形（N6）を見逃した）。
// 名前を挙げて読み込む（別名も）・まとめて読み込んで「名前.」で使う、のどちらも数える。worker も入れる（N7）。
const NAMES = /\b(monthRainClaims|yearRainClaims)\b/;
/** その文の、shared/claims/period からの読み込み（読み込み先は、そのファイルの場所から解いて比べる）で、古い入口を使っているか。 */
const PERIOD = resolve("shared", "claims", "period");
function usesOld(text: string, file = join("src", "x.ts")): boolean {
  const isPeriod = (spec: string) => spec.startsWith(".") && resolve(dirname(file), spec).replace(/\.tsx?$/, "") === PERIOD;
  for (const m of text.matchAll(/import\s+(type\s+)?\{([^}]*)\}\s*from\s*["']([^"']+)["']/g))
    if (!m[1] && isPeriod(m[3]!) && m[2]!.split(",").some((x) => NAMES.test(x) && !/^\s*type\s/.test(x))) return true;
  for (const m of text.matchAll(/import\s+\*\s+as\s+(\w+)\s+from\s*["']([^"']+)["']/g))
    if (isPeriod(m[2]!) && new RegExp(`\\b${m[1]}\\.(monthRainClaims|yearRainClaims)\\b`).test(text)) return true;
  return false;
}
describe("古い雨の入口は、雨の入口の中からだけ（1d）", () => {
  const files = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : /\.(ts|tsx)$/.test(e.name) ? [join(dir, e.name)] : []));
  it("src・shared・worker で古い入口（monthRainClaims・yearRainClaims）を読み込むのは shared/claims/periodRain.ts だけ（定義の period.ts を除く）", () => {
    const callers = [...files("src"), ...files("shared"), ...files("worker")]
      .filter((f) => f !== join("shared", "claims", "period.ts"))
      .filter((f) => usesOld(readFileSync(f, "utf8"), f))
      .sort();
    expect(callers).toEqual([join("shared", "claims", "periodRain.ts")]);
  });
  it("見張りの読み方（手で書いた例）：別名・まとめて読み込む形を数え、型だけ・ほかの名前は数えない", () => {
    expect([
      usesOld('import { monthRainClaims as m } from "../shared/claims/period";'),
      usesOld('import * as P from "../shared/claims/period";\nP.yearRainClaims(x);'),
      usesOld('import { setOf } from "../shared/claims/period";'),
      usesOld('import type { PeriodSide } from "../shared/claims/period";'),
      usesOld('const monthRainClaims = 1; monthRainClaims(2);'),
    ]).toEqual([true, true, false, false, false]);
  });
});
