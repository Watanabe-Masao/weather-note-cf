// きのうの振り返り（毎日の読み物）の、画面に出す形（2026-12-26）。決まりの正本は docs/lookback.md。
// 記事は別の置き場（weather-note-articles）で書き、渡辺さんが OK を出した日の分だけを、ここで決めた形でアプリの保存先に入れる。
// 画面はこの形だけを読む（記事の置き場の形は知らない）。文は記事のまま出し、アプリの側では作らない・直さない。

/** 1 時間ごとの天気（気象庁の時別値の天気の欄をまとめた 5 つ）。null はその時刻の記録が無い。 */
export const LOOKBACK_SKIES = ["clear", "cloud", "rain", "snow", "thunder"] as const;
export type LookbackSky = (typeof LOOKBACK_SKIES)[number];

/** 1 時間ごとの図に足す段（記事ごとに、書く役が選ぶ）。sun＝日照（時間）、dew＝露点（℃）、hum＝湿度（%）、wind＝風（m/s と向き）、pres＝気圧（hPa）。 */
export const LOOKBACK_ROWS = ["sun", "dew", "hum", "wind", "pres"] as const;
export type LookbackRowKey = (typeof LOOKBACK_ROWS)[number];
/** 図の段 1 つ：1 時から 24 時の値。風だけ、向き（16 方位の言葉）を持てる。 */
export interface LookbackRow {
  key: LookbackRowKey;
  v: (number | null)[];
  dir?: (string | null)[];
}
/** 節に付ける表（題・列の見出し・行・注）。 */
export interface LookbackTable {
  h: string;
  cols: string[];
  rows: string[][];
  note?: string;
}
export interface LookbackSection {
  h: string;
  p: string[];
  table?: LookbackTable;
}

export interface LookbackArticle {
  /** 形の版。読めない版は、画面に出さない。 */
  form: 1;
  /** 最初の画面の題（2 行まで）。 */
  title: string[];
  /** 題の下の数（ラベル・値・添え書き）、2 つまで。 */
  pair: [string, string, string][];
  /** 題と図のあとの一文。 */
  line: string;
  /** 入口の札に出す、予報との関係の一文（無ければ line を出す）。 */
  entry?: string;
  /** 一日を時刻で追う節。 */
  sections: LookbackSection[];
  /** 予報との関係（下の段）。 */
  forecast?: { lead: string; sections: LookbackSection[] };
  /** 「こう考えると、つじつまが合う」（仮説の段）。 */
  thinking?: string[];
  /** あとから足した一行。 */
  after?: string;
  /** 一日の空と気温の図：1 時から 24 時。 */
  day: { sky: (LookbackSky | null)[]; temp: (number | null)[]; rain: (number | null)[]; rows?: LookbackRow[] };
}

export interface LookbackResponse {
  v: 1;
  station: string;
  date: string;
  /** 保存先が無い環境では false。 */
  supported: boolean;
  /** 公開した記事（無い日は null）。 */
  article: LookbackArticle | null;
  publishedAt: string | null;
}

/**
 * 文の長さと個数の上限（文字・個）。記事の機械の検査（scripts/lookback-check-lib.mjs の SCREEN_LIMITS）も同じ数で見て、
 * 書いた段で気づけるようにする（2 つが同じ数であることは、試験が見張る）。
 */
export const LOOKBACK_LIMITS = { title: 60, pair: 60, line: 400, entry: 240, heading: 200, paragraph: 2000, paragraphs: 8, sections: 12, lead: 600, thinking: 6, after: 400 } as const;
const L = LOOKBACK_LIMITS;

/** 記事 1 本の大きさの上限（文字）。入れる前に確かめる。 */
export const LOOKBACK_MAX_CHARS = 20_000;

const isText = (v: unknown, max: number): v is string => typeof v === "string" && v.length > 0 && v.length <= max;
const isTexts = (v: unknown, n: number, max: number): v is string[] => Array.isArray(v) && v.length <= n && v.every((x) => isText(x, max));
const isCells = (v: unknown, n: number, max: number): v is string[] => Array.isArray(v) && v.length === n && v.every((x) => typeof x === "string" && x.length <= max);
/** 表：列は 2〜6、行は 1〜12、どの行も列と同じ数。見出しの 1 つ目などは空でよい。 */
function isTable(v: unknown): v is LookbackTable {
  if (!v || typeof v !== "object") return false;
  const t = v as Record<string, unknown>;
  if (!isText(t.h, 80) || !Array.isArray(t.cols) || t.cols.length < 2 || t.cols.length > 6 || !isCells(t.cols, t.cols.length, 40)) return false;
  const n = t.cols.length;
  if (!Array.isArray(t.rows) || t.rows.length < 1 || t.rows.length > 12 || !t.rows.every((r) => isCells(r, n, 160))) return false;
  return t.note === undefined || isText(t.note, 400);
}
const isSections = (v: unknown): v is LookbackSection[] =>
  Array.isArray(v) &&
  v.length <= L.sections &&
  v.every((s) => s && typeof s === "object" && isText((s as { h: unknown }).h, L.heading) && isTexts((s as { p: unknown }).p, L.paragraphs, L.paragraph) && ((s as { table?: unknown }).table === undefined || isTable((s as { table: unknown }).table)));
const is24 = (v: unknown, ok: (x: unknown) => boolean): boolean => Array.isArray(v) && v.length === 24 && v.every((x) => x === null || ok(x));
const isNum = (x: unknown) => typeof x === "number" && Number.isFinite(x);
/** 図の段：決まった 5 つから、同じ物は 1 回まで。向きは風だけ。 */
function isRows(v: unknown): v is LookbackRow[] {
  if (!Array.isArray(v) || v.length > LOOKBACK_ROWS.length) return false;
  const seen = new Set<unknown>();
  return v.every((r) => {
    if (!r || typeof r !== "object") return false;
    const row = r as Record<string, unknown>;
    if (!(LOOKBACK_ROWS as readonly unknown[]).includes(row.key) || seen.has(row.key)) return false;
    seen.add(row.key);
    if (!is24(row.v, isNum)) return false;
    return row.dir === undefined || (row.key === "wind" && is24(row.dir, (x) => typeof x === "string" && x.length > 0 && x.length <= 4));
  });
}
const cleanSections = (list: LookbackSection[]): LookbackSection[] =>
  list.map((s) => ({
    h: s.h,
    p: s.p,
    ...(s.table ? { table: { h: s.table.h, cols: s.table.cols, rows: s.table.rows, ...(s.table.note !== undefined ? { note: s.table.note } : {}) } } : {}),
  }));

/** 形を確かめる。合えばその記事、合わなければ、どこが合わないかの一言。 */
export function readLookbackArticle(v: unknown): { ok: true; article: LookbackArticle } | { ok: false; why: string } {
  const no = (why: string) => ({ ok: false as const, why });
  if (!v || typeof v !== "object") return no("形が違います");
  const a = v as Record<string, unknown>;
  if (a.form !== 1) return no("form が 1 ではありません");
  if (!isTexts(a.title, 2, L.title) || a.title.length < 1) return no("title");
  if (!Array.isArray(a.pair) || a.pair.length > 2 || !a.pair.every((p) => isTexts(p, 3, L.pair) && p.length === 3)) return no("pair");
  if (!isText(a.line, L.line)) return no("line");
  if (a.entry !== undefined && !isText(a.entry, L.entry)) return no("entry");
  if (!isSections(a.sections)) return no("sections");
  if (a.forecast !== undefined) {
    const f = a.forecast as Record<string, unknown> | null;
    if (!f || typeof f !== "object" || !isText(f.lead, L.lead) || !isSections(f.sections)) return no("forecast");
  }
  if (a.thinking !== undefined && !isTexts(a.thinking, L.thinking, L.paragraph)) return no("thinking");
  if (a.after !== undefined && !isText(a.after, L.after)) return no("after");
  const d = a.day as Record<string, unknown> | null;
  if (!d || typeof d !== "object") return no("day");
  if (!is24(d.sky, (x) => (LOOKBACK_SKIES as readonly unknown[]).includes(x))) return no("day.sky");
  if (!is24(d.temp, isNum) || !is24(d.rain, (x) => isNum(x) && (x as number) >= 0)) return no("day.temp・day.rain");
  if (d.rows !== undefined && !isRows(d.rows)) return no("day.rows");
  if (JSON.stringify(v).length > LOOKBACK_MAX_CHARS) return no("大きすぎます");
  const f = a.forecast as LookbackArticle["forecast"];
  // 知らない項目は捨てる（保存するのは、ここで決めた形だけ）。
  return {
    ok: true,
    article: {
      form: 1,
      title: a.title,
      pair: a.pair as [string, string, string][],
      line: a.line,
      ...(a.entry !== undefined ? { entry: a.entry as string } : {}),
      sections: cleanSections(a.sections),
      ...(f ? { forecast: { lead: f.lead, sections: cleanSections(f.sections) } } : {}),
      ...(a.thinking !== undefined ? { thinking: a.thinking as string[] } : {}),
      ...(a.after !== undefined ? { after: a.after as string } : {}),
      day: {
        sky: d.sky as (LookbackSky | null)[],
        temp: d.temp as (number | null)[],
        rain: d.rain as (number | null)[],
        ...(d.rows !== undefined ? { rows: (d.rows as LookbackRow[]).map((r) => ({ key: r.key, v: r.v, ...(r.dir ? { dir: r.dir } : {}) })) } : {}),
      },
    },
  };
}
