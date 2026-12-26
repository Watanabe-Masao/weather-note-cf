// アカウントの処理が使う型：D1 の使う部分・Worker の束ね（env）・ログインしている人。
import type { Bucket } from "../r2Archive";
import type { ResearchBucket } from "../skyPhotos";
import type { Ai } from "../summaryText";

export interface Stmt {
  bind(...values: unknown[]): Stmt;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
  run(): Promise<{ meta: { changes?: number } }>;
}
/** The part of D1 used here (also met by the tests' SQLite stand-in). */
export interface Db {
  prepare(query: string): Stmt;
  batch(statements: Stmt[]): Promise<unknown[]>;
}

export interface AccountsEnv {
  DB?: Db;
  SETUP_CODE?: string;
  /** R2 (weather-note-archive): telegrams and weather charts as files (r2Archive.ts). */
  ARCHIVE?: Bucket;
  /** R2（weather-note-research）：空の写真（skyPhotos.ts）。利用者の写真なので ARCHIVE とは分け、外への控えにも入れない。 */
  RESEARCH?: ResearchBucket;
  /** Cloudflare's own count of the month's use (usage.ts): a read-only token (secret) and the account. */
  CF_ANALYTICS_TOKEN?: string;
  CF_ACCOUNT_ID?: string;
  /** 原本の控えを置く GitHub のリポジトリと、そこだけに書けるトークン（秘密の値、offsite.ts）。トークンが無ければ控えは置かない。 */
  GITHUB_ARCHIVE_TOKEN?: string;
  ARCHIVE_REPO?: string;
  /** きのうの振り返りの記事を、記事の置き場から入れるための鍵（秘密の値、lookbackPublish.ts）。無ければ、その道は閉じている。 */
  LOOKBACK_PUBLISH_KEY?: string;
  /** Workers AI（wrangler.jsonc の ai）：まとめの文の言い回し（β、summaryText.ts）。無ければ言い回しは作らない。 */
  AI?: Ai;
}

export interface User {
  id: string;
  login_id: string;
  name: string | null;
  role: "user" | "admin";
  research_id: string;
  disabled_at: number | null;
}

/** 1 つの要求（振り分けの入口 accounts.ts が作り、道のファイルに渡す）。 */
export interface AccountRequest {
  req: Request;
  env: AccountsEnv;
  db: Db;
  path: string;
  post: boolean;
  now: number;
}
