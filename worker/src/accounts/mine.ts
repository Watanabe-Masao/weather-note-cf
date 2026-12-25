// ログインした人の道（/api/me・/api/push・/api/reports）：触れるのは本人の分だけ（誰かはセッションから決める）。当たる道が無ければ null。
import type { AccountRequest, User } from "./types";
import { SUMMARY_MODEL, summaryText, WireError } from "../summaryText";
import { checkSettings, checkSubscription, removeSubscription, saveSettings, saveSubscription, settingsOf } from "../notify";
import { sendToUser } from "../deliver";
import { rememberOrigin, vapidKeys } from "../pushKeys";
import { clockOf } from "../../../shared/facts";
import { testNotice } from "../notices/person";
import { checkTyphoonSettings, saveTyphoonSettings, typhoonSettingsOf } from "../typhoonNotify";
import { deleteAllPhotoFiles, deletePhoto, listPhotos, photoFile, savePhoto } from "../skyPhotos";
import { checkSurvey, deleteSurvey, listMine, saveSurvey, WeatherObsRefused } from "../weatherObs";
import { checkFrost, deleteFrost, FrostObsRefused, listFrost, saveFrost } from "../frostObs";
import { body, json, Refused } from "./request";
import { sessionCookie } from "./session";
import { consentOf, deleteAccount, FROST_CONSENT_VERSION, me, RESEARCH_CONSENT_VERSION, researchConsent, SKY_CONSENT_VERSION, WEATHER_CONSENT_VERSION } from "./people";
import { hashPassword, newId, same } from "./secrets";
import { checkReports, pullReports, pushReports } from "./reports";

export async function mineRoutes(c: AccountRequest, u: User): Promise<Response | null> {
  const { req, env, db, path, post, now } = c;
  if (path === "/api/me/consent" && post) {
    const b = await body(req);
    if (typeof b.granted !== "boolean") throw new Refused("同意の答えが正しくありません。");
    // 空の写真の研究（kind "sky"）：肌感の研究とは別の答え。研究用の番号は変えない（写真の書き出しはまだ無い）。
    if (b.kind === "sky") {
      await db.prepare("INSERT INTO consents (user_id, kind, version, granted, at) VALUES (?, 'research-sky', ?, ?, ?)").bind(u.id, SKY_CONSENT_VERSION, b.granted ? 1 : 0, now).run();
      return json({ user: await me(db, u) });
    }
    // 今の天気の研究（kind "weather"）：これも別の答え。研究用の番号は変えない（書き出しはまだ無い）。
    if (b.kind === "weather") {
      await db.prepare("INSERT INTO consents (user_id, kind, version, granted, at) VALUES (?, 'research-weather', ?, ?, ?)").bind(u.id, WEATHER_CONSENT_VERSION, b.granted ? 1 : 0, now).run();
      return json({ user: await me(db, u) });
    }
    // フロントガラスの研究（kind "frost"、12/1）：これも別の答え。
    if (b.kind === "frost") {
      await db.prepare("INSERT INTO consents (user_id, kind, version, granted, at) VALUES (?, 'research-frost', ?, ?, ?)").bind(u.id, FROST_CONSENT_VERSION, b.granted ? 1 : 0, now).run();
      return json({ user: await me(db, u) });
    }
    if (b.kind != null && b.kind !== "feel") throw new Refused("同意の種類が正しくありません。");
    // Taking consent back is also told to the exported copies (#45).
    // The person gets a new research ID: the old one stays withdrawn for good, and consenting
    // again starts under the new one (#55).
    // One transaction: the answer, and with a withdrawal its record and the new ID, together.
    const answer = db.prepare("INSERT INTO consents (user_id, kind, version, granted, at) VALUES (?, 'research', ?, ?, ?)").bind(u.id, RESEARCH_CONSENT_VERSION, b.granted ? 1 : 0, now);
    if (!b.granted && (await researchConsent(db, u.id)).granted)
      await db.batch([
        db.prepare("INSERT INTO research_withdrawals (research_id, at, reason) VALUES (?, ?, 'consent-withdrawn')").bind(u.research_id, now),
        db.prepare("UPDATE users SET research_id = ? WHERE id = ?").bind(newId(), u.id),
        answer,
      ]);
    else await answer.run();
    return json({ user: await me(db, u) });
  }
  // -- まとめの文の言い回し（Workers AI、β。summaryText.ts）：ログインした人だけ。送られてくるのは数字だけ --
  if (path === "/api/me/summary-text" && !post) return json({ v: 1, enabled: !!env.AI && !!SUMMARY_MODEL, model: SUMMARY_MODEL });
  if (path === "/api/me/summary-text" && post) {
    try {
      return json(await summaryText(db, env.AI, await body(req), now));
    } catch (e) {
      if (e instanceof WireError) throw new Refused(e.message);
      throw e;
    }
  }
  // -- 天気の記録（今の天気のアンケート、#553） --
  if (path === "/api/me/weather") {
    try {
      if (post) await saveSurvey(db, u.id, checkSurvey(await body(req), now), now);
      return json({ list: await listMine(db, u.id) });
    } catch (e) {
      if (e instanceof WeatherObsRefused) throw new Refused(e.message, e.message.includes("上限") ? 413 : 400);
      throw e;
    }
  }
  if (path === "/api/me/weather/delete" && post) {
    try {
      await deleteSurvey(db, u.id, (await body(req)).id, now);
    } catch (e) {
      if (e instanceof WeatherObsRefused) throw new Refused(e.message);
      throw e;
    }
    return json({ list: await listMine(db, u.id) });
  }
  // -- フロントガラスの記録（frostObs.ts、12/1）：送るのは同意した人だけ。見る・消すは本人（同意を取り消したあとも） --
  if (path === "/api/me/frost") {
    try {
      if (post) {
        if (!(await consentOf(db, u.id, "research-frost")).granted) throw new Refused("フロントガラスの研究への協力を選んでから記録してください。", 403);
        await saveFrost(db, u.id, checkFrost(await body(req), now), now);
      }
      return json({ list: await listFrost(db, u.id) });
    } catch (e) {
      if (e instanceof FrostObsRefused) throw new Refused(e.message);
      throw e;
    }
  }
  if (path === "/api/me/frost/delete" && post) {
    try {
      await deleteFrost(db, u.id, (await body(req)).date, now);
    } catch (e) {
      if (e instanceof FrostObsRefused) throw new Refused(e.message);
      throw e;
    }
    return json({ list: await listFrost(db, u.id) });
  }
  // -- 空の写真（段階 1a、skyPhotos.ts）。受けるのは同意した人だけ。見る・消すは本人（同意を取り消したあとも）と管理者 --
  if (path === "/api/me/photos" && post) {
    const origin = req.headers.get("Origin");
    if (origin && origin !== new URL(req.url).origin) throw new Refused("このサイトからの操作ではありません。", 403);
    if (!(req.headers.get("Content-Type") ?? "").includes("multipart/form-data")) throw new Refused("送り方が正しくありません。", 415);
    const form = await req.formData().catch(() => null);
    if (!form) throw new Refused("送り方が正しくありません。");
    const r = await savePhoto(db, env.RESEARCH, u.id, form, now);
    return json({ ...r, photos: await listPhotos(db, u.id) });
  }
  if (path === "/api/me/photos" && !post) return json({ photos: await listPhotos(db, u.id) });
  if ((path === "/api/me/photos/thumb" || path === "/api/me/photos/image") && !post)
    return await photoFile(db, env.RESEARCH, { id: u.id, admin: u.role === "admin" }, new URL(req.url).searchParams.get("id"), path.endsWith("image") ? "image" : "thumb");
  if (path === "/api/me/photos/delete" && post) {
    await deletePhoto(db, env.RESEARCH, { id: u.id, admin: false }, (await body(req)).id);
    return json({ photos: await listPhotos(db, u.id) });
  }
  if (path === "/api/me/delete" && post) {
    // The person deletes their own account (#55), confirmed by the password. An administrator
    // cannot: someone has to stay able to manage the accounts.
    const b = await body(req);
    if (u.role === "admin") throw new Refused("管理者のアカウントは、ここからは削除できません。");
    const row = await db.prepare("SELECT pw_hash, pw_salt, pw_iter FROM users WHERE id = ?").bind(u.id).first<{ pw_hash: string; pw_salt: string; pw_iter: number }>();
    const password = typeof b.password === "string" ? b.password.trim() : "";
    if (!row || !(await same(await hashPassword(password, row.pw_salt, row.pw_iter), row.pw_hash))) throw new Refused("パスワードが違います。", 403);
    await deleteAllPhotoFiles(db, env.RESEARCH, u.id);
    await deleteAccount(db, u, now);
    return json({ deleted: true }, 200, { "Set-Cookie": sessionCookie("", 0) });
  }
  // -- notifications --
  if (path === "/api/me/notify") {
    if (post) {
      let settings;
      try {
        settings = checkSettings(await body(req));
      } catch (e) {
        if (e instanceof Refused) throw e;
        throw new Refused((e as Error).message);
      }
      await saveSettings(db, u.id, settings, now);
    }
    const devices = (await db.prepare("SELECT COUNT(*) AS n FROM push_subscriptions WHERE user_id = ?").bind(u.id).first<{ n: number }>())?.n ?? 0;
    return json({ settings: await settingsOf(db, u.id), devices });
  }
  // 台風の目安 (#220): its own switch, the station to read, and the hours it may ring.
  if (path === "/api/me/typhoon-notify") {
    if (post) {
      let settings;
      try {
        settings = checkTyphoonSettings(await body(req));
      } catch (e) {
        throw new Refused((e as Error).message);
      }
      await saveTyphoonSettings(db, u.id, settings, now);
    }
    return json({ settings: await typhoonSettingsOf(db, u.id) });
  }
  if (path === "/api/push/key" && !post) return json({ publicKey: (await vapidKeys(db)).publicKey });
  if (path === "/api/push/subscribe" && post) {
    const b = await body(req);
    let sub;
    try {
      sub = checkSubscription(b);
    } catch (e) {
      throw new Refused((e as Error).message);
    }
    await saveSubscription(db, u, sub, now);
    await rememberOrigin(db, new URL(req.url).origin);
    return json({ ok: true });
  }
  if (path === "/api/push/unsubscribe" && post) {
    const b = await body(req);
    if (typeof b.endpoint === "string") await removeSubscription(db, u, b.endpoint);
    return json({ ok: true });
  }
  if (path === "/api/push/test" && post) {
    await body(req);
    const n = await sendToUser(db, u.id, testNotice(clockOf(now)), now);
    if (!n) throw new Refused("通知を送れる端末がありません。この端末で通知をオンにしてください。", 409);
    return json({ devices: n });
  }

  if (path === "/api/reports/sync" && post) {
    const b = await body(req);
    const taken = await pushReports(db, u.id, checkReports(b.push), now);
    const since = typeof b.since === "number" && Number.isInteger(b.since) && b.since >= 0 ? b.since : null;
    const total = (await db.prepare("SELECT COUNT(*) AS n FROM reports WHERE user_id = ? AND deleted = 0").bind(u.id).first<{ n: number }>())?.n ?? 0;
    return json({ taken, total, ...(since == null ? {} : await pullReports(db, u.id, since)) });
  }
  return null;
}
