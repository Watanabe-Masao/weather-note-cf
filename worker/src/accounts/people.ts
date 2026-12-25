// 人の情報：同意の答え（研究ごと）・本人に見せる情報・作る・消す。
import type { Db, User } from "./types";
import { photoCount } from "../skyPhotos";
import { Refused } from "./request";
import { hashPassword, hex, newId, newPassword, PW_ITER, random } from "./secrets";

export const RESEARCH_CONSENT_VERSION = 2; // 2: taking consent back also removes you from copies already exported (#45)
/**
 * 空の写真の研究への協力（2026-11-27 渡辺さん「どの研究に協力するかチェックボックスを入れ、入れたものだけ表示」）。肌感の研究
 * （kind 'research'）とは別の答え（kind 'research-sky'）。1：写真・撮影時刻・写した方角・約 1 km に丸めた場所を、名前と切り離して
 * 空の絵の答え合わせの研究に使う。写真の保存はまだ作っていない（取り消したときの写真の扱いは、保存を作るときに決める）。
 */
export const SKY_CONSENT_VERSION = 1;
/**
 * 今の天気の研究への協力（2026-11-28 渡辺さん「今の天気だけをアンケート形式で。これは別で使います」）。kind 'research-weather'。
 * 1：見た空と雨の強さ・時刻・観測所を、名前と切り離して、予報や観測（アメダス）との答え合わせに使う。記録のシートに
 * 「今の天気」が出るのは、これに同意した人だけ（肌感の記録の「今の天気」は、同意と関係なく天気の記録に写す。研究に使うのは同意した人の分だけ）。
 */
export const WEATHER_CONSENT_VERSION = 1;
/**
 * フロントガラスの研究への協力（2026-12-01 渡辺さん「記録から始めましょう」、inbox-3）。kind 'research-frost'。
 * 1：朝に見たフロントガラスの様子（凍っていた・濡れていた・乾いていた）・見た時刻のおおよそ・置き場所（屋根の有無）・観測所を、
 * 名前と切り離して、凍りそうな日の見込み（理論の計算）の答え合わせに使う。記録を受けるのは同意した人だけ。
 */
export const FROST_CONSENT_VERSION = 1;

/**
 * Removes everything of one person. The research ID is kept only in the withdrawals, so exported
 * copies drop the person too (#45).
 */
export async function deleteAccount(db: Db, who: { id: string; research_id: string }, now: number) {
  await db.batch([
    db.prepare("INSERT INTO research_withdrawals (research_id, at, reason) VALUES (?, ?, 'account-deleted')").bind(who.research_id, now),
    ...["reports", "weather_obs", "frost_obs", "sky_photos", "sessions", "consents", "push_subscriptions", "notify_settings", "notify_log", "typhoon_notify_settings", "typhoon_notify_log", "typhoon_notify_found"].map((t) => db.prepare(`DELETE FROM ${t} WHERE user_id = ?`).bind(who.id)),
    db.prepare("DELETE FROM users WHERE id = ?").bind(who.id),
  ]);
}

export async function researchConsent(db: Db, userId: string): Promise<{ granted: boolean; version: number | null; at: number | null }> {
  const c = await db
    .prepare("SELECT granted, version, at FROM consents WHERE user_id = ? AND kind = 'research' ORDER BY at DESC, rowid DESC LIMIT 1")
    .bind(userId)
    .first<{ granted: number; version: number; at: number }>();
  return { granted: c?.granted === 1, version: c?.version ?? null, at: c?.at ?? null };
}

async function skyConsent(db: Db, userId: string): Promise<{ granted: boolean; version: number | null; at: number | null }> {
  return consentOf(db, userId, "research-sky");
}

export async function consentOf(db: Db, userId: string, kind: "research-sky" | "research-weather" | "research-frost"): Promise<{ granted: boolean; version: number | null; at: number | null }> {
  const c = await db
    .prepare("SELECT granted, version, at FROM consents WHERE user_id = ? AND kind = ? ORDER BY at DESC, rowid DESC LIMIT 1")
    .bind(userId, kind)
    .first<{ granted: number; version: number; at: number }>();
  return { granted: c?.granted === 1, version: c?.version ?? null, at: c?.at ?? null };
}

export async function me(db: Db, u: User) {
  return {
    id: u.id,
    loginId: u.login_id,
    name: u.name,
    role: u.role,
    research: await researchConsent(db, u.id),
    consentVersion: RESEARCH_CONSENT_VERSION,
    researchSky: await skyConsent(db, u.id),
    skyConsentVersion: SKY_CONSENT_VERSION,
    researchWeather: await consentOf(db, u.id, "research-weather"),
    weatherConsentVersion: WEATHER_CONSENT_VERSION,
    researchFrost: await consentOf(db, u.id, "research-frost"),
    frostConsentVersion: FROST_CONSENT_VERSION,
    /** 保存している空の写真の数（設定の「自分の写真」は 1 枚でもあれば出す。同意を取り消した人も）。 */
    photoCount: await photoCount(db, u.id),
  };
}

export async function createUser(db: Db, loginId: string, name: string | null, role: "user" | "admin", now: number) {
  const taken = await db.prepare("SELECT 1 FROM users WHERE login_id = ?").bind(loginId).first();
  if (taken) throw new Refused("そのログインIDはもう使われています。", 409);
  const password = newPassword();
  const salt = hex(random(16));
  const id = newId();
  await db
    .prepare("INSERT INTO users (id, login_id, name, role, pw_hash, pw_salt, pw_iter, research_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)")
    .bind(id, loginId, name, role, await hashPassword(password, salt), salt, PW_ITER, newId(), now)
    .run();
  return { id, loginId, password };
}
