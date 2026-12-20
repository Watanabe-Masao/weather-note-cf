// 前の日との差（shared/wpe/ops/dayDelta.ts、day.delta@1）と公開の入口（publicPeriod.ts dayDeltaOf）の試験。
// 12/20 渡辺さんの決まり 1〜5：暦で隣り合う 2 日だけ／0.1 に丸めてから引く（N9）／資料不足・締めの前の速報・予報の日は理由つきで分からない／
// 確定前の日は使って印を付ける／差 0 は「同じ」。
import { describe, expect, it } from "vitest";
import type { WeatherRow } from "../../shared/types";
import { meaningOf } from "../../shared/wpe/ledger";
import { run } from "../../shared/wpe/op";
import { dayDelta, dayStepsOf } from "../../shared/wpe/ops/dayDelta";
import { type AggDay, dayDeltaOf } from "../../shared/wpe/publicPeriod";
import { seriesOfDayRows } from "../../shared/wpe/series";
import type { Finding, Series, Shortage } from "../../shared/wpe/types";

const runA = run as unknown as (...a: Parameters<typeof run>) => { finding?: Finding; short?: Shortage };
const row = (date: string, o: Partial<WeatherRow> = {}): WeatherRow => ({ date, n: 0, type: "actual", provider: "JMA", raw: {}, quality: {}, temp: 10, max: 15, min: 5, rain: 0, sun: 5, ...o });
const dates = (from: string, n: number) => Array.from({ length: n }, (_, i) => new Date(Date.parse(`${from}T00:00:00Z`) + i * 864e5).toISOString().slice(0, 10));
const D = dates("2026-11-01", 6); // 11/1 は前の日だけ。差は 11/2〜11/6
const FRAME = { from: "2026-11-01", to: "2026-11-07" };
const FETCHED = "2026-12-07T09:00";
/** 日ごとの最高（null は行が無い日）と、行の上書き。 */
const series = (max: (number | null)[], o: (d: string) => Partial<WeatherRow> = () => ({}), fetchedAt: (d: string) => string = () => FETCHED): Series =>
  seriesOfDayRows("day.max", D.map((d, i) => ({ date: d, row: max[i] == null ? null : row(d, { max: max[i]!, ...o(d) }), fixed: true, fetchedAt: fetchedAt(d) })), FRAME).series;
const steps = (max: (number | null)[], o?: (d: string) => Partial<WeatherRow>) => dayStepsOf(series(max, o));

describe("決まり 1：暦で隣り合う 2 日だけ", () => {
  it("差は 2 日目から 1 日 1 つ（系列の最初の日は前の日としてだけ使う）", () => {
    expect(steps([15, 16, 14, 14, 18, 12]).map((x) => [x.t, x.d])).toEqual([
      ["2026-11-02", 1],
      ["2026-11-03", -2],
      ["2026-11-04", 0],
      ["2026-11-05", 4],
      ["2026-11-06", -6],
    ]);
  });
  it("行の無い日は飛ばさない：その日と次の日が分からない（2 日前と比べない）", () => {
    expect(steps([15, 16, null, 14, 18, 12]).slice(1, 3)).toEqual([
      { t: "2026-11-03", d: null, why: "absent", of: "this" },
      { t: "2026-11-04", d: null, why: "absent", of: "prev" },
    ]);
  });
  it("系列の日が飛んでいれば断る（選んだ日々は受けない）", () => {
    const s = series([15, 16, 14, 14, 18, 12]);
    expect(() => dayStepsOf({ ...s, points: s.points.filter((_, i) => i !== 2) })).toThrow(/日が飛んだ/);
  });
  it("終わりの日が期間の最後でなければ断る", () => {
    const s = series([15, 16, 14, 14, 18, 12]);
    expect(() => run(dayDelta, { ...s, points: s.points.slice(0, 5) })).toThrow(/期間の最後でない/);
  });
});

describe("決まり 2：0.1 に丸めてから引く（N9）", () => {
  it("丸める前の差（0.02）ではなく、丸めた値どうしの差（10.1 − 10.0 ＝ 0.1）", () => {
    expect(steps([10, 10.04, 10.06, 10.06, 10.06, 10.06])[1]).toEqual({ t: "2026-11-03", d: 0.1, dir: "up" });
  });
  it("丸めた値どうしが同じなら、丸める前に差があっても同じ（10.04 と 9.96 はどちらも 10.0）", () => {
    expect(steps([10.04, 9.96, 10, 10, 10, 10])[0]).toEqual({ t: "2026-11-02", d: 0, dir: "same" });
  });
  it("引き算の 2 進の誤差を残さない（12.3 − 15.1 ＝ −2.8）", () => {
    expect(steps([15.1, 12.3, 12.3, 12.3, 12.3, 12.3])[0].d).toBe(-2.8);
  });
});

describe("決まり 3：分からない日は理由つき（黙って抜かない）", () => {
  it("資料不足の日：その日（this）と次の日（prev）", () => {
    const x = steps([15, 16, 14, 14, 18, 12], (d) => (d === "2026-11-03" ? { quality: { max: "insufficient" } } : {}));
    expect(x.slice(1, 3)).toEqual([
      { t: "2026-11-03", d: null, why: "insufficient", of: "this" },
      { t: "2026-11-04", d: null, why: "insufficient", of: "prev" },
    ]);
  });
  it("0 時の締めの前の速報（JMA-recent の partial の最高）は early", () => {
    const x = steps([15, 16, 14, 14, 18, 12], (d) => (d === "2026-11-06" ? { provider: "JMA-recent", quality: { max: "partial" } } : {}));
    expect(x.at(-1)).toEqual({ t: "2026-11-06", d: null, why: "early", of: "this" });
  });
  it("取得の時点でまだ終わっていない日（今日の途中）は early：平均気温でも同じ", () => {
    const rows = D.map((d) => ({ date: d, row: row(d, { temp: 10 }), fixed: true, fetchedAt: "2026-11-06T15:00" }));
    const s = seriesOfDayRows("day.temp", rows, FRAME).series;
    expect(dayStepsOf(s).at(-1)).toEqual({ t: "2026-11-06", d: null, why: "early", of: "this" });
    expect(runA(dayDelta, s).finding!.claim).toMatchObject({ t: "2026-11-06", why: "early", of: "this" });
  });
  it("予報の行は pending（観測の差に予報を混ぜない）", () => {
    const x = steps([15, 16, 14, 14, 18, 12], (d) => (d === "2026-11-05" ? { type: "forecast" } : {}));
    expect(x.slice(3)).toEqual([
      { t: "2026-11-05", d: null, why: "pending", of: "this" },
      { t: "2026-11-06", d: null, why: "pending", of: "prev" },
    ]);
  });
  it("疑問値（#）は使わない（doubtful）", () => {
    const rows = D.map((d) => ({ date: d, row: row(d, { max: 15, ...(d === "2026-11-04" ? { raw: { max: "15.0#" } } : {}) }), fixed: true, fetchedAt: FETCHED }));
    const s = seriesOfDayRows("day.max", rows, FRAME).series;
    expect(s.points.find((p) => p.t === "2026-11-04")!.val).toMatchObject({ doubt: true });
    expect(dayStepsOf(s)[2]).toEqual({ t: "2026-11-04", d: null, why: "doubtful", of: "this" });
  });
});

describe("決まり 5：差 0 は「同じ」", () => {
  it("同じは上がり・下がりのどちらにも数えない", () => {
    const f = runA(dayDelta, series([15, 16, 14, 14, 18, 12])).finding!;
    expect(f.claim).toMatchObject({ n: 5, expected: 5, unknownDays: 0, down: 2, up: 2, same: 1 });
  });
});

describe("答え：見ている日の差・順位・統計", () => {
  it("見ている日の差と、範囲の中の順位（ranksOf と同じ形）", () => {
    const f = runA(dayDelta, series([15, 16, 14, 14, 18, 12])).finding!;
    // 差：+1, −2, 0, +4, −6。見ている日 −6 は小さい方から 1 番目、大きい方から 5 番目
    expect(f.claim).toMatchObject({ t: "2026-11-06", d: -6, dir: "down", low: 1, high: 5, sameD: 1 });
    expect(f.claim).toMatchObject({ median: 0, q1: -2, q3: 1, lo: -6, hi: 4 });
    expect(f.unknown).toBeUndefined();
  });
  it("見ている日が分からなければ、順位を持たず理由を持つ。統計は分かった日だけで", () => {
    const f = runA(dayDelta, series([15, 16, 14, 14, 18, null])).finding!;
    expect(f.claim).toMatchObject({ t: "2026-11-06", why: "absent", of: "this", n: 4, unknownDays: 1 });
    expect(f.claim).not.toHaveProperty("low");
    expect(f.unknown).toEqual({ d: "insufficient" });
  });
  it("分かった差が 2 日に満たなければ統計は足りない（unknown）", () => {
    const f = runA(dayDelta, series([15, 16, null, null, null, null])).finding!;
    expect(f.claim).toMatchObject({ n: 1 });
    expect(f.unknown).toMatchObject({ median: "insufficient", q1: "insufficient", lo: "insufficient" });
  });
  it("系列が 2 日に満たなければ足りない", () => {
    const s = series([15, 16, 14, 14, 18, 12]);
    expect(runA(dayDelta, { ...s, frame: { from: "2026-11-06T00:00", to: "2026-11-07T00:00" }, points: s.points.slice(5) }).short).toMatchObject({ have: 1, need: 2 });
  });
});

describe("公開の入口 dayDeltaOf", () => {
  const ms = (iso: string) => Date.parse(`${iso}:00Z`) - 9 * 3_600_000;
  const aggDays = (max: number[], o: (d: string) => Partial<AggDay> = () => ({})): AggDay[] => D.map((d, i) => ({ date: d, row: row(d, { max: max[i] }), fixed: true, fetchedAt: ms(FETCHED), ...o(d) }));
  const VIEW = { from: "2026-11-02", to: "2026-11-07" };
  it("台帳の 3 つの意味は day.delta@1 で、最高・最低・平均", () => {
    expect(["delta.max", "delta.min", "delta.temp"].map((k) => [meaningOf(k)?.op, meaningOf(k)?.var])).toEqual([
      ["day.delta@1", "day.max"],
      ["day.delta@1", "day.min"],
      ["day.delta@1", "day.temp"],
    ]);
  });
  it("入口から呼んでも演算を直に呼んだのと同じ答え。日ごとの差と見ている日も返す", () => {
    const o = dayDeltaOf("delta.max", "47893", aggDays([15, 16, 14, 14, 18, 12]), VIEW, { now: "2026-12-07T10:00" });
    expect(o.answer.ok).toBe(true);
    const f = (o.result as { finding: Finding }).finding;
    expect(f.claim).toEqual(runA(dayDelta, series([15, 16, 14, 14, 18, 12])).finding!.claim);
    expect(o.steps!.map((x) => x.d)).toEqual([1, -2, 0, 4, -6]);
    expect(o.viewed).toEqual({ t: "2026-11-06", d: -6, dir: "down" });
  });
  it("決まり 4：確定前の日は外さずに使い、その日と次の日に印を付ける", () => {
    const o = dayDeltaOf("delta.max", "47893", aggDays([15, 16, 14, 14, 18, 12], (d) => (d === "2026-11-04" ? { fixed: false } : {})), VIEW, { now: "2026-12-07T10:00" });
    expect(o.steps!.map((x) => [x.t, x.d, x.provisional ?? false])).toEqual([
      ["2026-11-02", 1, false],
      ["2026-11-03", -2, false],
      ["2026-11-04", 0, true],
      ["2026-11-05", 4, true],
      ["2026-11-06", -6, false],
    ]);
  });
  it("取得の時点でまだ始まっていない日（予報の日）は pending。統計はその前の日までで、見ている日は pending", () => {
    const o = dayDeltaOf("delta.max", "47893", aggDays([15, 16, 14, 14, 18, 12], () => ({ fetchedAt: ms("2026-11-04T15:00") })), VIEW, { now: "2026-11-04T15:00" });
    expect(o.answer.ok).toBe(true);
    expect(o.steps!.map((x) => [x.t, x.d === null ? x.why : x.d])).toEqual([
      ["2026-11-02", 1],
      ["2026-11-03", -2],
      ["2026-11-04", "early"],
      ["2026-11-05", "pending"],
      ["2026-11-06", "pending"],
    ]);
    expect(o.viewed).toEqual({ t: "2026-11-06", d: null, why: "pending", of: "this" });
    expect((o.result as { finding: Finding }).finding.claim).toMatchObject({ t: "2026-11-04", n: 2 });
  });
  it("台帳に無い意味・差でない意味は断る", () => {
    expect(dayDeltaOf("delta.rain", "47893", aggDays([15, 16, 14, 14, 18, 12]), VIEW).answer).toMatchObject({ ok: false, refused: "unknown-meaning" });
    expect(dayDeltaOf("period.maxMean", "47893", aggDays([15, 16, 14, 14, 18, 12]), VIEW).answer).toMatchObject({ ok: false, refused: "unknown-meaning" });
  });
});
