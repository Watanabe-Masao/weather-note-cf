// 湿度の急変（wpe-37 S1 承認、wpe-38 S2-0）：研究の中だけの計算。通信しない。shared/wpe は書き換えない（採ったら S4 で本体に移す）。
// 定義は research/wpe-humidity/S1_意味の定義（案）.md（#807、外部レビュー最終審査 98 点・渡辺さん承認 12/5）。
//
// 時間：時刻は「その日の n 時（1〜24）」で、値はその正時の観測。期間を1本の毎時の並びにし、組は「終わりの時刻」の日に入れる。
//   始まりが前の日でもよい（dayLookbackH = w）。並びの先頭の前は借りない（承認の外にさかのぼらない：HS1-15）。
// 品質（K7）：元の文字に ) ] # × /// のある値、空欄・-- は使わない。範囲の外（0〜100 の外）は止める（S1 4章）。
// 3値（HS1-14）：A は両端の RH が使えれば判定。D は ①両端 ②向き（逆なら成り立たない）③いつもの値 M ④ずれ、の順。
// 丸め（HS1-17）：ΔRH は観測のまま（整数なら整数）。M は 0.01 で丸めて持ち、ΔRH − M も 0.01 で丸めて比べる。
import { columnMap, parseTable } from "../../worker/src/jma-tables";
import { type Access, daysBetween, type Day, isDate } from "../wpe-common/access";

export type Tri = true | false | null;

/** 1時刻の観測（品質で落としたあと）。 */
export interface Obs {
  date: string;
  n: number; // 1〜24
  rh: number | null;
  temp: number | null;
}

/** 元の文字に品質の印があるか（準正常・資料不足・疑問値・×・///・空欄・--）。 */
const flagged = (raw: string | null | undefined) => raw == null || /[)\]#×]|\/\/\/|^\s*$|^\s*--\s*$/u.test(raw);

/** 相対湿度（%）。印があれば null。0〜100 の外は止める（S1 4章：範囲の外は止めて報告）。 */
export function rhOf(raw: string | null | undefined): number | null {
  if (flagged(raw)) return null;
  const v = Number(raw!.trim());
  if (!Number.isFinite(v)) return null;
  if (v < 0 || v > 100) throw new Error(`相対湿度が 0〜100% の範囲の外：${raw}`);
  return v;
}

/** 気温（℃）。印があれば null。 */
export function tempOf(raw: string | null | undefined): number | null {
  if (flagged(raw)) return null;
  const v = Number(raw!.trim());
  return Number.isFinite(v) ? v : null;
}

export const round2 = (x: number) => Math.round(x * 100) / 100;

/** 実際の変化 ΔRH（パーセントポイント）。両端が使えなければ null（途中の時刻は見ない：HS1-14）。 */
export const delta = (a: Obs, b: Obs): number | null => (a.rh == null || b.rh == null ? null : round2(b.rh - a.rh));

/** 水の上の飽和水蒸気圧（hPa）。Magnus（WMO の係数 6.112・17.62・243.12、T は ℃、−45〜60℃）。0℃ 以下でも氷の上に切り替えない（HS1-11）。 */
export const esat = (T: number) => 6.112 * Math.exp((17.62 * T) / (243.12 + T));
/** 水蒸気圧 e（hPa、参考の特徴量）。気温が無ければ null（型の判定には響かない：H-T11）。 */
export const vaporPressure = (rh: number | null, T: number | null) => (rh == null || T == null ? null : (rh / 100) * esat(T));

/** 期間の日の一覧と、読み込んだ日（loadDays）から、1時間ごと・抜けなしの並びを作る。無い日・無い時刻は値 null。 */
export function obsSeries(days: ReadonlyMap<string, Day>, from: string, to: string): Obs[] {
  const out: Obs[] = [];
  for (const date of daysBetween(from, to)) {
    const d = days.get(date);
    const byN = new Map<number, Record<string, string | null>>();
    if (d?.fetch === "ok") for (const r of d.rows) byN.set(r.n, r.raw);
    for (let n = 1; n <= 24; n++) {
      const raw = byN.get(n);
      out.push({ date, n, rh: rhOf(raw?.humidity), temp: tempOf(raw?.temp) });
    }
  }
  return out;
}

// ---- いつもの変化 M（S1 2章、K9、HS1-15） -------------------------------------------------

export const K9 = 30;
/** M のかぎ：終わりの日の月・終わりの時刻・幅。月末の 24 時はその月（気温と同じ：HS1F-02）。 */
export const baseKey = (date: string, n: number, w: number) => `${date.slice(5, 7)}-${n}-${w}`;

const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/** 並びの中で、終わりが i の幅 w の組の始まり。並びの先頭の前は借りない。 */
const startOf = (i: number, w: number) => (i - w >= 0 ? i - w : null);

/**
 * M（同じ月・同じ終わりの時刻・同じ幅の ΔRH の中央値）を作る。**両端の日がどちらも `inBase` の組だけ**を使う
 * （調整の期間の外・K1 の比べるまとまりの値を混ぜない：HS1-15・H-T14）。標本が K9 に満たないかぎは null（推し量らない）。
 */
export function buildM(obs: Obs[], ws: number[], inBase: (date: string) => boolean): { table: Map<string, number | null>; counts: Map<string, number> } {
  const bucket = new Map<string, number[]>();
  for (const w of ws)
    obs.forEach((b, i) => {
      const s = startOf(i, w);
      if (s == null) return;
      const a = obs[s];
      if (!inBase(a.date) || !inBase(b.date)) return;
      const d = delta(a, b);
      if (d == null) return;
      const k = baseKey(b.date, b.n, w);
      (bucket.get(k) ?? (bucket.set(k, []), bucket.get(k)!)).push(d);
    });
  const table = new Map<string, number | null>();
  const counts = new Map<string, number>();
  for (const [k, v] of bucket) {
    counts.set(k, v.length);
    table.set(k, v.length >= K9 ? round2(median(v)) : null);
  }
  return { table, counts };
}

// ---- 型（S1 2章） ----------------------------------------------------------------------------

export interface HumDef {
  kind: "A" | "D";
  dir: "down" | "up";
  w: number; // 1・2・3 時間
  thr: number; // a・a′（A）、d・d′（D）。パーセントポイント
}

/** 1組の判定（3値、HS1-14）。`m` は D のいつもの変化（無ければ null）。 */
export function judgePair(def: HumDef, a: Obs, b: Obs, m?: number | null): Tri {
  const d = delta(a, b);
  if (d == null) return null; // ① 両端の観測が無い
  const s = def.dir === "down" ? -1 : 1;
  if (def.kind === "A") return s * d >= def.thr;
  if (!(s * d > 0)) return false; // ② 実際の向きが逆・0 なら、M が無くても成り立たない
  if (m == null) return null; // ③ いつもの値が無い
  return s * round2(d - m) >= def.thr; // ④ ずれと閾値
}

export interface At {
  date: string;
  n: number;
}
export interface RepA {
  start: At;
  end: At;
  delta: number;
}
export interface RepD extends RepA {
  m: number;
  dev: number;
}
export interface DayResult {
  tri: Tri;
  /** A：その向きにいちばん大きく変わった組（使える組の中から。同じ値ならいちばん早く終わる組）。 */
  repA?: RepA;
  /** D：その向きにいちばん大きくずれた組。**向きの条件を満たし M のある組だけ**から選び、4つの値を同じ組で持つ（HS1-02・HS1F-01）。 */
  repD?: RepD;
}

/** 日ごとの型の判定と代表の組。日の判定は「1つでも成り立てば成り立つ。無ければ、判定できない組があれば判定できない」（v4 K8）。 */
export function typeOfDays(obs: Obs[], def: HumDef, M?: ReadonlyMap<string, number | null>): Map<string, DayResult> {
  const s = def.dir === "down" ? -1 : 1;
  const acc = new Map<string, { states: Tri[]; repA?: RepA; repD?: RepD }>();
  obs.forEach((b, i) => {
    const e = acc.get(b.date) ?? (acc.set(b.date, { states: [] }), acc.get(b.date)!);
    const st = startOf(i, def.w);
    if (st == null) return void e.states.push(null); // 並びの先頭：前を借りない
    const a = obs[st];
    const m = def.kind === "D" ? (M?.get(baseKey(b.date, b.n, def.w)) ?? null) : undefined;
    e.states.push(judgePair(def, a, b, m));
    const d = delta(a, b);
    if (d == null) return;
    const at = (o: Obs): At => ({ date: o.date, n: o.n });
    // 同じ値なら先に見た（早く終わる）組を残す：厳しく大きいときだけ置き換える
    if (!e.repA || s * d > s * e.repA.delta) e.repA = { start: at(a), end: at(b), delta: d };
    if (def.kind === "D" && s * d > 0 && m != null) {
      const dev = round2(d - m);
      if (!e.repD || s * dev > s * e.repD.dev) e.repD = { start: at(a), end: at(b), delta: d, m, dev };
    }
  });
  const out = new Map<string, DayResult>();
  for (const [date, e] of acc) {
    const tri: Tri = e.states.some((x) => x === true) ? true : e.states.some((x) => x === null) ? null : false;
    out.set(date, { tri, ...(e.repA ? { repA: e.repA } : {}), ...(def.kind === "D" && e.repD ? { repD: e.repD } : {}) });
  }
  return out;
}

// ---- 取得の計画（S2：調整の期間だけ。H-T15） --------------------------------------------------

/** 研究の要素と、気象庁の時別の表の欄の名前（worker/src/jma-tables.ts）。 */
export const FIELDS = { humidity: "humidity", temp: "temp", rain: "rain", sun: "sun", wind: "wind" } as const;

/**
 * その年のファイルに取る日と、日ごとに取ってよい欄（要素）。年の先頭の変化のために前の年の 12/31 も入れるが、
 * どの日も研究の設定と段階（access）で許された要素だけ。許された要素が1つも無い日は取らない。その年の中に許された日が無い年は空。
 */
export function planYear(access: Access, year: number): Map<string, string[]> {
  const plan = new Map<string, string[]>();
  const from = `${year - 1}-12-31`;
  const to = `${year}-12-31`;
  if (!isDate(from) || !isDate(to)) throw new Error(`年の形が違う：${year}`);
  // その年の中に許された日が1日も無い年は取らない（前の年の 12/31 だけのために、評価の期間の年のファイルを作らない）
  if (!daysBetween(`${year}-01-01`, to).some((d) => Object.keys(FIELDS).some((el) => access.allowed(el, d)))) return plan;
  for (const date of daysBetween(from, to)) {
    const keys = Object.keys(FIELDS).filter((el) => access.allowed(el, date));
    if (keys.length) plan.set(date, keys);
  }
  return plan;
}

// ---- 表の見出しの確かめ（12/6 渡辺さん：列が無いことと、列はあるが空欄であることを分ける） -----------------

/** 気象庁の表の形式が違う（要る列が見出しに無い）。取得の失敗（null）にせず、取得を止める。 */
export class TableFormatError extends Error {}

/** 日別の表で、要素ごとに要る欄（K5・K6）。 */
export const DAILY: Record<string, string[]> = { humidity: ["humidity", "humidityMin"], temp: ["max", "min"], rain: ["rain"], sun: ["sun"], wind: ["windMax"] };

/**
 * 表の HTML から、`keys` の欄の元の文字を行ごとに取り出す。**保存の前に、要る欄の見出しがあるかを確かめ、無ければ止める**
 * （TableFormatError）。見出しがある欄の空欄・品質の印（`)` `]` `#` `×` `///`）は、元の文字のまま残す（読み方は loadDays のあと）。
 * 表の読み方そのものはアプリと同じ（worker/src/jma-tables.ts の columnMap・parseTable）。
 */
export function rowsWithColumns(html: string, hourly: boolean, keys: readonly string[], where: string): { n: number; raw: Record<string, string> }[] {
  const cols = columnMap(html, hourly);
  const lack = keys.filter((k) => !(k in cols) || cols[k] < 0);
  if (lack.length) throw new TableFormatError(`${where}：気象庁の表の形式が違う（見出しに ${lack.join("・")} の列が無い）。取得を止める`);
  return parseTable(html, hourly).map((r) => ({ n: r.n, raw: Object.fromEntries(keys.map((k) => [k, r.raw[k]])) }));
}
