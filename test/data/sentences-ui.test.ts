// 文の登録のうち、部品（.tsx）の中で文を作る所（段3 の最初の条件 4、12/14。第7版 3 章 4 の急ぐ所：月の概要・年の概要）。
// 共通の確かめ（test/support/packages/sentences.ts の K1〜K5）は test/quality/sentences.test.ts と同じ。jsx を読める側に置くので、
// 見張りはここで登録したファイルを UI_REGISTERED で知る（並びが同じことを下の試験で確かめる）。答えは手で書いた。
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { sameWeekdayBack } from "../../shared/prevYear";
import type { WeatherRow } from "../../shared/types";
import type { WeatherStore } from "../../src/data/store";
import { MonthReport } from "../../src/ui/month/MonthReport";
import { statsOf } from "../../src/monthStats";
import { febNoteText } from "../../src/ui/YearReview";
import { checkSentences, type SentenceScenes, UI_REGISTERED } from "../support/packages/sentences";
import { fakeStore } from "../support/store";

const days = Array.from({ length: 10 }, (_, i) => `2026-08-${String(i + 1).padStart(2, "0")}`);
const row = (d: string, o: Partial<WeatherRow> = {}) => ({ date: d, n: +d.slice(8), type: "actual", provider: "JMA", raw: {}, quality: {}, temp: 25, max: 29.04, min: 22.06, rain: 2, sun: 7, ...o }) as WeatherRow;
/** 月の報告（MonthReport）を、月の表と同じ入口（statsOf・pairsOf）を通る小さな store で描いて、文を 1 つずつに分ける。 */
function monthTexts(rows: WeatherRow[]): string[] {
  const daysB = days.map((d) => sameWeekdayBack(d));
  const store = fakeStore({ days: Object.fromEntries([...days.map((d, i) => [d, rows[i]]), ...daysB.map((d) => [d, null])]), other: "ready", kind: "fixed", fetchedAt: Date.parse("2027-02-01T00:00:00Z") }) as unknown as WeatherStore;
  const html = renderToStaticMarkup(createElement(MonthReport, { station: "47893", days, mo: statsOf(store, "47893", days), moB: statsOf(store, "47893", daysB), picked: false, standouts: [], typhoons: new Map(), typhoonsB: new Map(), typhoonKnown: null, store, daysB, parts: null }));
  return html
    .replace(/<[^>]+>/g, "\n")
    .split(/\n|(?<=。)/)
    .map((t) => t.trim())
    .filter((t) => /\d/.test(t) && /[ぁ-ん]/.test(t));
}

const UI_REGISTRY: { name: string; files: string[]; scenes: () => SentenceScenes }[] = [
  {
    name: "月の概要の報告の文（src/ui/month/MonthReport.tsx）",
    files: ["src/ui/month/MonthReport.tsx"],
    scenes: () => {
      // 8/1〜10：8/5 だけ最高 25.44（夏日）。過ぎた月なので観測だけ。
      const base = days.map((d, i) => row(d, { rain: 0, max: i === 4 ? 25.44 : 24.04 }));
      return {
        observed: monthTexts(base),
        plain: monthTexts(base),
        // 8/5 の最高が資料不足：夏日に数えない（「夏日（25℃以上）は 1日」と言わない。対照では言う）。
        insufficient: {
          texts: monthTexts(base.map((r, i) => (i === 4 ? { ...r, quality: { max: "insufficient" } } : r)) as WeatherRow[]),
          value: "は 1日",
          control: monthTexts(base),
        },
      };
    },
  },
  {
    name: "年の概要の 2 月の注（src/ui/YearReview.tsx febNoteText）",
    files: ["src/ui/YearReview.tsx"],
    scenes: () => {
      const r = row("2024-02-29", { max: 14.24, min: 5.06, rain: 15.54, sun: 0 });
      const note = (x: WeatherRow, m: "temp" | "rain" | "sun") => febNoteText({ a: 29, b: 28, leap: { side: "a", row: x } }, m, "2024", "2023") ?? "";
      return {
        observed: [note(r, "temp"), note(r, "rain")],
        plain: [note(r, "temp"), note(r, "rain"), note(r, "sun")],
        // 2/29 の雨 15.54 が資料不足：注に 15.5 を出さない（対照では出る）。
        insufficient: { texts: [note({ ...r, quality: { rain: "insufficient" } } as WeatherRow, "rain")], value: "15.5", control: [note(r, "rain")] },
      };
    },
  },
];

describe("層 2 文を作る所（部品の中の文の登録）", () => {
  for (const r of UI_REGISTRY)
    it(r.name, () => {
      const errors = checkSentences(r.scenes());
      if (errors.length) throw new Error(errors.join("\n"));
    });
  it("ここで登録したファイルと、見張りが登録済みとみなすファイル（UI_REGISTERED）が同じ", () => {
    expect(UI_REGISTRY.flatMap((r) => r.files).sort()).toEqual([...UI_REGISTERED].sort());
  });
});
