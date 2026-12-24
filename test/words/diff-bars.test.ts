// 気温の差の棒の言葉（shared/words/diffBars.ts）。画面を描く試験（test/data/near-bars・day-diff-bars）に出てこない場面の言葉を、手で書いた答えで見る。
import { describe, expect, it } from "vitest";
import { nearBasis, seenBasis } from "../../shared/claims/diffBars";
import { readSaid } from "../../shared/said";
import { basisSaid, barValueSaid, dayCaptionSaid, gapHeadSaid, nearCaptionSaid, noGapSaid, valueOrNoneSaid } from "../../shared/words/diffBars";

const today = { name: "today", outlook: false } as const;
describe("気温の差の棒の言葉", () => {
  it("差が出せないわけ", () => expect((["wait", "none", "refused", "range", "noSelf", "insufficient"] as const).map((w) => readSaid(noGapSaid(w)))).toEqual(["観測待ち", "値が無い", "比べない", "向きが決まらない", "この日の値が無い", "資料不足"]));
  it("値の印：下限は「以上」、資料不足は「]」、値が無ければ「値なし」", () =>
    expect([barValueSaid({ v: -1, digits: 1, mark: "atLeast" }), barValueSaid({ v: 3.25, digits: 1, mark: "insufficient" }), valueOrNoneSaid(null)].map(readSaid)).toEqual(["-1.0以上", "3.3]", "値なし"]));
  it("何の値か：時刻で切った比べが先、予報どうしは行と真ん中の値で言い方が違う", () => {
    const words = (v: { T: number | null; fc: boolean }) => [nearBasis(v), seenBasis(v)].map((b) => readSaid(basisSaid(b)));
    expect([words({ T: 14, fc: false }), words({ T: null, fc: true }), words({ T: null, fc: false })]).toEqual([["14時まで", "14時まで"], ["予報どうし", "予報"], ["日の最高", "最高"]]);
  });
  it("同じ高さは「と」、違えば「より」", () => expect([gapHeadSaid(today, "value", "level"), gapHeadSaid(today, "outlook", "apart")].map(readSaid)).toEqual(["今日と", "今日の予報より "]));
  it("図の説明", () => {
    expect(readSaid(nearCaptionSaid(today, 14))).toBe("真ん中の線が今日。左は今日より低い日、右は高い日。昨日・先週とは14時までの最高どうし、明日とは予報どうし（斜線）");
    expect(readSaid(dayCaptionSaid({ name: "day", outlook: false }, "min", "none", null))).toBe("真ん中の線がこの日の最低。左は低い日、右は高い日");
  });
});
