// きのうの振り返りの記事を、記事の置き場（weather-note-articles）から入れる道（2026-12-26 渡辺さん：「記事の置き場から自動で送る」）。
// 置き場の GitHub Actions が、渡辺さんの OK の印が付いた日の記事だけを、ここへ POST する。
// 鍵は Cloudflare の秘密の値 LOOKBACK_PUBLISH_KEY（同じ値を、記事の置き場の Actions の秘密の値にも入れる）。
// 鍵が入っていなければ、この道は無い物として答える（404）。この鍵でできるのは、記事を入れる・下げる、だけ。
// 形は shared/lookback.ts が確かめ、合わなければ入れない。文はここでは作らない・直さない（管理者の道 /api/admin/lookback と同じ）。
import { isDay, jstToday } from "../../shared/dates";
import { LOOKBACK_MAX_CHARS } from "../../shared/lookback";
import type { Db } from "./accounts/types";
import { same } from "./accounts/secrets";
import { stations } from "./config";
import { putLookback, removeLookback } from "./lookback";

export interface LookbackPublishEnv {
  DB?: Db;
  /** 記事の置き場から記事を入れるための鍵（秘密の値）。無ければ、この道は閉じている。 */
  LOOKBACK_PUBLISH_KEY?: string;
}

/** 鍵として受ける長さの下限（短い値を入れてしまったときは、閉じたままにする）。 */
export const LOOKBACK_KEY_MIN = 32;

const answer = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });

export async function handleLookbackPublish(req: Request, env: LookbackPublishEnv, now = Date.now()): Promise<Response> {
  const key = env.LOOKBACK_PUBLISH_KEY ?? "";
  if (!env.DB || key.length < LOOKBACK_KEY_MIN) return answer({ error: "Not found" }, 404);
  if (req.method !== "POST") return answer({ error: "POST only" }, 405);
  const given = /^Bearer (.+)$/.exec(req.headers.get("authorization") ?? "")?.[1] ?? "";
  if (!(await same(given, key))) return answer({ error: "鍵が違います。" }, 401);
  const text = await req.text().catch(() => "");
  if (!text || text.length > LOOKBACK_MAX_CHARS * 2) return answer({ error: "大きすぎるか、空です。" }, 400);
  let b: Record<string, unknown>;
  try {
    b = JSON.parse(text) as Record<string, unknown>;
  } catch {
    return answer({ error: "JSON として読めません。" }, 400);
  }
  const station = stations.find((s) => s.blockNo === b.station)?.blockNo;
  if (!station) return answer({ error: "地点を確認してください。" }, 400);
  const date = b.date;
  if (!isDay(date) || date >= jstToday(now)) return answer({ error: "日付を確認してください。" }, 400);
  if (b.remove === true) return answer(await removeLookback(env.DB, station, date));
  const r = await putLookback(env.DB, station, date, b.article, now);
  return r.ok ? answer(r) : answer({ error: `記事の形が合いません（${r.why}）。` }, 400);
}
