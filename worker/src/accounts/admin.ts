// 管理者の道（/api/admin）：管理者でなければ最初に断る。当たる道が無ければ null。
import type { AccountRequest, User } from "./types";
import { summaryCompare, WireError, reviewCompare, ReviewWireError } from "../summaryText";
import { importShiromatzMonth, importSummary } from "../forecastImport";
import { forecastTypeCases, forecastTypesSummary } from "../forecastTypeWatch";
import { r2Summary } from "../r2Archive";
import { RefetchRefused, refetchNow, refetchSummary } from "../refetch";
import { dupCheck, maintenanceSummary, tableAudit } from "../maintenance";
import { claimWeeklyAudit, runWeeklyAudit } from "../weeklyAudit";
import { archiveSummary } from "../typhoonArchive";
import { alertSummary } from "../typhoonWatch";
import { deleteAllPhotoFiles, deletePhoto, listAllPhotos } from "../skyPhotos";
import { peekLongRange } from "../longRangeArchive";
import { dryAdvisoryState } from "../dryAdvisoryWatch";
import { warningList } from "../warningRead";
import { listLookback, putLookback, removeLookback } from "../lookback";
import { isDay, jstToday } from "../../../shared/dates";
import { stations } from "../config";
import { body, json, loginIdOf, Refused } from "./request";
import { COOKIE, cookieOf, REAUTH_MS, REAUTH_STATUS, reauthed } from "./session";
import { createUser, deleteAccount } from "./people";
import { hashPassword, hex, newPassword, PW_ITER, random, same, sha256 } from "./secrets";
import { EXPORT_TOKEN_MS, researchPage } from "./research";

export async function adminRoutes(c: AccountRequest, u: User): Promise<Response | null> {
  const { req, env, db, path, post, now } = c;
  if (u.role !== "admin") throw new Refused("管理者だけの操作です。", 403);
  // まとめの文の言い回し：同じ文を候補のモデルに通して見比べる（モデルを決めるため。保存はしない）。
  if (path === "/api/admin/summary-compare" && post) {
    try {
      return json(await summaryCompare(db, env.AI, await body(req), now));
    } catch (e) {
      if (e instanceof WireError) throw new Refused(e.message);
      throw e;
    }
  }
  // 月のふりかえり（AI の試作、11/30）：月の数字から、候補のモデルに2〜3文を書かせて検査する（保存はしない）。
  if (path === "/api/admin/review-compare" && post) {
    try {
      return json(await reviewCompare(db, env.AI, await body(req), now));
    } catch (e) {
      if (e instanceof ReviewWireError) throw new Refused(e.message);
      throw e;
    }
  }
  if (path === "/api/admin/photos" && !post) return json({ photos: await listAllPhotos(db) });
  if (path === "/api/admin/photos/delete" && post) {
    await deletePhoto(db, env.RESEARCH, { id: u.id, admin: true }, (await body(req)).id);
    return json({ photos: await listAllPhotos(db) });
  }
  if (path === "/api/admin/users" && !post) {
    const users = (
      await db
        .prepare(
          `SELECT u.id, u.login_id, u.name, u.role, u.created_at, u.last_login, u.disabled_at,
            (SELECT COUNT(*) FROM reports r WHERE r.user_id = u.id AND r.deleted = 0) AS reports,
            (SELECT c.granted FROM consents c WHERE c.user_id = u.id AND c.kind = 'research' ORDER BY c.at DESC, c.rowid DESC LIMIT 1) AS research
           FROM users u ORDER BY u.created_at`,
        )
        .all()
    ).results;
    return json({ users });
  }
  if (path === "/api/admin/users" && post) {
    const b = await body(req);
    const made = await createUser(db, loginIdOf(b.loginId), typeof b.name === "string" && b.name.trim() ? b.name.trim().slice(0, 40) : null, "user", now);
    return json(made);
  }
  if ((path === "/api/admin/users/reset" || path === "/api/admin/users/disable") && post) {
    const b = await body(req);
    const target = typeof b.id === "string" ? await db.prepare("SELECT id, role FROM users WHERE id = ?").bind(b.id).first<{ id: string; role: string }>() : null;
    if (!target) throw new Refused("そのユーザーは見つかりません。", 404);
    if (path.endsWith("/reset")) {
      const password = newPassword();
      const salt = hex(random(16));
      await db.batch([
        db.prepare("UPDATE users SET pw_hash = ?, pw_salt = ?, pw_iter = ?, failed = 0, locked_until = NULL WHERE id = ?").bind(await hashPassword(password, salt), salt, PW_ITER, target.id),
        db.prepare("DELETE FROM sessions WHERE user_id = ?").bind(target.id), // the old password's sessions end too
      ]);
      return json({ id: target.id, password });
    }
    if (target.id === u.id) throw new Refused("自分自身は停止できません。");
    const disabled = b.disabled !== false;
    await db.batch([
      db.prepare("UPDATE users SET disabled_at = ? WHERE id = ?").bind(disabled ? now : null, target.id),
      ...(disabled ? [db.prepare("DELETE FROM sessions WHERE user_id = ?").bind(target.id)] : []),
    ]);
    return json({ id: target.id, disabled });
  }
  if (path === "/api/admin/users/delete" && post) {
    // Deleting an account removes everything of the person; the research ID is kept only in
    // the withdrawals, so exported copies drop it too (#45). The login ID must be typed back.
    const b = await body(req);
    const target = typeof b.id === "string" ? await db.prepare("SELECT id, login_id, research_id FROM users WHERE id = ?").bind(b.id).first<{ id: string; login_id: string; research_id: string }>() : null;
    if (!target) throw new Refused("そのユーザーは見つかりません。", 404);
    if (target.id === u.id) throw new Refused("自分自身は削除できません。");
    if (typeof b.confirm !== "string" || b.confirm.trim().toLowerCase() !== target.login_id.toLowerCase()) throw new Refused("確認のため、ログインIDを正しく入れてください。");
    await deleteAllPhotoFiles(db, env.RESEARCH, target.id);
    await deleteAccount(db, target, now);
    return json({ id: target.id, deleted: true });
  }
  if (path === "/api/admin/reauth" && post) {
    const b = await body(req);
    const row = await db.prepare("SELECT pw_hash, pw_salt, pw_iter FROM users WHERE id = ?").bind(u.id).first<{ pw_hash: string; pw_salt: string; pw_iter: number }>();
    const password = typeof b.password === "string" ? b.password.trim() : "";
    if (!row || !(await same(await hashPassword(password, row.pw_salt, row.pw_iter), row.pw_hash))) throw new Refused("パスワードが違います。", 403);
    await db.prepare("INSERT OR REPLACE INTO session_reauth (token_hash, at) VALUES (?, ?)").bind(await sha256(cookieOf(req, COOKIE)!), now).run();
    return json({ until: now + REAUTH_MS });
  }
  // Everyone's reports, and the token to take them out: only with the password typed again lately.
  const REAUTH = "研究用のデータを開くには、パスワードをもう一度入れてください（15分有効）。";
  if (path === "/api/admin/analysis" && !post && !(await reauthed(db, req, now))) throw new Refused(REAUTH, REAUTH_STATUS);
  if (path === "/api/admin/analysis" && !post) {
    // The in-app analysis (iPhone only): the same view, read with the administrator's login.
    // The app keeps it in memory only and never stores it, so a withdrawal reaches it the
    // next time it is opened.
    return json(await researchPage(db, u.id, path, new URL(req.url).searchParams.get("after"), null, now));
  }
  if (path === "/api/admin/export-token") {
    if (post) {
      const b = await body(req);
      // Revoking needs nothing more; a new token needs the password typed again lately.
      if (b.revoke !== true && !(await reauthed(db, req, now))) throw new Refused(REAUTH, REAUTH_STATUS);
      await db.prepare("UPDATE export_tokens SET revoked_at = ? WHERE revoked_at IS NULL AND expires_at > ?").bind(now, now).run();
      if (b.revoke === true) return json({ active: null });
      const token = hex(random(32));
      await db.prepare("INSERT INTO export_tokens (token_hash, admin_id, created_at, expires_at) VALUES (?, ?, ?, ?)").bind(await sha256(token), u.id, now, now + EXPORT_TOKEN_MS).run();
      return json({ token, active: { expiresAt: now + EXPORT_TOKEN_MS } });
    }
    const a = await db.prepare("SELECT expires_at FROM export_tokens WHERE revoked_at IS NULL AND expires_at > ? ORDER BY expires_at DESC LIMIT 1").bind(now).first<{ expires_at: number }>();
    return json({ active: a ? { expiresAt: a.expires_at } : null });
  }
  if (path === "/api/admin/typhoon-archive" && !post) return json({ ...(await archiveSummary(db)), ...(await alertSummary(db)) });
  // 予報の履歴 (#250, R2): the record of JMA's forecasts, taken a month at a time by hand.
  if (path === "/api/admin/forecast-import" && !post) return json(await importSummary(db));
  // 予報が外れやすい型の確かめ（forecastTypeWatch.ts、11/24）：影の運用の記録と、型ごとのこれまで。読むだけ。
  if (path === "/api/admin/forecast-types" && !post) return json(await forecastTypesSummary(db));
  // 乾燥注意報の仮説の確かめ（dryAdvisoryWatch.ts、2026-12-29）：これまでの日数と、いちばん新しい日。読むだけ。
  if (path === "/api/admin/dry-advisory" && !post) return json(await dryAdvisoryState(db));
  // 事例の照らし合わせ（#494、12/9 の判断用）：対象日ごと・何日前ごとの発表の一覧と選んだ値、影の運用の記録。読むだけ。
  if (path === "/api/admin/forecast-types/cases" && !post) {
    const q = new URL(req.url).searchParams;
    const r = await forecastTypeCases(db, q.get("from"), q.get("to"));
    return "error" in r ? json(r, 400) : json(r);
  }
  // きのうの振り返り（毎日の読み物、12/26）：渡辺さんが OK を出した日の記事を入れる・下げる・入れてある日を見る。
  // 形は shared/lookback.ts が確かめ、合わなければ入れない。文はここでは作らない・直さない。
  if (path === "/api/admin/lookback") {
    if (!post) return json(await listLookback(db, lookbackStation(new URL(req.url).searchParams.get("station"))));
    const b = await body(req);
    const station = lookbackStation(b.station);
    if (!isDay(b.date) || b.date >= jstToday(now)) throw new Refused("日付を確認してください。");
    if (b.remove === true) return json(await removeLookback(db, station, b.date));
    const r = await putLookback(db, station, b.date, b.article, now);
    if (!r.ok) throw new Refused(`記事の形が合いません（${r.why}）。`);
    return json(r);
  }
  if (path === "/api/admin/archive" && !post) return json(await r2Summary(db));
  // 長い先の予報の電文を1通、高知を含む所だけ（調査 R12、11/30）。読むだけ。
  if (path === "/api/admin/longrange-peek" && !post) return json(await peekLongRange(db, env.ARCHIVE, new URL(req.url).searchParams.get("kind") ?? "VPCK70"));
  // 警報・注意報の電文の一覧（#412、12/28 に PDF と照らす）：期間の VPWW を発表の順に、高知市の状態つきで。読むだけ。
  if (path === "/api/admin/warnings" && !post) {
    const q = new URL(req.url).searchParams;
    const r = await warningList(db, q.get("from"), q.get("to"));
    return "error" in r ? json(r, 400) : json(r);
  }
  // 今すぐ取り直す（refetch.ts、#299 P1）：段ごとの様子と、1回だけ動かす（1時間に3回まで、記録を残す）。
  if (path === "/api/admin/refetch" && !post) return json(await refetchSummary(db, now, !!env.ARCHIVE));
  // データの保守（maintenance.ts）：今の状態・取得の様子・欠け・エラーの記録（文言つき）・大きさ。重なりはボタンで（読むだけ）。
  if (path === "/api/admin/maintenance" && !post) return json(await maintenanceSummary(db, now, { ...env, hasBucket: !!env.ARCHIVE }));
  if (path === "/api/admin/dupcheck" && post) return json({ items: await dupCheck(db, now, u.id) });
  if (path === "/api/admin/audit" && post) return json(await tableAudit(db, now, u.id));
  // 週の点検（weeklyAudit.ts、#370）：定時処理を待たずに今すぐ（1分に1回まで、読むだけ）。
  if (path === "/api/admin/weekly-audit" && post) {
    if (!(await claimWeeklyAudit(db, now, true))) throw new Refused("少し待ってから押してください（1分に1回まで）。", 429);
    return json(await runWeeklyAudit(db, env.ARCHIVE, now));
  }
  if (path === "/api/admin/refetch" && post) {
    const b = await body(req);
    try {
      return json(await refetchNow(db, env.ARCHIVE, typeof b.stage === "string" ? b.stage : "", u.id, now));
    } catch (e) {
      if (e instanceof RefetchRefused) throw new Refused(e.message, 429);
      throw e;
    }
  }
  if (path === "/api/admin/forecast-import" && post) {
    const b = await body(req);
    try {
      return json(await importShiromatzMonth(db, typeof b.month === "string" ? b.month : "", now));
    } catch (e) {
      throw new Refused(e instanceof Error ? e.message : String(e), 400);
    }
  }
  if (path === "/api/admin/exports" && !post) {
    const log = (await db.prepare("SELECT e.at, e.path, e.first, e.rows, e.dataset, u.login_id AS admin FROM export_log e LEFT JOIN users u ON u.id = e.admin_id ORDER BY e.id DESC LIMIT 200").all()).results;
    return json({ log });
  }
  return null;
}

/** 記事を入れる地点（一覧にある地点だけ）。 */
function lookbackStation(id: unknown): string {
  const st = stations.find((x) => x.blockNo === id);
  if (!st) throw new Refused("地点を確認してください。");
  return st.blockNo;
}
