// 端末の知らせを送る鍵と、送り主の名乗り（server_keys の表）。
// 送る側（deliver.ts）と、登録を受ける側（accounts/mine.ts）の両方が読む。notify.ts に置くと、notify.ts と deliver.ts が互いを読み合う輪になる。
import type { Db } from "./accounts/types";
import { newVapidKeys, type VapidKeys } from "./webpush";

/** The server's VAPID keys: made on first use and kept, so there is nothing to set up by hand. */
export async function vapidKeys(db: Db): Promise<VapidKeys> {
  const row = await db.prepare("SELECT v FROM server_keys WHERE k = 'vapid'").first<{ v: string }>();
  if (row) return JSON.parse(row.v) as VapidKeys;
  const keys = await newVapidKeys();
  await db.prepare("INSERT OR IGNORE INTO server_keys (k, v) VALUES ('vapid', ?)").bind(JSON.stringify(keys)).run();
  // Two first uses at once: whichever was kept wins for both.
  return JSON.parse((await db.prepare("SELECT v FROM server_keys WHERE k = 'vapid'").first<{ v: string }>())!.v) as VapidKeys;
}

/** The site's address, kept when someone subscribes; the VAPID subject (who sends). */
export async function rememberOrigin(db: Db, origin: string) {
  await db.prepare("INSERT INTO server_keys (k, v) VALUES ('origin', ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v").bind(origin).run();
}
export const subjectOf = async (db: Db) => (await db.prepare("SELECT v FROM server_keys WHERE k = 'origin'").first<{ v: string }>())?.v ?? "mailto:weather-note@invalid";
