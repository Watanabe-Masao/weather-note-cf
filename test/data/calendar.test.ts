// 暦の決まりの入口（shared/calendar.ts、段 1：移すだけ）。今の動きを固定する。段 2・3 で意味を変えるときは、この試験を書き換える。
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { CALENDAR_REGISTRY, foldLeapDayYearsBack, isLeapDay, recentDaysBack, recentFetchDays, withoutLeapDay } from "../../shared/calendar";
import { sameDateBack } from "../../shared/conditions";
import { compareDays } from "../../shared/recent";
import { recentDays } from "../../src/monthRecent";

describe("暦の決まりの入口（段 1：今の動き）", () => {
  it("2/29 を見分ける。ここ5年の比べる日は、期間なら 2/29 も入れ、選んだ日々なら外す（段 3、ref.recent5@3）", () => {
    expect(isLeapDay("2024-02-29")).toBe(true);
    expect(isLeapDay("2024-02-28")).toBe(false);
    expect(withoutLeapDay(["2024-02-28", "2024-02-29", "2024-03-01"])).toEqual(["2024-02-28", "2024-03-01"]);
    expect(compareDays(["2024-02-28", "2024-02-29", "2024-03-01"], "2026-12-10")).toEqual(["2024-02-28", "2024-02-29", "2024-03-01"]);
    expect(compareDays(["2024-02-15", "2024-02-29"], "2026-12-10")).toEqual(["2024-02-15"]);
  });
  it("ここ5年の k 年前の日：期間は k 年前の同じ期間の暦の日すべて（月の末日は末日まで）、選んだ日々は 1 日ずつで 2/29 を外す", () => {
    expect(recentDaysBack(["2025-02-27", "2025-02-28"], 1, "calendar")).toEqual(["2024-02-27", "2024-02-28", "2024-02-29"]);
    expect(recentDaysBack(["2025-02-27", "2025-02-28"], 1, "exclude")).toEqual(["2024-02-27", "2024-02-28"]);
    expect(recentDaysBack(["2024-02-01", "2024-02-29"], 1, "calendar")).toEqual(["2023-02-01"]);
  });
  it("取りに行く日は、比べに使う日と同じ当て方（暦に無い日 2023-02-29 は並ばない。段 3 で直した、審査 L-01）", () => {
    expect(recentFetchDays(["2024-02-29"], 2, "calendar")).toEqual([]);
    expect(recentDays(["2024-02-28", "2024-02-29"])).toEqual(["2023-02-28", "2022-02-28", "2021-02-28", "2020-02-28", "2020-02-29", "2019-02-28"]);
    expect(recentDays(["2024-02-29"]).some((d) => /-02-29$/.test(d) && !d.startsWith("2020"))).toBe(false);
  });
  it("似た条件の日の中心は、2/29 が無い年では 2/28 に寄せる（conditions.ts から移した）", () => {
    expect(foldLeapDayYearsBack("2028-02-29", 1)).toBe("2027-02-28");
    expect(foldLeapDayYearsBack("2028-02-29", 4)).toBe("2024-02-29");
    expect(sameDateBack).toBe(foldLeapDayYearsBack);
  });
  it("登録は 4 種類の比べのどれかで、意味を変える段は 2〜4", () => {
    for (const e of CALENDAR_REGISTRY) {
      expect(["boxes", "dayPairs", "seasonLine", "outside"]).toContain(e.kind);
      expect([2, 3, 4, null]).toContain(e.stage);
    }
  });
});

// 見張り（審査 L-10）：2/29 を扱うコードが、登録の外に増えないように。文字（02-29・2/29・2月29日・29 February）に加え、
// 日付の繰り上がりで月末に寄せる書き方（setUTCDate(0)）も探す。探し方の限界：別名の関数や、日数の計算で 2/29 を飛ばす書き方は拾わない。
const KNOWN = [
  "shared/calendar.ts", // 入口
  "shared/prevYear.ts", // 前年の日の正本
  "shared/recent.ts", // compareDays（入口を通す）と注釈
  "shared/wpe/publicPeriod.ts", // 相手の無い日を足す入口 pairDiffWithOnlyOf（段 2。12/18 R4-10 で public.ts から移した）
  "shared/claims/plan.ts", // 比べ方の計画：B の相手の無い日は 2/29 だけ（12/15 意味の鍵の再審査 K2-02）
  "shared/wpe/reference.ts", // REF_RECENT5 の leapDay（段 3 で置き換え）
  "shared/reviewText.ts", // AI の注釈（段 3）
  "shared/conditions.ts", // 似た条件の日（入口の foldLeapDayYearsBack を通す。季節の線）
  "shared/dates.ts", // 暦にある日かの確かめ（2026-02-29 を通さない）
  "shared/normals.ts", // 平年値の 2/29 の行（季節の線）
  "shared/normalSpread.ts", // 366 日の表（季節の線）
  "shared/usualRange.ts", // 「ふつう」の物差しの 366 日の表（12/20）
  "shared/usual.ts", // 「ふつう」の入口：366 日の表の位置（12/20）
  "shared/wpe/ops/standing.ts", // 366 日の表の位置（季節の線）
  "shared/seasonWalk.ts", // 季節の歩み：冬の並びに 2/29 の枠（月日合わせ。無い年は空）
  "shared/seasonCalendar.ts", // 季節の暦の正本（R7-01 で seasonWalk から分けた）：月日の並びの 2/29 の枠と、無い年の 2/29
  "shared/claims/seasonTemp.ts", // 季節の中の最高気温：平年値を実際の日付の月日で引く（2/29 はうるう年の窓にだけ出る。T-ST05）
  "shared/claims/lastYearMax.ts", // 去年のこの時期：今日が 2/29 なら去年の 2/28 を中心に（窓は実際の日付で 31 日）
  "shared/claims/monthDays.ts", // 月の初めからの日数：2/29 の無い年は比べない（12/26）
  "shared/claims/dayRef.ts", // 比べる日が無いわけの名前（前年に 2/29 が無い）
  "shared/words/dayRef.ts", // その文
  "shared/words/shownDiff.ts", // 組の差に 2/29 を足して比べたことを添える文
  "src/pairDiffRead.ts", // 表の差の欄：2/29 を足して比べた日数の添え書き
  "shared/words/todayPair.ts", // 今日の答え：前年に同じ日付が無い日のわけの文
  "src/ui/YearStrip.tsx", // 年の並び：その年に無い 2/29 は数えない（dateIn が null）
  "src/compare.ts", // 比べる画面の 2/29 の文（1 日ずつの組）
  "src/lineup.ts", // 並べる：2/29 の無い年は「日なし」の列を残す（1/1）
  "src/monthStats.ts", // 組でそろえた差に、相手の無い 2/29 を足す（段 2）
  "src/monthRecent.ts", // ここ5年の注（段 3）
  "src/ui/month/MonthTile.tsx", // 前年との差の注（段 2）
  "src/ui/month/RecentNote.tsx", // ここ5年の説明の表（段 3）
  "src/ui/YearReview.tsx", // 年の概要の注（段 2）
];
// 前に数字があるもの（12/29・12月29日）は、うるう日ではない
const PATTERN = /02-29|(?<!\d)2\/29|(?<!\d)2月29日|29 February|setUTCDate\(0\)/;
function files(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) return n === "node_modules" ? [] : files(p);
    return /\.(ts|tsx)$/.test(n) && !/\.test\./.test(n) ? [p] : [];
  });
}
describe("暦の見張り", () => {
  it("2/29 を扱うファイルは、知っている物だけ", () => {
    const hit = ["src", "shared", "worker"].flatMap(files).filter((p) => PATTERN.test(readFileSync(p, "utf8"))).map((p) => p.replace(/\\/g, "/")).sort();
    expect(hit).toEqual([...KNOWN].sort());
  });
});
