// きのうの振り返り（毎日の読み物）の、画面に出す形（form 2、2026-12-26 渡辺さん「この構成で」）。決まりの正本は docs/lookback.md 3 章。
// 記事は別の置き場（weather-note-articles）で書き、送ってよいと決まった日の分だけを、ここで決めた形でアプリの保存先に入れる。
// 画面はこの形だけを読む（記事の置き場の形は知らない）。文は記事のまま出し、アプリの側では作らない・直さない。
// 数と図の元（4 つの数・1 時間ごとの記録・前の日の予報）は、送る道具が材料から移す。書く役は書かない。

/** 1 時間ごとの天気（気象庁の時別値の天気の欄をまとめた 6 つ。みぞれは雨と雪が混ざった物なので、雪と分ける）。null はその時刻の記録が無い。 */
export const LOOKBACK_SKIES = ["clear", "cloud", "rain", "sleet", "snow", "thunder"] as const;
export type LookbackSky = (typeof LOOKBACK_SKIES)[number];

type Hours<T> = (T | null)[];

/** 発見の図（記事ごとに、書く役が 1 つ選ぶ）。 */
export type LookbackFig =
  | { kind: "none" }
  /** 表：1 列目は行の見出し。 */
  | { kind: "table"; cols: string[]; rows: string[][] }
  /** 全体を 2〜3 つに分けた量。hours を付けると、時間の長さと量を並べて見せる。 */
  | { kind: "split"; unit: string; parts: { label: string; v: number; hours?: number }[] }
  /** 同じ物差しの上の 2 点（それまでの記録と、この日）。 */
  | { kind: "points"; unit: string; items: { label: string; from: number; to: number; fromLabel: string; toLabel: string }[] };

/** 位置の線の色：気温の高い側・低い側、日差し、雨。書かなければ項目の色を付けない（風など）。 */
export const LOOKBACK_TONES = ["hot", "cold", "sun", "rain"] as const;
export type LookbackTone = (typeof LOOKBACK_TONES)[number];

/**
 * 「この日の位置の一行」に添える、根拠の図と表（12/26 渡辺さん「グラフと表を添えましょう」）。
 * series＝日ごとの値の線に、線（夏日の 25℃ など）と印の日／rank＝比べた日を多い順に並べた棒の中の、この日／
 * ruler＝この時季の幅（真ん中の半分）の上の、この日。数は型が出した数か、書く役が記録から数えた数（counted に数え方）。
 */
export type LookbackPosGraph =
  | { kind: "series"; unit: string; tone?: LookbackTone; line?: { v: number; label: string }; s: { d: string; v: number }[]; marks: number[] }
  | { kind: "rank"; unit: string; vals: number[]; v: number; at: number; clip?: number }
  | { kind: "ruler"; unit: string; v: number; band: [number, number]; axis: [number, number] };
export interface LookbackPosFig {
  cap: string;
  graph: LookbackPosGraph;
  cols: string[];
  rows: string[][];
  note?: string;
  /** 型に無く、書く役が記録から数えた数のときの、数え方ともとのデータ（型が入ったら型の数に替える）。 */
  counted?: string;
}

/** 前の日の夕方の予報と、同じ時間帯の記録。 */
export interface LookbackForecast {
  /** 予報を発表した日時（「12月12日17時」。来年読む人にも分かるよう、「前の日」と言わず日付で出す）。 */
  issued: string;
  /** 予報の天気の文（気象庁の発表のまま）。 */
  text: string;
  /** 書く役の文（いちばん大事な違いか、同じ所）。 */
  p: string;
  /** 予報の最高（9〜18 時）・最低（0〜9 時）。 */
  max: number | null;
  min: number | null;
  /** 同じ時間帯の、1 時間ごとの記録の端。 */
  sameMax: number | null;
  sameMin: number | null;
  /** 3 時間ごとの予報（h＝始まりの時刻、天気と風向は発表の言葉。temp＝その時刻の気温の予報、高知）。 */
  /** as＝予報の天気の言葉を、帯の色にまとめた物（送る道具が決める。読めない言葉には付かない）。 */
  three: { h: number; sky: string; wind: string; temp?: number; as?: LookbackSky }[];
  /** 支える図「予報と記録を同じ軸に」を出す（図の役が選んだ日だけ。数は three と day から描く）。 */
  axis?: true;
}

/**
 * 支える図「前の日との比べ」（図の役が選んだ日だけ。12/26 渡辺さんの札「足す（Sonnet 5.6）」）。
 * 前の日の最高と、この日の最低から最高までの幅を、同じ物差しに置く。数は送る道具が材料から移す（役は数を書かない）。
 */
export interface LookbackPrev {
  /** 前の日の日付（「12月12日」）。 */
  date: string;
  max: number;
  /** この日の最低・最高が出た時刻（「4時07分」）。線が時間の流れでないことを、注で言うため。 */
  minAt: string;
  maxAt: string;
  /** 最高気温の、この時季の真ん中の半分（最近 5 年の前後 15 日。型 usualOf の幅）。前の日との差と、季節の中の位置を 1 枚でつなぐ。 */
  band?: [number, number];
}

/**
 * 挿絵（考えを絵にした物。12/27 渡辺さん「図担当に挿絵とかお願いできませんか？」「文字がずらっと書いてるだけでは伝わりにくい」）。
 * 図の役が、仮説の節の考えを、決まった部品（形と、意味のある種類）だけで描く。色・線の太さ・字の大きさは種類から画面が決める
 * （絵の側は書かない）。横幅は 320 の座標に固定。記録（測った物）と考え（空気の層・矢印）は、種類で見分ける：
 * rec-＝記録（実線）、idea・warm・cold＝考え（点線と模様）。絵の中の数は、記事の本文にある数だけ（記事の検査が照らす）。
 */
export const LOOKBACK_SKETCH_W = 320;
/** 形の種類：地面・海・こまの枠／考え（暖かく乾いた空気・冷えて湿った空気・輪郭・矢印＝暖かい側の色と冷たい側の色）／記録（札・矢印・点・引き出し線）／字の下地／上から見た地図の海と陸（陸の線は、送る道具が海岸線から描く。scripts/lookback-sketch-map.mjs）。 */
export const LOOKBACK_SKETCH_SHAPES = ["ground", "sea", "frame", "warm", "cold", "idea", "idea-arrow", "idea-head", "cold-arrow", "cold-head", "rec-box", "rec-arrow", "rec-head", "rec-dot", "rec-line", "plate", "map-sea", "land"] as const;
/** 字の種類：こまの見出し・ふつうの言葉・記録の数・考えの言葉（暖・冷）・問い（分からないこと）。 */
export const LOOKBACK_SKETCH_TEXTS = ["head", "label", "num", "warm-t", "cold-t", "ask"] as const;
type SketchShapeKind = (typeof LOOKBACK_SKETCH_SHAPES)[number];
type SketchTextKind = (typeof LOOKBACK_SKETCH_TEXTS)[number];
export type LookbackSketchItem =
  | { t: "path"; c: SketchShapeKind; d: string }
  | { t: "rect"; c: SketchShapeKind; x: number; y: number; w: number; h: number; r?: number }
  | { t: "circle"; c: SketchShapeKind; x: number; y: number; r: number }
  | { t: "line"; c: SketchShapeKind; x1: number; y1: number; x2: number; y2: number }
  | { t: "text"; c: SketchTextKind; x: number; y: number; s: string; a?: "start" | "middle" | "end" };
export interface LookbackSketch {
  /** 絵の高さ（横幅 320 の座標で）。 */
  h: number;
  /** 絵を見られない人への一言（何を描いた絵か）。 */
  alt: string;
  items: LookbackSketchItem[];
  /** 絵の下に出す、絵の外の事実（断面に置けない地点・合わない事実など）。 */
  notes?: string[];
}

/** この記事で見たデータ：物の id（shared/dataHoldings.ts）を、状態ごとに。前の材料で書いた記事には無い。 */
/** used … 見た／unused … 持っているが、この日の話に関わらず使っていない／failed … 取りに行ったが取れなかった／none … 取れない。 */
export const LOOKBACK_DATA_STATES = ["used", "unused", "failed", "none"] as const;
export type LookbackData = Record<(typeof LOOKBACK_DATA_STATES)[number], string[]>;

/**
 * 最後の節「これからへ」（12/26 渡辺さん「昨日の天気から導ける今後の所感程度に」「形としてはオッケーです」）。
 * facts＝この時季の流れの中の位置（何の・どちら寄り・根拠の数）／note＝書き手の所感（事実と分けた札で出す）／
 * fc＝気象庁の予報を 1 つ引くだけ（発表の日時つき。Weather Note は独自の予報を出さない）。
 */
export interface LookbackAhead {
  /** いつの時点の記録で書いたか（「12月25日の朝」。日付で出す。画面は「〜の時点で」と出す）。 */
  wrote: string;
  facts: { k: string; w: string; p: string }[];
  note: string;
  fc?: { issued: string; text: string };
}

export interface LookbackArticle {
  /** 形の版。読めない版は、画面に出さない。 */
  form: 2;
  title: string;
  /** 書き出し：空がどう移ったか。入口の札にも出す。 */
  lead: string;
  /** この日の位置（順位・この時季の中の位置・何日ぶり）。無い日は置かない。 */
  pos?: string;
  /** 位置の一行の根拠の図と表。pos があるときだけ。 */
  posFig?: LookbackPosFig;
  /** 4 つの数（一日の最高・最低・日照・雨）。dry＝雨が降っていない（0.0 の雨とは別）。 */
  nums: { max: number | null; min: number | null; sun: number | null; rain: number | null; dry: boolean };
  /** 一日の空の図：1 時から 24 時。trace＝0.5mm に届かない雨、rad＝日射量（W/㎡）。temp0＝0 時の気温（前の日の 24 時の記録。無い記事もある）。予報と並べる図だけが使う。 */
  day: { sky: Hours<LookbackSky>; temp0?: number; temp: Hours<number>; rain: Hours<number>; trace: boolean[]; rad: Hours<number> };
  /** この日の発見：見出し・1〜2 文・図か表 1 つ・図の読み方。 */
  find: { h: string; p: string[]; fig: LookbackFig; note?: string };
  /** 一日の流れ（2〜3 節）。 */
  flow: { h: string; p: string }[];
  /** 一日の流れの下に出す、前の日との比べの図。 */
  prev?: LookbackPrev;
  forecast?: LookbackForecast;
  /** 考えられること（仮説。言える日だけ）。 */
  thinking?: { q: string; idea: string; against: string; unknown: string; sketch?: LookbackSketch };
  ahead?: LookbackAhead;
  /** あとから足した一行（次の日の記録が出てから足す）。 */
  after?: string;
  /** 根拠の控え（開いて読む欄）。 */
  memo: string[];
  data?: LookbackData;
  /** この記事を作った AI のモデルの名前（役の返しの記録から移す。手では書かない）。read＝読み手の目で読んだ役。 */
  by?: { write: string; review: string; read?: string };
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

/** 公開した記事がある日の一覧（ひと月分、早い順）。カレンダーの点が読む。 */
export interface LookbackDaysResponse {
  v: 1;
  station: string;
  /** "YYYY-MM" */
  month: string;
  /** 保存先が無い環境では false。 */
  supported: boolean;
  days: string[];
}

/**
 * 画面が受け取る文の長さと個数の上限（文字・個）。書くときの上限（docs/lookback.md 3 章）より少し広い：
 * ここは「画面が崩れない線」、書くときの線は「読みやすい線」。記事の機械の検査（scripts/lookback-check-form2.mjs の
 * SCREEN_LIMITS）も同じ数で見る（2 つが同じ数であることは、試験が見張る）。
 */
export const LOOKBACK_LIMITS = {
  title: 40, lead: 160, pos: 100, posCap: 80, posDays: 120, posRank: 160, posMarks: 4,
  findH: 40, findP: 200, findPs: 3, note: 160, figCols: 6, figRows: 12, figParts: 3, figItems: 3, cell: 60,
  flowH: 30, flowP: 260, flows: 4,
  forecastText: 200, forecastP: 280,
  thinkingQ: 50, thinking: 260,
  sketchH: 560, sketchItems: 160, sketchText: 40, sketchPath: 600, sketchLand: 8000, sketchAlt: 120, sketchNotes: 3, sketchNote: 80,
  aheadWrote: 20, aheadK: 12, aheadW: 20, aheadP: 90, aheadFacts: 4, aheadNote: 260,
  after: 200, memo: 200, memos: 16, model: 40,
} as const;
const L = LOOKBACK_LIMITS;

/** 記事 1 本の大きさの上限（文字）。入れる前に確かめる。挿絵に敷く地図の陸の線が長く、いちばん大きい記事（2026-12-10）で約 24,000 字。 */
export const LOOKBACK_MAX_CHARS = 40_000;

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const isText = (v: unknown, max: number): v is string => typeof v === "string" && v.length > 0 && v.length <= max;
const isTexts = (v: unknown, n: number, max: number): v is string[] => Array.isArray(v) && v.length <= n && v.every((x) => isText(x, max));
const isNum = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);
const isNumOrNull = (x: unknown): x is number | null => x === null || isNum(x);
const is24 = (v: unknown, ok: (x: unknown) => boolean): boolean => Array.isArray(v) && v.length === 24 && v.every((x) => x === null || ok(x));

/** 図の形を確かめ、知らない項目を捨てて返す。合わなければ null。 */
function readFig(v: unknown): LookbackFig | null {
  if (!isObj(v)) return null;
  if (v.kind === "none") return { kind: "none" };
  if (v.kind === "table") {
    const cols = v.cols, rows = v.rows;
    if (!Array.isArray(cols) || cols.length < 2 || cols.length > L.figCols || !cols.every((c) => typeof c === "string" && c.length <= L.cell)) return null;
    if (!Array.isArray(rows) || rows.length < 1 || rows.length > L.figRows) return null;
    if (!rows.every((r) => Array.isArray(r) && r.length === cols.length && r.every((c) => typeof c === "string" && c.length <= L.cell))) return null;
    return { kind: "table", cols: cols as string[], rows: rows as string[][] };
  }
  if (v.kind === "split") {
    const parts = v.parts;
    if (!isText(v.unit, 8) || !Array.isArray(parts) || parts.length < 2 || parts.length > L.figParts) return null;
    const out: { label: string; v: number; hours?: number }[] = [];
    for (const p of parts) {
      if (!isObj(p) || !isText(p.label, L.cell) || !isNum(p.v) || p.v < 0) return null;
      if (p.hours !== undefined && !(isNum(p.hours) && p.hours > 0)) return null;
      out.push({ label: p.label, v: p.v, ...(p.hours !== undefined ? { hours: p.hours as number } : {}) });
    }
    // 時間は、全部に付けるか、どれにも付けない。量が全部 0 の帯は描けない。
    if (out.some((p) => p.hours !== undefined) !== out.every((p) => p.hours !== undefined) || out.every((p) => p.v === 0)) return null;
    return { kind: "split", unit: v.unit, parts: out };
  }
  if (v.kind === "points") {
    const items = v.items;
    if (!isText(v.unit, 8) || !Array.isArray(items) || items.length < 1 || items.length > L.figItems) return null;
    const out: { label: string; from: number; to: number; fromLabel: string; toLabel: string }[] = [];
    for (const it of items) {
      if (!isObj(it) || !isText(it.label, L.cell) || !isNum(it.from) || !isNum(it.to) || !isText(it.fromLabel, L.cell) || !isText(it.toLabel, L.cell)) return null;
      out.push({ label: it.label, from: it.from, to: it.to, fromLabel: it.fromLabel, toLabel: it.toLabel });
    }
    return { kind: "points", unit: v.unit, items: out };
  }
  return null;
}

function readPosGraph(v: unknown): LookbackPosGraph | null {
  if (!isObj(v) || !isText(v.unit, 8)) return null;
  if (v.kind === "series") {
    const s = v.s, marks = v.marks;
    const tone = LOOKBACK_TONES.find((t) => t === v.tone);
    if (v.tone !== undefined && !tone) return null;
    if (!Array.isArray(s) || s.length < 2 || s.length > L.posDays || !s.every((x) => isObj(x) && isText(x.d, 12) && isNum(x.v))) return null;
    if (!Array.isArray(marks) || marks.length < 1 || marks.length > L.posMarks || !marks.every((i) => Number.isInteger(i) && i >= 0 && i < s.length)) return null;
    const line = v.line;
    if (line !== undefined && !(isObj(line) && isNum(line.v) && isText(line.label, L.cell))) return null;
    return {
      kind: "series", unit: v.unit, ...(tone ? { tone } : {}), s: s.map((x) => ({ d: x.d as string, v: x.v as number })), marks: marks as number[],
      ...(isObj(line) ? { line: { v: line.v as number, label: line.label as string } } : {}),
    };
  }
  if (v.kind === "rank") {
    const vals = v.vals;
    if (!Array.isArray(vals) || vals.length < 1 || vals.length > L.posRank || !vals.every((x) => isNum(x) && x >= 0)) return null;
    // 多い順に並んでいて、この日はその並びの at 番目（0 から）に入る。
    if (!vals.every((x, i) => i === 0 || (vals[i - 1] as number) >= x)) return null;
    if (!isNum(v.v) || v.v < 0 || !Number.isInteger(v.at) || (v.at as number) < 0 || (v.at as number) > vals.length) return null;
    const at = v.at as number;
    if ((at > 0 && (vals[at - 1] as number) < v.v) || (at < vals.length && (vals[at] as number) > v.v)) return null;
    if (v.clip !== undefined && !(isNum(v.clip) && v.clip > 0)) return null;
    return { kind: "rank", unit: v.unit, vals: vals as number[], v: v.v, at, ...(v.clip !== undefined ? { clip: v.clip as number } : {}) };
  }
  if (v.kind === "ruler") {
    const pair = (x: unknown): x is [number, number] => Array.isArray(x) && x.length === 2 && isNum(x[0]) && isNum(x[1]) && x[0] < x[1];
    if (!isNum(v.v) || !pair(v.band) || !pair(v.axis)) return null;
    if (v.axis[0] > Math.min(v.v, v.band[0]) || v.axis[1] < Math.max(v.v, v.band[1])) return null;
    return { kind: "ruler", unit: v.unit, v: v.v, band: [v.band[0], v.band[1]], axis: [v.axis[0], v.axis[1]] };
  }
  return null;
}

function readPosFig(v: unknown): LookbackPosFig | null {
  if (!isObj(v) || !isText(v.cap, L.posCap)) return null;
  const graph = readPosGraph(v.graph);
  const table = readFig({ kind: "table", cols: v.cols, rows: v.rows });
  if (!graph || !table || table.kind !== "table") return null;
  if (v.note !== undefined && !isText(v.note, L.note)) return null;
  if (v.counted !== undefined && !isText(v.counted, L.note)) return null;
  return { cap: v.cap, graph, cols: table.cols, rows: table.rows, ...(v.note !== undefined ? { note: v.note as string } : {}), ...(v.counted !== undefined ? { counted: v.counted as string } : {}) };
}

function readForecast(v: unknown): LookbackForecast | null {
  if (!isObj(v) || !isText(v.issued, 20) || !isText(v.text, L.forecastText) || !isText(v.p, L.forecastP)) return null;
  if (![v.max, v.min, v.sameMax, v.sameMin].every(isNumOrNull)) return null;
  if (!Array.isArray(v.three) || v.three.length > 8) return null;
  const three: LookbackForecast["three"] = [];
  for (const t of v.three) {
    if (!isObj(t) || !isNum(t.h) || !Number.isInteger(t.h) || t.h < 0 || t.h > 21 || typeof t.sky !== "string" || t.sky.length > 12 || typeof t.wind !== "string" || t.wind.length > 8) return null;
    if (t.temp !== undefined && !isNum(t.temp)) return null;
    if (t.as !== undefined && !(LOOKBACK_SKIES as readonly unknown[]).includes(t.as)) return null;
    three.push({ h: t.h, sky: t.sky, wind: t.wind, ...(t.temp !== undefined ? { temp: t.temp as number } : {}), ...(t.as !== undefined ? { as: t.as as LookbackSky } : {}) });
  }
  // 同じ軸の図は、3 時間ごとの予報が 8 つそろい、気温の予報があるときだけ。
  if (v.axis !== undefined && !(v.axis === true && three.length === 8 && three.every((t) => t.temp !== undefined))) return null;
  return { issued: v.issued, text: v.text, p: v.p, max: v.max as number | null, min: v.min as number | null, sameMax: v.sameMax as number | null, sameMin: v.sameMin as number | null, three, ...(v.axis === true ? { axis: true as const } : {}) };
}

function readPrev(v: unknown): LookbackPrev | null {
  if (!isObj(v) || !isText(v.date, 20) || !isNum(v.max) || !isText(v.minAt, 20) || !isText(v.maxAt, 20)) return null;
  const b = v.band;
  if (b !== undefined && !(Array.isArray(b) && b.length === 2 && isNum(b[0]) && isNum(b[1]) && b[0] < b[1])) return null;
  return { date: v.date, max: v.max, minAt: v.minAt, maxAt: v.maxAt, ...(b !== undefined ? { band: [b[0] as number, b[1] as number] as [number, number] } : {}) };
}

/** 挿絵の path の中身：座標の数と、線の命令の字だけ（ほかの字が入った物は受け取らない）。 */
const SKETCH_PATH = /^[MmLlHhVvCcSsQqTtAaZz0-9 .,-]+$/;
function readSketch(v: unknown): LookbackSketch | null {
  if (!isObj(v) || !isNum(v.h) || v.h < 60 || v.h > L.sketchH || !isText(v.alt, L.sketchAlt)) return null;
  if (!Array.isArray(v.items) || v.items.length < 1 || v.items.length > L.sketchItems) return null;
  const inW = (x: unknown): x is number => isNum(x) && x >= -8 && x <= LOOKBACK_SKETCH_W + 8;
  const inH = (y: unknown): y is number => isNum(y) && y >= -8 && y <= (v.h as number) + 8;
  const size = (n: unknown, max: number): n is number => isNum(n) && n > 0 && n <= max;
  const shape = (c: unknown): c is SketchShapeKind => (LOOKBACK_SKETCH_SHAPES as readonly unknown[]).includes(c);
  const items: LookbackSketchItem[] = [];
  for (const it of v.items) {
    if (!isObj(it)) return null;
    if (it.t === "text") {
      if (!(LOOKBACK_SKETCH_TEXTS as readonly unknown[]).includes(it.c) || !inW(it.x) || !inH(it.y) || !isText(it.s, L.sketchText)) return null;
      if (it.a !== undefined && it.a !== "start" && it.a !== "middle" && it.a !== "end") return null;
      items.push({ t: "text", c: it.c as SketchTextKind, x: it.x, y: it.y, s: it.s, ...(it.a !== undefined ? { a: it.a } : {}) });
    } else if (!shape(it.c)) return null;
    else if (it.t === "path") {
      if (!isText(it.d, it.c === "land" ? L.sketchLand : L.sketchPath) || !SKETCH_PATH.test(it.d)) return null;
      items.push({ t: "path", c: it.c, d: it.d });
    } else if (it.t === "rect") {
      if (!inW(it.x) || !inH(it.y) || !size(it.w, LOOKBACK_SKETCH_W + 16) || !size(it.h, L.sketchH) || (it.r !== undefined && it.r !== 0 && !size(it.r, 40))) return null;
      items.push({ t: "rect", c: it.c, x: it.x, y: it.y, w: it.w, h: it.h, ...(it.r !== undefined ? { r: it.r as number } : {}) });
    } else if (it.t === "circle") {
      if (!inW(it.x) || !inH(it.y) || !size(it.r, 40)) return null;
      items.push({ t: "circle", c: it.c, x: it.x, y: it.y, r: it.r });
    } else if (it.t === "line") {
      if (!inW(it.x1) || !inW(it.x2) || !inH(it.y1) || !inH(it.y2)) return null;
      items.push({ t: "line", c: it.c, x1: it.x1, y1: it.y1, x2: it.x2, y2: it.y2 });
    } else return null;
  }
  const notes = v.notes;
  if (notes !== undefined && !isTexts(notes, L.sketchNotes, L.sketchNote)) return null;
  return { h: v.h, alt: v.alt, items, ...(notes !== undefined && notes.length ? { notes } : {}) };
}

function readAhead(v: unknown): LookbackAhead | null {
  if (!isObj(v) || !isText(v.wrote, L.aheadWrote) || !isText(v.note, L.aheadNote)) return null;
  const facts = v.facts;
  if (!Array.isArray(facts) || facts.length < 1 || facts.length > L.aheadFacts) return null;
  const out: LookbackAhead["facts"] = [];
  for (const f of facts) {
    if (!isObj(f) || !isText(f.k, L.aheadK) || !isText(f.w, L.aheadW) || !isText(f.p, L.aheadP)) return null;
    out.push({ k: f.k, w: f.w, p: f.p });
  }
  const fc = v.fc;
  if (fc !== undefined && !(isObj(fc) && isText(fc.issued, 20) && isText(fc.text, L.forecastText))) return null;
  return { wrote: v.wrote, facts: out, note: v.note, ...(isObj(fc) ? { fc: { issued: fc.issued as string, text: fc.text as string } } : {}) };
}

/** 形を確かめる。合えばその記事、合わなければ、どこが合わないかの一言。 */
export function readLookbackArticle(v: unknown): { ok: true; article: LookbackArticle } | { ok: false; why: string } {
  const no = (why: string) => ({ ok: false as const, why });
  if (!isObj(v)) return no("形が違います");
  const a = v;
  if (a.form !== 2) return no("form が 2 ではありません");
  if (!isText(a.title, L.title)) return no("title");
  if (!isText(a.lead, L.lead)) return no("lead");
  if (a.pos !== undefined && !isText(a.pos, L.pos)) return no("pos");
  const posFig = a.posFig !== undefined ? readPosFig(a.posFig) : null;
  if (a.posFig !== undefined && (!posFig || a.pos === undefined)) return no("posFig");
  const n = a.nums;
  if (!isObj(n) || ![n.max, n.min, n.sun, n.rain].every(isNumOrNull) || typeof n.dry !== "boolean") return no("nums");
  const d = a.day;
  if (!isObj(d)) return no("day");
  if (!is24(d.sky, (x) => (LOOKBACK_SKIES as readonly unknown[]).includes(x))) return no("day.sky");
  if (!is24(d.temp, isNum) || !is24(d.rain, (x) => isNum(x) && x >= 0) || !is24(d.rad, (x) => isNum(x) && x >= 0)) return no("day.temp・day.rain・day.rad");
  if (d.temp0 !== undefined && !isNum(d.temp0)) return no("day.temp0");
  if (!Array.isArray(d.trace) || d.trace.length !== 24 || !d.trace.every((x) => typeof x === "boolean")) return no("day.trace");
  const f = a.find;
  if (!isObj(f) || !isText(f.h, L.findH) || !isTexts(f.p, L.findPs, L.findP) || f.p.length < 1) return no("find");
  const fig = readFig(f.fig);
  if (!fig) return no("find.fig");
  if (f.note !== undefined && !isText(f.note, L.note)) return no("find.note");
  if (!Array.isArray(a.flow) || a.flow.length < 1 || a.flow.length > L.flows || !a.flow.every((s) => isObj(s) && isText(s.h, L.flowH) && isText(s.p, L.flowP))) return no("flow");
  const forecast = a.forecast === undefined ? undefined : readForecast(a.forecast);
  if (forecast === null) return no("forecast");
  const prev = a.prev === undefined ? undefined : readPrev(a.prev);
  if (prev === null || (prev && (!isNum(n.max) || !isNum(n.min)))) return no("prev");
  const t = a.thinking;
  if (t !== undefined && !(isObj(t) && isText(t.q, L.thinkingQ) && [t.idea, t.against, t.unknown].every((x) => isText(x, L.thinking)))) return no("thinking");
  const sketch = isObj(t) && t.sketch !== undefined ? readSketch(t.sketch) : undefined;
  if (sketch === null) return no("thinking.sketch");
  const ahead = a.ahead === undefined ? undefined : readAhead(a.ahead);
  if (ahead === null) return no("ahead");
  if (a.after !== undefined && !isText(a.after, L.after)) return no("after");
  if (!isTexts(a.memo, L.memos, L.memo)) return no("memo");
  const got = a.data as Record<string, unknown> | null | undefined;
  if (got !== undefined && (!got || typeof got !== "object" || !LOOKBACK_DATA_STATES.every((k) => isTexts(got[k], 60, 40)))) return no("data");
  const by = a.by;
  if (by !== undefined && !(isObj(by) && isText(by.write, L.model) && isText(by.review, L.model) && (by.read === undefined || isText(by.read, L.model)))) return no("by");
  if (JSON.stringify(v).length > LOOKBACK_MAX_CHARS) return no("大きすぎます");
  const th = t as { q: string; idea: string; against: string; unknown: string } | undefined;
  // 知らない項目は捨てる（保存するのは、ここで決めた形だけ）。
  return {
    ok: true,
    article: {
      form: 2,
      title: a.title,
      lead: a.lead,
      ...(a.pos !== undefined ? { pos: a.pos as string } : {}),
      ...(posFig ? { posFig } : {}),
      nums: { max: n.max as number | null, min: n.min as number | null, sun: n.sun as number | null, rain: n.rain as number | null, dry: n.dry },
      day: { sky: d.sky as Hours<LookbackSky>, ...(d.temp0 !== undefined ? { temp0: d.temp0 as number } : {}), temp: d.temp as Hours<number>, rain: d.rain as Hours<number>, trace: d.trace as boolean[], rad: d.rad as Hours<number> },
      find: { h: f.h, p: f.p, fig, ...(f.note !== undefined ? { note: f.note as string } : {}) },
      flow: (a.flow as { h: string; p: string }[]).map((s) => ({ h: s.h, p: s.p })),
      ...(prev ? { prev } : {}),
      ...(forecast ? { forecast } : {}),
      ...(th ? { thinking: { q: th.q, idea: th.idea, against: th.against, unknown: th.unknown, ...(sketch ? { sketch } : {}) } } : {}),
      ...(ahead ? { ahead } : {}),
      ...(a.after !== undefined ? { after: a.after as string } : {}),
      memo: a.memo,
      ...(got ? { data: Object.fromEntries(LOOKBACK_DATA_STATES.map((k) => [k, got[k]])) as LookbackData } : {}),
      ...(by !== undefined ? { by: { write: (by as { write: string }).write, review: (by as { review: string }).review, ...((by as { read?: string }).read !== undefined ? { read: (by as { read: string }).read } : {}) } } : {}),
    },
  };
}
