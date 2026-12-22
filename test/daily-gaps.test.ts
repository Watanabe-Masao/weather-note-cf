// 日ごとの観測の欠けの判定（shared/availability.ts observedGap）と、週の点検での数え（worker/src/dailyGaps.ts）。
// 入力は 2025-11 の高知の実物のページ（test/fixtures/daily.html）を書き換えたもの。取り込み（collectDailyHistory）を通して表に入れる。
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { OBS_GAP_FIELDS, OBS_GAPS, type ObsGap, type ObsGapField, observedGap } from "../shared/availability";
import type { Station, WeatherRow } from "../shared/types";
import { dailyGapLines, dailyGapSpan } from "../src/account/dailyGapText";
import { auditDailyGaps } from "../worker/src/dailyGaps";
import { collectDailyHistory, ensureDailyHistorySchema, historyMonths } from "../worker/src/dailyHistory";
import { parseTable } from "../worker/src/jma-tables";
import { runWeeklyAudit } from "../worker/src/weeklyAudit";
import { d1 } from "./d1";

const KOCHI: Station = { precNo: 74, blockNo: "47893", name: "高知", prefecture: "高知県", lat: [33, 34], lon: [133, 32] };
const NOV = readFileSync(new URL("./fixtures/daily.html", import.meta.url), "utf8");
const TODAY = "2026-12-22";

/** 書き換えが実際に効いたことも確かめる。 */
function edit(html: string, from: string | RegExp, to: string): string {
  const out = html.replace(from, to);
  expect(out).not.toBe(html);
  return out;
}
const rowsOf = (html: string): WeatherRow[] => parseTable(html).map((r) => ({ ...r, date: `2025-11-${String(r.n).padStart(2, "0")}`, type: "actual" as const, provider: "JMA" }));
/** 11/1 の最高気温（実物は 22.7）のマスを書き換えたときの判定。 */
const maxCell = (cell: string, today = TODAY) => observedGap(rowsOf(edit(NOV, ">22.7<", `>${cell}<`))[0], "max", today);

describe("欠けの判定（observedGap）", () => {
  it("6種類がどれも当たる", () => {
    expect(observedGap(null, "max", TODAY)).toBe("untaken");
    // 読めない：列が見つからない・知らない書き方。空欄と同じ「公表待ち」に落とさない（30日以内の日でも）。
    const noMax = rowsOf(edit(NOV, />最高</g, ">高い方<"));
    expect(noMax.map((r) => observedGap(r, "max", "2025-12-01")).every((x) => x === "unreadable")).toBe(true);
    expect(observedGap(noMax[0], "min", TODAY)).toBeNull();
    const noSun = rowsOf(edit(NOV, /日照/g, "日の照り"));
    expect(observedGap(noSun[0], "sun", TODAY)).toBe("unreadable");
    expect(maxCell("22.7&amp;")).toBe("unreadable");
    expect(maxCell("22.7 ]")).toBe("insufficient");
    expect(maxCell("×")).toBe("absent");
    expect(maxCell("///")).toBe("absent");
    expect(maxCell("", "2025-11-10")).toBe("waiting");
    expect(maxCell("")).toBe("unexplained");
    expect(maxCell("--")).toBe("unexplained"); // 気温に「現象なし」は無い
  });
  it("値のある日は欠けではない（準正常・疑問値の印つき、降水量の「--」は 0mm）", () => {
    expect(maxCell("22.7 )")).toBeNull();
    expect(maxCell("22.7 #")).toBeNull();
    const dry = rowsOf(NOV).find((r) => r.raw?.rain === "--")!;
    expect(dry.rain).toBe(0);
    expect(observedGap(dry, "rain", TODAY)).toBeNull();
    // 「--)」（現象なし・準正常。高知 2008/7/4 の降水量の書き方）も 0mm で、欠けではない
    const [nearly] = rowsOf(edit(NOV, '1010.8</td><td class="data_0_0">0.0<', '1010.8</td><td class="data_0_0">-- )<'));
    expect(nearly).toMatchObject({ rain: 0, raw: { rain: "--)" }, quality: { rain: "partial" }, unpublished: [] });
    expect(observedGap(nearly, "rain", TODAY)).toBeNull();
  });
  it("空欄を待つのは30日目まで", () => {
    expect(maxCell("", "2025-12-01")).toBe("waiting"); // 11/1 から30日
    expect(maxCell("", "2025-12-02")).toBe("unexplained");
  });
});

const NOW = Date.parse("2026-12-21T18:10:00Z"); // 12/22 3:10（日本時間）

/** 2025-11 だけを試した表を作る（ほかの月の行・記録は無い）。 */
async function novOnly(html: string | null) {
  const db = d1();
  const get = async (url: string) => (html != null && url.includes("year=2025&month=11&") ? { ok: true, status: 200, text: async () => html } : { ok: false, status: 503, text: async () => "" });
  // ほかの月は「さっき失敗した」ことにして、取り込みに 2025-11 だけを選ばせる
  await ensureDailyHistorySchema(db);
  const log = db.raw.prepare("INSERT INTO daily_history_fetch_log (at, station, month, ok, rows, fixed, error) VALUES (?, '47893', ?, 0, 0, 0, 'x')");
  for (const m of historyMonths("2026-12-21")) if (m !== "2025-11") log.run(new Date(NOW - 60_000).toISOString(), m);
  await collectDailyHistory(db, null, [KOCHI], NOW, get);
  db.raw.prepare("DELETE FROM daily_history_fetch_log WHERE month <> '2025-11'").run();
  return db;
}
const zero = () => Object.fromEntries(OBS_GAPS.map((k) => [k, 0])) as Record<ObsGap, number>;
const item = (g: { items: { field: ObsGapField; have: number; gaps: Record<ObsGap, number>; sum: number }[] }, f: ObsGapField) => g.items.find((x) => x.field === f)!;

describe("全期間の数え（auditDailyGaps）", () => {
  it("表が空のとき、まだ試していない月は「これから取る」で、欠けと言わない", async () => {
    const db = d1();
    await ensureDailyHistorySchema(db);
    const [g] = await auditDailyGaps(db, NOW);
    expect(g).toMatchObject({ days: 0, from: null, to: null, toTake: historyMonths("2026-12-21").length, bad: [], badCount: 0 });
    expect(g.items.map((x) => x.sum)).toEqual([0, 0, 0, 0, 0]);
  });

  it("欠けの混ざった月で、項目ごとに合計が予定の日数と合い、正当でない日だけが一覧に出る", async () => {
    // 11/1 最高 → 資料不足、11/2 最高 → 知らない書き方、11/3 最低 → ×、11/4 平均 → 空欄。ほかの項目はそのまま。
    const cells = rowsOf(NOV);
    const day = (html: string, n: number, field: ObsGapField, to: string) => {
      const at = html.indexOf(`day=${n}&`) >= 0 ? html.indexOf(`day=${n}&`) : -1;
      expect(at).toBeGreaterThan(0);
      const raw = cells[n - 1].raw![field];
      const i = html.indexOf(`>${raw}<`, at);
      // その日の行の中のマスであること
      expect(html.slice(at, i)).not.toContain("</tr>");
      return `${html.slice(0, i)}>${to}<${html.slice(i + raw.length + 2)}`;
    };
    let html = day(NOV, 1, "max", "22.7 ]");
    html = day(html, 2, "max", "20.0&amp;");
    html = day(html, 3, "min", "×");
    html = day(html, 4, "temp", "");
    const db = await novOnly(html);
    // 11/20 の行が無い（入れる途中で止まった形）
    db.raw.prepare("DELETE FROM daily_history WHERE date = '2025-11-20'").run();
    const [g] = await auditDailyGaps(db, NOW);
    expect(g).toMatchObject({ days: 30, from: "2025-11-01", to: "2025-11-30" });
    expect(g.items.map((x) => x.field)).toEqual([...OBS_GAP_FIELDS]);
    expect(g.items.map((x) => x.sum)).toEqual([30, 30, 30, 30, 30]);
    expect(item(g, "temp")).toMatchObject({ have: 28, gaps: { ...zero(), untaken: 1, unexplained: 1 } });
    expect(item(g, "max")).toMatchObject({ have: 27, gaps: { ...zero(), untaken: 1, unreadable: 1, insufficient: 1 } });
    expect(item(g, "min")).toMatchObject({ have: 28, gaps: { ...zero(), untaken: 1, absent: 1 } });
    expect(item(g, "rain")).toMatchObject({ have: 29, gaps: { ...zero(), untaken: 1 } });
    expect(item(g, "sun")).toMatchObject({ have: 29, gaps: { ...zero(), untaken: 1 } });
    expect(g.bad).toEqual([
      { from: "2025-11-20", to: "2025-11-20", kind: "untaken", fields: [...OBS_GAP_FIELDS] },
      { from: "2025-11-04", to: "2025-11-04", kind: "unexplained", fields: ["temp"] },
      { from: "2025-11-02", to: "2025-11-02", kind: "unreadable", fields: ["max"] },
    ]);
    expect(g.badCount).toBe(3);
  });

  it("日照の列が見つからない月は、30日ぶんを1件にまとめて「読めない」と言う", async () => {
    const [g] = await auditDailyGaps(await novOnly(edit(NOV, /日照/g, "日の照り")), NOW);
    expect(item(g, "sun")).toMatchObject({ have: 0, gaps: { ...zero(), unreadable: 30 }, sum: 30 });
    expect(g.bad).toEqual([{ from: "2025-11-01", to: "2025-11-30", kind: "unreadable", fields: ["sun"] }]);
  });

  it("行の入らなかった月：平均気温の列が無くて断った月は「読めない」、取得の失敗は「取れていない」", async () => {
    const [a] = await auditDailyGaps(await novOnly(edit(NOV, />平均</g, ">なみ<")), NOW);
    expect(a.items.every((x) => x.gaps.unreadable === 30 && x.sum === 30)).toBe(true);
    const [b] = await auditDailyGaps(await novOnly(null), NOW);
    expect(b.items.every((x) => x.gaps.untaken === 30 && x.sum === 30)).toBe(true);
    expect(b.bad).toEqual([{ from: "2025-11-01", to: "2025-11-30", kind: "untaken", fields: [...OBS_GAP_FIELDS], error: "HTTP 503" }]);
  });
});

describe("週の点検への組み込み", () => {
  it("欠けがあっても「履歴」の合否は変えず、結果に数を残す", async () => {
    const r = await runWeeklyAudit(await novOnly(edit(NOV, /日照/g, "日の照り")), undefined, NOW);
    expect(r.dailyGaps?.[0].badCount).toBe(1);
    expect(r).toMatchObject({ historyOk: true, failed: [] });
  });
  it("合計が合わなければ点検の失敗にする", async () => {
    const db = await novOnly(NOV);
    // 列の値と、行の印が食い違う（列は値あり、行は空）：どちらの数えにも入る／入らない日ができる
    db.raw.prepare("UPDATE daily_history SET max = NULL WHERE date = '2025-11-05'").run();
    const r = await runWeeklyAudit(db, undefined, NOW);
    expect(r.failed).toHaveLength(1);
    expect(r.failed[0].message).toContain("29/30");
  });
  it("0 件も「なし」と書き、欠けは日と項目と種類で読める", async () => {
    const [ok] = await auditDailyGaps(await novOnly(NOV), NOW);
    const t = dailyGapLines(ok);
    expect(t.join("\n")).toContain("値あり 30日・欠け 0日");
    expect(t[t.length - 1]).toMatch(/なし$/);
    const [ng] = await auditDailyGaps(await novOnly(edit(NOV, /日照/g, "日の照り")), NOW);
    const s = dailyGapSpan(ng.bad[0]);
    for (const w of ["2025/11/1", "2025/11/30", "日照時間", "読めない"]) expect(s).toContain(w);
  });
});
