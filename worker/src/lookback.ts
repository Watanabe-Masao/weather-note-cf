// きのうの振り返り（毎日の読み物）を、アプリの保存先に置いて読む（2026-12-26 渡辺さん：置き場所は「発表と実績」の上）。
// 記事は別の置き場で書き、渡辺さんが OK を出した日の分だけを、管理者の道から入れる。ここは「入れる・読む・下げる」だけで、
// 文は作らない・直さない。形の正本は shared/lookback.ts、書き方と確かめ方の正本は docs/lookback.md。
import { type LookbackArticle, type LookbackDaysResponse, type LookbackResponse, readLookbackArticle } from "../../shared/lookback";
import type { Db } from "./accounts/types";

export const LOOKBACK_SCHEMA = [
  `CREATE TABLE IF NOT EXISTS lookback_articles (
    station TEXT NOT NULL,
    date TEXT NOT NULL,
    body TEXT NOT NULL,
    published_at TEXT NOT NULL,
    PRIMARY KEY (station, date)
  )`,
];

// 表は、使う前に 1 回だけ作る（何度流しても同じ文）。保存先ごとに覚える。
const made = new WeakMap<object, Promise<void>>();
function ensure(db: Db): Promise<void> {
  let p = made.get(db);
  if (!p) {
    p = (async () => {
      for (const q of LOOKBACK_SCHEMA) await db.prepare(q).run();
    })();
    made.set(db, p);
    p.catch(() => made.delete(db));
  }
  return p;
}

/** 保存してある中身から記事を読む（読めない形は null）。1 日分の答えと、記事がある日の一覧が、同じ見方をする。 */
function articleOf(body: string): LookbackArticle | null {
  try {
    const r = readLookbackArticle(JSON.parse(body));
    return r.ok ? r.article : null;
  } catch {
    return null;
  }
}

/** その日の記事（公開した分）。無い日・読めない形の日は article: null。 */
export async function readLookback(db: Db, station: string, date: string): Promise<LookbackResponse> {
  await ensure(db);
  const row = await db.prepare("SELECT body, published_at FROM lookback_articles WHERE station = ? AND date = ?").bind(station, date).first<{ body: string; published_at: string }>();
  const none: LookbackResponse = { v: 1, station, date, supported: true, article: null, publishedAt: null };
  if (!row) return none;
  const article = articleOf(row.body);
  return article ? { ...none, article, publishedAt: row.published_at } : none;
}

/** その月の、開ける記事がある日（早い順）。開いても記事が出ない日（読めない形）は入れない。 */
export async function lookbackDays(db: Db, station: string, month: string): Promise<LookbackDaysResponse> {
  await ensure(db);
  const rows = await db.prepare("SELECT date, body FROM lookback_articles WHERE station = ? AND date BETWEEN ? AND ? ORDER BY date").bind(station, `${month}-01`, `${month}-31`).all<{ date: string; body: string }>();
  return { v: 1, station, month, supported: true, days: rows.results.filter((r) => articleOf(r.body)).map((r) => r.date) };
}

/** 記事を入れる（同じ日は入れ替える）。形が合わなければ入れずに、わけを返す。 */
export async function putLookback(db: Db, station: string, date: string, article: unknown, now: number): Promise<{ ok: true; publishedAt: string } | { ok: false; why: string }> {
  const r = readLookbackArticle(article);
  if (!r.ok) return r;
  await ensure(db);
  const publishedAt = new Date(now).toISOString();
  await db
    .prepare("INSERT INTO lookback_articles (station, date, body, published_at) VALUES (?, ?, ?, ?) ON CONFLICT (station, date) DO UPDATE SET body = excluded.body, published_at = excluded.published_at")
    .bind(station, date, JSON.stringify(r.article), publishedAt)
    .run();
  return { ok: true, publishedAt };
}

/** 記事を下げる（画面に出さなくする）。記事の原稿は別の置き場に残っている。 */
export async function removeLookback(db: Db, station: string, date: string): Promise<{ removed: boolean }> {
  await ensure(db);
  const r = await db.prepare("DELETE FROM lookback_articles WHERE station = ? AND date = ?").bind(station, date).run();
  return { removed: (r.meta?.changes ?? 0) > 0 };
}

/** 入れてある日の一覧（新しい順）。管理者が確かめるため。 */
export async function listLookback(db: Db, station: string): Promise<{ station: string; days: { date: string; publishedAt: string }[] }> {
  await ensure(db);
  const rows = await db.prepare("SELECT date, published_at FROM lookback_articles WHERE station = ? ORDER BY date DESC LIMIT 400").bind(station).all<{ date: string; published_at: string }>();
  return { station, days: rows.results.map((r) => ({ date: r.date, publishedAt: r.published_at })) };
}
