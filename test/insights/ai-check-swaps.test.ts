// AI の文の検査が、向き・数の役（何の数か）・側の入れ替えを断る（段2 の完了審査 A の SA-C-07）。12/14 は既知の失敗（it.fails）として固定し、
// 段3 の最初の条件 3 で直して it に戻した：1 文の検査は数に単位・数え方と同じ句の向きを結び、月の検査は数に側と向きを結んで、
// 「を…上回る・下回る」の言い方も比べの組に入れた。文は審査 A の添付（A-1・A-2）。答えは手で書いた。
// 実際の出力を機械的に壊した言い換えは test/insights/ai-check-real.test.ts。
import { describe, it } from "vitest";
import { verifyLine } from "../../shared/insights/verify";
import { reviewChosen, reviewFacts, verifyReview } from "../../shared/reviewText";

describe("1 文の検査は、向き・数の役の入れ替えを断る（SA-C-07）", () => {
  // [名前, 元の文, AI の文, 断るわけ]。わけも確かめる（数の結びつきの検査と向きの検査は、片方を外しても、もう片方が断ることがある）。
  const cases: [string, string, string, string][] = [
    ["向きの入れ替え（数と相手はそのまま）", "最高気温は昨日より6.3℃低い。先週の日曜（12/6）より2.1℃高い。", "最高気温は昨日より6.3℃高い。先週の日曜（12/6）より2.1℃低い。", "direction"],
    ["高い日と低い日の数の入れ替え", "前後7日では、比較日の週のほうが高い日が4日、低い日が3日で、週としての差ははっきりしません。", "前後7日では、比較日の週のほうが高い日が3日、低い日が4日で、週としての差ははっきりしません。", "direction"],
    ["順位と、予報の日数の入れ替え", "最高気温12.0℃は、前後1か月（38日分、先は7日先の予報まで）で3番目に低い見込み。", "最高気温12.0℃は、前後1か月（38日分、先は3日先の予報まで）で7番目に低い見込み。", "binding"],
    ["側の入れ替え（外部の P4）", "比較日は雨が5.1mm降り、今日は雨なしです。", "今日は雨が5.1mm降り、比較日は雨なしです。", "binding"],
  ];
  for (const [name, rule, ai, want] of cases)
    it(name, () => {
      const got = verifyLine(rule, ai);
      if (got == null) throw new Error(`誤って通した：${ai}`);
      if (got !== want) throw new Error(`断るわけが違う。出た：${got}、要る：${want}`);
    });
});

describe("月のふりかえりの検査は、側の入れ替えと向きの言い換えを断る（SA-C-07）", () => {
  const facts = reviewChosen(reviewFacts({ month: "2026-11", days: 28, upTo: "2026-11-28", max: { v: 22.1 }, min: { v: 12.3 }, rain: { v: 67, days: 8, prevDays: 12, pair: { a: 67, b: 49, days: 28, of: 28 } } } as never));
  // 事実：雨の量は67.0mm（1mm以上の雨の日は8日、前年同曜日は12日）。前年同曜日より18.0mm多い。
  const cases: [string, string][] = [
    ["雨の日の、今年と前年同曜日の入れ替え", "雨の量は67.0mmで、1mm以上の雨の日は12日、前年同曜日は8日でした。"],
    ["向きを逆に言い換える（多い → 下回る）", "雨の量は67.0mmで、前年同曜日を18.0mm下回りました。"],
    ["量と差の入れ替え（「より」を使わない形）", "雨の量は18.0mmで、前年同曜日を67.0mm上回りました。"],
  ];
  for (const [name, ai] of cases)
    it(name, () => {
      if (verifyReview(facts, ai).length === 0) throw new Error(`誤って通した：${ai}`);
    });
});
