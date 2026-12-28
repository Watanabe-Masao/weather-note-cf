// Reads the JMA past-weather tables (www.data.jma.go.jp/obd/stats/etrn).
// Daily tables: one page per month. Hourly tables: one page per day.

import type { Quality, Station, WeatherRow } from "../../shared/types";
import { isKnownCell } from "../../shared/jmaCell";
import { SourceError } from "./errors";

const text = (s: string): string =>
  s
    .replace(/<img[^>]*alt=["']([^"']*)["'][^>]*>/gi, "$1")
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;|&#160;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, "")
    .trim();

const TEXT_KEY = /Weather|weather|direction/;
// "--" means the phenomenon did not occur: no rain, no sunshine, no snow. It can carry a quality mark like a number does
// ("--)": nothing occurred, with a tolerable part of the day's data missing), and is then 0 with that quality.
// 気象庁「値欄の記号の説明」（www.data.jma.go.jp/stats/data/mdrr/man/remark.html）。
const ZERO_WHEN_DASH = new Set(["rain", "rainHour", "sun", "snow", "snowDepth"]);
/**
 * 見出しの単位（括弧の中）の期待（M6 試験 B-08）。見出しに単位が書かれていて、これと違えば、その列は読まない（気温・降水量なら表を断る）。
 * 契約（shared/wpe/vars.ts）に変数がある欄は、変数の単位と同じであることを試験（test/wpe/m6-format.test.ts）で確かめる。
 */
export const HEAD_UNIT: Record<string, string> = {
  temp: "℃", max: "℃", min: "℃", dew: "℃",
  rain: "mm", rainHour: "mm",
  humidity: "%", humidityMin: "%",
  wind: "m/s", windMax: "m/s", gust: "m/s",
  sun: "h", radiation: "MJ/㎡", pressure: "hPa",
  snow: "cm", snowDepth: "cm", visibility: "km",
};
const unitOf = (label: string): string | null => label.replace(/[（]/g, "(").replace(/[）]/g, ")").match(/\(([^)]*)\)/)?.[1]?.replace(/％/g, "%") ?? null;

// Hourly columns that are blank by design (no sun at night; snow only noted when it is observed).
const NIGHT_BLANK = new Set(["sun", "radiation", "snow", "snowDepth"]);

export interface ParsedRow {
  n: number;
  raw: Record<string, string>;
  quality: Record<string, Quality>;
  unpublished: string[];
  [field: string]: unknown;
}

/** 平均気温か降水量の列が見つからないときの断りの文。点検（dailyGaps.ts）が、取得の記録から「読めなかった月」を見分けるのにも使う。 */
export const TABLE_CHANGED = "気象庁の表の形式が変わりました。列の対応を確認する必要があります。";

/** Parse the "tablefix1" table of a daily or hourly page into rows keyed by day / hour. */
/**
 * 数の1マスの読み方（値と品質）。表の読み取りと、研究の照らし合わせ（research/wpe-phase3/port.ts、WPE 外部レビュー R3-06）が同じ関数を使う。
 * 疑問値の # は品質にしない（2026-12-03 案A：印だけ。使うかは使い道ごと：shared/availability.ts の isDoubtful）。
 */
export function numericCell(raw: string, key: string): { value: number | null; quality: Quality } {
  // 知っている書き方だけを読む（M6 試験 B-06、engineering-principles 8章「知らないものは既定で通さない」）：数に、品質の印
  // （) 準正常・] 資料不足・# 疑問値）が付いたもの、または記号だけのマス（空欄・×・///・--。印が付くこともある：--) は日別の表にある）。それ以外の文字が付いたマス
  // （例：11.6&）は、表の書き方が変わった合図なので、値として使わない（品質は欠測と同じ扱い、元の文字は raw に残る）。
  if (!isKnownCell(raw)) return { value: null, quality: "missing" };
  const num = raw.startsWith("--") && ZERO_WHEN_DASH.has(key) ? 0 : parseFloat(raw);
  const value = Number.isFinite(num) ? num : null;
  const quality: Quality = raw.includes("]") ? "insufficient" : raw.includes(")") ? "partial" : raw === "--" ? "none" : value == null ? "missing" : "normal";
  return { value, quality };
}

function readTable(html: string, hourly: boolean): { rows: string[]; map: Record<string, number> } {
  const table = html.match(/<table[^>]*id=['"]tablefix1['"][^>]*>([\s\S]*?)<\/table>/i)?.[1];
  if (!table) throw new SourceError("気象庁の表を読み取れませんでした。時間をおいて再取得してください。");
  const rows = [...table.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi)].map((x) => x[1]);
  const heads = rows.filter((x) => /<th\b/i.test(x));

  // Expand rowspan/colspan headers into one label per column.
  const grid: string[][] = Array.from({ length: heads.length }, () => []);
  heads.forEach((r, y) => {
    let x = 0;
    for (const c of r.matchAll(/<th\b([^>]*)>([\s\S]*?)<\/th>/gi)) {
      while (grid[y][x] != null) x++;
      const rs = +(c[1].match(/rowspan=['"]?(\d+)/)?.[1] ?? 1);
      const cs = +(c[1].match(/colspan=['"]?(\d+)/)?.[1] ?? 1);
      for (let dy = 0; dy < rs && y + dy < grid.length; dy++)
        for (let dx = 0; dx < cs; dx++) grid[y + dy][x + dx] = text(c[2]);
      x += cs;
    }
  });
  const width = Math.max(...grid.map((x) => x.length));
  const labels = Array.from({ length: width }, (_, i) => [...new Set(grid.map((r) => r[i] ?? ""))].join(" "));
  // 見出しで列を探す。合う列が 2 つ以上あれば、どちらか決めずに「列なし」にする（M6 試験 B-07：まぎらわしい新しい列を取り違えない）。
  const find = (...rs: RegExp[]) => {
    const hits = labels.flatMap((l, i) => (rs.every((r) => r.test(l)) ? [i] : []));
    return hits.length === 1 ? hits[0] : -1;
  };

  const map: Record<string, number> = hourly
    ? {
        temp: find(/気温/),
        rain: find(/降水/),
        humidity: find(/湿度/),
        wind: find(/風速/, /風速$/),
        sun: find(/日照/),
        pressure: find(/気圧/, /海面/),
        dew: find(/露点/),
        radiation: find(/日射/),
        snow: find(/降雪/),
        snowDepth: find(/積雪/),
        direction: find(/風向/, /風向$/),
        weather: find(/^天気/),
        // 視程（km）：官署だけの列。高知は2020年2月から自動の視程計（KC-04）。上限はおよそ 20 km。
        visibility: find(/視程/),
      }
    : {
        temp: find(/気温/, /平均/),
        max: find(/気温/, /最高/),
        min: find(/気温/, /最低/),
        rain: find(/降水/, /合計/),
        humidity: find(/湿度/, /平均/),
        humidityMin: find(/湿度/, /最小/),
        wind: find(/風向・風速/, /平均/),
        windMax: find(/最大風速/, /風速$/),
        gust: find(/最大瞬間風速/, /風速$/),
        sun: find(/日照/),
        pressure: find(/気圧/, /海面/),
        rainHour: find(/降水/, /1時間/),
        snow: find(/降雪/),
        snowDepth: find(/最深積雪/),
        dayWeather: find(/天気概況/, /昼/),
        nightWeather: find(/天気概況/, /夜/),
      };
  // 見出しの単位が期待と違う列は読まない（列なし）。気温・降水量は parseTable が表を断る。
  for (const [key, i] of Object.entries(map)) {
    const want = HEAD_UNIT[key];
    const got = i >= 0 ? unitOf(labels[i]) : null;
    if (want && got != null && got !== want) map[key] = -1;
  }
  return { rows, map };
}

/**
 * 表の見出しから、欄の名前 → 列の番号（見つからなければ −1）。parseTable と、研究の取得の見出しの確かめ
 * （research/wpe-humidity/fetch.ts：列が無いことと、列はあるが空欄であることを分ける）が同じ関数を使う。
 */
export function columnMap(html: string, hourly = false): Record<string, number> {
  return readTable(html, hourly).map;
}

export function parseTable(html: string, hourly = false): ParsedRow[] {
  const { rows, map } = readTable(html, hourly);
  if (map.temp < 0 || map.rain < 0)
    throw new SourceError(TABLE_CHANGED);

  const out: ParsedRow[] = [];
  for (const r of rows) {
    if (/<th\b/i.test(r)) continue;
    const cells = [...r.matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map((c) => text(c[1]));
    const n = +cells[0];
    if (!Number.isInteger(n) || n < 1 || n > (hourly ? 24 : 31)) continue;
    const row: ParsedRow = { n, raw: {}, quality: {}, unpublished: [], columns: Object.entries(map).filter(([k, i]) => i >= 0 && !TEXT_KEY.test(k)).map(([k]) => k) };
    for (const [key, i] of Object.entries(map)) {
      const raw = i < 0 ? "" : cells[i] ?? "";
      row.raw[key] = raw;
      if (TEXT_KEY.test(key)) {
        row[key] = /^(|×|\/\/\/|--)$/u.test(raw) ? null : raw;
        continue;
      }
      // Hourly sunshine and radiation are blank at night by design, not unpublished.
      if (i >= 0 && raw === "" && !(hourly && NIGHT_BLANK.has(key))) row.unpublished.push(key);
      const cell = numericCell(raw, key);
      row[key] = cell.value;
      row.quality[key] = cell.quality;
    }
    out.push(row);
  }
  return out;
}

/** 終わった 1 日の、1 時間ごとの表。1〜24 時の行が 1 つずつ、順に並んでいなければ断る（数だけを見ると、同じ時刻が 2 つで 1 つ抜けた表が通る）。 */
export function parseFullDay(html: string): ParsedRow[] {
  const rows = parseTable(html, true);
  if (rows.length !== 24) throw new Error(`1時間ごとの行が ${rows.length}（24 のはず）`);
  const odd = rows.find((r, i) => r.n !== i + 1);
  if (odd) throw new Error(`1時間ごとの時刻の並びが違う（${odd.n}時）`);
  return rows;
}

export function tableUrl(station: Station, year: number, month: number, day?: number): string {
  const kind = day ? "hourly" : "daily";
  return (
    `https://www.data.jma.go.jp/obd/stats/etrn/view/${kind}_s1.php?` +
    `prec_no=${station.precNo}&block_no=${station.blockNo}&year=${year}&month=${month}&day=${day ?? ""}&view=`
  );
}

const pad = (n: number) => String(n).padStart(2, "0");

/** 10 分ごとの表（気象台の頁）の列。 */
export const TEN_KEYS = ["pressureLocal", "pressure", "rain", "temp", "humidity", "wind", "direction", "gust", "gustDirection", "sunMin"] as const;
export type TenKey = (typeof TEN_KEYS)[number];
type TenDirKey = "direction" | "gustDirection";
export interface TenTableRow extends Record<Exclude<TenKey, TenDirKey>, number | null>, Record<TenDirKey, string | null> {
  /** その 10 分の終わり（00:10〜24:00）。 */
  time: string;
  /** マスの元の字。 */
  raw: Record<TenKey, string>;
  quality: Record<Exclude<TenKey, TenDirKey>, Quality>;
}
const TEN_ROWS = 144;
const TEN_HEAD = "時分,気圧(hPa),降水量(mm),気温(℃),相対湿度(％),風向・風速(m/s),日照時間(分),現地,海面,平均,風向,最大瞬間,風向";
const tenText = (s: string) => s.replace(/<[^>]*>|&nbsp;|&#160;/g, "").trim();
/**
 * 10 分ごとの表の読み方は、ここだけ（計算して保存する値・倉庫の棚・記事の材料が使う。前は 2 か所に別に書いてあり、「24.3 )」を片方だけが欠けにした、2026-12-28）。
 * 見出しが知っている形でない表と、時刻が 00:10〜24:00 の順にそろわない表は断る（読む側は、並びの何番目かを時刻として使う）。
 * 資料不足（]）の値も入れるので、使うかは quality を見て、使い道ごとに決める。
 */
export function parseTenTable(html: string): TenTableRow[] {
  const rows = [...html.slice(html.indexOf("data2_s")).matchAll(/<tr[\s\S]*?<\/tr>/g)].map((r) => [...r[0].matchAll(/<t[hd]\b[^>]*>([\s\S]*?)<\/t[hd]>/g)].map((c) => tenText(c[1])));
  if (rows.slice(0, 2).flat().join() !== TEN_HEAD) throw new Error("10分ごとの表の見出しが変わった");
  const out = rows.filter((r) => /^\d\d:\d\d$/.test(r[0]) && r.length === TEN_KEYS.length + 1).map((r) => {
    const row = { time: r[0], raw: {}, quality: {} } as TenTableRow;
    TEN_KEYS.forEach((k, i) => {
      const raw = (row.raw[k] = r[i + 1]);
      if (k === "direction" || k === "gustDirection") row[k] = raw || null;
      // 印の前の空白だけを取る（この表は「24.3 )」と書く）。日照の空欄は夜（値なし）。日照は、numericCell の欄の名前（sun）で「--」を 0 と読む。
      else ({ value: row[k], quality: row.quality[k] } = numericCell(raw.replace(/\s+(?=[)\]#])/g, ""), k === "sunMin" ? "sun" : k));
    });
    return row;
  });
  if (out.length !== TEN_ROWS) throw new Error(`10分ごとの行が ${out.length}（${TEN_ROWS} のはず）`);
  const off = out.find((r, i) => r.time !== `${pad(Math.floor((i + 1) / 6))}:${(i + 1) % 6}0`);
  if (off) throw new Error(`10分ごとの時刻の並びが違う（${off.time}）`);
  return out;
}

export async function fetchDailyMonth(station: Station, month: string, today: string, signal?: AbortSignal) {
  const [y, m] = month.split("-").map(Number);
  const source = tableUrl(station, y, m);
  const r = await fetch(source, { signal: signal ?? AbortSignal.timeout(25_000) });
  if (!r.ok) throw new SourceError(`気象庁への接続に失敗しました（${r.status}）。`);
  const rows: WeatherRow[] = parseTable(await r.text())
    .map((row) => ({ ...row, date: `${y}-${pad(m)}-${pad(row.n)}`, type: "actual" as const, provider: "JMA" }))
    .filter((row) => row.date < today);
  return { rows, source };
}

export async function fetchHourlyDay(station: Station, day: string, signal?: AbortSignal) {
  const [y, m, d] = day.split("-").map(Number);
  const source = tableUrl(station, y, m, d);
  const r = await fetch(source, { signal: signal ?? AbortSignal.timeout(25_000) });
  if (!r.ok) throw new SourceError(`気象庁への接続に失敗しました（${r.status}）。`);
  const rows: WeatherRow[] = parseTable(await r.text(), true).map((row) => ({
    ...row,
    date: day,
    type: "actual" as const,
    provider: "JMA",
  }));
  return { rows, source };
}
