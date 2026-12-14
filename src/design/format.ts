// How numbers, units, differences and dates are written — everywhere the same.
// Rules: docs/design-system.md, "数値と日付".
import { formatNumber, roundJma } from "../../shared/numbers";

/** Units as they are written (always after the number, small). */
export const UNIT = {
  temp: "℃",
  rain: "mm",
  snow: "cm",
  percent: "%",
  wind: "m/s",
  pressure: "hPa",
  radiation: "MJ/㎡",
  hours: "h",
} as const;

/**
 * Decimals per unit. One exception, on purpose: hourly radiation has two decimals because an hour's
 * value is small (0.5 MJ/㎡); the day's total keeps one.
 */
// 桁は量の定義から（気象庁の日の値・時の値の桁。12/12 渡辺さん：表とまとめで同じ差が違って出たので、比べの表・まとめ・文はこの 1 つの表だけを使う）。
// 湿度は 1%、気圧は 0.1 hPa、PM2.5・黄砂は µg/m³ の整数、視程は 0.1 km。
const DIGITS: Record<string, number> = { "℃": 1, 肌感: 1, mm: 1, cm: 1, "%": 0, "m/s": 1, hPa: 1, "MJ/㎡": 1, "W/㎡": 0, h: 1, 時間: 0, "µg/m³": 0, km: 1 };

/** 単位の表の単位（文の登録の見張りが、数と単位を文に埋める所を探すのに使う。test/quality/sentences.test.ts）。 */
export const DIGIT_UNITS: readonly string[] = Object.keys(DIGITS);

export const digitsOf = (unit: string, hourly = false) => (hourly && unit === "MJ/㎡" ? 2 : (DIGITS[unit] ?? 1));

/**
 * 気象の値でない量の表示の桁（量と用途ごと。12/7 渡辺さん・レビュー：単位だけでは決めきれないので名前で持つ。今の画面の桁をそのまま移した）。
 * 丸め方は shared/numbers.ts（formatNumber）。推定・計算・保存には元の値を使い、文字を作るところでだけ使う。
 * RPS の差・信頼区間など、ここに無い用途は別に扱う（一律にそろえない）。
 */
export const SHOW_DIGITS = {
  /** 太陽・月の高さ・方位のふつうの表示（°） */
  天体の角度: 0,
  /** 月の見かけの角直径の目盛り・読み上げ（°） */
  月の角直径: 2,
  月齢: 1,
  等級: 1,
  /** 月までの距離（万km） */
  月までの距離: 1,
  /** 学習の α */
  学習のα: 2,
  RPS: 3,
  対数損失: 2,
  /** 段階の尺度で示す偏り・平均のずれ */
  段階のずれ: 1,
} as const;

/** 気象の値でない量を、量と用途の名前で決めた桁の文字にする（有限でなければ「—」）。 */
export const showAs = (what: keyof typeof SHOW_DIGITS, v: number): string => formatNumber(v, SHOW_DIGITS[what]);

export const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

/** "19.7", "62", "1016" — or "—" when there is no value. */
export function formatValue(v: unknown, unit: string, hourly = false): string {
  const n = num(v);
  return n == null ? "—" : formatNumber(n, digitsOf(unit, hourly));
}

/** Hourly sunshine reads as minutes ("40分"); a day's sunshine as hours. */
export const sunshineMinutes = (h: number | null) => (h == null ? "—" : `${formatNumber(h * 60, 0)}分`);

/**
 * Difference a − b with its sign: "+1.2", "−0.4", "±0.0"; "" when either side is missing.
 * 差が 0 のときも桁をそろえる（1 桁なら ±0.0、整数なら ±0。12/12 渡辺さん：並べた数の小数点をそろえる）。
 * Digits follow the unit (or are given).
 */
export function signedDiff(a: unknown, b: unknown, unitOrDigits: string | number = 1): string {
  const x = num(a);
  const y = num(b);
  if (x == null || y == null) return "";
  const digits = typeof unitOrDigits === "number" ? unitOrDigits : digitsOf(unitOrDigits);
  // 画面用の差（数と単位の正本 N9）：表示の値どうしの差（それぞれを先に丸める）。画面の数が足し算で合う：
  // 22.14 と 21.36 は 22.1 と 21.3 の差 +0.8（丸める前の差 +0.78 の +0.8 とは別の量）。解析の差には使わない。
  const d = roundJma(roundJma(x, digits) - roundJma(y, digits), digits);
  return d === 0 ? `±${formatNumber(0, digits)}` : d > 0 ? `+${formatNumber(d, digits)}` : `−${formatNumber(-d, digits)}`;
}

const WEEKDAYS = ["日", "月", "火", "水", "木", "金", "土"];
export const weekdayOf = (d: string) => WEEKDAYS[new Date(d + "T00:00:00Z").getUTCDay()];

/** "11/9" — month and day without zero padding. */
export const monthDay = (d: string) => `${+d.slice(5, 7)}/${+d.slice(8)}`;

/**
 * "2026/11/9（月）": year when asked (a comparison day in another year, or a header),
 * weekday when asked. Never zero-padded.
 */
export function dateLabel(d: string, { year = false, weekday = true }: { year?: boolean; weekday?: boolean } = {}): string {
  return `${year ? `${d.slice(0, 4)}/` : ""}${monthDay(d)}${weekday ? `（${weekdayOf(d)}）` : ""}`;
}

/** The comparison day carries its year when it is in another year than the target day. */
export const needsYear = (d: string | null, target: string) => !!d && d.slice(0, 4) !== target.slice(0, 4);

/** A year in the short form: "’25" (U+2019, never a straight '). */
export const yearMark = (d: string) => `’${d.slice(2, 4)}`;

/**
 * The short form for narrow places — a column's head, the folded line, a sentence: "’25/11/10",
 * the year only when it is another year than `target`. The long form "2025/11/10（月）" (dateLabel
 * with year) is for headers and where a day is chosen.
 */
export const shortDay = (d: string, target: string, { weekday = false }: { weekday?: boolean } = {}) =>
  `${needsYear(d, target) ? `${yearMark(d)}/` : ""}${dateLabel(d, { weekday })}`;

/**
 * Round axis ticks: a step of 1, 2, 2.5 or 5 × 10ⁿ so labels read "10 / 15 / 20", never "16.8".
 * Returns the widened range and about `count` ticks inside it.
 */
export function niceTicks(lo: number, hi: number, count = 3): { lo: number; hi: number; ticks: number[] } {
  if (!(hi > lo)) hi = lo + 1;
  const raw = (hi - lo) / Math.max(1, count - 1);
  const mag = 10 ** Math.floor(Math.log10(raw));
  // 2.5 only where it stays a round label (0.25, 25, 250): at units it would read 1022.5.
  const steps = [1, 2, 2.5, 5, 10].map((m) => m * mag).filter((x) => mag !== 1 || Number.isInteger(x));
  const step = steps.find((x) => x >= raw) ?? 10 * mag;
  const a = Math.floor(lo / step) * step;
  const b = Math.ceil(hi / step) * step;
  const ticks: number[] = [];
  for (let t = a; t <= b + step / 1000; t += step) ticks.push(+t.toFixed(6));
  return { lo: a, hi: b, ticks };
}

/** Axis tick labels: whole numbers without decimals ("15", not "15.0"); halves keep one. */
export const tickLabel = (t: number) => (Number.isInteger(t) ? String(t) : t.toFixed(Math.abs(t) < 1 ? 2 : 1).replace(/0+$/, "").replace(/\.$/, ""));

/** Width (px) of a chart's y-axis column for these tick labels at the 10 px numeric font, with its gap. */
export const axisWidth = (labels: string[]) => Math.max(28, 10 + Math.max(0, ...labels.map((l) => l.length)) * 6.2);

/** The line's name: a shared start said once (気圧最高 / 気圧最低 → 気圧 最高/最低). */
export function lineLabel(labels: string[]): string {
  if (labels.length < 2) return labels[0] ?? "";
  let n = 0;
  while (n < labels[0].length && labels.every((l) => l[n] === labels[0][n])) n++;
  // Keep each remainder a word of two letters at least (気圧最 高/低 reads badly: 気圧 最高/最低).
  while (n > 0 && labels.some((l) => l.length - n < 2)) n--;
  if (n === 0 || labels.some((l) => l.length === n)) return labels.join("/");
  return `${labels[0].slice(0, n)} ${labels.map((l) => l.slice(n)).join("/")}`;
}

/**
 * The values on the one-line summary: those in the first one's unit, two at most (11/26, 渡辺さん 1案).
 * The line says its unit once and has room for two values a side, so a value in another unit
 * (空気の 視程 km beside PM2.5 µg/m³) or a third one stays in the full table.
 */
export const lineValues = <T extends { unit: string }>(rows: T[]): T[] => rows.filter((r) => r.unit === rows[0]?.unit).slice(0, 2);

/** "10時間41分" from minutes, rounded to the minute first (never 9時間60分). */
export function hoursMinutes(min: number): string {
  const m = Math.round(min);
  return `${Math.floor(m / 60)}時間${String(m % 60).padStart(2, "0")}分`;
}

/**
 * Words for a narrow column: where each phrase the readout shows may break (明るさの段・外に出たとき
 * ・空の言葉, shared/brightness.ts and shared/sky.ts), written out word by word — never found by a
 * pattern, which broke 薄暗い into 薄｜暗い and 青空 into 青｜空 (#151). Anything not listed is one
 * word (with word-break: keep-all it does not break unless it cannot fit at all).
 */
const PHRASE_BREAKS: Record<string, string> = {
  日差しの明るさ: "日差しの|明るさ",
  とても明るい: "とても|明るい",
  少しまぶしい: "少し|まぶしい",
  夕方の空: "夕方の|空",
  小雨の空: "小雨の|空",
  強い雨の空: "強い雨の|空",
  日の出前後の空: "日の出前後の|空",
  晴れ間のにわか雨: "晴れ間の|にわか雨",
  暗い曇り空: "暗い|曇り空",
  白い曇り空: "白い|曇り空",
  淡い青空: "淡い|青空",
  雲の多い青空: "雲の多い|青空",
  灰色の空: "灰色の|空",
  薄明の青: "薄明の|青",
};
export const phraseBreak = (v: string) => PHRASE_BREAKS[v]?.replace("|", "\u200b") ?? v;

/** 時刻（日本時間、「12/4 13:05」）。取得した時刻・新しい版を探した時刻など。 */
export function jstStamp(ms: number): string {
  const j = new Date(ms + 9 * 3_600_000).toISOString();
  return `${+j.slice(5, 7)}/${+j.slice(8, 10)} ${j.slice(11, 16)}`;
}
