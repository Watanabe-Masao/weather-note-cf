// 原本の別系統への控え（#370 の2つ目）。置き場所は GitHub の非公開リポジトリ（2026-11-22 渡辺さん。はじめは Google ドライブに
// したが、Google の同意画面が本番に出せず、GitHub に変えた）。
//
// R2 に置いた原本（電文の写し・長い先の予報・アメダスの10分値・天気図・雨雲と解析雨量）は、気象庁が消すと二度と
// 取れない。R2 と D1 は同じ Cloudflare の中なので、別の会社（GitHub）にも控えを置く。
//
//   1日ずつ（日本時間でその日に R2 に保存したもの）を tar にまとめる（300ファイルを超える日は分けて `<日付>_1of3.tar` など）。
//   それを非公開のリポジトリ（ARCHIVE_REPO）の月ごとのリリース（`archive-YYYY-MM`）に、`<日付>.tar` という名前のファイルとして置く。
//   中に manifest.json（鍵・表・大きさ・sha256）を入れる。
//   置いたら読み戻して sha256 が同じかを確かめ、確かめられた日だけを offsite_copies に「済み」として残す。
//   まだの日は、定時処理（5分ごと）の1回に1つずつ、古い日から置く（初回は取り始めの日までさかのぼる）。
//
// 鍵は、そのリポジトリだけに書ける GitHub のトークン（Contents の Read and write）。渡辺さんが Cloudflare の秘密の値
// GITHUB_ARCHIVE_TOKEN に入れる。無ければ何もしない（未設定）。リポジトリの名前は wrangler.jsonc の ARCHIVE_REPO（秘密ではない）。
// 置いたファイルは消さない・置き換えない（同じ名前がもうあれば、別の名前で置く）。
// 肌感の記録などのユーザーのデータは入れない（入れるかは別に決める）。

import type { Db } from "./accounts/types";
import type { Bucket } from "./r2Archive";
import { R2_TABLES } from "./r2Tables";
import { doneOnce } from "./once";
import { retryingFetch } from "./retry";
import { gunzip, sha256 } from "./r2Files";

const H = 3_600_000;
const DAY = 24 * H;
/** その日が終わってから置くまで（その日の最後の保存が入りきるのを待つ）。 */
const AFTER_MS = 1 * H;
/** 1つの tar の上限（Worker のメモリに収まるように）。超えたら置かずに失敗として残す。 */
const MAX_BYTES = 60 * 1024 * 1024;
const LOG_DAYS = 400;
/** 1つの tar に入れるファイルの数（R2 を読む回数が、定時処理の1回の決まりの内に収まるように）。1日が多ければ分ける。 */
export const PART_FILES = 300;

export interface ArchiveEnv {
  /** 控えのリポジトリだけに書ける GitHub のトークン（秘密の値）。 */
  GITHUB_ARCHIVE_TOKEN?: string;
  /** 控えのリポジトリ（owner/name、wrangler.jsonc の vars）。 */
  ARCHIVE_REPO?: string;
}
export const offsiteConfigured = (e: ArchiveEnv) => !!(e.GITHUB_ARCHIVE_TOKEN && e.ARCHIVE_REPO && /^[\w.-]+\/[\w.-]+$/.test(e.ARCHIVE_REPO));

export const OFFSITE_SCHEMA = [
  `CREATE TABLE IF NOT EXISTS offsite_copies (
    day TEXT NOT NULL,
    part INTEGER NOT NULL,
    parts INTEGER NOT NULL,
    name TEXT NOT NULL,
    file_id TEXT NOT NULL,
    files INTEGER NOT NULL,
    bytes INTEGER NOT NULL,
    sha256 TEXT NOT NULL,
    uploaded_at TEXT NOT NULL,
    PRIMARY KEY (day, part)
  )`,
  `CREATE TABLE IF NOT EXISTS offsite_state (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS offsite_log (
    at TEXT PRIMARY KEY,
    ok INTEGER NOT NULL,
    day TEXT,
    error TEXT
  )`,
];
const done = new WeakSet<Db>(); // 済んだ印だけを共有する（once.ts）
export function ensureOffsiteSchema(db: Db): Promise<void> {
  return doneOnce(done, db, async () => {
    for (const q of OFFSITE_SCHEMA) await db.prepare(q).run();
  });
}

async function soft<T>(f: () => Promise<T>, empty: T): Promise<T> {
  try {
    return await f();
  } catch (e) {
    if (/no such table/i.test(String(e))) return empty;
    throw e;
  }
}

const jstDay = (ms: number) => new Date(ms + 9 * H).toISOString().slice(0, 10);
const addDay = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);

/** まだ置いていない日（古い順）：保存の始まりの日から、終わって1時間たった日まで。 */
export async function pendingDays(db: Db, now: number): Promise<string[]> {
  await ensureOffsiteSchema(db);
  // 保存の始まりの日は一度見つけたら offsite_state に残す（毎回すべての表を読まない）。
  let first = (await db.prepare("SELECT value FROM offsite_state WHERE key = 'first'").first<{ value: string }>())?.value ?? null;
  if (!first) {
    for (const s of R2_TABLES) {
      const r = await soft(() => db.prepare(`SELECT MIN(date(${s.at}, '+9 hours')) AS d FROM ${s.table}`).first<{ d: string | null }>(), null);
      if (r?.d && (!first || r.d < first)) first = r.d;
    }
    if (!first) return [];
    await db.prepare("INSERT OR REPLACE INTO offsite_state (key, value) VALUES ('first', ?)").bind(first).run();
  }
  const last = jstDay(now - AFTER_MS - DAY); // 終わって1時間たった日のうち、いちばん新しい日
  // 分けた日は、全部の部分を置き終えた日だけが済み。
  const have = new Set((await db.prepare("SELECT day FROM offsite_copies GROUP BY day HAVING COUNT(*) >= MAX(parts)").all<{ day: string }>()).results.map((r) => r.day));
  const out: string[] = [];
  for (let d = first; d <= last; d = addDay(d, 1)) if (!have.has(d)) out.push(d);
  return out;
}

/** receivedAt：返事を受け取り終えた時刻。runs：どの計算の値か（アンサンブルだけ）。どちらも、それを残す表だけで、無い物は欄ごと無い。 */
export type DayFile = { key: string; table: string; bytes: number; sha256: string; receivedAt?: string; runs?: unknown };

/**
 * 控えを始めたあとで一覧に足した表の、足す前の日の分を載せる日（表の名前 → 日）。済んだ日は開き直さず（置いたファイルは
 * 置き換えない）、足したあとの最初の「まだの日」に、それまでの分をまとめて入れる。日は一度決めたら変えない。
 */
const LATE_TABLES = ["warning_outlook_telegrams"] as const;
async function lateDays(db: Db, day: string): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  for (const t of LATE_TABLES) {
    await db.prepare("INSERT OR IGNORE INTO offsite_state (key, value) VALUES (?, ?)").bind(`late:${t}`, day).run();
    out.set(t, (await db.prepare("SELECT value FROM offsite_state WHERE key = ?").bind(`late:${t}`).first<{ value: string }>())!.value);
  }
  return out;
}

/** その日に R2 に保存したもの（鍵の重なりは1つに）。late の表は、その日までの分をまとめて。 */
export async function filesOfDay(db: Db, day: string, late: ReadonlyMap<string, string> = new Map()): Promise<DayFile[]> {
  // 保存の時刻は UTC の ISO（…Z）。日本時間のその日の 0時〜翌0時。
  const from = new Date(Date.parse(`${day}T00:00:00+09:00`)).toISOString();
  const to = new Date(Date.parse(`${day}T00:00:00+09:00`) + DAY).toISOString();
  const seen = new Map<string, { key: string; table: string; sha: string; received: string | null; runs: string | null }>();
  for (const s of R2_TABLES) {
    const rows = await soft(
      async () =>
        (
          await db
            .prepare(`SELECT ${s.key} AS key, ${s.sha} AS sha, ${s.received ?? "NULL"} AS received, ${s.runs ?? "NULL"} AS runs FROM ${s.table} WHERE ${s.at} >= ? AND ${s.at} < ? ORDER BY ${s.key}`)
            .bind(late.get(s.table) === day ? "" : from, to)
            .all<{ key: string; sha: string; received: string | null; runs: string | null }>()
        ).results,
      [],
    );
    for (const r of rows) if (!seen.has(r.key)) seen.set(r.key, { key: r.key, table: s.table, sha: r.sha, received: r.received, runs: r.runs });
  }
  return [...seen.values()].map((x) => ({ key: x.key, table: x.table, bytes: 0, sha256: x.sha, ...(x.received ? { receivedAt: x.received } : {}), ...(x.runs ? { runs: JSON.parse(x.runs) } : {}) }));
}

// ---- tar（ustar）：ヘッダー512バイト＋中身を512バイトの倍数に。最後に空の512バイトを2つ。----
const enc = new TextEncoder();
function header(name: string, size: number, mtime: number, type = "0"): Uint8Array {
  const h = new Uint8Array(512);
  let prefix = "";
  let base = name;
  if (enc.encode(name).length > 100) {
    const i = name.lastIndexOf("/", 154);
    prefix = name.slice(0, i);
    base = name.slice(i + 1);
  }
  const put = (s: string, at: number, len: number) => h.set(enc.encode(s).slice(0, len), at);
  const oct = (n: number, len: number) => n.toString(8).padStart(len - 1, "0");
  put(base, 0, 100);
  put(oct(0o644, 8), 100, 8);
  put(oct(0, 8), 108, 8);
  put(oct(0, 8), 116, 8);
  put(oct(size, 12), 124, 12);
  put(oct(Math.floor(mtime / 1000), 12), 136, 12);
  put("        ", 148, 8);
  put(type, 156, 1);
  put("ustar\u000000", 257, 8);
  put(prefix, 345, 155);
  let sum = 0;
  for (const b of h) sum += b;
  put(`${sum.toString(8).padStart(6, "0")}\u0000 `, 148, 8);
  return h;
}
const bytesLen = (s: string) => enc.encode(s).length;
/** 名前がヘッダーの欄（後ろの100バイト＋前の155バイト）に収まるか。 */
function fits(name: string): boolean {
  if (bytesLen(name) <= 100) return true;
  const i = name.lastIndexOf("/", 154);
  return i > 0 && bytesLen(name.slice(0, i)) <= 155 && bytesLen(name.slice(i + 1)) <= 100;
}
/** 欄に収まらない名前は、その前に置く pax の拡張ヘッダー（"長さ path=名前"）に書く。予想天気図の名前（最後の / の後ろが101字）が1字切れていた（2026-12-25）。 */
function paxPath(name: string): Uint8Array {
  const rest = ` path=${name}\n`;
  let n = bytesLen(rest);
  while (bytesLen(`${n}${rest}`) !== n) n = bytesLen(`${n}${rest}`);
  return enc.encode(`${n}${rest}`);
}
export function tar(files: { name: string; data: Uint8Array }[], mtime: number): Uint8Array {
  const entries = files.flatMap((f): { name: string; data: Uint8Array; type?: string }[] => (fits(f.name) ? [f] : [{ name: "PaxHeader", data: paxPath(f.name), type: "x" }, f]));
  let size = 1024;
  for (const e of entries) size += 512 + Math.ceil(e.data.length / 512) * 512;
  const out = new Uint8Array(size);
  let at = 0;
  for (const e of entries) {
    out.set(header(e.name, e.data.length, mtime, e.type), at);
    at += 512;
    out.set(e.data, at);
    at += Math.ceil(e.data.length / 512) * 512;
  }
  return out;
}


/** 中身が記録の sha256 と同じか（gzip の物は、ほどいた中身の値を記録している表がある。r2Tables.ts）。 */
async function sameAs(data: Uint8Array<ArrayBuffer>, want: string): Promise<boolean> {
  if ((await sha256(data)) === want) return true;
  if (data[0] !== 0x1f || data[1] !== 0x8b) return false;
  try {
    return (await sha256(await gunzip(data))) === want;
  } catch {
    return false; // 壊れた gzip
  }
}

/** その日の part 番目（1から）の tar を作る（R2 から読む）。無いファイルは manifest に missing として残す。 */
export async function bundleDay(db: Db, bucket: Bucket, day: string, now: number, done: Set<number> = new Set(), partFiles = PART_FILES) {
  const all = await filesOfDay(db, day, await lateDays(db, day));
  const parts = Math.max(1, Math.ceil(all.length / partFiles));
  let part = 1;
  while (done.has(part)) part++;
  const files = all.slice((part - 1) * partFiles, part * partFiles);
  const entries: { name: string; data: Uint8Array }[] = [];
  const missing: string[] = [];
  const changed: string[] = [];
  let total = 0;
  for (const f of files) {
    const o = await bucket.get(f.key);
    if (!o) {
      missing.push(f.key);
      continue;
    }
    const data = new Uint8Array(await o.arrayBuffer());
    f.bytes = data.length;
    total += data.length;
    if (total > MAX_BYTES) throw new Error(`${day}: ${Math.round(total / 1_048_576)}MB を超えた（${MAX_BYTES / 1_048_576}MB まで）`);
    if (!(await sameAs(data, f.sha256))) changed.push(f.key);
    entries.push({ name: f.key, data });
  }
  const manifest = {
    v: 1,
    day,
    part,
    parts,
    madeAt: new Date(now).toISOString(),
    note: "Weather Note の R2 の原本の控え（日本時間でこの日に保存したもの。控えの対象に後から足した種類は、足す前の日の分も最初の1日にまとめて入る）。sha256 は、電文とアメダスは gzip をほどいた中身の、ほかはファイルそのものの値。出典：気象庁。",
    files: files.filter((f) => !missing.includes(f.key)),
    missing,
    /** 記録の sha256 と中身がちがうファイル（R2 にある物をそのまま入れてある）。 */
    changed,
  };
  const body = tar([{ name: "manifest.json", data: enc.encode(JSON.stringify(manifest, null, 1)) }, ...entries], now);
  return { body, files: entries.length, missing, changed, part, parts, name: parts === 1 ? `${day}.tar` : `${day}_${part}of${parts}.tar` };
}

// ---- GitHub（非公開リポジトリのリリース） ----
type Get = (url: string, init?: RequestInit) => Promise<Response>;

/** 鍵や応答の中身はエラーの文言に入れない（状態の番号と、GitHub の message の頭だけ）。 */
async function fail(what: string, r: Response): Promise<never> {
  let kind = "";
  try {
    kind = String(((await r.json()) as { message?: string }).message ?? "").slice(0, 60);
  } catch {
    /* 中身は読まない */
  }
  throw new Error(`${what}: HTTP ${r.status}${kind ? ` ${kind}` : ""}`);
}

/** 控えの置き場所（テストでは差し替える）。folder はその日の月のリリース、upload は置いたファイルの id を返す。 */
export interface OffsiteStore {
  folder(day: string): Promise<string>;
  upload(folder: string, name: string, body: Uint8Array): Promise<string>;
  download(id: string): Promise<Uint8Array>;
}

export class GitHubStore implements OffsiteStore {
  constructor(
    private env: Required<ArchiveEnv>,
    private get: Get = retryingFetch(30_000),
  ) {}
  private headers(extra: Record<string, string> = {}) {
    return { authorization: `Bearer ${this.env.GITHUB_ARCHIVE_TOKEN}`, accept: "application/vnd.github+json", "x-github-api-version": "2022-11-28", "user-agent": "weather-note-cf", ...extra };
  }
  private api(path: string) {
    return `https://api.github.com/repos/${this.env.ARCHIVE_REPO}${path}`;
  }
  /** その日の月のリリース（無ければ作る）。 */
  async folder(day: string): Promise<string> {
    const tag = `archive-${day.slice(0, 7)}`;
    const r = await this.get(this.api(`/releases/tags/${tag}`), { headers: this.headers() });
    if (r.ok) return String(((await r.json()) as { id: number }).id);
    if (r.status !== 404) await fail("控えのリリースを探す", r);
    const c = await this.get(this.api("/releases"), {
      method: "POST",
      headers: this.headers({ "content-type": "application/json" }),
      body: JSON.stringify({ tag_name: tag, name: `原本の控え ${day.slice(0, 7)}`, body: "Weather Note の R2 の原本の控え（日本時間で1日ずつの tar）。中の manifest.json に鍵・表・sha256。出典：気象庁。", draft: false, prerelease: false }),
    });
    if (!c.ok) await fail("控えのリリースを作る", c);
    return String(((await c.json()) as { id: number }).id);
  }
  /** 置く。同じ名前がもうあれば（前の回が確かめる前に止まった）、別の名前で置く（消さない）。 */
  async upload(folder: string, name: string, body: Uint8Array): Promise<string> {
    const put = (n: string) =>
      this.get(`https://uploads.github.com/repos/${this.env.ARCHIVE_REPO}/releases/${encodeURIComponent(folder)}/assets?name=${encodeURIComponent(n)}`, {
        method: "POST",
        headers: this.headers({ "content-type": "application/x-tar" }),
        body: body as Uint8Array<ArrayBuffer>,
      });
    let r = await put(name);
    if (r.status === 422) r = await put(name.replace(/\.tar$/, `-${Date.now()}.tar`));
    if (!r.ok) await fail("控えを置く", r);
    return String(((await r.json()) as { id: number }).id);
  }
  /** そのリリースに置いてあるファイルの一覧（リリースが無ければ空）。計算した値の表（computedItems.ts）が、棚を読むのに使う。 */
  async assets(tag: string): Promise<{ id: string; name: string }[]> {
    const r = await this.get(this.api(`/releases/tags/${encodeURIComponent(tag)}`), { headers: this.headers() });
    if (r.status === 404) return [];
    if (!r.ok) await fail("棚のリリースを探す", r);
    const id = ((await r.json()) as { id: number }).id;
    const out: { id: string; name: string }[] = [];
    for (let page = 1; ; page++) {
      const a = await this.get(this.api(`/releases/${id}/assets?per_page=100&page=${page}`), { headers: this.headers() });
      if (!a.ok) await fail("棚の一覧を読む", a);
      const got = (await a.json()) as { id: number; name: string }[];
      out.push(...got.map((x) => ({ id: String(x.id), name: x.name })));
      if (got.length < 100) return out;
    }
  }
  /** 倉庫の Actions（棚の取得）を動かす。Contents の書き込みの権限で足りる（repository_dispatch）。 */
  async wake(event: string): Promise<void> {
    const r = await this.get(this.api("/dispatches"), { method: "POST", headers: this.headers({ "content-type": "application/json" }), body: JSON.stringify({ event_type: event }) });
    if (!r.ok) await fail("棚の回を動かす", r);
  }
  /** 読み戻す（GitHub は別の場所へ案内するので、案内先は鍵なしで読む）。 */
  async download(id: string): Promise<Uint8Array> {
    const r = await this.get(this.api(`/releases/assets/${encodeURIComponent(id)}`), { headers: this.headers({ accept: "application/octet-stream" }), redirect: "manual" });
    let body = r;
    if (r.status >= 300 && r.status < 400) {
      const at = r.headers.get("location");
      if (!at) throw new Error("控えを読み戻す: 案内先が無い");
      body = await this.get(at, { headers: { "user-agent": "weather-note-cf" } });
    }
    if (!body.ok) await fail("控えを読み戻す", body);
    return new Uint8Array(await body.arrayBuffer());
  }
}

export interface OffsiteResult {
  configured: boolean;
  day: string | null;
  files: number;
  bytes: number;
  missing: number;
  pending: number;
}

/** 定時処理の1回：まだの日を1日だけ置く。鍵が無ければ何もしない。 */
export async function copyOffsite(db: Db, bucket: Bucket, env: ArchiveEnv, now: number, store?: OffsiteStore, partFiles = PART_FILES): Promise<OffsiteResult> {
  if (!offsiteConfigured(env)) return { configured: false, day: null, files: 0, bytes: 0, missing: 0, pending: 0 };
  const days = await pendingDays(db, now);
  const day = days[0];
  if (!day) return { configured: true, day: null, files: 0, bytes: 0, missing: 0, pending: 0 };
  const at = new Date(now).toISOString();
  try {
    const d = store ?? new GitHubStore(env as Required<ArchiveEnv>);
    const done = new Set((await db.prepare("SELECT part FROM offsite_copies WHERE day = ?").bind(day).all<{ part: number }>()).results.map((r) => r.part));
    const b = await bundleDay(db, bucket, day, now, done, partFiles);
    const sha = await sha256(b.body);
    // 月ごとのリリースの id は offsite_state に覚える（毎回探さない）。
    const key = `release:${day.slice(0, 7)}`;
    let folder = (await db.prepare("SELECT value FROM offsite_state WHERE key = ?").bind(key).first<{ value: string }>())?.value;
    if (!folder) {
      folder = await d.folder(day);
      await db.prepare("INSERT OR REPLACE INTO offsite_state (key, value) VALUES (?, ?)").bind(key, folder).run();
    }
    const name = b.name;
    const id = await d.upload(folder, name, b.body);
    if ((await sha256(await d.download(id))) !== sha) throw new Error(`${name}: 読み戻した中身がちがう`);
    await db
      .prepare("INSERT OR REPLACE INTO offsite_copies (day, part, parts, name, file_id, files, bytes, sha256, uploaded_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
      .bind(day, b.part, b.parts, name, id, b.files, b.body.length, sha, at)
      .run();
    await db.prepare("INSERT OR REPLACE INTO offsite_log (at, ok, day, error) VALUES (?, 1, ?, ?)").bind(at, day, [b.missing.length ? `R2 に無い ${b.missing.length}件` : "", b.changed.length ? `記録と中身がちがう ${b.changed.length}件` : ""].filter(Boolean).join("・") || null).run();
    await db.prepare("DELETE FROM offsite_log WHERE at < ?").bind(new Date(now - LOG_DAYS * DAY).toISOString()).run();
    const finished = done.size + 1 >= b.parts;
    return { configured: true, day, files: b.files, bytes: b.body.length, missing: b.missing.length, pending: days.length - (finished ? 1 : 0) };
  } catch (e) {
    const msg = (e instanceof Error ? e.message : String(e)).slice(0, 200);
    // リリースが消された・見えなくなったときは、次の回に探し直す。
    if (/HTTP 404/.test(msg)) await db.prepare("DELETE FROM offsite_state WHERE key = ?").bind(`release:${day.slice(0, 7)}`).run();
    await db.prepare("INSERT OR REPLACE INTO offsite_log (at, ok, day, error) VALUES (?, 0, ?, ?)").bind(at, day, msg).run();
    throw e;
  }
}

/** 棚の回を動かす時間（日本時間の 0:30 から 3:00 まで）。失敗したら次の定時処理でやり直し、過ぎたら倉庫の朝の回に任せる。 */
const WAKE_FROM = 0.5 * H;
const WAKE_TO = 3 * H;

/**
 * 終わった日のモデルの計算（棚 model-days）を取る倉庫の回を、1日に1回、夜中に動かす（2026-12-29）。
 * GitHub の予定の実行は何時間も遅れることがあり（12/27・28 は3時間半、その次の日は5時間半たっても始まらず）、記事に間に合わないため。
 * 動かしたら true。取ること自体は倉庫の Actions がする（docs/archive.md 5章）。
 */
export async function wakeShelf(db: Db, env: ArchiveEnv, now: number, store?: Pick<GitHubStore, "wake">): Promise<boolean> {
  const clock = (now + 9 * H) % DAY;
  if (!offsiteConfigured(env) || clock < WAKE_FROM || clock >= WAKE_TO) return false;
  await ensureOffsiteSchema(db);
  const today = jstDay(now);
  if ((await db.prepare("SELECT value FROM offsite_state WHERE key = 'wake:model-days'").first<{ value: string }>())?.value === today) return false;
  await (store ?? new GitHubStore(env as Required<ArchiveEnv>)).wake("model-days");
  await db.prepare("INSERT OR REPLACE INTO offsite_state (key, value) VALUES ('wake:model-days', ?)").bind(today).run();
  return true;
}

/** 見張り（health.ts）：置いた控えに、R2 に無い・記録とちがうファイルがあった日（最近30日、新しい順）。
 *  R2 に無い物は待っても戻らないので、その日で止めずに次へ進み、ここで知らせる（独立レビュー R1、12/27）。 */
export async function offsiteShort(db: Db, now: number): Promise<{ day: string; error: string }[]> {
  await ensureOffsiteSchema(db);
  const from = new Date(now - 30 * DAY).toISOString();
  return (await db.prepare("SELECT day, MAX(error) AS error FROM offsite_log WHERE ok = 1 AND error IS NOT NULL AND at >= ? GROUP BY day ORDER BY day DESC LIMIT 10").bind(from).all<{ day: string; error: string }>()).results;
}

export type OffsiteSummary = {
  configured: boolean;
  lastDay: string | null;
  lastAt: string | null;
  days: number;
  bytes: number;
  pending: number;
  oldestPending: string | null;
  lastError: { at: string; day: string | null; error: string } | null;
};

/** 保守の画面・見張り・毎朝の点検に。 */
export async function offsiteSummary(db: Db, now: number, env: ArchiveEnv): Promise<OffsiteSummary> {
  await ensureOffsiteSchema(db);
  const c = await db.prepare("SELECT MAX(day) AS lastDay, MAX(uploaded_at) AS lastAt, COUNT(DISTINCT day) AS days, COALESCE(SUM(bytes), 0) AS bytes FROM offsite_copies").first<{ lastDay: string | null; lastAt: string | null; days: number; bytes: number }>();
  const pend = await pendingDays(db, now);
  const err = await db.prepare("SELECT at, day, error FROM offsite_log WHERE ok = 0 AND at > COALESCE((SELECT MAX(at) FROM offsite_log WHERE ok = 1), '') ORDER BY at DESC LIMIT 1").first<{ at: string; day: string | null; error: string }>();
  return {
    configured: offsiteConfigured(env),
    lastDay: c?.lastDay ?? null,
    lastAt: c?.lastAt ?? null,
    days: c?.days ?? 0,
    bytes: c?.bytes ?? 0,
    pending: pend.length,
    oldestPending: pend[0] ?? null,
    lastError: err ?? null,
  };
}

export function offsiteLine(s: OffsiteSummary): string {
  if (!s.configured) return "・GitHub の控え：まだ設定されていません（鍵が入ると、保存の始まりの日から1日ずつ置きます）。";
  return `・GitHub の控え：${s.days}日分（${(s.bytes / 1_048_576).toFixed(1)}MB）、最後に置いた日 ${s.lastDay ?? "—"}${s.pending ? `・まだ ${s.pending}日（${s.oldestPending} から）` : "・遅れなし"}${s.lastError ? `・失敗：${s.lastError.error}` : ""}`;
}
