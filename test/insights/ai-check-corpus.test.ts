// AI の文の検査を、誤って通す文と誤って断る文の両方で確かめる（段2 工程8b、設計 AI の役目・7 章「AI の戻り」）。
// 断るはずの文（入れ替え・範囲の欠け・相手の取り違え）は必ず注入し、断った数と誤って通した数を分けて数える。
// 断ってはいけない文（言い換えだけの文・下限と同じ値の別の確定値、R2-08）も入れ、誤って断った数を数える。答えは手で書いた。
import { describe, expect, it } from "vitest";
import { verifyLine } from "../../shared/insights/verify";
import { verifyReview } from "../../shared/reviewText";

/** [元の文, AI の文, 断るべきか] */
const LINES: [string, string, boolean][] = [
  // 側の入れ替え（外部の P4。数・向き・相手の言葉の集まりは同じ）
  ["比較日は雨が5.1mm降り、今日は雨なしです。", "今日は雨が5.1mm降り、比較日は雨なしです。", true],
  ["日照は比較日が4.1時間、今日は0.1時間です。", "日照は今日が4.1時間、比較日は0.1時間です。", true],
  ["最高気温は、昨日より6.3℃低く、先週の日曜（11/22）より2.1℃高い見込み。", "最高気温は、先週の日曜（11/22）より6.3℃低く、昨日より2.1℃高い見込み。", true],
  // 最高と最低の入れ替え（SA-10）
  ["今日の最高は25.0℃、最低は10.0℃の見込み。", "今日の最高は10.0℃、最低は25.0℃の見込み。", true],
  // 言い換えだけ（通すべき）
  ["比較日は雨が5.1mm降り、今日は雨なしです。", "比較日は5.1mmの雨が降り、今日は雨なしです。", false],
  ["最高気温は、昨日より6.3℃低く、先週の日曜（11/22）より2.1℃高い見込み。", "最高気温は昨日より6.3℃低く、先週の日曜（11/22）より2.1℃高い見込みです。", false],
  ["今日の最高は25.0℃、最低は10.0℃の見込み。", "今日の最高は25.0℃で、最低は10.0℃の見込みです。", false],
];

const FACTS = [
  "2026年11月の29日分（11/29まで）の記録です。",
  "最高気温の平均は19.3℃、最低気温の平均は9.5℃。",
  "雨の量は少なくとも1.0mm（11/14 の値が欠け）。",
  "日照時間は1.0時間。前年同曜日より2.0時間少ない。",
  "平均気温は14.0℃。前年同曜日と、両方の年に値のある28日で比べて同じくらい。",
];
/** [AI の文, 断るべきか] */
const REVIEWS: [string, boolean][] = [
  ["最高気温の平均は9.5℃、最低気温の平均は19.3℃でした。", true], // 最高と最低の入れ替え
  ["雨の量は1.0mmでした。", true], // 下限を確定の数のように言う
  ["平均気温は14.0℃で、前年同曜日と同じくらいでした。", true], // 「同じ」から比べた日数を落とした（SA-10）
  ["日照時間は1.0時間で、前年同曜日より2.0時間少なくなりました。", false], // 下限と同じ値の、別の確定値（R2-08：前は断っていた）
  ["最高気温の平均は19.3℃、最低気温の平均は9.5℃でした。", false],
  ["雨の量は少なくとも1.0mmでした。", false],
  ["平均気温は14.0℃で、両方の年に値のある28日で比べて、前年同曜日と同じくらいでした。", false],
];

describe("AI の文の検査：断った数と誤って通した数を分けて数える（段2 工程8b）", () => {
  it("1 文の検査（日・比較）：誤って通す 0、誤って断る 0", () => {
    const wronglyPassed = LINES.filter(([r, a, bad]) => bad && verifyLine(r, a) == null).map(([, a]) => a);
    const wronglyRefused = LINES.filter(([r, a, bad]) => !bad && verifyLine(r, a) != null).map(([r, a]) => `${a}（${verifyLine(r, a)}）`);
    expect({ wronglyPassed, wronglyRefused }).toEqual({ wronglyPassed: [], wronglyRefused: [] });
    expect(LINES.filter(([, , bad]) => bad).length).toBeGreaterThan(0); // 分母 0 は未確認
  });
  it("月のふりかえりの検査：誤って通す 0、誤って断る 0", () => {
    const wronglyPassed = REVIEWS.filter(([a, bad]) => bad && verifyReview(FACTS, a).length === 0).map(([a]) => a);
    const wronglyRefused = REVIEWS.filter(([a, bad]) => !bad && verifyReview(FACTS, a).length > 0).map(([a]) => `${a}（${verifyReview(FACTS, a).join("・")}）`);
    expect({ wronglyPassed, wronglyRefused }).toEqual({ wronglyPassed: [], wronglyRefused: [] });
  });
});
