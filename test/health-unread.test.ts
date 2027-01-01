// 監視が読めなかった数（12/31 渡辺さん「読めなかった」と見せる）。
// 防ぐ故障：D1 の読み取りの失敗を 0・「なし」と見なすこと。12/30 に本番で、定時処理が「0回」、取り込み済みの月が「なし」になり、
// 取り込み済みの 2025-01 を「取り込める」と知らせる issue が開いた。
// 確かめ方：読み取りだけを失敗させた D1 で、答え → 判断 → 知らせ・報告の出口まで通す。まだ無い表は 0 のままであることも見る。

import { execFile } from "node:child_process";
import { mkdtempSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { judgeHealth, unreadNames } from "../shared/healthJudge";
import { ensureSchema } from "../worker/src/accounts/schema";
import type { Db } from "../worker/src/accounts/types";
import { digestExtra, digestMessage } from "../worker/src/dailyDigest";
import { ensureForecastSchema } from "../worker/src/forecastArchive";
import { ensureForecastImportSchema } from "../worker/src/forecastImport";
import { ensureHealthSchema, health } from "../worker/src/health";
import { watchHealth } from "../worker/src/healthWatch";
import { ensureR2Schema } from "../worker/src/r2Archive";
import { satelliteLateAt } from "../worker/src/satelliteArchive";
import { ensureTyphoonSchema } from "../worker/src/typhoonArchive";
import { d1 } from "./d1";

const NOW = Date.parse("2026-12-30T12:00:00+09:00");
const MIN = 60_000;
const H = 60 * MIN;

beforeEach(() => void vi.spyOn(console, "error").mockImplementation(() => {}));
afterEach(() => void vi.restoreAllMocks());

/** `match` に合う問い合わせだけが失敗する D1。 */
function failing(db: Db, match: RegExp): Db {
  const bad = () => Promise.reject(new Error("D1_ERROR: D1 DB is overloaded. Requests queued for too long."));
  const broken = { bind: () => broken, first: bad, all: bad, run: bad } as unknown as ReturnType<Db["prepare"]>;
  return { prepare: (q) => (match.test(q) ? broken : db.prepare(q)), batch: (l) => db.batch(l) };
}

async function setup() {
  const db = d1();
  await ensureSchema(db);
  await ensureForecastSchema(db);
  await ensureTyphoonSchema(db);
  await ensureR2Schema(db);
  await ensureForecastImportSchema(db);
  await ensureHealthSchema(db);
  const run = db.raw.prepare("INSERT INTO cron_runs (at, stage, ms, ok) VALUES (?, 'notify', 100, ?)");
  for (let k = 0; k < 300; k++) run.run(new Date(NOW - k * 5 * MIN).toISOString(), k >= 20 && k < 24 ? 0 : 1); // 4回失敗（異常）
  const at = new Date(NOW - 5 * MIN).toISOString();
  db.raw.prepare("INSERT INTO forecast_fetch_log (at, feed, ok, entries, wanted, added, left_over, error) VALUES (?, 'short', 1, 10, 0, 0, 0, NULL)").run(at);
  db.raw.prepare("INSERT INTO typhoon_fetch_log (at, feed, ok, entries, typhoon_entries, added, error) VALUES (?, 'short', 1, 10, 0, 0, NULL)").run(at);
  db.raw.prepare("INSERT INTO forecast_imports VALUES ('shiromatz', '390000', '2025-01', 'c', 'u', 'h', 'f', 1, 1, '[]', 0, 0, '{}', 'CC BY-SA 4.0', 1)").run();
  return db;
}

/** 12/30 の本番と同じ所（原文の大きさ・定時処理・取り込みの月）。 */
const DEC30 = /LENGTH\(xml\)|AS runs, SUM|DISTINCT at FROM cron_runs|DISTINCT month|parser = 0/;

describe("読めなかった数は 0 にしない", () => {
  it("失敗した欄は null になり、unread に場所が残る。読めた欄はそのまま", async () => {
    const db = await setup();
    const h = await health(failing(db, DEC30), NOW);
    expect(h.unread).toEqual(["room.cron.runs", "room.cron.stages", "state.forecastImport", "waste.unparsed", "waste.xmlInDatabase"]);
    expect(h.room.cron).toMatchObject({ runsLastDay: null, kept: null, missing: null, gaps: null, stages: null, longestStageMs: null });
    expect(h.waste.xmlInDatabase).toEqual({ bytes: null, alsoInR2: null });
    expect(h.waste.unparsed).toBeNull();
    expect(h.state.forecastImport).toBeNull();
    expect(h.waste.parseFailed).toBe(0);
    expect(h.tables.cron_runs.rows).toBe(300);
    expect(JSON.stringify(h)).not.toContain("overloaded"); // 文言は公開の答えに出さない
  });

  it("まだ無い表は、読めなかったのではなく 0", async () => {
    const h = await health(d1(), NOW);
    expect(h.unread).toEqual([]);
    expect(h.waste).toMatchObject({ notCopiedToR2: 0, unparsed: 0, parseFailed: 0 });
    expect(h.state).not.toHaveProperty("radarLastOk");
  });

  it("どの読み取りが失敗しても、0 と書かずに unread に入れる（表の数え・最後に取れた時刻・警報・R2）", async () => {
    const h = await health(failing(await setup(), /^(?!.*warning_outlook)SELECT (COUNT\(\*\) AS (n|issues)|SUM\(|place|message|kind, MAX\(issued_at\)|MAX\(at\) AS at FROM (forecast|typhoon)|key, opened_at)/), NOW);
    expect(h.room.d1WritesMonth).toEqual({ estimate: null, percent: null, rowsLastDay: null });
    expect(h.room.r2).toEqual({ bytes: null, percentOfFree: null, chartsLastDay: null, chartBytesLastDay: null });
    expect(h.waste).toEqual({ xmlInDatabase: { bytes: null, alsoInR2: null }, notCopiedToR2: null, unparsed: null, parseFailed: null, recordCopiesNotShown: { issues: null, entries: null }, fetchFailuresLastDay: null });
    expect(h.state).toMatchObject({ kochiLatest: null, openAlerts: null, accountErrorsLastDay: null, warnings: { telegrams: null, notCopiedToR2: null, latest: null, fetchFailuresLastDay: null, unkeptKochi: { count: null, recent: null } } });
    expect(h.tables.users).toEqual({ rows: null, lastDay: null });
    // 最後に取れた時刻が読めないだけで「止まった」とは言わない。
    const j = judgeHealth(h, NOW);
    expect(j.problems.map((p) => p.key)).toEqual(["cronFailed:notify"]); // 読めた所の異常はそのまま言う
    expect(j.held).toEqual(expect.arrayContaining(["forecastStale", "typhoonStale", "alert", "accountErrors", "unparsed"]));
    // どの欄にも、人が読める名前がある。
    for (const n of unreadNames(h.unread)) expect(n).not.toMatch(/[a-z]\./);
  });
});

describe("読めなかった数では知らせない", () => {
  it("判断は「読めなかった」の1つだけ。「0 回」とも言わない", async () => {
    const j = judgeHealth(await health(failing(await setup(), DEC30), NOW), NOW);
    expect(j.problems).toEqual([]);
    expect(j.notes.map((n) => n.key)).not.toContain("cronRuns");
    expect(j.notes.find((n) => n.key === "unread")?.text).toBe(
      "読めなかった数が 5か所あります（定時処理の回数・過去の記録の取り込み・電文の数と大きさ）。0 や「なし」ではなく「分からない」なので、そこは判断していません。",
    );
  });

  it("取り込める月を尋ねも知らせもせず、開いている異常を「直りました」にしない。読めた回に閉じる", async () => {
    const db = await setup();
    let asked = 0;
    const deps = { send: async () => 201, head: async () => (asked++, { ok: true, status: 200 }) };
    db.raw.prepare("INSERT INTO forecast_imports VALUES ('shiromatz', '390000', '2025-02', 'c', 'u', 'h', 'f', 1, 1, '[]', 0, 0, '{}', 'CC BY-SA 4.0', 1)").run();
    expect((await watchHealth(db, NOW, {}, deps)).opened).toEqual(["cronFailed:notify"]);
    asked = 0;
    const r = await watchHealth(failing(db, DEC30), NOW + MIN, {}, deps);
    expect(r).toMatchObject({ opened: [], closed: [], importTold: null });
    expect(asked).toBe(0);
    db.raw.exec("UPDATE cron_runs SET ok = 1");
    expect((await watchHealth(db, NOW + 2 * MIN, {}, deps)).closed).toEqual(["cronFailed:notify"]);
  });

  it("毎朝の点検の題は「問題なし」にしない。残らなかった回も 0 と言わない", async () => {
    const lines = [{ name: "予報の電文", runs: 288, ok: 288, added: 1, unit: "通" }];
    expect(digestMessage(lines, [], [{ key: "unread", text: "x" }]).title).toBe("毎朝の点検：読めなかった数があります");
    const extra = await digestExtra(await setup(), NOW, { ok: true, empty: false, runs: 288, byStatus: {}, cpuMaxMs: 1, startedNotKept: null, notStarted: 0 });
    expect(extra.join("\n")).toContain("始めたのに D1 に残らなかった回 （D1 の回数が読めず、分からない）");
  });
});

describe("GitHub の報告（scripts/health-check.mjs）", () => {
  it("読めなかった数を「読めなかった」と書き、取り込める月の issue を動かさない", async () => {
    const h = await health(failing(await setup(), DEC30), Date.now());
    // 使用量は鍵が無いので「読めません」になる。最後に取れた時刻は今に合わせる。
    h.state.forecastLastOk = h.state.typhoonLastOk = new Date().toISOString();
    const server = createServer((_, res) => res.end(JSON.stringify(h)));
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    const cwd = mkdtempSync(join(tmpdir(), "health-"));
    try {
      const script = fileURLToPath(new URL("../scripts/health-check.mjs", import.meta.url));
      const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
      await promisify(execFile)(process.execPath, [script], { cwd, env: { ...process.env, HEALTH_URL: url, HEALTH_RETRY_MS: "0", GITHUB_STEP_SUMMARY: "" } });
    } finally {
      server.close();
    }
    const md = readFileSync(join(cwd, "health-report.md"), "utf8");
    expect(md).toContain("## 見えた範囲では異常なし（読めなかった数があります）");
    expect(md).toContain("24時間で 読めなかった・いちばん長い段 読めなかった");
    expect(md).toContain("データベースの電文の原文：読めなかった");
    expect(md).toContain("取り込み済みの月：読めなかった");
    expect(md).not.toMatch(/null|undefined|NaN|取り込み済みの最後の月：なし/);
    const result = JSON.parse(readFileSync(join(cwd, "health-result.json"), "utf8")) as { importReady: unknown; held: string[] };
    expect(result.importReady).toBeNull(); // importIssueActions は null なら何もしない
    expect(result.held).toContain("cronFailed");
  });
});

// 1/1 の独立レビュー（issue 1595）。防ぐ故障：ほかのファイルの読み取りが1つ失敗しただけで /api/health の全部が HTTP 502 になり、
// 読めた数まで見えなくなること。包んだあとに、読めなかった欄の異常を「直りました」と閉じること。
describe("1つ読めなくても、全体は失敗にしない", () => {
  it("衛星の記録だけが読めないとき、ほかの数は読め、開いている衛星の異常を閉じない", async () => {
    const db = await setup();
    await satelliteLateAt(db, NOW); // 表を作る
    db.raw.prepare("INSERT INTO satellite_fetch_log (at, ok, saved, waiting) VALUES (?, 1, 0, 0)").run(new Date(NOW - 30 * H).toISOString());
    const deps = { send: async () => 201, head: async () => ({ ok: false, status: 404 }) };
    expect((await watchHealth(db, NOW, {}, deps)).opened).toEqual(expect.arrayContaining(["satelliteStale:ir", "satelliteStale:color"]));
    const broken = failing(db, /satellite_/);
    const h = await health(broken, NOW);
    expect(h.unread).toEqual(expect.arrayContaining(["state.satelliteLateAt", "state.satelliteHoles"]));
    expect(h.room.cron.kept).toBeGreaterThan(280);
    const r = await watchHealth(broken, NOW + MIN, {}, deps);
    expect(r.closed.filter((k) => k.startsWith("satellite"))).toEqual([]);
  });

  it("全部の読み取りが失敗しても答えは返り、どの異常も「判断できない」に入る（足し忘れを落とす）", async () => {
    const h = await health(failing(await setup(), /./), NOW);
    const j = judgeHealth(h, NOW);
    // 何も見えていないのに「異常なし」とは言わない。
    expect(j.problems.map((p) => p.key)).toEqual(["watchBlind"]);
    const source = readFileSync(new URL("../shared/healthJudge.ts", import.meta.url), "utf8");
    const keys = new Set([...source.matchAll(/\bproblem\(["`]([a-zA-Z0-9]+)/g)].map((m) => m[1]));
    expect(keys.size).toBeGreaterThan(20);
    for (const k of keys) if (k !== "watchBlind") expect(j.held, k).toContain(k);
    for (const n of unreadNames(h.unread)) expect(n).not.toMatch(/[a-z]\./);
  });

  it("時刻として読めない値を、正常と見ない", async () => {
    const h = await health(await setup(), NOW);
    h.state.typhoonLastOk = "not-a-date";
    expect(judgeHealth(h, NOW).problems.map((p) => p.key)).toContain("typhoonStale");
  });

  it("毎時の見張りが3時間より長く終わっていなければ異常。1回終わらなかっただけでは言わない", async () => {
    const db = await setup();
    await watchHealth(db, NOW, {}, { send: async () => 201, head: async () => ({ ok: false, status: 404 }) }); // 表を作る
    db.raw.exec("DELETE FROM health_checks");
    const row = db.raw.prepare("INSERT INTO health_checks (at, done_at) VALUES (?, ?)");
    const iso = (t: number) => new Date(t).toISOString();
    row.run(iso(NOW - 2 * H), iso(NOW - 2 * H + MIN));
    row.run(iso(NOW - H), null);
    const keys = async (t: number) => judgeHealth(await health(db, t), t).problems.map((p) => p.key);
    expect(await keys(NOW)).not.toContain("watchStale");
    row.run(iso(NOW), null);
    row.run(iso(NOW + H), null);
    expect(await keys(NOW + 1.5 * H)).toContain("watchStale");
  });
});

describe("GitHub の監視：読めない答えを「復旧」と数えない", () => {
  /** 1回目・2回目の答えを順に返すサーバーで、脚本をそのまま走らせる。 */
  async function run(...answers: { status?: number; body: string }[]) {
    let n = 0;
    const server = createServer((_, res) => {
      const a = answers[Math.min(n++, answers.length - 1)];
      res.writeHead(a.status ?? 200, { "cf-ray": "abc123-KIX" }).end(a.body);
    });
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    const cwd = mkdtempSync(join(tmpdir(), "health-"));
    try {
      const script = fileURLToPath(new URL("../scripts/health-check.mjs", import.meta.url));
      const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
      await promisify(execFile)(process.execPath, [script], { cwd, env: { ...process.env, HEALTH_URL: url, HEALTH_RETRY_MS: "0", GITHUB_STEP_SUMMARY: "" } });
    } finally {
      server.close();
    }
    return { asked: n, ...(JSON.parse(readFileSync(join(cwd, "health-result.json"), "utf8")) as { problems: string[]; notes: string[] }) };
  }
  async function good() {
    const h = await health(await setup(), Date.now());
    h.state.forecastLastOk = h.state.typhoonLastOk = new Date().toISOString();
    h.state.forecastImport = null; // 外に尋ねない
    return h;
  }

  it("空・形ちがい・古い答えは異常", async () => {
    const h = await good();
    const old = { ...h, at: new Date(Date.now() - 30 * MIN).toISOString() };
    const results = await Promise.all([null, {}, { ...h, v: 2 }, old, { ...h, at: "x" }].map((b) => run({ body: JSON.stringify(b) })));
    for (const r of results) expect(r.problems).toEqual([expect.stringContaining("答えを読めません")]);
  });

  it("1回目が 502 でも、読み直して読めれば異常にせず、気づいたことに残す", async () => {
    const r = await run({ status: 502, body: '{"error":"取得に失敗しました。"}' }, { body: JSON.stringify(await good()) });
    expect(r.asked).toBe(2);
    expect(r.problems).toEqual([]);
    expect(r.notes.join()).toContain("1回目：アプリの /api/health が HTTP 502 を返しました（アプリの中で失敗、Ray ID abc123-KIX）");
  });

  it("2回とも 502 なら異常。アプリの返事でないことも分かる", async () => {
    const r = await run({ status: 502, body: "<html>bad gateway</html>" });
    expect(r.problems).toEqual([expect.stringContaining("HTTP 502 を返しました（アプリの返事ではない")]);
    expect(r.problems[0]).toContain("手順 R-15・S2");
  });

  it("まともな答えは1回だけ読む", async () => {
    const r = await run({ body: JSON.stringify(await good()) });
    expect(r).toMatchObject({ asked: 1, problems: [] });
  });
});
