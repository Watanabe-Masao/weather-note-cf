// Accounts, reports on the server, and the ground for analysis (one D1 database).
//
// Who can use it: only people the administrator issued an account to. There is no sign-up. The
// administrator adds a person in the app's 管理 screen; the server makes a login ID's password (16
// random characters, shown once) and keeps only a salted hash of it. The very first administrator
// is made once, with a setup code set as a secret (SETUP_CODE) in Cloudflare.
//
// What a logged-in person can reach: their own reports only. Whose reports they are is decided
// here from the session, never from anything the app sends. The database itself is not reachable
// from the internet; only this Worker's binding can query it.
//
// The ground for analysis: every report keeps its whole body plus the columns analysis filters on;
// each person has a research ID (random, unrelated to the login ID); consent to research is kept as
// a history (given, withdrawn, with its version). The view `research_reports` shows only the
// reports of people whose latest answer is "yes", under their research ID.
//
// ここは振り分けの入口だけ：ログインの要らない道（accounts/signIn.ts）→ セッションの確かめ → 本人の道（accounts/mine.ts）→
// 管理者の道（accounts/admin.ts）の順に見る。表の定義は accounts/schema.ts。

import { keepError } from "./health";
import { PhotoRefused } from "./skyPhotos";
import type { AccountRequest, AccountsEnv } from "./accounts/types";
import { json, Refused } from "./accounts/request";
import { describe, ensureSchema } from "./accounts/schema";
import { currentUser } from "./accounts/session";
import { signInRoutes } from "./accounts/signIn";
import { mineRoutes } from "./accounts/mine";
import { adminRoutes } from "./accounts/admin";

// ---- routes ----------------------------------------------------------------------------------

export const ACCOUNT_PATHS = ["/api/auth/", "/api/me/", "/api/reports/", "/api/admin/", "/api/push/"];
export const isAccountPath = (p: string) => ACCOUNT_PATHS.some((x) => p.startsWith(x));

export async function handleAccounts(req: Request, env: AccountsEnv, now = Date.now()): Promise<Response> {
  try {
    const db = env.DB;
    if (!db) throw new Refused("記録の保存はこのサーバーではまだ使えません。", 503);
    await ensureSchema(db);
    const path = new URL(req.url).pathname;
    const method = req.method;
    const post = method === "POST";
    if (!post && method !== "GET") throw new Refused("この操作はできません。", 405);
    const c: AccountRequest = { req, env, db, path, post, now };

    const open = await signInRoutes(c);
    if (open) return open;

    // -- everything below needs a session --
    const u = await currentUser(db, req, now);
    if (!u) throw new Refused("ログインしてください。", 401);

    const own = await mineRoutes(c, u);
    if (own) return own;

    // -- the administrator --
    if (path.startsWith("/api/admin/")) {
      const managed = await adminRoutes(c, u);
      if (managed) return managed;
    }
    throw new Refused("見つかりません。", 404);
  } catch (e) {
    if (e instanceof Refused || e instanceof PhotoRefused) return json({ error: e.message }, e.status);
    // The message, not only the stack: the log keeps one line, and D1's errors say what failed only in it.
    console.error(`weather-note: accounts failure ${new URL(req.url).pathname}: ${describe(e)}`);
    // Counted for the health check (health.ts), so a run of failures is seen without the dashboard's log.
    if (env.DB) await keepError(env.DB, new URL(req.url).pathname, describe(e), now);
    return json({ error: "処理に失敗しました。時間をおいて再試行してください。" }, 500);
  }
}
