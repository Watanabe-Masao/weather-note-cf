// ログインの印（クッキーとセッション）：始める・誰かを引く・パスワードの入れ直しの確かめ。
import type { Db, User } from "./types";
import { random, sha256 } from "./secrets";

/** How long typing the password again opens the research data (#86). */
export const REAUTH_MS = 15 * 60_000;
/** The status that asks for the password again (the app shows a password field). */
export const REAUTH_STATUS = 428;

/** Whether this session typed the password again recently enough. */
export async function reauthed(db: Db, req: Request, now: number): Promise<boolean> {
  const token = cookieOf(req, COOKIE);
  if (!token) return false;
  const row = await db.prepare("SELECT at FROM session_reauth WHERE token_hash = ?").bind(await sha256(token)).first<{ at: number }>();
  return !!row && now - row.at <= REAUTH_MS;
}

// ---- sessions --------------------------------------------------------------------------------

export const COOKIE = "wn_session";
export const SESSION_DAYS = 180;
const DAY = 86_400_000;
export const MAX_FAILED = 5;
export const LOCK_MS = 15 * 60_000;

export const cookieOf = (req: Request, name: string) =>
  (req.headers.get("Cookie") ?? "")
    .split(";")
    .map((c) => c.trim().split("="))
    .find(([k]) => k === name)?.[1] ?? null;

export const sessionCookie = (token: string, maxAge: number) =>
  `${COOKIE}=${token}; Path=/api; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge}`;

export async function startSession(db: Db, userId: string, now: number): Promise<string> {
  const token = btoa(String.fromCharCode(...random(32))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  await db
    .prepare("INSERT INTO sessions (token_hash, user_id, created_at, expires_at, last_seen) VALUES (?, ?, ?, ?, ?)")
    .bind(await sha256(token), userId, now, now + SESSION_DAYS * DAY, now)
    .run();
  return token;
}

/** The person behind the request's session, or null. A session in use is extended (180 days). */
export async function currentUser(db: Db, req: Request, now = Date.now()): Promise<User | null> {
  const token = cookieOf(req, COOKIE);
  if (!token) return null;
  const h = await sha256(token);
  const row = await db
    .prepare(
      "SELECT s.expires_at, s.last_seen, u.id, u.login_id, u.name, u.role, u.research_id, u.disabled_at FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ?",
    )
    .bind(h)
    .first<User & { expires_at: number; last_seen: number }>();
  if (!row || row.expires_at < now || row.disabled_at) return null;
  if (now - row.last_seen > DAY) await db.prepare("UPDATE sessions SET last_seen = ?, expires_at = ? WHERE token_hash = ?").bind(now, now + SESSION_DAYS * DAY, h).run();
  return { id: row.id, login_id: row.login_id, name: row.name, role: row.role, research_id: row.research_id, disabled_at: row.disabled_at };
}
