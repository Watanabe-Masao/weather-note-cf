// 記述と統計の判定を分ける（DS-13、WPE 外部レビュー ER-13、2026-12-03）。
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { hasStatJudgement } from "../shared/judgement";
import { verifyLine } from "../shared/insights/verify";
import { verifyReview } from "../shared/reviewText";
import { NORMALS_PERIOD, spreadRefAt } from "../shared/wpe/ops/standing";
import { NORMAL_SPREAD } from "../shared/normalSpread";
import { USUAL_WORDS } from "../shared/usual";
import { placeWord } from "../src/ui/tempStanding";

describe("統計の判定の言葉（shared/judgement.ts）", () => {
  it("判定の言葉を見分け、記述の言葉は通す", () => {
    for (const w of ["異常な暑さ", "極端に少ない", "記録的な大雨", "観測史上いちばん", "めったにない", "珍しい寒さ"]) expect(hasStatJudgement(w), w).toBe(true);
    for (const w of [...USUAL_WORDS, "いちばん高い", "高い方から3番目", "5年の幅の中", "5年のどの年より高い", "ここ5年より 1.2℃ 高い"]) expect(hasStatJudgement(w), w).toBe(false);
    expect(hasStatJudgement(placeWord([1, 2, 3], 3))).toBe(false);
  });
});

describe("AI の言い換えの検査が、判定の言葉を足した文を落とす", () => {
  it("まとめの文（verifyLine）：元の文に無ければ落とし、あれば通す", () => {
    expect(verifyLine("昨日より 2.1℃ 高い一日でした。", "昨日より 2.1℃ 高い、異常な一日でした。")).toBe("judgement");
    expect(verifyLine("昨日より 2.1℃ 高い一日でした。", "昨日より 2.1℃ 高い一日でした。")).toBeNull();
    expect(verifyLine("記録的短時間大雨情報が出ました。", "記録的短時間大雨情報が出ていました。")).toBeNull();
  });
  it("ふりかえり（verifyReview）：事実に無ければ落とす", () => {
    const facts = ["気温はここ5年より 1.2℃ 高い（5年の幅の中）。"];
    expect(verifyReview(facts, "気温はここ5年より 1.2℃ 高い月でした。")).not.toContain("judgement");
    expect(verifyReview(facts, "気温はここ5年より 1.2℃ 高い、記録的な月でした。")).toContain("judgement");
  });
});

describe("決まりで作る言葉に、判定の言葉を入れない（気象庁の言葉を引く行は除く）", () => {
  const FILES = ["src/ui/tempStanding.ts", "src/ui/TempStanding.tsx", "shared/recent.ts", "shared/reviewText.ts", "shared/insights/words.ts", "shared/insights/day.ts", "shared/insights/month.ts", "shared/words/dayInsight.ts", "shared/words/nearGap.ts", "shared/insights/pair.ts", "shared/insights/issue.ts", "src/ui/MonthReview.tsx", "src/monthStats.ts", "src/monthRecent.ts", "src/ui/month/MonthTile.tsx", "src/ui/month/RecentNote.tsx", "src/ui/month/MonthCalendar.tsx", "src/ui/month/MonthGraph.tsx", "src/ui/month/MonthDayCard.tsx", "src/ui/month/MonthReport.tsx", "src/ui/month/WeekDetail.tsx", "src/ui/month/FeelMonth.tsx"];
  // コメントを外す（// と /* */）。AI への頼みの文（REVIEW_SYSTEM）は「足さない」と書くので外す。
  const strip = (s: string) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1").replace(/export const REVIEW_SYSTEM = \[[\s\S]*?\]\.join\("\\n"\);/, "");
  it.each(FILES)("%s", (f) => {
    const bad = strip(readFileSync(f, "utf8"))
      .split("\n")
      .filter((l) => hasStatJudgement(l) && !/気象庁/.test(l));
    expect(bad).toEqual([]);
  });
});

describe("「ふつう〜かなり」の物差しを結果に残す（spreadRefAt）", () => {
  it("境目と一緒に、平年の版と散らばりを数えた期間を返す", () => {
    const r = spreadRefAt(NORMAL_SPREAD, "47893", "max", "2026-12-03")!;
    expect(r.normals).toBe(NORMALS_PERIOD);
    expect(r.period).toBe(NORMAL_SPREAD[0].period.max);
    expect(r.p).toHaveLength(3);
    expect(spreadRefAt(NORMAL_SPREAD, "47893", "temp", "2026-12-03")!.period).toBe(NORMAL_SPREAD[0].period.temp);
    expect(spreadRefAt(NORMAL_SPREAD, "00000", "max", "2026-12-03")).toBeNull();
  });
});
