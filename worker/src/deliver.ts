// 端末の知らせの出口。ここを通らずには送れない：送る中身（payload.ts）を作るのはこのファイルだけ。
//   使う人へ … 言葉の層が作った文（Said）だけ　　管理者へ … その場で書いた文でよいが、管理者の端末にしか届かない
// このファイルは文を持たない（test/layers の exit.keys）。
import { readSaid } from "../../shared/said";
import type { Db } from "./accounts/types";
import type { AdminNotice, PersonNotice } from "./notify";
import { type Payload, sealPayload } from "./payload";
import { subjectOf, vapidKeys } from "./pushKeys";
import { sendPush, type Subscription } from "./webpush";

/** To one person's devices. */
export const sendToUser = (db: Db, userId: string, n: PersonNotice, now: number, send = sendPush): Promise<number> =>
  deliver(db, userId, sealPayload({ title: readSaid(n.title), body: readSaid(n.body), url: n.url, tag: n.tag }), now, send);

/** To every administrator's devices. Returns how many got it. */
export async function tellAdmins(db: Db, n: AdminNotice, now: number, send = sendPush): Promise<number> {
  const admins = (await db.prepare("SELECT id FROM users WHERE role = 'admin' AND disabled_at IS NULL").all<{ id: string }>()).results;
  let ok = 0;
  for (const a of admins) ok += await deliver(db, a.id, sealPayload(n), now, send);
  return ok;
}

/** Sends to every device of one person. Gone subscriptions are removed. Returns how many got it. */
async function deliver(db: Db, userId: string, message: Payload, now: number, send: typeof sendPush): Promise<number> {
  const subs = (await db.prepare("SELECT endpoint, p256dh, auth, failures FROM push_subscriptions WHERE user_id = ?").bind(userId).all<Subscription & { failures: number }>()).results;
  if (!subs.length) return 0;
  const keys = await vapidKeys(db);
  const subject = await subjectOf(db);
  let ok = 0;
  for (const s of subs) {
    let status = 0;
    try {
      status = await send(s, message, keys, subject);
    } catch {
      status = 0;
    }
    if (status >= 200 && status < 300) {
      ok += 1;
      await db.prepare("UPDATE push_subscriptions SET last_ok = ?, failures = 0 WHERE endpoint = ?").bind(now, s.endpoint).run();
    } else if (status === 404 || status === 410 || s.failures >= 9) {
      await db.prepare("DELETE FROM push_subscriptions WHERE endpoint = ?").bind(s.endpoint).run(); // unsubscribed, or failing for days
    } else {
      await db.prepare("UPDATE push_subscriptions SET failures = failures + 1 WHERE endpoint = ?").bind(s.endpoint).run();
    }
  }
  return ok;
}
