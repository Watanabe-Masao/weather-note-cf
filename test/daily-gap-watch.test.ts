// 日ごとの観測の欠けの知らせ（12/22、提案書「日ごとの観測の欠けを確かめる見張り」段3）。
// 実物のページ（2025-11 の高知）を書き換え、取り込み → /api/health → 判断（judgeHealth）まで通す。
import { describe, expect, it } from "vitest";
import { type HealthView, judgeHealth } from "../shared/healthJudge";
import type { Station } from "../shared/types";
import { collectDailyHistory, ensureDailyHistorySchema, historyMonths } from "../worker/src/dailyHistory";
import { health } from "../worker/src/health";
import { runWeeklyAudit } from "../worker/src/weeklyAudit";
import { d1 } from "./d1";
import { fixture } from "./fixture";

const KOCHI: Station = { precNo: 74, blockNo: "47893", name: "高知", prefecture: "高知県", lat: [33, 34], lon: [133, 32] };
const NOV = fixture("daily.html");
const NOW = Date.parse("2026-12-21T18:10:00Z"); // 12/22 3:10（日本時間）
const H = 3_600_000;
const DAY = 24 * H;

function edit(from: string | RegExp, to: string): string {
  const out = NOV.replace(from, to);
  expect(out).not.toBe(NOV);
  return out;
}

type Db = ReturnType<typeof d1>;
/** 1回の起動。2025-11 だけを選ばせる（ほかの月は「さっき失敗した」ことにし、見張りの前に消す）。html が null なら取得の失敗。 */
async function run(db: Db, html: string | null, at: number): Promise<number> {
  await ensureDailyHistorySchema(db);
  const log = db.raw.prepare("INSERT OR REPLACE INTO daily_history_fetch_log (at, station, month, ok, rows, fixed, error) VALUES (?, '47893', ?, 0, 0, 0, 'x')");
  for (const m of historyMonths(new Date(at).toISOString().slice(0, 10))) if (m !== "2025-11") log.run(new Date(at - 60_000).toISOString(), m);
  let asked = 0;
  await collectDailyHistory(db, null, [KOCHI], at, async () => {
    asked++;
    return html == null ? { ok: false, status: 503, text: async () => "" } : { ok: true, status: 200, text: async () => html };
  });
  db.raw.prepare("DELETE FROM daily_history_fetch_log WHERE month <> '2025-11'").run();
  return asked;
}
/** 見張りの判断のうち、日ごとの観測の分。 */
async function judged(db: Db, at: number) {
  const h = await health(db, at);
  const j = judgeHealth(h as unknown as HealthView, at);
  const daily = (xs: { key: string; text: string }[]) => xs.filter((x) => x.key.startsWith("daily"));
  return { view: h.state.dailyGaps, problems: daily(j.problems), notes: daily(j.notes) };
}
const keys = (xs: { key: string }[]) => xs.map((x) => x.key);

describe("読めない（dailyUnreadable、異常）", () => {
  it("見出しが変わった月を入れたら、週の点検を待たずに知らせ、読めるようになれば終わる", async () => {
    const db = d1();
    await run(db, edit(/日照/g, "日の照り"), NOW);
    const bad = await judged(db, NOW + 60_000);
    expect(bad.view).toEqual({ unreadable: [{ month: "2025-11", days: { sun: 30 } }], missing: [], unexplained: null });
    expect(keys(bad.problems)).toEqual(["dailyUnreadable"]);
    expect(bad.problems[0].text).toContain("2025年11月：日照時間 30日");
    expect(bad.notes).toEqual([]);
    expect(await run(db, NOV, NOW + 7 * DAY)).toBe(1);
    expect(await judged(db, NOW + 7 * DAY)).toEqual({ view: { unreadable: [], missing: [], unexplained: null }, problems: [], notes: [] });
  });

  it("1マスだけ知らない書き方でも知らせる", async () => {
    const db = d1();
    await run(db, edit(">22.7<", ">22.7&amp;<"), NOW);
    expect((await judged(db, NOW)).problems[0].text).toContain("最高気温 1日");
  });

  it("平均気温の見出しが変わって表ごと断った月も「読めない」で、「取れていない」と二重に言わない", async () => {
    const db = d1();
    const html = edit(/>平均</g, ">なか<");
    for (let i = 0; i < 12; i++) await run(db, html, NOW + i * 6 * H);
    const r = await judged(db, NOW + 3 * DAY);
    expect(keys(r.problems)).toEqual(["dailyUnreadable"]);
    expect(r.problems[0].text).toContain("表ごと");
    expect(r.notes).toEqual([]);
  });

  it("気象庁が値なし・資料不足と示した欠けでは知らせない", async () => {
    for (const cell of ["×", "///", "22.7 ]"]) {
      const db = d1();
      await run(db, edit(">22.7<", `>${cell}<`), NOW);
      await runWeeklyAudit(db, undefined, NOW);
      const r = await judged(db, NOW);
      expect([...r.problems, ...r.notes], cell).toEqual([]);
    }
  });
});

describe("取れていない（dailyMissing、注意）", () => {
  it("続けて失敗して2日を過ぎたら知らせ、取れたら終わる", async () => {
    const db = d1();
    for (let i = 0; i <= 8; i++) await run(db, null, NOW + i * 6 * H);
    expect((await judged(db, NOW + 2 * DAY)).notes).toEqual([]); // ちょうど2日はまだ
    const late = await judged(db, NOW + 2 * DAY + 60_000);
    expect(late.view?.missing).toEqual([{ month: "2025-11", since: new Date(NOW).toISOString() }]); // 失敗の文言は公開しない
    expect(keys(late.notes)).toEqual(["dailyMissing"]);
    expect(late.problems).toEqual([]);
    await run(db, NOV, NOW + 3 * DAY);
    expect((await judged(db, NOW + 3 * DAY)).notes).toEqual([]);
  });

  it("前に取った日がそろっている月は、取り直しに失敗し続けても「取れていない」と言わない", async () => {
    const db = d1();
    await run(db, edit(">22.7<", "><"), NOW); // 空欄が1つあるので確定せず、7日ごとに取り直す
    for (let i = 0; i <= 12; i++) await run(db, null, NOW + 7 * DAY + i * 6 * H);
    const r = await judged(db, NOW + 10 * DAY);
    expect(r.view?.missing).toEqual([]);
    expect(r.notes).toEqual([]);
  });

  it("入れる途中で止まって日の足りない月は、残った日が確定でも、次の起動で取り直してそろう", async () => {
    const db = d1();
    await run(db, NOV, NOW);
    expect(await run(db, NOV, NOW + H)).toBe(0); // そろっていて確定なら取り直さない
    db.raw.prepare("DELETE FROM daily_history WHERE date > '2025-11-12'").run();
    expect(await run(db, NOV, NOW + 2 * H)).toBe(1);
    expect(db.raw.prepare("SELECT COUNT(*) AS n FROM daily_history").get()).toEqual({ n: 30 });
  });
});

describe("原因が不明（dailyUnexplained、注意）", () => {
  it("週の点検で見つかれば知らせ、直したあとの点検で終わる", async () => {
    const db = d1();
    await run(db, edit(">22.7<", "><"), NOW);
    expect((await judged(db, NOW)).notes).toEqual([]); // 点検の前
    await runWeeklyAudit(db, undefined, NOW);
    const r = await judged(db, NOW);
    expect(r.view?.unexplained).toEqual({ count: 1, latest: "2025-11-01" });
    expect(keys(r.notes)).toEqual(["dailyUnexplained"]);
    expect(r.notes[0].text).toContain("1件（いちばん新しい 2025/11/1）");
    await run(db, NOV, NOW + 7 * DAY);
    await runWeeklyAudit(db, undefined, NOW + 7 * DAY);
    expect((await judged(db, NOW + 7 * DAY)).notes).toEqual([]);
  });
});

describe("読み方の版を上げたとき", () => {
  it("前の版で入れた確定の月も取り直し、「--)」で空だった降水量が 0mm になって、原因が不明の知らせが終わる", async () => {
    const db = d1();
    const html = edit('1010.8</td><td class="data_0_0">0.0<', '1010.8</td><td class="data_0_0">-- )<');
    await run(db, html, NOW);
    // 前の版の読み方で入った形に戻す：値なしのまま確定
    db.raw.exec("UPDATE daily_history SET parser = 1; UPDATE daily_history SET rain = NULL, row = json_set(row, '$.rain', NULL) WHERE date = '2025-11-01'");
    await runWeeklyAudit(db, undefined, NOW);
    expect(keys((await judged(db, NOW)).notes)).toEqual(["dailyUnexplained"]);
    expect(await run(db, html, NOW + H)).toBe(1);
    expect(db.raw.prepare("SELECT rain FROM daily_history WHERE date = '2025-11-01'").get()).toEqual({ rain: 0 });
    await runWeeklyAudit(db, undefined, NOW + H);
    expect((await judged(db, NOW + H)).notes).toEqual([]);
    expect(await run(db, html, NOW + 2 * H)).toBe(0); // 新しい版で確定したら、もう取らない
  });
});

describe("今ある表への列の足し", () => {
  it("列の無い前の表にも足せて、前の記録は残る。取り込みがまだの DB では判断しない", async () => {
    const db = d1();
    expect((await judged(db, NOW)).view).toBeNull();
    db.raw.exec(
      "CREATE TABLE daily_history_fetch_log (at TEXT NOT NULL, station TEXT NOT NULL, month TEXT NOT NULL, ok INTEGER NOT NULL, rows INTEGER NOT NULL, fixed INTEGER NOT NULL, error TEXT, PRIMARY KEY (at, station, month));" +
        "INSERT INTO daily_history_fetch_log VALUES ('2026-12-12T00:00:00.000Z', '47893', '2025-11', 1, 30, 1, NULL)",
    );
    expect((await judged(db, NOW)).view).toBeNull(); // 列を足す前の見張りも落ちない
    await ensureDailyHistorySchema(db);
    expect((await judged(db, NOW)).view).toEqual({ unreadable: [], missing: [], unexplained: null });
  });
});
