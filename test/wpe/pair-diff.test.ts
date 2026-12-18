// 組でそろえた差（WPE M6 Phase 7 P5c-2、集計の契約 Q8・2-5 の 1）：public.ts の pairDiffOf。
import { describe, expect, it } from "vitest";
import type { WeatherRow } from "../../shared/types";
import { type AggDay, pairDiffOf, pairDiffWithOnlyOf } from "../../shared/wpe/publicPeriod";

const FETCHED = Date.parse("2026-12-07T00:00:00Z");
const NOW = "2026-12-07T10:00";
const row = (date: string, o: Partial<WeatherRow> = {}): WeatherRow => ({ date, n: 0, type: "actual", provider: "JMA", raw: {}, quality: {}, temp: 10, max: 15, min: 5, rain: 2, sun: 5, ...o });
const dates = (from: string, n: number) => Array.from({ length: n }, (_, i) => new Date(Date.parse(`${from}T00:00:00Z`) + i * 864e5).toISOString().slice(0, 10));
const A = dates("2026-11-01", 30);
const B = dates("2025-11-02", 30); // 前年同曜日（364 日前）
/** 30 日。missing の日は行が無い（日は渡す：予定の日は渡された日）。 */
const side = (ds: string[], missing: string[] = [], o: (d: string, i: number) => Partial<WeatherRow> = () => ({})): AggDay[] =>
  ds.map((d, i) => ({ date: d, row: missing.includes(d) ? null : row(d, o(d, i)), fixed: true, fetchedAt: FETCHED }));
const frames = { a: { from: "2026-11-01", to: "2026-12-01" }, b: { from: "2025-11-02", to: "2025-12-02" } };
const pair = (meaning: string, a: AggDay[], b: AggDay[]) => pairDiffOf(meaning, "47893", { a, b }, frames, { now: NOW });

describe("組でそろえた差（P5c-2）", () => {
  it("両側そろっていれば、差は両側の値の差（組 30／30）", () => {
    const r = pair("period.tempMean", side(A, [], () => ({ temp: 12 })), side(B));
    expect(r.answer.ok).toBe(true);
    expect(r.result).toEqual({ a: 12, b: 10, d: 2, pairs: 30, expected: 30, used: { a: A, b: B, provisional: [] } });
  });
  it("片側が欠けた日は、両側とも外して比べる（欠けた組 3 = 10% まで）。外した日の相手の値は差に入らない", () => {
    // 前年の 3 日だけ 40℃。今年のその 3 日が欠けていれば、その 3 組は外れて差に入らない
    const a = side(A, [A[0], A[1], A[2]]);
    const b = side(B, [], (_d, i) => (i < 3 ? { temp: 40 } : {}));
    expect(pair("period.tempMean", a, b).result).toEqual({ a: 10, b: 10, d: 0, pairs: 27, expected: 30, used: { a: A.slice(3), b: B.slice(3), provisional: [] } });
  });
  it("合計と日数も同じ組の上で（雨の日：下限ではなく組の上の数）", () => {
    const a = side(A, [A[5]], (_d, i) => ({ rain: i % 2 ? 0 : 3 }));
    const b = side(B, [], () => ({ rain: 0 }));
    expect(pair("period.rainTotal", a, b).result).toMatchObject({ a: 45, b: 0, d: 45, pairs: 29 });
    expect(pair("period.rainDays", a, b).result).toMatchObject({ a: 15, b: 0, d: 15, pairs: 29 });
  });
  it("欠けた組が 10% を超えたら差は出さない（30 日で 4 組）", () => {
    const r = pair("period.tempMean", side(A, A.slice(0, 2)), side(B, B.slice(10, 12)));
    expect(r.result).toMatchObject({ short: { pairs: 26, expected: 30 } });
    // 組が足りないときも、判明した採用の組を残す（12/15 再審査 2 回目 MK-08・実装計画 R08）：26 組。A の 11/1・11/2 と B の組の日は外れる。
    const u = r.result && "short" in r.result ? r.result.short.used : null;
    expect([u?.a.length, u?.b.length, u?.a.includes(A[0]!)]).toEqual([26, 26, false]);
  });
  it("資料不足の値も組から外す（片側の ] は、その組ごと外す）", () => {
    const a = side(A, [], (_d, i) => (i === 0 ? { quality: { temp: "insufficient" } } as Partial<WeatherRow> : {}));
    expect(pair("period.tempMean", a, side(B)).result).toMatchObject({ pairs: 29, expected: 30 });
  });
  it("前年の側を今の側より前に取っていても、両側それぞれの取得の時刻で確かめる（本番で差が全部「—」になった：#896 の直し）", () => {
    const early = Date.parse("2025-12-05T00:00:00Z");
    const b = side(B).map((d) => ({ ...d, fetchedAt: early }));
    const r = pair("period.tempMean", side(A, [], () => ({ temp: 12 })), b);
    expect([r.answer.ok, r.result]).toEqual([true, { a: 12, b: 10, d: 2, pairs: 30, expected: 30, used: { a: A, b: B, provisional: [] } }]);
  });
  it("台帳に無い意味は断る。日の数が違えば投げる", () => {
    expect(pair("period.tempSum", side(A), side(B)).answer).toMatchObject({ ok: false, refused: "unknown-meaning" });
    expect(() => pair("period.tempMean", side(A), side(B).slice(1))).toThrow();
  });
});

describe("組は日の順で渡す（12/14 意味の鍵の独立審査 MK-05・T09）", () => {
  // 系列はそれぞれ日の順に並べ直すので、片側だけ逆順の組を受けると、渡した組と別の組を数えてしまう。今は断る。
  // 断らずに数えたら、その答え（JSON）が出る。
  const tried = (a: AggDay[], b: AggDay[]) => {
    try {
      return JSON.stringify(pair("period.rainTotal", a, b).result);
    } catch (e) {
      return String(e);
    }
  };
  it("片側が逆順なら断る（別の組を黙って数えない）", () => expect(tried(side(A), side([...B].reverse()))).toBe("Error: 組でそろえた差：組の対応が日の順でない、または同じ日が 2 つある"));
  it("同じ日が 2 つあれば断る", () => expect(tried(side([...A.slice(0, 29), A[28]!]), side(B))).toBe("Error: 組でそろえた差：組の対応が日の順でない、または同じ日が 2 つある"));
});

describe("相手の無い日を足す差は、採用した組をそのまま使う（12/15 意味の鍵の再審査 K2-07・R09）", () => {
  // 2024/2/19〜29 と前年の同じ日付（2023/2/19〜28）。A の 2/19 は雨の値が欠け、B の 2/19 は 10mm、A の 2/29（相手の無い日）は 20mm、ほかは 0。
  // 組は 2/19 を外した 9 組（今年 0・前年 0）。暦の差は 9 組に 2/29 の 20 を足して +20。組を両側まとめて逆順に渡しても同じ。
  const a = dates("2024-02-19", 10);
  const b = dates("2023-02-19", 10);
  const rain = (d: string) => ({ rain: d === "2023-02-19" ? 10 : 0 });
  const sa = side(a, ["2024-02-19"], rain);
  const sb = side(b, [], rain);
  const leap = side(["2024-02-29"], [], () => ({ rain: 20 }));
  const run = (x: AggDay[], y: AggDay[]) => {
    const r = pairDiffWithOnlyOf("period.rainTotal", "47893", { a: x, b: y }, { a: leap, b: [] }, { now: NOW }).result;
    return r && "d" in r ? [r.d, r.pairs, r.expected] : r;
  };
  it("日の順に渡す：+20（9／10 組）", () => expect(run(sa, sb)).toEqual([20, 9, 10]));
  it("組を両側まとめて逆順に渡しても +20（前は +10）", () => expect(run([...sa].reverse(), [...sb].reverse())).toEqual([20, 9, 10]));
});
