// 見せる差（shared/claims/shownDiff.ts の状態と、shared/words/shownDiff.ts の書き方）。表の符号と札の矢印が、同じ状態から作られること。
// 12/24 まで、矢印は表の文字（「+2.7」）を読み取って作っていた。前の書き替え方を試験の中に書き、同じ文字になることを見る。
import { describe, expect, it } from "vitest";
import { readSaid } from "../../shared/said";
import { formatNumber, roundJma } from "../../shared/numbers";
import { type DiffSaid, shownDiffOf } from "../../src/shownDiff";

const parts = (d: DiffSaid | null) => d && { signed: readSaid(d.signed), head: readSaid(d.head), bound: d.bound && readSaid(d.bound), arrow: readSaid(d.arrow) };
/** 前の符号つきの差（12/24 までの src/design/format.ts signedDiff）。今の入口と比べるために、ここに書いて残す。 */
const signedDiff = (a: number, b: number, digits: number): string => {
  const d = roundJma(roundJma(a, digits) - roundJma(b, digits), digits);
  return d === 0 ? `±${formatNumber(0, digits)}` : d > 0 ? `+${formatNumber(d, digits)}` : `−${formatNumber(-d, digits)}`;
};
/** 前の決め方（src/dayDetail.ts cappedDiff）。 */
const cappedBefore = (a: number, b: number, digits: number, cap: number, words: readonly [string, string]): string => {
  if (a < cap && b < cap) return signedDiff(a, b, digits);
  if (a >= cap && b >= cap) return "不明";
  const k = 10 ** digits;
  const least = Math.floor((a >= cap ? cap - b : cap - a) * k + 1e-9) / k;
  if (least <= 0) return `${a >= cap ? words[0] : words[1]}（差は不明）`;
  return a >= cap ? `+${least.toFixed(digits)}以上` : `−${least.toFixed(digits)}以下`;
};
/** 前の矢印（src/ui/CompareSummary.tsx arrowDiff）。 */
const arrowBefore = (d: string): string => (/^\+/.test(d) ? `↑ ${d.slice(1)}` : /^[−-]/.test(d) ? `↓ ${d.slice(1)}` : /^±0+(?:\.0+)?(?:分)?$/.test(d) ? "＝" : d);
/** 前の「以上・以下」の分け方（src/compareSummaryRead.ts splitBound）。 */
const boundBefore = (d: string) => {
  const m = /^(.*?)(以上|以下)$/.exec(d);
  return m ? { head: m[1], bound: m[2] } : { head: d, bound: null };
};

describe("見せる差の書き方", () => {
  it("手で書いた例：符号と矢印", () => {
    const of = (a: number, b: number, digits = 1, o: Parameters<typeof shownDiffOf>[3] = {}) => parts(shownDiffOf(a, b, digits, o));
    expect(of(12.7, 10)).toEqual({ signed: "+2.7", head: "+2.7", bound: null, arrow: "↑ 2.7" });
    expect(of(10, 10.2)).toEqual({ signed: "−0.2", head: "−0.2", bound: null, arrow: "↓ 0.2" });
    expect(of(10, 10)).toEqual({ signed: "±0.0", head: "±0.0", bound: null, arrow: "＝" });
    expect(of(62, 62, 0)?.signed).toBe("±0");
    expect(of(20, 12.04, 1, { cap: 20, unit: "km" })).toEqual({ signed: "+7.9以上", head: "+7.9", bound: "以上", arrow: "↑ 7.9以上" });
    expect(of(1.7, 20, 1, { cap: 20, unit: "km" })).toEqual({ signed: "−18.3以下", head: "−18.3", bound: "以下", arrow: "↓ 18.3以下" });
    expect(of(20, 12, 1, { apart: true })?.arrow).toBe("比べられない");
  });
  it("値が無い・数でない・資料不足なら、差を書かない", () => {
    for (const [a, b] of [[null, 1], [1, null], [undefined, 1], [Number.NaN, 1], ["3", 1]]) expect(shownDiffOf(a, b, 1)).toBeNull();
    expect(shownDiffOf(12, 10, 1, { insufficient: true })).toBeNull();
    expect(shownDiffOf(null, 10, 1, { apart: true })).toBeNull();
  });
  it("前の決め方と同じ文字（上限なし：−6〜6 を 0.05 刻みどうし、上限あり：18〜21 を 0.05 刻みどうし。桁 0・1）", () => {
    const seen = new Set<string>();
    const wrong: string[] = [];
    const range = (lo: number, hi: number) => Array.from({ length: Math.round((hi - lo) * 20) + 1 }, (_, i) => Math.round((lo + i / 20) * 100) / 100);
    for (const [xs, cap] of [[range(-6, 6), undefined], [range(18, 21), 20]] as const)
      for (const digits of [0, 1])
        for (const unit of ["km", "℃"])
          for (const a of xs)
            for (const b of xs) {
              const before = cap == null ? signedDiff(a, b, digits) : cappedBefore(a, b, digits, cap, unit === "km" ? ["長い", "短い"] : ["大きい", "小さい"]);
              const now = parts(shownDiffOf(a, b, digits, { cap, unit }))!;
              const same = now.signed === before && now.arrow === arrowBefore(before) && now.head === boundBefore(before).head && now.bound === boundBefore(before).bound;
              if (!same) wrong.push(`${a} と ${b}（桁 ${digits}）：前 ${before}、今 ${now.signed}・${now.arrow}`);
              seen.add(before.replace(/[\d.]+/, "n"));
            }
    expect(wrong.slice(0, 5)).toEqual([]);
    expect([...seen].sort()).toEqual(["+n", "+n以上", "±n", "−n", "−n以下", "不明", "大きい（差は不明）", "小さい（差は不明）", "短い（差は不明）", "長い（差は不明）"].sort());
  });
});
