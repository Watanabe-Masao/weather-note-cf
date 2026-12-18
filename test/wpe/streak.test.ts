// 終わりから続いた日の数（shared/wpe/ops/streak.ts、agg.streak@1）と、その意味（ledger の streak.dryDays）の試験。
// 2026-12-18 ウィジェットに要る型の 1 つ目「前の雨からの日数・続いた日数」。契約の 3 つの場合（そろった・欠けがある・足りない）と、
// 欠けの置き場所（終わりの日・途中・系列の頭まで）、境目ちょうど、打ち切り、資料不足、公開の入口を確かめる。
import { describe, expect, it } from "vitest";
import type { WeatherRow } from "../../shared/types";
import { TH } from "../../shared/weatherThresholds";
import { meaningOf } from "../../shared/wpe/ledger";
import { run } from "../../shared/wpe/op";
import { aggStreak } from "../../shared/wpe/ops/streak";
import { type AggDay, aggregateOf } from "../../shared/wpe/publicPeriod";
import { seriesOfDayRows } from "../../shared/wpe/series";
import type { Finding, Shortage } from "../../shared/wpe/types";

const runA = run as unknown as (...a: Parameters<typeof run>) => { finding?: Finding; short?: Shortage };
const FETCHED = Date.parse("2026-12-07T00:00:00Z");
const row = (date: string, o: Partial<WeatherRow> = {}): WeatherRow => ({ date, n: 0, type: "actual", provider: "JMA", raw: {}, quality: {}, temp: 10, max: 15, min: 5, rain: 0, sun: 5, ...o });
const dates = (from: string, n: number) => Array.from({ length: n }, (_, i) => new Date(Date.parse(`${from}T00:00:00Z`) + i * 864e5).toISOString().slice(0, 10));
const D = dates("2026-11-01", 10); // 11/1〜11/10。11/10 が終わりの日
const FRAME = { from: "2026-11-01", to: "2026-11-11" };
/** 日ごとの雨（null は行が無い日：行 null で渡す）と、行の上書き。 */
const days = (rain: (number | null)[], o: (d: string) => Partial<WeatherRow> = () => ({})): AggDay[] =>
  D.map((d, i) => ({ date: d, row: rain[i] == null ? null : row(d, { rain: rain[i]!, ...o(d) }), fixed: true, fetchedAt: FETCHED }));
const series = (ds: AggDay[]) => seriesOfDayRows("day.rain", ds.map((d) => ({ date: d.date, row: d.row, fixed: d.fixed, fetchedAt: "2026-12-07T09:00" })), FRAME).series;
const dry = (rain: (number | null)[], o?: (d: string) => Partial<WeatherRow>) => runA(aggStreak, series(days(rain, o)), { atLeast: TH.rainDay.value, meets: 0 });
const wet = (rain: (number | null)[]) => runA(aggStreak, series(days(rain)), { atLeast: TH.rainDay.value, meets: 1 });

describe("雨のない日が続いた日数（agg.streak@1、meets 0）", () => {
  it("そろっていれば確定：最後に雨が降った日（edge）の次から終わりの日まで。n と most が同じで、下限・上限の印は無い", () => {
    const f = dry([0, 5, 0, 0, 3, 0, 0, 0, 0, 0]).finding!;
    expect(f.claim).toEqual({ n: 5, most: 5, edge: "2026-11-05", unknownDays: 0, expected: 10, used: 10 });
    expect([f.lower, f.upper]).toEqual([undefined, undefined]);
  });
  it("途中に欠測があれば範囲：確かな日は欠測の手前まで（下限）、欠測も雨なしだったかもしれないので edge までが上限", () => {
    const f = dry([0, 5, 0, 0, 3, 0, 0, null, 0, 0]).finding!;
    expect(f.claim).toEqual({ n: 2, most: 5, edge: "2026-11-05", unknownDays: 1, expected: 10, used: 9 });
    expect([f.lower, f.upper]).toEqual([["n"], ["most"]]);
  });
  it("終わりの日が欠測なら下限 0（「続いていない」ではない）。上限は edge まで", () => {
    const f = dry([0, 0, 0, 2, 0, 0, 0, 0, 0, null]).finding!;
    expect(f.claim).toMatchObject({ n: 0, most: 6, edge: "2026-11-04", unknownDays: 1 });
    expect(f.lower).toEqual(["n"]);
  });
  it("系列に雨の日が 1 日も無ければ、頭より前も続いていたかもしれない：下限だけで、most と edge を持たない", () => {
    const f = dry([0, 0, 0, 0, 0, 0, 0, 0, 0, 0]).finding!;
    expect(f.claim).toEqual({ n: 10, unknownDays: 0, expected: 10, used: 10 });
    expect([f.lower, f.upper]).toEqual([["n"], undefined]);
  });
  it("終わりの日が雨なら 0 の確定（雨のない日は続いていない、と言ってよい）", () => {
    const f = dry([0, 0, 0, 0, 0, 0, 0, 0, 0, 4]).finding!;
    expect(f.claim).toMatchObject({ n: 0, most: 0, edge: "2026-11-10", unknownDays: 0 });
    expect(f.lower).toBeUndefined();
  });
  it("境目ちょうど（1.0 mm）は雨の日（気象庁の「以上」）。0.5 mm は雨のない日", () => {
    expect(dry([0, 0, 0, 0, 0, 0, 0, 1, 0.5, 0]).finding!.claim).toMatchObject({ n: 2, most: 2, edge: "2026-11-08" });
  });
  it("資料不足の日・打ち切りの値は分からない日（雨だったと決めない、雨なしとも決めない）", () => {
    const ins = dry([0, 3, 0, 0, 0, 0, 0, 0, 0, 0], (d) => (d === "2026-11-07" ? { quality: { rain: "insufficient" } } : {})).finding!;
    expect(ins.claim).toMatchObject({ n: 3, most: 8, edge: "2026-11-02", unknownDays: 1 });
  });
  it("使える日が 1 日も無ければ足りない（出さない）", () => {
    expect(dry([null, null, null, null, null, null, null, null, null, null]).short).toMatchObject({ have: 0, need: 1 });
  });
});

describe("雨の日が続いた日数（meets 1）", () => {
  it("同じ数え方で、反対の状態（雨のない日）が edge になる", () => {
    expect(wet([0, 0, 0, 0, 0, 0, 0, 2, 1, 8]).finding!.claim).toEqual({ n: 3, most: 3, edge: "2026-11-07", unknownDays: 0, expected: 10, used: 10 });
    expect(wet([0, 0, 0, 0, 0, 0, 2, null, 1, 8]).finding!.claim).toMatchObject({ n: 2, most: 4, edge: "2026-11-06", unknownDays: 1 });
  });
  it("meets は 0 か 1 だけ（ほかは断る）", () => {
    expect(() => runA(aggStreak, series(days([0, 0, 0, 0, 0, 0, 0, 0, 0, 0])), { meets: 2 })).toThrow(/meets は 1 以下/);
    expect(() => runA(aggStreak, series(days([0, 0, 0, 0, 0, 0, 0, 0, 0, 0])), { meets: 0.5 })).toThrow(/meets は整数/);
  });
});

describe("意味の台帳と公開の入口（aggregateOf）", () => {
  it("streak.dryDays は雨の日の閾値（rainDay）を参照し、満たさない日（meets 0）を数える", () => {
    expect(meaningOf("streak.dryDays")?.params).toEqual({ atLeast: TH.rainDay.value, meets: 0 });
  });
  it("入口から呼んでも、演算を直に呼んだのと同じ答え（使った日・外した日も返す）", () => {
    const ds = days([0, 5, 0, 0, 3, 0, 0, null, 0, 0]);
    const out = aggregateOf("streak.dryDays", "47893", ds, FRAME);
    expect(out.answer.ok).toBe(true);
    const f = out.result && "finding" in out.result ? out.result.finding : undefined;
    expect(f?.claim).toEqual({ n: 2, most: 5, edge: "2026-11-05", unknownDays: 1, expected: 10, used: 9 });
    expect(out.adoption?.excluded).toEqual([{ date: "2026-11-08", why: "行が無い" }]);
  });
  it("間の日を渡さない（選んだ日々）なら断る：抜けた日が黙って「続いた」に入らない", () => {
    const ds = days([0, 5, 0, 0, 3, 0, 0, 0, 0, 0]).filter((d) => d.date !== "2026-11-08");
    expect(() => aggregateOf("streak.dryDays", "47893", ds, FRAME)).toThrow(/日が飛んだ 2026-11-07→2026-11-09/);
  });
});

// 外部レビュー（12/18）の反証試験 ST-T01〜T17 と、三値の全部の組み合わせ（契約そのものの試験）。
// 記号：○＝数える状態（meets 0 なら 1 mm 未満）・×＝反対の状態（1 mm 以上）・?＝分からない（行が無い）。左から右へ日が進み、右端が終わりの日。
const back = (end: string, k: number) => new Date(Date.parse(`${end}T00:00:00Z`) - k * 864e5).toISOString().slice(0, 10);
const next = (d: string) => back(d, -1);
function seq(marks: string, o: { end?: string; mm?: Record<string, number>; fetchedAt?: string } = {}) {
  const end = o.end ?? "2026-11-10";
  const chars = [...marks];
  const ds = chars.map((_, i) => back(end, chars.length - 1 - i));
  const rows = chars.map((c, i) => ({ date: ds[i], row: c === "?" ? null : row(ds[i], { rain: o.mm?.[c] ?? (c === "○" ? 0 : 5) }), fixed: true, fetchedAt: o.fetchedAt ?? "2026-12-07T09:00" }));
  return seriesOfDayRows("day.rain", rows, { from: ds[0], to: next(end) }).series;
}
const st = (marks: string, o?: Parameters<typeof seq>[1]) => runA(aggStreak, seq(marks, o), { atLeast: TH.rainDay.value, meets: 0 });

describe("外部レビューの反証試験（ST-T01〜T17）", () => {
  it("T01 ×○○○：確定 3／T02 ×○?○○：2〜4／T03 ×○○?：0〜3", () => {
    expect([st("×○○○").finding!.claim, st("×○○○").finding!.lower]).toEqual([{ n: 3, most: 3, edge: "2026-11-07", unknownDays: 0, expected: 4, used: 4 }, undefined]);
    expect(st("×○?○○").finding!.claim).toMatchObject({ n: 2, most: 4 });
    expect(st("×○○?").finding!.claim).toMatchObject({ n: 0, most: 3 });
  });
  it("T04 ○○○：3 以上・上は開く／T05 ?○○：2 以上・上は開く／T06 ???：足りない", () => {
    expect(st("○○○").finding!.claim).toEqual({ n: 3, unknownDays: 0, expected: 3, used: 3 });
    expect(st("?○○").finding!).toMatchObject({ claim: { n: 2, unknownDays: 1 }, lower: ["n"] });
    expect(st("?○○").finding!.claim.most).toBeUndefined();
    expect(st("???").short).toMatchObject({ have: 0, need: 1 });
  });
  it("T07 ○?×：確定 0／T08 ?×○○：確定 2（edge より前の分からない日は数えに入らない）", () => {
    expect([st("○?×").finding!.claim, st("○?×").finding!.lower]).toEqual([{ n: 0, most: 0, edge: "2026-11-10", unknownDays: 0, expected: 3, used: 2 }, undefined]);
    expect([st("?×○○").finding!.claim.n, st("?×○○").finding!.claim.most, st("?×○○").finding!.lower]).toEqual([2, 2, undefined]);
  });
  it("T09 空の系列は足りない／T10・T11 重複・逆順は断る", () => {
    const empty = { ...seq("○"), points: [] };
    expect(runA(aggStreak, empty, { meets: 0 }).short).toMatchObject({ have: 0, need: 1 });
    const s = seq("○○○");
    expect(() => runA(aggStreak, { ...s, points: [s.points[0], s.points[1], s.points[1], s.points[2]] }, { meets: 0 })).toThrow(/日が飛んだ/);
    expect(() => runA(aggStreak, { ...s, points: [...s.points].reverse() }, { meets: 0 })).toThrow(/日が飛んだ/);
  });
  it("T12 12/31→1/1・T13 うるう年の 2/29 は続いた日", () => {
    expect(st("×○○○", { end: "2027-01-01", fetchedAt: "2027-01-05T09:00" }).finding!.claim).toMatchObject({ n: 3, edge: "2026-12-29" });
    expect(st("×○○○", { end: "2028-03-01", fetchedAt: "2028-03-05T09:00" }).finding!.claim).toMatchObject({ n: 3, edge: "2028-02-27" });
  });
  it("T14 終わりの日が期間の最後でなければ断る（期間の最後の日を渡し忘れた）", () => {
    const s = seq("×○○○");
    expect(() => runA(aggStreak, { ...s, points: s.points.slice(0, -1) }, { meets: 0 })).toThrow(/期間の最後でない/);
  });
  it("T15 0.5 mm が 11 日：1 mm 未満の日が 11 日（降らなかった日ではない。意味の名前も閾値つき）", () => {
    expect(st("×○○○○○○○○○○○", { mm: { "○": 0.5 } }).finding!.claim).toMatchObject({ n: 11, most: 11 });
    expect(meaningOf("streak.dryDays")?.label).toBe("1mm以上の雨が無い日が続いた日数");
  });
  it("T16 終わりの日が取得の時点で終わっていなければ断る（今日の途中を終わった日として数えない）", () => {
    expect(() => st("×○○○", { fetchedAt: "2026-11-10T15:00" })).toThrow(/取得の時点で終わっていない/);
    expect(st("×○○○", { fetchedAt: "2026-11-11T00:00" }).finding!.claim.n).toBe(3);
  });
  it("T17 予報の行は断らず分からない日にする（R4-06：観測の続きに予報を混ぜない、理由は pending で残す）", () => {
    const s = seq("×○○○");
    const pts = s.points.map((p, i) => (i === 3 ? { t: p.t, val: { none: "pending" as const } } : p));
    const f = runA(aggStreak, { ...s, points: pts }, { meets: 0 }).finding!;
    expect(f.claim).toMatchObject({ n: 0, most: 3, unknownDays: 1 }); // 終わりの日が予報の行：下限 0（「続いていない」ではない）
    expect(f.lower).toEqual(["n"]);
    expect(f.excluded).toEqual([{ t: pts[3]!.t, why: "pending" }]);
  });
  it("T17b 公開の入口でも、昨日の行が予報のままなら投げずに分からない日（R4-06 の反例）", () => {
    const ds = days([0, 5, 0, 0, 0, 0, 0, 0, 0, 0]);
    ds[9] = { ...ds[9]!, row: row(D[9]!, { type: "forecast", rain: 0 }) };
    const a = aggregateOf("streak.dryDays", "47893", ds, FRAME);
    const f = a.result && "finding" in a.result ? a.result.finding : undefined;
    expect(f?.claim).toMatchObject({ n: 0, most: 8, edge: "2026-11-02", unknownDays: 1 });
  });
  it("T18 疑問値（#）の日は使わない（R4-07：確定的な演算に疑問値を使わない、理由は doubtful で残す）", () => {
    const f = dry([0, 5, 0, 0, 0, 0, 0, 0, 0, 0], (d) => (d === "2026-11-08" ? { raw: { rain: "0.0#" } } : {})).finding!;
    expect(f.claim).toMatchObject({ n: 2, most: 8, edge: "2026-11-02", unknownDays: 1 });
    expect(f.excluded).toEqual([{ t: "2026-11-08", why: "doubtful" }]);
  });
});

describe("三値の全部の組み合わせ（1〜8 日、3^n 通り）：分からない日を成り立つ・成り立たないに置き換えた全部の場合の最小と最大が、答えの n と most", () => {
  /** 確かな並びの、終わりからの ○ の続き。 */
  const runOf = (xs: string[]) => {
    let k = 0;
    for (let i = xs.length - 1; i >= 0 && xs[i] === "○"; i--) k++;
    return k;
  };
  it("全部の組み合わせで一致する", () => {
    let checked = 0;
    for (let len = 1; len <= 8; len++) {
      for (let code = 0; code < 3 ** len; code++) {
        const xs = Array.from({ length: len }, (_, i) => "○×?"[Math.floor(code / 3 ** i) % 3]);
        const q = xs.flatMap((c, i) => (c === "?" ? [i] : []));
        const out = st(xs.join(""));
        if (q.length === len) {
          expect(out.short, xs.join("")).toBeDefined();
          continue;
        }
        const runs = Array.from({ length: 2 ** q.length }, (_, m) => runOf(xs.map((c, i) => (c === "?" ? ((m >> q.indexOf(i)) & 1 ? "○" : "×") : c))));
        const lo = Math.min(...runs);
        const hi = Math.max(...runs);
        const f = out.finding!;
        expect(f.claim.n, xs.join("")).toBe(lo);
        // 系列の全部が ○ になれる（× が 1 つも無い）なら、頭より前も続いていたかもしれない：上は開く
        if (!xs.includes("×")) expect([f.claim.most, hi], xs.join("")).toEqual([undefined, len]);
        else expect(f.claim.most, xs.join("")).toBe(hi);
        expect(f.lower === undefined, xs.join("")).toBe(lo === hi && xs.includes("×"));
        checked++;
      }
    }
    // 1〜8 日の 3^n の和 9840 から、全部 ? の 8 通りを引いた数
    expect(checked).toBe(9832);
  });
});
