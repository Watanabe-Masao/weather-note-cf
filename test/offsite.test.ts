// 原本の控え（worker/src/offsite.ts、#370）：1日ずつ tar にまとめて GitHub の非公開リポジトリ（月ごとのリリース）に置き、読み戻して確かめる。
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { copyOffsite, GitHubStore, filesOfDay, offsiteLine, offsiteShort, offsiteSummary, pendingDays, tar, wakeShelf } from "../worker/src/offsite";
import { ensureAmedasSchema } from "../worker/src/amedasArchive";
import { ensureRadarSchema } from "../worker/src/radarArchive";
import { ensureWarningOutlookSchema } from "../worker/src/warningOutlook";
import { type Bucket, ensureR2Schema } from "../worker/src/r2Archive";
import { gzip, sha256 } from "../worker/src/r2Files";
import { judgeHealth } from "../shared/healthJudge";
import { d1 } from "./d1";

const H = 3_600_000;
const KEYS = { GITHUB_ARCHIVE_TOKEN: "ghp-secret-xyz", ARCHIVE_REPO: "owner/archive" };
// 2026-11-20 02:00（日本時間）
const NOW = Date.parse("2026-11-19T17:00:00Z");

function bucket(files: Map<string, Uint8Array>): Bucket {
  return {
    async put() {},
    async get(key) {
      const f = files.get(key);
      return f ? { arrayBuffer: async () => f.slice().buffer } : null;
    },
  };
}

async function seeded() {
  const db = d1();
  await ensureAmedasSchema(db);
  await ensureRadarSchema(db);
  await ensureR2Schema(db);
  const files = new Map<string, Uint8Array>();
  const put = (key: string, n: number) => files.set(key, new Uint8Array(n).fill(7));
  const am = db.raw.prepare("INSERT INTO amedas_saved (key, point, block_at, times, bytes, sha256, fetched_at) VALUES (?, '74182', 'b', 18, 1, 's', ?)");
  // 11/17 23:30（日本時間）＝ 14:30Z は 11/17 の分。11/18 0:10 ＝ 11/17 15:10Z は 11/18 の分。
  am.run("amedas/point/74182/2026-11/20261117_18.json.gz", "2026-11-17T14:30:00.000Z");
  am.run("amedas/point/74182/2026-11/20261117_21.json.gz", "2026-11-17T15:10:00.000Z");
  put("amedas/point/74182/2026-11/20261117_18.json.gz", 700);
  put("amedas/point/74182/2026-11/20261117_21.json.gz", 1300);
  const long = "radar/rasrf/2026-11/20261118000000/immed0000/" + "x".repeat(60) + "/8/222/102.png"; // 100文字を超える名前
  db.raw.prepare("INSERT INTO radar_saved (key, valid_at, jma_time, z, x, y, bytes, sha256, fetched_at) VALUES (?, 'v', 'j', 8, 222, 102, 1, 's', '2026-11-18T03:00:00.000Z')").run(long);
  put(long, 40);
  db.raw.prepare("INSERT INTO wxchart_saved (key, kind, valid_at, base_at, url, bytes, sha256, fetched_at) VALUES ('wxchart/quick/2026-11/gone.png', 'quick', 'v', NULL, 'u', 1, 's', '2026-11-18T05:00:00.000Z')").run();
  return { db, files, long };
}

function fakeStore() {
  const stored = new Map<string, Uint8Array>();
  const calls: string[] = [];
  let n = 0;
  return {
    stored,
    calls,
    corrupt: false,
    async folder(day: string) {
      calls.push(`folder ${day.slice(0, 7)}`);
      return "F1";
    },
    async upload(folder: string, name: string, body: Uint8Array) {
      calls.push(`upload ${folder} ${name}`);
      const id = `id${++n}`;
      stored.set(id, body.slice());
      return id;
    },
    async download(id: string) {
      const b = stored.get(id)!.slice();
      if (this.corrupt) b[600] ^= 1;
      return b;
    },
  };
}

describe("倉庫の棚の回を動かす", () => {
  const jst = (t: string) => Date.parse(`2026-12-29T${t}:00+09:00`);
  it("日本時間の0:30〜3:00に、1日1回だけ。動かせなければ次の回でやり直す。鍵が無ければ何もしない", async () => {
    const db = d1();
    const calls: string[] = [];
    let ok = false;
    const get = async (url: string, init?: RequestInit) => {
      calls.push(`${init?.method} ${url} ${init?.body}`);
      return ok ? new Response(null, { status: 204 }) : Response.json({ message: "Bad gateway" }, { status: 502 });
    };
    const store = new GitHubStore(KEYS, get);
    const go = (t: string, env: object = KEYS) => wakeShelf(db, env, jst(t), store);
    expect([await go("00:25"), await go("03:00"), await go("12:00"), await go("00:30", {})]).toEqual([false, false, false, false]);
    expect(calls).toEqual([]);
    await expect(go("00:30")).rejects.toThrow("棚の回を動かす: HTTP 502");
    ok = true;
    expect([await go("00:35"), await go("00:40")]).toEqual([true, false]);
    expect(calls.length).toBe(2);
    expect(calls[1]).toBe('POST https://api.github.com/repos/owner/archive/dispatches {"event_type":"model-days"}');
    expect(await wakeShelf(db, KEYS, jst("00:30") + 24 * H, store)).toBe(true);
  });
});

describe("原本の控え", () => {
  it("鍵が無ければ何もしない", async () => {
    const { db, files } = await seeded();
    const d = fakeStore();
    expect(await copyOffsite(db, bucket(files), {}, NOW, d)).toMatchObject({ configured: false });
    expect(d.calls).toEqual([]);
    expect(offsiteLine(await offsiteSummary(db, NOW, {}))).toContain("まだ設定されていません");
  });

  it("日本時間の1日ずつ、古い日から。その日が終わって1時間たつまでは置かない", async () => {
    const { db } = await seeded();
    // 11/19 は保存が無くても、その日の分（manifest だけ）を置く（抜けた日が分かるように）。
    expect(await pendingDays(db, NOW)).toEqual(["2026-11-17", "2026-11-18", "2026-11-19"]);
    expect(await pendingDays(db, Date.parse("2026-11-19T15:30:00Z"))).toEqual(["2026-11-17", "2026-11-18"]); // 11/20 0:30
    expect((await filesOfDay(db, "2026-11-17")).map((f) => f.key)).toEqual(["amedas/point/74182/2026-11/20261117_18.json.gz"]);
  });

  it("tar にまとめて置き、読み戻して確かめた日だけを済みにする。R2 に無いものは manifest に残す", async () => {
    const { db, files, long } = await seeded();
    const d = fakeStore();
    const r1 = await copyOffsite(db, bucket(files), KEYS, NOW, d);
    expect(r1).toMatchObject({ configured: true, day: "2026-11-17", files: 1, missing: 0, pending: 2 });
    const r2 = await copyOffsite(db, bucket(files), KEYS, NOW + 5 * 60_000, d);
    expect(r2).toMatchObject({ day: "2026-11-18", files: 2, missing: 1, pending: 1 });
    expect(await copyOffsite(db, bucket(files), KEYS, NOW + 10 * 60_000, d)).toMatchObject({ day: "2026-11-19", files: 0, pending: 0 });
    expect(d.calls).toEqual(["folder 2026-11", "upload F1 2026-11-17.tar", "upload F1 2026-11-18.tar", "upload F1 2026-11-19.tar"]); // 月のリリースは1回だけ探す
    expect(await copyOffsite(db, bucket(files), KEYS, NOW + 15 * 60_000, d)).toMatchObject({ day: null });
    // 本物の tar として読める（100文字を超える名前も）
    const dir = mkdtempSync(join(tmpdir(), "offsite-"));
    writeFileSync(join(dir, "a.tar"), d.stored.get("id2")!);
    const list = execFileSync("tar", ["-tvf", join(dir, "a.tar")], { encoding: "utf8" });
    expect(list).toContain("manifest.json");
    expect(list).toContain(long);
    expect(list).toContain("1300");
    const manifest = JSON.parse(execFileSync("tar", ["-xOf", join(dir, "a.tar"), "manifest.json"], { encoding: "utf8" }));
    expect(manifest).toMatchObject({ v: 1, day: "2026-11-18", missing: ["wxchart/quick/2026-11/gone.png"] });
    expect(manifest.files.map((f: { table: string }) => f.table).sort()).toEqual(["amedas_saved", "radar_saved"]);
    const s = await offsiteSummary(db, NOW, KEYS);
    expect(s).toMatchObject({ configured: true, days: 3, lastDay: "2026-11-19", pending: 0, lastError: null });
    expect(offsiteLine(s)).toContain("3日分");
    // R2 に無い・記録の sha256 とちがう物があった日は、済みにしたうえで見張りに出す（独立レビュー R1、12/27）
    expect(manifest.changed).toHaveLength(2); // seeded の記録の sha256 は仮の 's'
    const short = await offsiteShort(db, NOW + H);
    expect(short).toEqual([{ day: "2026-11-18", error: "R2 に無い 1件・記録と中身がちがう 2件" }, { day: "2026-11-17", error: "記録と中身がちがう 1件" }]);
    expect(await offsiteShort(db, NOW + 40 * 24 * H)).toEqual([]);
  });

  it("中身が記録どおりなら（gzip はほどいた中身の値でも）、何も知らせない。同じ大きさで中身だけ変わっても分かる", async () => {
    const run = async (body: Uint8Array<ArrayBuffer>, sha: string) => {
      const db = d1();
      await ensureAmedasSchema(db);
      db.raw.prepare("INSERT INTO amedas_saved (key, point, block_at, times, bytes, sha256, fetched_at) VALUES ('amedas/a.gz', '74182', 'b', 18, 1, ?, '2026-11-17T14:30:00.000Z')").run(sha);
      await copyOffsite(db, bucket(new Map([["amedas/a.gz", body]])), KEYS, NOW, fakeStore());
      return (await offsiteShort(db, NOW)).map((x) => x.error);
    };
    const raw = new TextEncoder().encode("観測の原本");
    const zipped = await gzip(raw);
    expect(await run(zipped, await sha256(raw))).toEqual([]);
    expect(await run(zipped, await sha256(zipped))).toEqual([]);
    const broken = zipped.slice();
    broken[broken.length - 1] ^= 1;
    expect(await run(broken, await sha256(raw))).toEqual(["記録と中身がちがう 1件"]);
  });

  it("ファイルの多い日は分けて置き、全部置き終えた日だけが済み", async () => {
    const { db, files } = await seeded();
    const d = fakeStore();
    const day = Date.parse("2026-11-18T18:00:00Z"); // 11/19 3:00（11/18 まで）
    expect(await copyOffsite(db, bucket(files), KEYS, day, d, 1)).toMatchObject({ day: "2026-11-17", pending: 1 });
    expect(await copyOffsite(db, bucket(files), KEYS, day, d, 1)).toMatchObject({ day: "2026-11-18", files: 1, pending: 1 });
    expect(await pendingDays(db, day)).toEqual(["2026-11-18"]);
    expect(await copyOffsite(db, bucket(files), KEYS, day, d, 1)).toMatchObject({ day: "2026-11-18", pending: 1 });
    expect(d.calls.slice(1)).toEqual(["upload F1 2026-11-17.tar", "upload F1 2026-11-18_1of3.tar", "upload F1 2026-11-18_2of3.tar"]);
    expect(await copyOffsite(db, bucket(files), KEYS, day, d, 1)).toMatchObject({ day: "2026-11-18", pending: 0 });
    expect(await pendingDays(db, day)).toEqual([]);
    expect((await offsiteSummary(db, day, KEYS)).days).toBe(2);
  });

  it("後から対象に足した警報の見通しは、足したあとの最初の「まだの日」に、それまでの分をまとめて入れる", async () => {
    const { db, files } = await seeded();
    const d = fakeStore();
    await copyOffsite(db, bucket(files), KEYS, NOW, d); // 11/17 は済み
    db.raw.prepare("DELETE FROM offsite_state WHERE key LIKE 'late:%'").run(); // ここまでは、足す前の形
    await ensureWarningOutlookSchema(db);
    const add = db.raw.prepare("INSERT INTO warning_outlook_telegrams (id, kind, office, url, issued_at, fetched_at, hash, xml_bytes, gz_bytes, r2_key) VALUES (?, 'VPWP50', '390000', 'u', 'i', ?, 'h', 1, 1, ?)");
    for (const [id, at] of [["w17", "2026-11-17T01:00:00.000Z"], ["w18", "2026-11-18T01:00:00.000Z"], ["w19", "2026-11-19T01:00:00.000Z"]]) {
      add.run(id, at, `telegrams/warning-outlook/2026-11/${id}.xml.gz`);
      files.set(`telegrams/warning-outlook/2026-11/${id}.xml.gz`, new Uint8Array(20));
    }
    const names = (id: string) => (JSON.parse(new TextDecoder().decode(d.stored.get(id)!.slice(512)).split("\0")[0]) as { files: { key: string }[] }).files.map((f) => f.key).filter((k) => k.includes("outlook")).map((k) => k.slice(-10, -7));
    // 1つの tar に3つずつ：11/18 は2つに分かれ、2つ目の部分で「まとめて入れる日」は動かない
    for (let i = 0; i < 2; i++) expect(await copyOffsite(db, bucket(files), KEYS, NOW, d, 3)).toMatchObject({ day: "2026-11-18" });
    expect(await copyOffsite(db, bucket(files), KEYS, NOW, d, 3)).toMatchObject({ day: "2026-11-19", pending: 0 });
    expect([...names("id2"), ...names("id3")]).toEqual(["w17", "w18"]);
    expect(names("id4")).toEqual(["w19"]);
  });

  it("読み戻した中身がちがえば済みにせず、失敗を残す（次の回に置き直す）", async () => {
    const { db, files } = await seeded();
    const d = fakeStore();
    d.corrupt = true;
    await expect(copyOffsite(db, bucket(files), KEYS, NOW, d)).rejects.toThrow("読み戻した中身がちがう");
    const s = await offsiteSummary(db, NOW, KEYS);
    expect(s).toMatchObject({ days: 0, pending: 3, lastError: { day: "2026-11-17" } });
    d.corrupt = false;
    await copyOffsite(db, bucket(files), KEYS, NOW + 5 * 60_000, d);
    expect((await offsiteSummary(db, NOW, KEYS)).lastError).toBeNull();
  });

  it("たまったら見張りの注意（3日より多く）", () => {
    const view = (p: number) => ({
      state: { forecastLastOk: new Date(NOW).toISOString(), typhoonLastOk: new Date(NOW).toISOString(), openAlerts: [], accountErrorsLastDay: [], offsitePending: p },
      room: { d1Size: null, d1WritesMonth: { percent: 1 }, r2: { percentOfFree: 1 }, cron: { runsLastDay: 288, stages: [] } },
      waste: { unparsed: 0, parseFailed: 0, fetchFailuresLastDay: 0 },
    });
    expect(judgeHealth(view(3) as never, NOW).notes.map((x) => x.key)).not.toContain("offsiteBehind");
    expect(judgeHealth(view(4) as never, NOW).notes.map((x) => x.key)).toContain("offsiteBehind");
  });
});

describe("GitHub とのやり取り", () => {
  function server(opts: { release?: boolean; status?: number; taken?: boolean } = {}) {
    const seen: { url: string; method: string; auth: string | null; ua: string | null; body?: string }[] = [];
    const files = new Map<string, Uint8Array>();
    const get = async (url: string, init: RequestInit = {}) => {
      const h = new Headers(init.headers);
      seen.push({ url, method: init.method ?? "GET", auth: h.get("authorization"), ua: h.get("user-agent"), body: typeof init.body === "string" ? init.body : undefined });
      const json = (o: unknown, status = 200, headers: Record<string, string> = {}) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json", ...headers } });
      if (opts.status) return json({ message: "Bad credentials", documentation_url: "https://docs.github.com" }, opts.status);
      if (url.endsWith("/repos/owner/archive/releases/tags/archive-2026-11")) return opts.release ? json({ id: 7 }) : json({ message: "Not Found" }, 404);
      if (url.endsWith("/repos/owner/archive/releases") && init.method === "POST") return json({ id: 9 }, 201);
      if (url.startsWith("https://uploads.github.com/repos/owner/archive/releases/9/assets?name=")) {
        const name = decodeURIComponent(url.split("name=")[1]);
        if (opts.taken && name === "2026-11-17.tar") return json({ message: "Validation Failed" }, 422);
        files.set(name, new Uint8Array(init.body as Uint8Array));
        return json({ id: 55, name }, 201);
      }
      if (url.endsWith("/releases/assets/55")) return new Response(null, { status: 302, headers: { location: "https://objects.example/asset55?sig=1" } });
      if (url === "https://objects.example/asset55?sig=1") return new Response([...files.values()][0] as Uint8Array<ArrayBuffer>);
      return json({ message: "Not Found" }, 404);
    };
    return { get, seen, files };
  }

  it("月のリリースを探して（無ければ作り）、ファイルとして置いて読み戻す。案内先は鍵なしで読む", async () => {
    const s = server();
    const g = new GitHubStore(KEYS, s.get);
    expect(await g.folder("2026-11-17")).toBe("9");
    expect(s.seen.find((x) => x.method === "POST")?.body).toContain('"tag_name":"archive-2026-11"');
    const id = await g.upload("9", "2026-11-17.tar", new Uint8Array([1, 2, 3]));
    expect([...(await g.download(id))]).toEqual([1, 2, 3]);
    expect(s.seen.filter((x) => x.url.includes("github.com")).every((x) => x.auth === "Bearer ghp-secret-xyz" && x.ua)).toBe(true);
    expect(s.seen.find((x) => x.url.startsWith("https://objects.example"))?.auth).toBeNull();
    expect(await new GitHubStore(KEYS, server({ release: true }).get).folder("2026-11-30")).toBe("7");
  });

  it("同じ名前がもうあれば、消さずに別の名前で置く", async () => {
    const s = server({ taken: true });
    await new GitHubStore(KEYS, s.get).upload("9", "2026-11-17.tar", new Uint8Array([1]));
    expect([...s.files.keys()]).toEqual([expect.stringMatching(/^2026-11-17-\d+\.tar$/)]);
  });

  it("失敗の文言に鍵を入れない", async () => {
    const e = await new GitHubStore(KEYS, server({ status: 401 }).get).folder("2026-11-17").catch((x: Error) => x.message);
    expect(e).toBe("控えのリリースを探す: HTTP 401 Bad credentials");
    expect(e).not.toMatch(/xyz/);
  });

  it("リポジトリの名前の形がおかしければ、設定されていないとみなす", async () => {
    const { db, files } = await seeded();
    expect(await copyOffsite(db, bucket(files), { GITHUB_ARCHIVE_TOKEN: "t", ARCHIVE_REPO: "no-slash" }, NOW, fakeStore())).toMatchObject({ configured: false });
  });
});

describe("tar", () => {
  it("512バイトの区切りで、最後に空の2つ", () => {
    const t = tar([{ name: "a.txt", data: new Uint8Array(513) }], 0);
    expect(t.length).toBe(512 + 1024 + 1024);
  });

  it("最後の / の後ろが100バイトを超える名前（予想天気図）も、切れずに取り出せる", () => {
    const chart = "wxchart/forecast/2026-11/20261116185331_0_Z__C_010000_20261116120000_MET_CHT_JCIfsas24_Rjp_JCP600x581_JRcolor_Tjmahp_image.png";
    const edge = "a/" + "b".repeat(100);
    const names = [chart, edge, "x".repeat(300), "前/" + "あ".repeat(40), "after.txt"];
    const dir = mkdtempSync(join(tmpdir(), "offsite-"));
    writeFileSync(join(dir, "a.tar"), tar(names.map((name, i) => ({ name, data: new Uint8Array(i + 1).fill(65 + i) })), 0));
    expect(execFileSync("tar", ["--quoting-style=literal", "-tf", join(dir, "a.tar")], { encoding: "utf8" }).trim().split("\n")).toEqual(names);
    names.forEach((n, i) => expect(execFileSync("tar", ["-xOf", join(dir, "a.tar"), n], { encoding: "utf8" })).toBe(String.fromCharCode(65 + i).repeat(i + 1)));
  });
});
