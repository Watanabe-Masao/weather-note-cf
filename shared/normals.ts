// 平年値（2026-11-30）：気象庁の「平年値（日ごとの値）」（過去の気象データ検索、統計期間 1991〜2020年）を地点ごとに読む。
//
// 月・年の概要は「前年と比べて」だけだった。平年と比べると、今年が変わっているのか、去年が変わっていたのかが分かる（渡辺さん 11/30）。
// 日ごとの平年値を持つのは、途中の月（11/1〜11/29）や選んだ日だけでも、同じ日々どうしで比べるため：
//   気温（平均・最高・最低）＝ その日々の平年値の平均、 雨・日照 ＝ その日々の平年値の合計。
// 読めない物は推測しない：列の見出しが見つからない・日の数が月と合わない ときは problems に書いて、その月は入れない。
// 「@」（参考値）や「)」「]」の付いた値は、数字だけ読む（平年差に使えない参考値の列＝雲量は読まない）。
// 出典：気象庁（過去の気象データ検索 平年値）。
import type { Station } from "./types";

export const NORMALS_PARSER = 1;

export interface DayNormal {
  /** "11-01"（2/29 も持つ） */
  md: string;
  rain: number | null;
  temp: number | null;
  max: number | null;
  min: number | null;
  sun: number | null;
}

export interface NormalsResponse {
  v: 1;
  station: string;
  supported: boolean;
  /** 統計期間（"1991〜2020"）。読めていなければ null。 */
  period?: string | null;
  days?: DayNormal[];
}

export const normalsUrl = (station: Pick<Station, "precNo" | "blockNo">, month: number) =>
  `https://www.data.jma.go.jp/stats/etrn/view/nml_sfc_d.php?prec_no=${station.precNo}&block_no=${station.blockNo}&year=&month=${month}&day=&view=`;

const DAYS_IN = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const pad = (n: number) => String(n).padStart(2, "0");

const text = (s: string): string =>
  s
    .replace(/<[^>]*>/g, "")
    .replace(/&nbsp;|&#160;/g, " ")
    .replace(/\s+/g, "")
    .trim();

/** 値の読み取り：数字だけ（付いている印は外す）。「---」・空・「×」は null（値なし）。 */
const value = (s: string): number | null => {
  const m = /^-?\d+(?:\.\d+)?/.exec(s.replace(/^[^\d-]+/, ""));
  if (!m || /^-+$/.test(s)) return null;
  const v = Number(m[0]);
  return Number.isFinite(v) ? v : null;
};

const COLS: [keyof Omit<DayNormal, "md">, RegExp][] = [
  ["rain", /降水量/],
  ["temp", /平均気温|気温.*平均/],
  ["max", /最高気温|気温.*最高/],
  ["min", /最低気温|気温.*最低/],
  ["sun", /日照時間/],
];

/** 1か月分のページを読む。 */
export function parseNormalsPage(html: string, month: number): { period: string | null; days: DayNormal[]; problems: string[] } {
  const p = /統計期間[\s\S]{0,400}?(\d{4})\s*[～〜~\-－]\s*(\d{4})/.exec(html.replace(/<[^>]*>/g, " "));
  const period = p ? `${p[1]}〜${p[2]}` : null;
  const problems: string[] = [];
  for (const t of html.matchAll(/<table\b[^>]*>([\s\S]*?)<\/table>/gi)) {
    const rows = [...t[1].matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].map((x) => [...x[1].matchAll(/<t[hd]\b([^>]*)>([\s\S]*?)<\/t[hd]>/gi)].map((c) => ({ attr: c[1], text: text(c[2]) })));
    const isDay = (r: { text: string }[]) => r.length >= 4 && /^\d{1,2}日?$/.test(r[0].text);
    const first = rows.findIndex(isDay);
    if (first < 1) continue;
    // 見出し（日の行より前）：rowspan・colspan を広げて、列ごとの見出しにする。
    const heads = rows.slice(0, first).filter((r) => r.length > 0 && !/^(統計期間|資料年数)$/.test(r[0].text));
    const grid: string[][] = heads.map(() => []);
    heads.forEach((r, y) => {
      let x = 0;
      for (const c of r) {
        while (grid[y][x] != null) x++;
        const rs = +(/rowspan=['"]?(\d+)/.exec(c.attr)?.[1] ?? 1);
        const cs = +(/colspan=['"]?(\d+)/.exec(c.attr)?.[1] ?? 1);
        for (let dy = 0; dy < rs && y + dy < grid.length; dy++) for (let dx = 0; dx < cs; dx++) grid[y + dy][x + dx] = c.text;
        x += cs;
      }
    });
    const width = Math.max(0, ...grid.map((g) => g.length));
    const labels = Array.from({ length: width }, (_, i) => [...new Set(grid.map((g) => g[i] ?? ""))].join(" "));
    const at = Object.fromEntries(COLS.map(([k, re]) => [k, labels.findIndex((l) => re.test(l))])) as Record<keyof Omit<DayNormal, "md">, number>;
    if (!/降水量/.test(labels.join(" ")) || !/気温/.test(labels.join(" "))) continue; // 別の表
    const lost = COLS.filter(([k]) => at[k] < 0).map(([k]) => k);
    if (lost.length) {
      problems.push(`列の見出しが見つからない：${lost.join("・")}`);
      return { period, days: [], problems };
    }
    const days: DayNormal[] = [];
    for (const r of rows.slice(first)) {
      if (!isDay(r)) continue;
      const d = parseInt(r[0].text, 10);
      const cell = (k: keyof Omit<DayNormal, "md">) => (r[at[k]] ? value(r[at[k]].text) : null);
      days.push({ md: `${pad(month)}-${pad(d)}`, rain: cell("rain"), temp: cell("temp"), max: cell("max"), min: cell("min"), sun: cell("sun") });
    }
    if (days.length !== DAYS_IN[month - 1]) problems.push(`日の数が合わない：${days.length}日（${month}月は${DAYS_IN[month - 1]}日）`);
    // ありえない値は読み違い（列がずれた）とみなす：最高 ≥ 平均 ≥ 最低、気温は −40〜45℃、雨・日照は 0 以上。
    const bad = days.filter((x) => x.temp == null || x.max == null || x.min == null || x.max < x.temp || x.temp < x.min || x.max > 45 || x.min < -40 || (x.rain ?? 0) < 0 || (x.sun ?? 0) < 0 || (x.sun ?? 0) > 16);
    if (bad.length) problems.push(`値が読めない・ありえない日：${bad.length}日（${bad[0].md} ほか）`);
    return { period, days: problems.length ? [] : days, problems };
  }
  return { period, days: [], problems: ["平年値の表が見つからない"] };
}

export interface NormalOver {
  temp: number | null;
  max: number | null;
  min: number | null;
  rain: number | null;
  sun: number | null;
  /** 平年値のあった日の数（比べた日の数）。 */
  n: number;
}

/**
 * 日々（"2026-11-01" …）の平年：気温は日ごとの平年値の平均、雨・日照は合計。
 * 1日でも平年値の無い日があれば、その項目は null（一部だけで「平年」と言わない）。
 */
export function normalOver(normals: ReadonlyMap<string, DayNormal>, days: readonly string[]): NormalOver {
  const rows = days.map((d) => normals.get(d.slice(5)) ?? null);
  const all = (k: keyof Omit<DayNormal, "md">) => {
    const vs = rows.map((r) => r?.[k] ?? null);
    return vs.length > 0 && vs.every((v): v is number => v != null) ? (vs as number[]) : null;
  };
  const mean = (vs: number[] | null) => (vs ? +(vs.reduce((a, v) => a + v, 0) / vs.length).toFixed(2) : null);
  const sum = (vs: number[] | null) => (vs ? +vs.reduce((a, v) => a + v, 0).toFixed(1) : null);
  return { temp: mean(all("temp")), max: mean(all("max")), min: mean(all("min")), rain: sum(all("rain")), sun: sum(all("sun")), n: rows.filter(Boolean).length };
}

/**
 * 平年と比べた1行（11/30）：上の1文は前年同曜日との比べなので、それだけだと「雨は多め」が、平年よりずっと少ない月でも出る。
 * 境目は前年との比べと同じ。気象庁の階級（平年並）とは別物なので、「平年並」とは書かず「ほぼ同じ」と書く。
 */
export function normalLean(a: { temp: number | null; rain: number | null; sun: number | null }, n: { temp: number | null; rain: number | null; sun: number | null }, th: { temp: number; rain: (normal: number) => number; sun: number }): string[] {
  const out: string[] = [];
  if (a.temp != null && n.temp != null) out.push(Math.abs(a.temp - n.temp) < th.temp ? "気温はほぼ同じ" : a.temp > n.temp ? "気温は高め" : "気温は低め");
  if (a.rain != null && n.rain != null) out.push(Math.abs(a.rain - n.rain) < th.rain(n.rain) ? "雨は同じくらい" : a.rain > n.rain ? "雨は多め" : "雨は少なめ");
  if (a.sun != null && n.sun != null && n.sun > 0) out.push(a.sun / n.sun > 1 + th.sun ? "日差しは多め" : a.sun / n.sun < 1 - th.sun ? "日差しは少なめ" : "日差しは同じくらい");
  return out;
}

