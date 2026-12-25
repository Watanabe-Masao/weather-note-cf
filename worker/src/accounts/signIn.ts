// ログインの要らない道：自分が誰か・ログイン・ログアウト・最初の管理者・研究用の取り出し（取り出し用のトークンだけ）。当たる道が無ければ null。
import type { AccountRequest } from "./types";
import { body, json, loginIdOf, Refused } from "./request";
import { COOKIE, cookieOf, currentUser, LOCK_MS, MAX_FAILED, SESSION_DAYS, sessionCookie, startSession } from "./session";
import { createUser, me } from "./people";
import { hashPassword, same, sha256 } from "./secrets";
import { researchPage } from "./research";

export async function signInRoutes(c: AccountRequest): Promise<Response | null> {
  const { req, env, db, path, post, now } = c;
  // -- signing in --
  if (path === "/api/auth/me" && !post) {
    const u = await currentUser(db, req, now);
    const empty = !(await db.prepare("SELECT 1 FROM users LIMIT 1").first());
    return json({ user: u ? await me(db, u) : null, setup: empty && !!env.SETUP_CODE });
  }
  if (path === "/api/auth/login" && post) {
    const b = await body(req);
    const loginId = typeof b.loginId === "string" ? b.loginId.trim() : "";
    const password = typeof b.password === "string" ? b.password.trim() : "";
    const wrong = new Refused("ログインIDかパスワードが違います。", 401);
    const u = await db
      .prepare("SELECT id, pw_hash, pw_salt, pw_iter, failed, locked_until, disabled_at FROM users WHERE login_id = ?")
      .bind(loginId)
      .first<{ id: string; pw_hash: string; pw_salt: string; pw_iter: number; failed: number; locked_until: number | null; disabled_at: number | null }>();
    if (!u) {
      await hashPassword(password, "no-such-user"); // the same work either way: timing does not tell IDs apart
      throw wrong;
    }
    if (u.locked_until && u.locked_until > now) throw new Refused("続けて間違えたため、しばらくログインできません。15分ほどおいてお試しください。", 429);
    const ok = await same(await hashPassword(password, u.pw_salt, u.pw_iter), u.pw_hash);
    if (!ok) {
      const failed = u.failed + 1;
      await db
        .prepare("UPDATE users SET failed = ?, locked_until = ? WHERE id = ?")
        .bind(failed >= MAX_FAILED ? 0 : failed, failed >= MAX_FAILED ? now + LOCK_MS : null, u.id)
        .run();
      throw wrong;
    }
    if (u.disabled_at) throw wrong;
    await db.prepare("UPDATE users SET failed = 0, locked_until = NULL, last_login = ? WHERE id = ?").bind(now, u.id).run();
    const token = await startSession(db, u.id, now);
    const user = (await currentUser(db, new Request(req.url, { headers: { Cookie: `${COOKIE}=${token}` } }), now))!;
    return json({ user: await me(db, user) }, 200, { "Set-Cookie": sessionCookie(token, SESSION_DAYS * 86_400) });
  }
  if (path === "/api/auth/logout" && post) {
    await body(req);
    const token = cookieOf(req, COOKIE);
    if (token) await db.prepare("DELETE FROM sessions WHERE token_hash = ?").bind(await sha256(token)).run();
    return json({ ok: true }, 200, { "Set-Cookie": sessionCookie("", 0) });
  }
  if (path === "/api/auth/setup" && post) {
    const b = await body(req);
    if (!env.SETUP_CODE) throw new Refused("初期設定はできません。", 403);
    if (await db.prepare("SELECT 1 FROM users LIMIT 1").first()) throw new Refused("初期設定はもう済んでいます。", 409);
    if (typeof b.code !== "string" || !(await same(b.code.trim(), env.SETUP_CODE))) throw new Refused("初期設定コードが違います。", 403);
    const made = await createUser(db, loginIdOf(b.loginId), typeof b.name === "string" ? b.name.slice(0, 40) : null, "admin", now);
    const token = await startSession(db, made.id, now);
    const user = (await currentUser(db, new Request(req.url, { headers: { Cookie: `${COOKIE}=${token}` } }), now))!;
    return json({ user: await me(db, user), password: made.password }, 200, { "Set-Cookie": sessionCookie(token, SESSION_DAYS * 86_400) });
  }

  // -- the research export (#45, #55): only with an export token, never with a login --
  if (path === "/api/admin/research" && !post) {
    const auth = req.headers.get("Authorization") ?? "";
    const token = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
    const t = token
      ? await db.prepare("SELECT t.admin_id, t.expires_at, t.revoked_at FROM export_tokens t JOIN users u ON u.id = t.admin_id AND u.role = 'admin' AND u.disabled_at IS NULL WHERE t.token_hash = ?").bind(await sha256(token)).first<{ admin_id: string; expires_at: number; revoked_at: number | null }>()
      : null;
    if (!t || t.revoked_at || t.expires_at < now) throw new Refused("取り出し用のトークンが必要です（管理画面で発行。24時間有効）。", 401);
    const q = new URL(req.url).searchParams;
    return json(await researchPage(db, t.admin_id, path, q.get("after"), q.get("dataset")?.slice(0, 80) ?? null, now));
  }
  return null;
}
