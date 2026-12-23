// 今月の点検（12/22、提案書「日ごとの観測の欠けを確かめる見張り」段4）：まだ表に入らない今月のページを1日1回だけ読み、同じ判定を当てる。
// 入力は 2025-11 の高知の実物のページを、11/20 に読んだ形（今日からの行は空欄。実物の今月のページと同じ）に書き換えたもの。
import { describe, expect, it } from "vitest";
import { type HealthView, judgeHealth } from "../shared/healthJudge";
import type { Station } from "../shared/types";
import { dailyGapLines } from "../src/account/dailyGapText";
import { auditDailyGaps, checkOpenMonth } from "../worker/src/dailyGaps";
import { collectDailyHistory, ensureDailyHistorySchema, historyMonths, openMonth } from "../worker/src/dailyHistory";
import { health } from "../worker/src/health";
import { runWeeklyAudit } from "../worker/src/weeklyAudit";
import { d1 } from "./d1";
import { fixture } from "./fixture";

const KOCHI: Station = { precNo: 74, blockNo: "47893", name: "高知", prefecture: "高知県", lat: [33, 34], lon: [133, 32] };
const NAHA: Station = { ...KOCHI, precNo: 91, blockNo: "47936", name: "那覇" };
const FULL = fixture("daily.html");
const H = 3_600_000;
const DAY = 24 * H;
const NOW = Date.parse("2025-11-20T00:10:00Z"); // 11/20 9:10（日本時間）

/** from 日からの行の数のマスを空欄にする（まだ来ていない日）。 */
function blankFrom(html: string, from: number): string {
  let n = 0;
  const out = html.replace(/<tr[^>]*>(?:(?!<\/tr>)[\s\S])*day=(\d+)&(?:(?!<\/tr>)[\s\S])*<\/tr>/g, (tr, d: string) => {
    if (+d < from) return tr;
    n++;
    let first = true;
    return tr.replace(/(<td[^>]*>)[\s\S]*?<\/td>/g, (td, open: string) => {
      if (first) {
        first = false;
        return td;
      }
      return `${open}</td>`;
    });
  });
  expect(n).toBe(31 - from);
  return out;
}
const NOV20 = blankFrom(FULL, 20);
function edit(html: string, from: string | RegExp, to: string): string {
  const out = html.replace(from, to);
  expect(out).not.toBe(html);
  return out;
}

type Db = ReturnType<typeof d1>;
/** 1回の起動。html が null なら取得の失敗。頼んだ URL を返す。 */
async function run(db: Db, html: string | null, at: number, stations = [KOCHI]): Promise<string[]> {
  const asked: string[] = [];
  await checkOpenMonth(db, stations, at, async (url) => {
    asked.push(url);
    return html == null ? { ok: false, status: 503, text: async () => "" } : { ok: true, status: 200, text: async () => html };
  });
  return asked;
}
async function judged(db: Db, at: number) {
  const j = judgeHealth((await health(db, at)) as unknown as HealthView, at);
  const daily = (xs: { key: string; text: string }[]) => xs.filter((x) => x.key.startsWith("daily"));
  return { problems: daily(j.problems), notes: daily(j.notes) };
}
const keys = (xs: { key: string }[]) => xs.map((x) => x.key);
const monthOf = async (db: Db, at: number) => (await auditDailyGaps(db, at))[0].month;

describe("見る月と回数", () => {
  it("表に入る月とのあいだに、どちらも見ない月も、両方が見る月も無い", () => {
    for (const [today, month] of [["2025-11-20", "2025-11"], ["2025-12-01", "2025-11"], ["2025-12-02", "2025-11"], ["2025-12-03", "2025-12"], ["2026-01-02", "2025-12"], ["2026-01-03", "2026-01"]]) {
      expect(openMonth(today), today).toBe(month);
      expect(historyMonths(today), today).not.toContain(month);
    }
  });

  it("高知の今月のページだけを1日1回読む。5分ごとの起動でも、失敗した日でも増えない", async () => {
    for (const html of [NOV20, null]) {
      const db = d1();
      const asked: string[] = [];
      for (let t = NOW; t < NOW + DAY - 10 * 60_000; t += 30 * 60_000) asked.push(...(await run(db, html, t, [KOCHI, NAHA])));
      expect(asked).toHaveLength(1);
      expect(asked[0]).toMatch(/block_no=47893&year=2025&month=11&/);
      expect(await run(db, html, NOW + DAY)).toHaveLength(1);
    }
  });
});

describe("今月の判定", () => {
  it("前の日までを見て、まだ来ていない日の空欄は欠けに数えない。値は表に入れない", async () => {
    const db = d1();
    await run(db, NOV20, NOW);
    const m = await monthOf(db, NOW);
    expect(m).toMatchObject({ from: "2025-11-01", to: "2025-11-19", days: 19, bad: [] });
    expect(m!.items.map((x) => [x.have, x.sum])).toEqual(Array(5).fill([19, 19]));
    expect(db.raw.prepare("SELECT COUNT(*) AS n FROM daily_history").get()).toEqual({ n: 0 });
    expect(await judged(db, NOW)).toEqual({ problems: [], notes: [] });
    expect(dailyGapLines((await auditDailyGaps(db, NOW))[0]).join("\n")).toContain("今月 2025/11/1〜2025/11/19：19日・欠けなし");
  });

  it("前の日の空欄は公表待ち、×は値なし。数えるだけで知らせない", async () => {
    const db = d1();
    await run(db, edit(blankFrom(FULL, 19), ">22.7<", ">×<"), NOW);
    const m = (await monthOf(db, NOW))!;
    expect(m.items.map((x) => x.gaps.waiting)).toEqual([1, 1, 1, 1, 1]);
    expect(m.items.find((x) => x.field === "max")).toMatchObject({ have: 17, gaps: { absent: 1 }, sum: 19 });
    expect(await judged(db, NOW)).toEqual({ problems: [], notes: [] });
  });

  it("見出しが変わったら、月の終わりを待たずに知らせる。通信の失敗では取り消さず、読めたら終わる", async () => {
    for (const html of [edit(NOV20, /日照/g, "日の照り"), edit(NOV20, />平均</g, ">なか<")]) {
      const db = d1();
      await run(db, html, NOW);
      expect(keys((await judged(db, NOW)).problems)).toEqual(["dailyUnreadable"]);
      await run(db, null, NOW + DAY);
      expect(keys((await judged(db, NOW + DAY)).problems)).toEqual(["dailyUnreadable"]);
      await run(db, blankFrom(FULL, 22), NOW + 2 * DAY);
      expect(await judged(db, NOW + 2 * DAY)).toEqual({ problems: [], notes: [] });
    }
  });

  it("過ぎた日の行が無いページは「取れていない」で、2日を過ぎたら知らせる", async () => {
    const db = d1();
    const html = edit(NOV20, /<tr[^>]*>(?:(?!<\/tr>)[\s\S])*day=10&(?:(?!<\/tr>)[\s\S])*<\/tr>/, "");
    await run(db, html, NOW);
    expect(await monthOf(db, NOW)).toBeUndefined();
    for (const d of [1, 2]) await run(db, html, NOW + d * DAY);
    expect((await judged(db, NOW + 2 * DAY)).notes).toEqual([]);
    expect(keys((await judged(db, NOW + 2 * DAY + 60_000)).notes)).toEqual(["dailyMissing"]);
  });
});

describe("月が表に入るまでの受け渡し", () => {
  it("原因が不明の知らせは、週の点検がその月を数えるまで途切れず、数えたあとは二重に数えない", async () => {
    const db = d1();
    const at = (d: string) => Date.parse(`${d}T00:10:00Z`);
    const html = edit(FULL, ">22.7<", ">--<"); // 気温の「--」は、どの種類にも当たらない
    await run(db, html, at("2025-12-02"));
    const say = async (t: number) => (await judged(db, t)).notes.filter((x) => x.key === "dailyUnexplained").map((x) => x.text);
    const text = await say(at("2025-12-02"));
    expect(text).toHaveLength(1);
    expect(text[0]).toContain("1件（いちばん新しい 2025/11/1）");
    // 12/3：11月が表に入る（ほかの月は「さっき失敗した」ことにする）
    await ensureDailyHistorySchema(db);
    const log = db.raw.prepare("INSERT OR REPLACE INTO daily_history_fetch_log (at, station, month, ok, rows, fixed, error) VALUES (?, '47893', ?, 0, 0, 0, 'x')");
    const t = at("2025-12-03");
    // 表に入れる前：今月の点検だけの月は「まだ試していない」で、取れていない日に数えない
    expect((await auditDailyGaps(db, t))[0]).toMatchObject({ days: 0, badCount: 0 });
    for (const m of historyMonths("2025-12-03")) if (m !== "2025-11") log.run(new Date(t - 60_000).toISOString(), m);
    await collectDailyHistory(db, null, [KOCHI], t, async () => ({ ok: true, status: 200, text: async () => html }));
    db.raw.prepare("DELETE FROM daily_history_fetch_log WHERE month <> '2025-11'").run();
    expect(await say(t)).toEqual(text);
    await runWeeklyAudit(db, undefined, t + H);
    expect(await say(t + H)).toEqual(text);
    expect(await monthOf(db, t + H)).toBeUndefined();
  });
});
