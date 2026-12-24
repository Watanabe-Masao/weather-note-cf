// まとめの文の言い回し（Workers AI、β）（2026-11-29）。
//
// 役目は「言い回しをつなぐ」だけ。中身（数字・向き・比べる相手）はルールの文が決め、AI は変えられない：
//   1. 端末は数字だけを送る（shared/insights/wire.ts）。文は受け取らない。
//   2. Worker が形と範囲を確かめ、shared/insights の同じコードでルールの文を作り直す。
//   3. 保存した言い回しがあれば、それを返す（AI は呼ばない）。同じ文なら、だれが見ても同じ言い回し。
//   4. 無ければ Workers AI に、ルールの文を 1 行ずつ言い換えさせ、1 文ずつ検査する（shared/insights/verify.ts）。
//      通った文だけを保存して返す。通らなかった文はルールの文のまま。
//   5. モデルが決まっていない・1日の上限に達した・AI が失敗した、のときは lines: null と理由を返す（端末はルールの文のまま）。
// ログインした人だけ（/api/me/）。保存の鍵はハッシュで、だれがどの日を見たかは残さない（数字そのものも保存しない）。
// モデルの名前はここの 1 か所（SUMMARY_MODEL）。採用・変更は、先に渡辺さんの OK（docs/thread-rules.md）。
import { dayInsights } from "../../shared/insightText";
import { pairInsights, pick } from "../../shared/insights";
import { half, verifyAll, type VerifyReason } from "../../shared/insights/verify";
import { readReviewWire, REVIEW_SYSTEM, reviewChosen, reviewFacts, type ReviewReason, ReviewWireError, verifyReview } from "../../shared/reviewText";
import { fromWire, WireError } from "../../shared/insights/wire";
import type { Db } from "./accounts";

/**
 * 使うモデル。null にすると言い回しを作らない（管理者の「比べる」は候補を直に呼ぶ）。
 * 2026-11-30 渡辺さんの OK：glm-4.7-flash。本番の見比べ（晴れの日の7文）で、検査 7/7・11.3 ニューロン・3.2秒。
 * 文体をルールの文のまま（です・ます無し）に保つので、検査を通らずルールの文で出る文と混ざらない。
 */
export const SUMMARY_MODEL: string | null = "@cf/zai-org/glm-4.7-flash";

/**
 * 比べる候補。in・out は 100万トークンあたりのニューロン（Cloudflare の料金のページ、2026-11-30 に読んだ値）。
 * 使った量は、返ってきたトークン数にこれを掛けて数える。
 *   limit：出力の上限を渡す名前（モデルで違う）。
 *   extra：考える過程（Reasoning）を短くする・切るための指定。モデルが受け付けなければ、外して呼び直す（runModel）。
 * 2026-11-30 の最初の見比べで分かったこと：
 *   - @cf/qwen/qwen3-30b-a3b-fp8 は 2026-11-20 に廃止（5028）。候補から外した。
 *   - 残りの3つは、出力が上限（900）まで使われて本文が空だった（考える過程で使い切ったと見ている）。
 *     上限を上げ、考える過程を短くする指定を足し、考えないモデルを2つ候補に足した。
 * 2026-11-30 の2回目の見比べ：5つとも 7/7。gpt-oss-20b は元の文をほぼそのまま返し、llama-4-scout は 31秒かかり
 *   意味も変えた（「前後1か月」→「近い1か月」）ので、候補から外した。残すのは、使う glm と、比べる相手の gemma・mistral。
 */
export interface Candidate {
  in: number;
  out: number;
  limit: "max_tokens" | "max_completion_tokens";
  extra?: Record<string, unknown>;
}
export const SUMMARY_CANDIDATES: Record<string, Candidate> = {
  "@cf/zai-org/glm-4.7-flash": { in: 5500, out: 36400, limit: "max_tokens", extra: { chat_template_kwargs: { enable_thinking: false } } },
  "@cf/google/gemma-4-26b-a4b-it": { in: 9091, out: 27273, limit: "max_completion_tokens", extra: { chat_template_kwargs: { enable_thinking: false } } },
  "@cf/mistralai/mistral-small-3.1-24b-instruct": { in: 31876, out: 50488, limit: "max_tokens" },
};
/** 出力の上限（考える過程の分も入る）。 */
const MAX_OUT = 2000;
/** 一覧に無いモデルの数え方（高い方に倒す）。 */
const UNKNOWN_RATE = { in: 41000, out: 291000 };

/** 1日の自前の上限（無料の枠 10,000 の半分）。日の区切りは UTC（枠が戻る時刻）。 */
export const DAILY_NEURONS = 5000;
/** 指示の版。変えたら鍵が変わり、言い回しを作り直す。 */
export const PROMPT_V = 1;
const KEEP_DAYS = 30;
/** 1回に言い換える文の数の上限（まとめの文はふつう 4〜8。数では切らないので余裕を持つ）。 */
const MAX_LINES = 14;

export const SUMMARY_SCHEMA = [
  `CREATE TABLE IF NOT EXISTS summary_texts (
     key TEXT PRIMARY KEY, scope TEXT NOT NULL, model TEXT NOT NULL, prompt_v INTEGER NOT NULL,
     text TEXT NOT NULL, created_at TEXT NOT NULL, used_at TEXT NOT NULL)`,
  "CREATE INDEX IF NOT EXISTS summary_texts_used ON summary_texts (used_at)",
  `CREATE TABLE IF NOT EXISTS summary_ai_log (
     at TEXT NOT NULL, ok INTEGER NOT NULL, reason TEXT, model TEXT NOT NULL,
     in_tokens INTEGER NOT NULL, out_tokens INTEGER NOT NULL, neurons REAL NOT NULL, ms INTEGER NOT NULL,
     lines INTEGER NOT NULL, passed INTEGER NOT NULL)`,
  "CREATE INDEX IF NOT EXISTS summary_ai_log_at ON summary_ai_log (at)",
];

const ready = new WeakMap<Db, Promise<void>>();
export function ensureSummarySchema(db: Db): Promise<void> {
  let p = ready.get(db);
  if (!p) {
    p = db.batch(SUMMARY_SCHEMA.map((q) => db.prepare(q))).then(
      () => undefined,
      (e) => {
        ready.delete(db);
        throw e;
      },
    );
    ready.set(db, p);
  }
  return p;
}

/** Workers AI の口（env.AI）。使うのは run だけ。 */
export interface Ai {
  run(model: string, input: Record<string, unknown>): Promise<unknown>;
}

export type SummaryReason = "off" | "typhoon" | "empty" | "cap" | "ai" | "rejected";

export interface SummaryTextResponse {
  v: 1;
  /** ルールの文と、その言い回し（通らなかった文は null）。作れなかったときは null。 */
  lines: { rule: string; text: string | null }[] | null;
  model: string | null;
  /** 保存してあった物か（端末：いま作った物は、見ている途中では差し替えない）。 */
  cached?: boolean;
  reason?: SummaryReason;
}

const SYSTEM = [
  "あなたは天気アプリの文章の校正係です。渡された日本語の文を、意味を変えずに、自然で読みやすい言い回しに整えます。",
  "決まり：",
  "1. 入力は番号つきの文です。同じ番号、同じ数の文を、1行に1文で返します。文を足さない、減らさない、まとめない。",
  "2. 数字・日付・単位は一字も変えない。丸めない。新しい数字を足さない。",
  "3. 高い・低い、多い・少ない、上がる・下がる の向きを変えない。昨日・明日・先週・来週・1日前 などの相手の言葉も変えない。",
  "4. 「見込み」「予報」とある文は予報のままに、無い文は起きたこととして書く。",
  "5. 助言・感想・あいさつ・絵文字は書かない。入力に無い天気の言葉（雨・雪・風など）を足さない。",
  "6. 整える所が無ければ、そのまま返してよい。説明や前置きは書かず、番号つきの文だけを返す。",
].join("\n");

const sha256 = async (s: string) => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, "0")).join("");
const utcDay = (now: number) => new Date(now).toISOString().slice(0, 10);

export interface AiRead {
  text: string;
  inTokens: number;
  outTokens: number;
  /** 考える過程の長さ（文字数）。本文には入れない。 */
  thinking: number;
  /** 返事の形（確かめ用）：いちばん上の項目名と、本文を読んだ場所、止まった理由。 */
  shape: string;
}

const str = (v: unknown) => (typeof v === "string" ? v : "");
/** 本文が文字でなく、部品の並び（[{ type: "text", text }]）で来る形。 */
const partsText = (v: unknown) => (Array.isArray(v) ? v.map((p) => str((p as { text?: unknown })?.text)).join("") : "");

/**
 * 返事から本文とトークン数を取り出す。モデルで形が違うので、知っている形を順に見る：
 *   response（文字）／choices[0].message.content（文字か部品の並び）／output_text／output[].content[].text（Responses の形）。
 * 考える過程（reasoning_content・reasoning）は本文にしない。読めなかったときに何が返ってきたか分かるよう、形を残す。
 */
export function readAi(r: unknown): AiRead {
  const o = (r ?? {}) as Record<string, unknown>;
  const choice = Array.isArray(o.choices) ? ((o.choices[0] ?? {}) as { message?: Record<string, unknown>; finish_reason?: unknown; text?: unknown }) : undefined;
  const msg = choice?.message ?? {};
  const fromOutput = Array.isArray(o.output)
    ? o.output
        .filter((x) => (x as { type?: unknown })?.type === "message" || (x as { content?: unknown })?.content != null)
        .map((x) => partsText((x as { content?: unknown }).content) || str((x as { content?: unknown }).content))
        .join("")
    : "";
  const tries: [string, string][] = [
    ["response", str(o.response)],
    ["choices.message.content", str(msg.content) || partsText(msg.content)],
    ["choices.text", str(choice?.text)],
    ["output_text", str(o.output_text)],
    ["output", fromOutput],
    ["result.response", str((o.result as { response?: unknown } | undefined)?.response)],
  ];
  const hit = tries.find(([, t]) => t.trim() !== "");
  const thinking = (str(msg.reasoning_content) || str(msg.reasoning) || str(o.reasoning_content) || str(o.reasoning)).length;
  const u = (o.usage ?? {}) as Record<string, unknown>;
  const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
  const shape = [`項目：${Object.keys(o).join("・") || "なし"}`, choice ? `message：${Object.keys(msg).join("・") || "なし"}` : "", `本文：${hit ? hit[0] : "読めず"}`, choice?.finish_reason ? `止まった理由：${String(choice.finish_reason)}` : ""]
    .filter(Boolean)
    .join("／")
    .slice(0, 300);
  return { text: hit ? hit[1] : "", inTokens: num(u.prompt_tokens) || num(u.input_tokens), outTokens: num(u.completion_tokens) || num(u.output_tokens), thinking, shape };
}

/** 番号つきの返事を、文の並びに（「1. …」「1）…」「1: …」）。考える過程（<think>…</think>）は捨てる。番号が 1 から順にそろっていなければ空。 */
export function parseLines(text: string, n: number): string[] {
  const body = half(text.replace(/<think>[\s\S]*?<\/think>/g, ""));
  const out: string[] = [];
  for (const line of body.split(/\r?\n/)) {
    const m = /^\s*(\d+)\s*[.)）:：、]\s*(.+?)\s*$/.exec(line);
    if (!m) continue;
    if (Number(m[1]) !== out.length + 1) return [];
    out.push(m[2]);
  }
  return out.length === n ? out : [];
}

export const neuronsOf = (model: string, inTokens: number, outTokens: number) => {
  const r = SUMMARY_CANDIDATES[model] ?? UNKNOWN_RATE;
  return (inTokens * r.in + outTokens * r.out) / 1_000_000;
};

/** 今日（UTC）使ったニューロン。 */
export async function neuronsToday(db: Db, now = Date.now()): Promise<number> {
  const r = await db.prepare("SELECT COALESCE(SUM(neurons), 0) AS n FROM summary_ai_log WHERE at >= ?").bind(`${utcDay(now)}T00:00:00.000Z`).first<{ n: number }>();
  return r?.n ?? 0;
}

/** 受け取った数字から、ルールの文の並び（先頭の1文、区切りの順）。台風の文は自由な文なので、ここには来ない。 */
export function ruleLines(body: unknown): { scope: "day" | "pair"; rules: string[] } {
  const w = fromWire(body);
  const picked = w.scope === "day" ? pick(dayInsights(w.input), "day") : pick(pairInsights(w.input), "pair");
  const rules = [...(picked.lead ? [picked.lead.text] : []), ...picked.sections.flatMap((s) => s.items.map((i) => i.text))];
  return { scope: w.scope, rules };
}

export interface RunResult {
  model: string;
  lines: (string | null)[];
  failed: VerifyReason[];
  raw: string;
  inTokens: number;
  outTokens: number;
  neurons: number;
  ms: number;
  /** 考える過程の長さ（文字数）。 */
  thinking: number;
  /** 返事の形（確かめ用）。 */
  shape: string;
  /** 追加の指定を受け付けなかったので、外して呼び直した（そのときのエラー）。 */
  note?: string;
  error?: string;
}

/** モデルを1回呼ぶ（考える過程を短くする指定を受け付けなければ、外して呼び直す）。使った量は呼ぶ側が記録する。 */
export async function askModel(ai: Ai, model: string, system: string, user: string, temperature = 0.2) {
  const t0 = Date.now();
  let raw = "";
  let inTokens = 0;
  let outTokens = 0;
  let thinking = 0;
  let shape = "";
  let note: string | undefined;
  let error: string | undefined;
  const c = SUMMARY_CANDIDATES[model];
  const base = {
    messages: [
      { role: "system", content: system },
      { role: "user", content: user },
    ],
    temperature,
    [c?.limit ?? "max_tokens"]: MAX_OUT,
  };
  const say = (e: unknown) => (e instanceof Error ? e.message.slice(0, 200) : "AI を呼べませんでした");
  try {
    let got: unknown;
    try {
      got = await ai.run(model, { ...base, ...(c?.extra ?? {}) });
    } catch (e) {
      // 考える過程を短くする指定を、モデルが受け付けなかったとき：外してもう一度（指定のせいで使えないモデルにしない）。
      if (!c?.extra) throw e;
      note = say(e);
      got = await ai.run(model, base);
    }
    const r = readAi(got);
    raw = r.text;
    inTokens = r.inTokens;
    outTokens = r.outTokens;
    thinking = r.thinking;
    shape = r.shape;
  } catch (e) {
    error = say(e);
  }
  return { raw, inTokens, outTokens, thinking, shape, note, error, ms: Date.now() - t0, neurons: neuronsOf(model, inTokens, outTokens) };
}

/** 使った量の記録（summary_ai_log）。 */
const logRun = (db: Db, now: number, model: string, r: { error?: string; inTokens: number; outTokens: number; neurons: number; ms: number }, reason: string | null, lines: number, passed: number) =>
  db
    .prepare("INSERT INTO summary_ai_log (at, ok, reason, model, in_tokens, out_tokens, neurons, ms, lines, passed) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
    .bind(new Date(now).toISOString(), r.error ? 0 : 1, reason, model, r.inTokens, r.outTokens, r.neurons, r.ms, lines, passed)
    .run();

/** 1つのモデルに言い換えさせて、検査する（保存はしない。使った量は記録する）。 */
export async function runModel(db: Db, ai: Ai, model: string, rules: string[], now = Date.now()): Promise<RunResult> {
  const r = await askModel(ai, model, SYSTEM, rules.map((t, i) => `${i + 1}. ${t}`).join("\n"));
  const ais = r.error ? [] : parseLines(r.raw, rules.length);
  const v = verifyAll(rules, ais);
  const passed = v.lines.filter((x) => x != null).length;
  const reason = r.error ? "ai" : passed === rules.length ? null : [...new Set(v.failed)].join(",").slice(0, 80);
  await logRun(db, now, model, r, reason, rules.length, passed);
  return { model, lines: v.lines, failed: v.failed, raw: r.raw.slice(0, 2000), inTokens: r.inTokens, outTokens: r.outTokens, neurons: r.neurons, ms: r.ms, thinking: r.thinking, shape: r.shape, ...(r.note ? { note: r.note } : {}), ...(r.error ? { error: r.error } : {}) };
}

export interface ReviewRun {
  model: string;
  /** モデルの文（そのまま）。 */
  text: string;
  /** 検査で落ちた理由（通れば空）。 */
  failed: ReviewReason[];
  inTokens: number;
  outTokens: number;
  neurons: number;
  ms: number;
  note?: string;
  error?: string;
}

/**
 * 月のふりかえりの見比べ（管理者だけ、試作。shared/reviewText.ts）：受け取った数字から事実の文を作り、候補のモデルに
 * 2〜3文のふりかえりを書かせて、検査する。保存しない。使った量は言い回しと同じ記録・同じ1日の上限。
 */
export async function reviewCompare(db: Db, ai: Ai | undefined, body: unknown, now = Date.now()) {
  // 事実は決まりで選ぶ（J3、reviewChosen）。AI に渡すのも、検査で照らすのも、選んだ事実。
  const all = reviewFacts(readReviewWire(body));
  const facts = reviewChosen(all);
  if (all.length < 3 || facts.length < 2) return { v: 1 as const, facts, results: [] as ReviewRun[], reason: "empty" as const };
  if (!ai) return { v: 1 as const, facts, results: [] as ReviewRun[], reason: "off" as const };
  await ensureSummarySchema(db);
  if ((await neuronsToday(db, now)) >= DAILY_NEURONS) return { v: 1 as const, facts, results: [] as ReviewRun[], reason: "cap" as const };
  const results: ReviewRun[] = [];
  for (const model of Object.keys(SUMMARY_CANDIDATES)) {
    const r = await askModel(ai, model, REVIEW_SYSTEM, facts.map((t) => `・${t}`).join("\n"), 0.4);
    const text = r.raw.trim().slice(0, 1000);
    const failed = r.error ? [] : verifyReview(facts, text);
    await logRun(db, now, model, r, r.error ? "ai" : failed.length ? `review:${failed.join(",")}`.slice(0, 80) : "review", 1, !r.error && failed.length === 0 ? 1 : 0);
    results.push({ model, text, failed, inTokens: r.inTokens, outTokens: r.outTokens, neurons: r.neurons, ms: r.ms, ...(r.note ? { note: r.note } : {}), ...(r.error ? { error: r.error } : {}) });
  }
  return { v: 1 as const, facts, results, used: await neuronsToday(db, now), cap: DAILY_NEURONS };
}

/** POST /api/me/summary-text：言い回しを返す（保存があればそれ、無ければ作る）。 */
export async function summaryText(db: Db, ai: Ai | undefined, body: unknown, now = Date.now(), model: string | null = SUMMARY_MODEL): Promise<SummaryTextResponse> {
  const { scope, rules } = ruleLines(body);
  const none = (reason: SummaryReason): SummaryTextResponse => ({ v: 1, lines: null, model, reason });
  if (rules.length === 0 || rules.length > MAX_LINES) return none("empty");
  if (!ai || !model) return none("off");
  await ensureSummarySchema(db);
  const key = await sha256(JSON.stringify([PROMPT_V, model, rules]));
  const at = new Date(now).toISOString();
  const hit = await db.prepare("SELECT text FROM summary_texts WHERE key = ?").bind(key).first<{ text: string }>();
  if (hit) {
    await db.prepare("UPDATE summary_texts SET used_at = ? WHERE key = ?").bind(at, key).run();
    const texts = JSON.parse(hit.text) as (string | null)[];
    return { v: 1, lines: rules.map((rule, i) => ({ rule, text: texts[i] ?? null })), model, cached: true };
  }
  if ((await neuronsToday(db, now)) >= DAILY_NEURONS) return none("cap");
  const r = await runModel(db, ai, model, rules, now);
  if (r.error) return none("ai");
  // 1 文も通らなかったときも保存する（同じ文で、何度も AI を呼ばない）。
  await db
    .prepare("INSERT OR REPLACE INTO summary_texts (key, scope, model, prompt_v, text, created_at, used_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
    .bind(key, scope, model, PROMPT_V, JSON.stringify(r.lines), at, at)
    .run();
  if (r.lines.every((x) => x == null)) return none("rejected");
  return { v: 1, lines: rules.map((rule, i) => ({ rule, text: r.lines[i] })), model, cached: false };
}

/** POST /api/admin/summary-compare：同じ文を候補のモデルすべてに通して並べる（管理者。モデルを決めるための見比べ）。保存はしない。 */
export async function summaryCompare(db: Db, ai: Ai | undefined, body: unknown, now = Date.now()) {
  const { rules } = ruleLines(body);
  if (rules.length === 0 || rules.length > MAX_LINES) return { v: 1 as const, rules, results: [], reason: "empty" as const };
  if (!ai) return { v: 1 as const, rules, results: [], reason: "off" as const };
  await ensureSummarySchema(db);
  if ((await neuronsToday(db, now)) >= DAILY_NEURONS) return { v: 1 as const, rules, results: [], reason: "cap" as const };
  const results: RunResult[] = [];
  for (const model of Object.keys(SUMMARY_CANDIDATES)) results.push(await runModel(db, ai, model, rules, now));
  return { v: 1 as const, rules, results, used: await neuronsToday(db, now), cap: DAILY_NEURONS };
}

/** 見張り用：今日（UTC）と直近30日の使い方。 */
export async function summaryAiHealth(db: Db, now = Date.now()) {
  await ensureSummarySchema(db);
  const day = `${utcDay(now)}T00:00:00.000Z`;
  const t = await db
    .prepare("SELECT COUNT(*) AS calls, COALESCE(SUM(neurons), 0) AS neurons, COALESCE(SUM(lines), 0) AS lines, COALESCE(SUM(passed), 0) AS passed, COALESCE(SUM(1 - ok), 0) AS errors FROM summary_ai_log WHERE at >= ?")
    .bind(day)
    .first<{ calls: number; neurons: number; lines: number; passed: number; errors: number }>();
  const calls = t?.calls ?? 0;
  const neurons = Math.round((t?.neurons ?? 0) * 10) / 10;
  const lines = t?.lines ?? 0;
  return {
    model: SUMMARY_MODEL,
    today: { calls, neurons, cap: DAILY_NEURONS, errors: t?.errors ?? 0, lines, rejected: lines - (t?.passed ?? 0), rejectedShare: lines ? Math.round(((lines - (t?.passed ?? 0)) / lines) * 100) / 100 : null },
    /** 上限の8割を越えた（毎時の見張りが管理者に知らせる）。 */
    near: neurons >= DAILY_NEURONS * 0.8,
  };
}

/** 古い行を消す（言い回しは最後に使ってから30日、記録は30日）。毎時の見張りの中で。 */
export async function pruneSummary(db: Db, now = Date.now()) {
  await ensureSummarySchema(db);
  const old = new Date(now - KEEP_DAYS * 86_400_000).toISOString();
  await db.batch([db.prepare("DELETE FROM summary_texts WHERE used_at < ?").bind(old), db.prepare("DELETE FROM summary_ai_log WHERE at < ?").bind(old)]);
}

export { ReviewWireError, WireError };
