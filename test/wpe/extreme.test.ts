// 期間のいちばん低い・高い値（shared/wpe/ops/extreme.ts、agg.extreme@2）と、その意味（ledger の period.lowestMin）の試験。
// 2026-12-18 天気の窓の派生案 7「記録に近づくこと」の土台。契約の 3 つの場合と、欠けの保証の向き（最低は上限・最高は下限）を確かめる。
import { describe, expect, it } from "vitest";
import { closingLimit } from "../../shared/closing";
import { closingPending } from "../../shared/claims/day";
import type { WeatherRow } from "../../shared/types";
import { run } from "../../shared/wpe/op";
import { aggExtreme } from "../../shared/wpe/ops/extreme";
import { type AggDay, aggregateOf } from "../../shared/wpe/publicPeriod";
import { seriesOfDayRows } from "../../shared/wpe/series";
import type { Finding, Shortage } from "../../shared/wpe/types";

const runA = run as unknown as (...a: Parameters<typeof run>) => { finding?: Finding; short?: Shortage };
const FETCHED = Date.parse("2026-12-18T00:00:00Z");
const row = (date: string, o: Partial<WeatherRow> = {}): WeatherRow => ({ date, n: 0, type: "actual", provider: "JMA", raw: {}, quality: {}, temp: 8, max: 15, min: 3, rain: 0, sun: 5, ...o });
const D = Array.from({ length: 6 }, (_, i) => `2026-12-0${i + 1}`); // 12/1〜12/6
const FRAME = { from: "2026-12-01", to: "2026-12-07" };
/** 日ごとの最低（null は行が無い日）と、行の上書き。 */
const days = (min: (number | null)[], o: (d: string) => Partial<WeatherRow> = () => ({})): AggDay[] =>
  D.map((d, i) => ({ date: d, row: min[i] == null ? null : row(d, { min: min[i]!, max: min[i]! + 10, ...o(d) }), fixed: true, fetchedAt: FETCHED }));
const series = (v: string, ds: AggDay[]) => seriesOfDayRows(v, ds.map((d) => ({ date: d.date, row: d.row, fixed: d.fixed, fetchedAt: "2026-12-18T09:00" })), FRAME).series;
const low = (min: (number | null)[], o?: (d: string) => Partial<WeatherRow>) => runA(aggExtreme, series("day.min", days(min, o)), { lowest: 1 });
const high = (min: (number | null)[], o?: (d: string) => Partial<WeatherRow>) => runA(aggExtreme, series("day.max", days(min, o)), { lowest: 0 });

describe("いちばん低い値（lowest 1）", () => {
  it("そろっていれば確定。丸めない", () => {
    const f = low([3.4, 0.2, 1.1, 2, 0.25, 4]).finding!;
    expect(f.claim).toEqual({ v: 0.2, t: "2026-12-02", same: 1, unknownDays: 0, expected: 6, used: 6, limited: 0 });
    expect([f.lower, f.upper]).toEqual([undefined, undefined]);
  });
  it("欠けがあれば上限（分からない日がもっと低かったかもしれない）。下限の印は付けない", () => {
    const f = low([3.4, 0.2, null, 2, 1, 4]).finding!;
    expect(f.claim).toMatchObject({ v: 0.2, unknownDays: 1, used: 5 });
    expect([f.upper, f.lower]).toEqual([["v"], undefined]);
  });
  it("同じ値が何日かあれば、いちばん早い日と、その日の数", () => {
    expect(low([1, 0.2, 3, 0.2, 5, 0.2]).finding!.claim).toMatchObject({ v: 0.2, t: "2026-12-02", same: 3 });
  });
  it("資料不足の日・打ち切りの値は分からない日（低い値でも使わない）", () => {
    const f = low([3, 2, -5, 1, 4, 5], (d) => (d === "2026-12-03" ? { quality: { min: "insufficient" } } : {})).finding!;
    expect(f.claim).toMatchObject({ v: 1, t: "2026-12-04", unknownDays: 1 });
    expect(f.upper).toEqual(["v"]);
  });
  it("使える日が 0 なら足りない", () => {
    expect(low([null, null, null, null, null, null]).short).toMatchObject({ have: 0, need: 1 });
  });
});

describe("いちばん高い値（lowest 0）", () => {
  it("そろっていれば確定、欠けがあれば下限（向きが最低と逆）", () => {
    expect(high([3, 9, 1, 2, 5, 4]).finding!.claim).toMatchObject({ v: 19, t: "2026-12-02", unknownDays: 0 });
    const f = high([3, 9, null, 2, 5, 4]).finding!;
    expect([f.claim.v, f.lower, f.upper]).toEqual([19, ["v"], undefined]);
  });
  it("lowest は 0 か 1 だけ。材料に無い変数（雨）は断る", () => {
    expect(() => runA(aggExtreme, series("day.min", days([1, 1, 1, 1, 1, 1])), { lowest: 2 })).toThrow(/lowest は 1 以下/);
    expect(() => runA(aggExtreme, series("day.rain", days([1, 1, 1, 1, 1, 1])))).toThrow(/agg.extreme@2 は min・max の値だけ（day.rain/);
  });
});

describe("意味の台帳と公開の入口（aggregateOf）", () => {
  it("period.lowestMin は最低気温のいちばん低い値。最高の意味は去年のこの時期の札（12/19）から", () => {
    const ds = days([3.4, 0.2, null, 2, 1, 4]);
    const a = aggregateOf("period.lowestMin", "47893", ds, FRAME);
    const fa = a.result && "finding" in a.result ? a.result.finding : undefined;
    expect([a.answer.ok, fa?.claim.v, fa?.upper]).toEqual([true, 0.2, ["v"]]);
    expect(a.adoption?.excluded).toEqual([{ date: "2026-12-03", why: "行が無い" }]);
    const fin = (id: string) => {
      const r = aggregateOf(id, "47893", ds, FRAME).result;
      return r && "finding" in r ? [r.finding.claim.v, r.finding.upper ?? r.finding.lower] : null;
    };
    // 最高（min＋10）は 13.4・10.2・無し・12・11・14。欠けがあるので、いちばん低い値は上限・高い値は下限。
    expect(fin("period.lowestMax")).toEqual([10.2, ["v"]]);
    expect(fin("period.highestMax")).toEqual([14, ["v"]]);
    expect(aggregateOf("period.highestMin", "47893", ds, FRAME).answer.ok).toBe(false);
  });
});

describe("終わっていない日を入れない（EX-01・EX-02、共通仕様 第 3 版 WT-22）", () => {
  it("予報の行は値に使わず分からない日にする（R4-06：投げない。いちばん低い値は上限、理由は pending で残す）", () => {
    const ds = days([3, 2, 1, 2, 3, 4]);
    ds[5] = { ...ds[5]!, row: row(D[5]!, { type: "forecast", min: -3 }) };
    const f = runA(aggExtreme, series("day.min", ds), { lowest: 1 }).finding!;
    expect([f.claim.v, f.claim.unknownDays, f.upper]).toEqual([1, 1, ["v"]]);
    expect(f.excluded).toEqual([{ t: "2026-12-06", why: "pending" }]);
  });
  it("疑問値（#）の日は使わない（R4-07 の反例：12/3 の最低が疑問値の −9.9 でも、期間の最低にしない）", () => {
    const f = low([3, 2, -9.9, 2, 1, 4], (d) => (d === "2026-12-03" ? { raw: { min: "-9.9#" } } : {})).finding!;
    expect([f.claim.v, f.claim.unknownDays, f.upper]).toEqual([1, 1, ["v"]]);
    expect(f.excluded).toEqual([{ t: "2026-12-03", why: "doubtful" }]);
  });
  it("期間の終わりが取得の時点より後なら断る（今日を期間に入れない）", () => {
    const s = series("day.min", days([3, 2, 1, 2, 3, 4]));
    const early = { ...s, asOf: { ...(s.asOf ?? {}), cutoff: "2026-12-06T09:00" } } as typeof s;
    expect(() => runA(aggExtreme, early, { lowest: 1 })).toThrow(/期間の終わり 2026-12-07 は取得の時点で終わっていない/);
    const ok = { ...s, asOf: { ...(s.asOf ?? {}), cutoff: "2026-12-07T00:00" } } as typeof s;
    expect(runA(aggExtreme, ok, { lowest: 1 }).finding?.claim.v).toBe(1);
  });
});

describe("R4-01 の恒久：締めの前の速報は上限・下限として使う（品質と値の保証を分ける、12/18 渡辺さん）", () => {
  const RECENT = (on: string) => (d: string) => (d === on ? { provider: "JMA-recent", quality: { min: "partial" as const, max: "partial" as const } } : {});
  it("速報の最低（JMA-recent・partial）は候補にして、期間の最低は上限。根拠に出どころと品質が残る（保証はそこから決まる）", () => {
    const f = low([3, 2, 0.9, 1.2, 4, 5], RECENT("2026-12-03")).finding!;
    expect(f.claim).toMatchObject({ v: 0.9, t: "2026-12-03", unknownDays: 0, used: 6, limited: 1 });
    expect(f.upper).toEqual(["v"]);
    expect(f.excluded).toEqual([]);
    expect(f.evidence.find((e) => e.t === "2026-12-03")).toMatchObject({ v: 0.9, q: "partial", src: "JMA-recent" });
  });
  it("速報が確定の最低より高くても、期間の最低は確定にしない（R4-01 の反例 1：速報の日の本当の最低はもっと低いかもしれない）", () => {
    const f = low([3, 2, 1.2, 2, 4, 1.5], RECENT("2026-12-06")).finding!;
    expect([f.claim.v, f.claim.t, f.claim.limited, f.upper]).toEqual([1.2, "2026-12-03", 1, ["v"]]);
  });
  it("気象庁の準正常値（表の「)」、出どころ JMA）は品質で、値の保証ではない：確定の値として使う", () => {
    const f = low([3, 2, 0.9, 1.2, 4, 5], (d) => (d === "2026-12-03" ? { quality: { min: "partial" } } : {})).finding!;
    expect([f.claim.v, f.claim.limited, f.upper, f.quality.partial]).toEqual([0.9, 0, undefined, 1]);
  });
  it("いちばん高い値では、速報の最高（下限）を候補にして、答えは下限", () => {
    const f = high([3, 2, 9.5, 1, 4, 5], RECENT("2026-12-03")).finding!;
    expect([f.claim.v, f.claim.limited, f.lower, f.upper]).toEqual([19.5, 1, ["v"], undefined]);
  });
  it("向きの合わない保証は分からない日（最低の系列でいちばん高い値を探すとき、速報の最低＝上限からは言えない）", () => {
    const f = runA(aggExtreme, series("day.min", days([3, 2, 9, 1, 4, 5], RECENT("2026-12-03"))), { lowest: 0 }).finding!;
    expect(f.claim).toMatchObject({ v: 5, t: "2026-12-06", unknownDays: 1, used: 5, limited: 0 });
    expect(f.lower).toEqual(["v"]);
  });
  it("公開の入口（aggregateOf）でも、系列が速報に保証を付ける", () => {
    const ds = days([3, 2, 0.9, 1.2, 4, 5], RECENT("2026-12-03"));
    const a = aggregateOf("period.lowestMin", "47893", ds, FRAME);
    const fa = a.result && "finding" in a.result ? a.result.finding : undefined;
    expect([a.answer.ok, fa?.claim.v, fa?.claim.limited, fa?.upper]).toEqual([true, 0.9, 1, ["v"]]);
  });
  it("波及（既知、移すだけ）：期間の平均（agg.mean）は保証を読まず、速報を今までどおり値として使う（月の画面で上限・下限にするのは別に決める）", () => {
    const ds = days([3, 2, 0.9, 1.2, 4, 5], RECENT("2026-12-03"));
    const a = aggregateOf("period.minMean", "47893", ds, FRAME);
    const fa = a.result && "finding" in a.result ? a.result.finding : undefined;
    expect([fa?.claim.v, fa?.claim.used, fa?.estimated, fa?.lower, fa?.upper]).toEqual([(3 + 2 + 0.9 + 1.2 + 4 + 5) / 6, 6, undefined, undefined, undefined]);
  });
});

describe("値の保証の正本（shared/closing.ts closingLimit）", () => {
  it("締めの前の速報（JMA-recent・partial）だけ：最高は lower、最低は upper", () => {
    expect(closingLimit({ provider: "JMA-recent", quality: { min: "partial" } }, "min")).toBe("upper");
    expect(closingLimit({ provider: "JMA-recent", quality: { max: "partial" } }, "max")).toBe("lower");
  });
  it("気象庁の表の準正常（出どころ JMA）・速報でも正常の値・雨には付けない", () => {
    expect(closingLimit({ provider: "JMA", quality: { min: "partial" } }, "min")).toBeNull();
    expect(closingLimit({ provider: "JMA-recent", quality: {} }, "min")).toBeNull();
    expect(closingLimit({ provider: "JMA-recent", quality: { rain: "partial" } }, "rain")).toBeNull();
  });
  it("主張の側（closingPending）と同じ判定", () => {
    for (const r of [{ provider: "JMA-recent", quality: { min: "partial" as const } }, { provider: "JMA", quality: { min: "partial" as const } }]) expect(closingLimit(r, "min") != null).toBe(closingPending(r, "min"));
  });
});
