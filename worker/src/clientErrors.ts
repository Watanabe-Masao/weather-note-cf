// 端末で起きたエラーと、CSP の違反の報告を受け取って数える（11/29 レビュー）。
// - 画面の描画が止まった・拾われなかったエラー：POST /api/client-error（JSON { kind, place, message }）
// - CSP（今は報告だけのモード、public/_headers）の違反：POST /api/csp-report（ブラウザが送る application/csp-report）
// 文言は 1 行目の 200 字まで。URL の問い合わせ（? から後）とメールアドレスの形は落とす。
// だれでも送れるので、10 分に 60 件を超えたら受けても書かない。7 日で消す。数は /api/health の clientErrors（判定はしない）。
// CSP の違反は、強制モードへ移る判断（工程表 wpe-12、外部レビュー 12/2：正当な通信の違反が 7 日間 0）のため、7 日分を日・指示・止めた先ごとにも出す（cspLast7Days）。
import type { Db } from "./accounts";
import { doneOnce } from "./once";

export const CLIENT_ERROR_SCHEMA = [
  `CREATE TABLE IF NOT EXISTS client_errors (
    at TEXT NOT NULL,
    kind TEXT NOT NULL,
    place TEXT NOT NULL,
    message TEXT NOT NULL
  )`,
  "CREATE INDEX IF NOT EXISTS client_errors_at ON client_errors (at)",
];
const KEEP_DAYS = 7;
const WINDOW_MS = 10 * 60_000;
const WINDOW_MAX = 60;
const KINDS = new Set(["render", "error", "rejection", "csp"]);

const done = new WeakSet<Db>();
export function ensureClientErrorSchema(db: Db): Promise<void> {
  return doneOnce(done, db, async () => {
    for (const q of CLIENT_ERROR_SCHEMA) await db.prepare(q).run();
  });
}

/** 文言を短く・人を指しうる所を落とす。 */
export function cleanMessage(raw: unknown, n = 200): string {
  const s = typeof raw === "string" ? raw : "";
  return s
    .split("\n")[0]
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, "(mail)")
    .replace(/(https?:\/\/[^\s?#]*)[?#][^\s]*/g, "$1")
    .slice(0, n);
}

export async function keepClientError(db: Db, kind: string, place: string, message: string, now = Date.now()): Promise<boolean> {
  await ensureClientErrorSchema(db);
  const since = new Date(now - WINDOW_MS).toISOString();
  const n = (await db.prepare("SELECT COUNT(*) AS n FROM client_errors WHERE at >= ?").bind(since).first<{ n: number }>())?.n ?? 0;
  if (n >= WINDOW_MAX) return false;
  await db.batch([
    db.prepare("INSERT INTO client_errors (at, kind, place, message) VALUES (?, ?, ?, ?)").bind(new Date(now).toISOString(), kind, place.slice(0, 80), message),
    db.prepare("DELETE FROM client_errors WHERE at < ?").bind(new Date(now - KEEP_DAYS * 86_400_000).toISOString()),
  ]);
  return true;
}

const noContent = () => new Response(null, { status: 204 });

/** POST /api/client-error・/api/csp-report。どちらも中身を返さない（204）。 */
export async function handleClientReport(req: Request, db: Db | undefined, now = Date.now()): Promise<Response> {
  if (req.method !== "POST") return new Response(JSON.stringify({ error: "POST only" }), { status: 405 });
  const path = new URL(req.url).pathname;
  const text = (await req.text().catch(() => "")).slice(0, 8_000);
  if (!db || !text) return noContent();
  let body: Record<string, unknown>;
  try {
    body = JSON.parse(text) as Record<string, unknown>;
  } catch {
    return noContent();
  }
  try {
    if (path === "/api/csp-report") {
      const r = (body["csp-report"] ?? body) as Record<string, unknown>;
      const directive = cleanMessage(r["effective-directive"] ?? r["violated-directive"], 60);
      let blocked = typeof r["blocked-uri"] === "string" ? (r["blocked-uri"] as string) : "";
      try {
        blocked = blocked.startsWith("http") ? new URL(blocked).origin : blocked.slice(0, 40);
      } catch {
        blocked = "";
      }
      // どのファイルから来たか（source-file）は、場所（origin）だけを残す（12/7：eval の出どころを見るため。道・問い合わせは残さない）。
      // 拡張機能などは「chrome-extension」のような名前だけにする。
      let from = typeof r["source-file"] === "string" ? (r["source-file"] as string) : "";
      try {
        from = /^https?:/.test(from) ? new URL(from).origin : (from.split(":")[0] ?? "").slice(0, 30);
      } catch {
        from = "";
      }
      await keepClientError(db, "csp", directive || "csp", cleanMessage(`${directive} ${blocked}${from ? ` ← ${from}` : ""}`), now);
    } else {
      const kind = typeof body.kind === "string" && KINDS.has(body.kind) && body.kind !== "csp" ? body.kind : "error";
      await keepClientError(db, kind, cleanMessage(body.place, 80) || "app", cleanMessage(body.message), now);
    }
  } catch {
    // 数えるのに失敗しても、送った端末には何も返さない
  }
  return noContent();
}

/** /api/health に出す数（24 時間、種類ごと）。 */
export async function clientErrorCounts(db: Db, now = Date.now()): Promise<{ kind: string; n: number }[]> {
  await ensureClientErrorSchema(db);
  return (
    await db
      .prepare("SELECT kind, COUNT(*) AS n FROM client_errors WHERE at >= ? GROUP BY kind ORDER BY n DESC")
      .bind(new Date(now - 86_400_000).toISOString())
      .all<{ kind: string; n: number }>()
  ).results;
}

/** CSP の違反の 7 日分：日（UTC）・指示・止めた先（origin）ごとの数。強制モードへ移る判断の材料（wpe-12）。 */
export async function cspLast7Days(db: Db, now = Date.now()): Promise<{ day: string; directive: string; blocked: string; from?: string; n: number }[]> {
  await ensureClientErrorSchema(db);
  const rows = (
    await db
      .prepare("SELECT substr(at, 1, 10) AS day, place, message, COUNT(*) AS n FROM client_errors WHERE kind = 'csp' AND at >= ? GROUP BY day, place, message ORDER BY day DESC, n DESC")
      .bind(new Date(now - KEEP_DAYS * 86_400_000).toISOString())
      .all<{ day: string; place: string; message: string; n: number }>()
  ).results;
  return rows.map((r) => {
    const rest = r.message.startsWith(`${r.place} `) ? r.message.slice(r.place.length + 1) : r.message;
    // 「止めた先 ← どこから来たか」（12/7 から）。前の行には「← 」が無い
    const [blocked, from] = rest.split(" ← ");
    return { day: r.day, directive: r.place, blocked: blocked ?? "", ...(from ? { from } : {}), n: r.n };
  });
}
