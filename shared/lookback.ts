// きのうの振り返り（毎日の読み物）の、画面に出す形（2026-12-26）。決まりの正本は docs/lookback.md。
// 記事は別の置き場（weather-note-articles）で書き、渡辺さんが OK を出した日の分だけを、ここで決めた形でアプリの保存先に入れる。
// 画面はこの形だけを読む（記事の置き場の形は知らない）。文は記事のまま出し、アプリの側では作らない・直さない。

/** 1 時間ごとの天気（気象庁の時別値の天気の欄をまとめた 5 つ）。null はその時刻の記録が無い。 */
export const LOOKBACK_SKIES = ["clear", "cloud", "rain", "snow", "thunder"] as const;
export type LookbackSky = (typeof LOOKBACK_SKIES)[number];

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
  sections: { h: string; p: string[] }[];
  /** 予報との関係（下の段）。 */
  forecast?: { lead: string; sections: { h: string; p: string[] }[] };
  /** 「こう考えると、つじつまが合う」（仮説の段）。 */
  thinking?: string[];
  /** あとから足した一行。 */
  after?: string;
  /** 一日の空と気温の図：1 時から 24 時。 */
  day: { sky: (LookbackSky | null)[]; temp: (number | null)[]; rain: (number | null)[] };
  /** この記事で見たデータ：物の id（shared/dataHoldings.ts）を、状態ごとに。前の材料で書いた記事には無い。 */
  data?: LookbackData;
}
/** used … 見た／unused … 持っているが、この日の話に関わらず使っていない／failed … 取りに行ったが取れなかった／none … 取れない。 */
export const LOOKBACK_DATA_STATES = ["used", "unused", "failed", "none"] as const;
export type LookbackData = Record<(typeof LOOKBACK_DATA_STATES)[number], string[]>;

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

/** 記事 1 本の大きさの上限（文字）。入れる前に確かめる。 */
export const LOOKBACK_MAX_CHARS = 20_000;

const isText = (v: unknown, max: number): v is string => typeof v === "string" && v.length > 0 && v.length <= max;
const isTexts = (v: unknown, n: number, max: number): v is string[] => Array.isArray(v) && v.length <= n && v.every((x) => isText(x, max));
const isSections = (v: unknown): v is { h: string; p: string[] }[] =>
  Array.isArray(v) && v.length <= 12 && v.every((s) => s && typeof s === "object" && isText((s as { h: unknown }).h, 120) && isTexts((s as { p: unknown }).p, 8, 1200));
const is24 = (v: unknown, ok: (x: unknown) => boolean): boolean => Array.isArray(v) && v.length === 24 && v.every((x) => x === null || ok(x));
const isNum = (x: unknown) => typeof x === "number" && Number.isFinite(x);

/** 形を確かめる。合えばその記事、合わなければ、どこが合わないかの一言。 */
export function readLookbackArticle(v: unknown): { ok: true; article: LookbackArticle } | { ok: false; why: string } {
  const no = (why: string) => ({ ok: false as const, why });
  if (!v || typeof v !== "object") return no("形が違います");
  const a = v as Record<string, unknown>;
  if (a.form !== 1) return no("form が 1 ではありません");
  if (!isTexts(a.title, 2, 60) || a.title.length < 1) return no("title");
  if (!Array.isArray(a.pair) || a.pair.length > 2 || !a.pair.every((p) => isTexts(p, 3, 60) && p.length === 3)) return no("pair");
  if (!isText(a.line, 400)) return no("line");
  if (a.entry !== undefined && !isText(a.entry, 200)) return no("entry");
  if (!isSections(a.sections)) return no("sections");
  if (a.forecast !== undefined) {
    const f = a.forecast as Record<string, unknown> | null;
    if (!f || typeof f !== "object" || !isText(f.lead, 600) || !isSections(f.sections)) return no("forecast");
  }
  if (a.thinking !== undefined && !isTexts(a.thinking, 6, 1200)) return no("thinking");
  if (a.after !== undefined && !isText(a.after, 400)) return no("after");
  const d = a.day as Record<string, unknown> | null;
  if (!d || typeof d !== "object") return no("day");
  if (!is24(d.sky, (x) => (LOOKBACK_SKIES as readonly unknown[]).includes(x))) return no("day.sky");
  if (!is24(d.temp, isNum) || !is24(d.rain, (x) => isNum(x) && (x as number) >= 0)) return no("day.temp・day.rain");
  const got = a.data as Record<string, unknown> | null | undefined;
  if (got !== undefined && (!got || typeof got !== "object" || !LOOKBACK_DATA_STATES.every((k) => isTexts(got[k], 60, 40)))) return no("data");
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
      sections: a.sections.map((s) => ({ h: s.h, p: s.p })),
      ...(f ? { forecast: { lead: f.lead, sections: f.sections.map((s) => ({ h: s.h, p: s.p })) } } : {}),
      ...(a.thinking !== undefined ? { thinking: a.thinking as string[] } : {}),
      ...(a.after !== undefined ? { after: a.after as string } : {}),
      day: { sky: d.sky as (LookbackSky | null)[], temp: d.temp as (number | null)[], rain: d.rain as (number | null)[] },
      ...(got ? { data: Object.fromEntries(LOOKBACK_DATA_STATES.map((k) => [k, got[k]])) as LookbackData } : {}),
    },
  };
}
