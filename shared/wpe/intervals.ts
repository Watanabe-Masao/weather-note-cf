// 時間区間と関係（WPE M1a PR 3、設計 第3版 7章、設計審査 MD-01〜06・M1A-02〜05、2026-12-06）。
// 作るのは小さい純粋関数だけ（汎用の時間関係のエンジン・区間代数の全面導入・区間検索の構造は作らない：計画 7-1）。
//
// 区間の意味（MD-01）：
//   - accumulation：その区間の積算（例：17時の降水の値が表す 16:00〜17:00 の積算区間）。区間のすべての時刻に降っていたとは言わない。
//   - betweenObservations：始まりと終わりの時刻の観測値の間に、決めた変化の量が確かめられた区間。区間の中の経過や、実際に変化した時刻は決めない。
//   区間の重なりが成り立って確かめたのは「区間どうしの時間の関係」だけ。現象が実際に同時に起きたこと・原因は言わない（主張は overlaps）。
//
// 関係（MD-02）：区間は [start, end)。許す差は、A を基準にした B の範囲。
//   overlaps：正の長さの共通の時間がある（接するだけは不成立、含むは成立）。許す差があれば、A を広げて正の長さで重なれば by: tolerance で成立。
//             実際の共通の時間（common）は by: actual のときだけ返し、広げた区間を返さない。
//   precedes：A の終わり ≦ B の始まり（接するのは差 0 の先行）。許す差（afterH）を渡せば、差がそれ以下のときだけ。
//   follows ：A の始まり ≧ B の終わり。許す差（beforeH）を渡せば、差がそれ以下のときだけ。
//   負の差・NaN・無限・欠けた許す差・逆転した区間・読めない時刻（後ろに余計な文字・存在しない日付）は、入口で投げる（呼ぶ側の誤り）。
//   relateAll は総当たりの前に、関係・許す差・すべての候補を確かめる（候補が空でも：中間審査 MI-01）。時刻は grid.ts の strictMsOf だけで読む（MI-02）。
//
// 3値とすべての組（MD-03・04・06）：候補は「成立・不成立・不明（欠測で判定できなくなった候補の区間）」。組の答えは3値の論理の積
//   （どれかが不成立なら不成立、そうでなく不明があれば不明）。全体は、成り立つ組が1つでもあれば成立、無く不明が残れば不明、ほかは不成立。
//   これとは別に complete（不明の組が残らない＝成り立つ組をすべて見つけた）を持つ。単純な総当たり（1日〜数日の範囲）。
//   返すのは、成り立った組・不明の組・数。時間の離れた不成立の組は数だけ（M1A-05）。長い期間の高速化は M1b。
import { bandMismatch } from "./bands";
import { MS_H, strictMsOf } from "./grid";
import type { Series } from "./types";

export type SpanMeaning = "accumulation" | "betweenObservations";

/** 区間 [start, end)（ms、日本時間の壁時計を UTC として読んだ値：grid.ts の msOf と同じ）。 */
export interface TimeSpan {
  start: number;
  end: number;
  meaning: SpanMeaning;
}

/** 区間を作る（時刻の文字から）。読めない・存在しない日付・逆転・長さ 0 は投げる。 */
export function spanOf(start: string, end: string, meaning: SpanMeaning): TimeSpan {
  const s = { start: strictMsOf(start), end: strictMsOf(end), meaning };
  checkSpan(s);
  return s;
}

export function checkSpan(s: TimeSpan): void {
  if (!s || typeof s !== "object") throw new Error(`区間ではない（${String(s)}）`);
  if (!Number.isFinite(s.start) || !Number.isFinite(s.end)) throw new Error(`区間の時刻が読めない（${s.start}〜${s.end}）`);
  if (s.end <= s.start) throw new Error(`区間が逆転しているか長さが 0（${s.start}〜${s.end}）`);
  if (s.meaning !== "accumulation" && s.meaning !== "betweenObservations") throw new Error(`区間の意味が分からない（${String(s.meaning)}）`);
}

export type Relation = "overlaps" | "precedes" | "follows";

/** 許す差（時間）：A を基準にした B の範囲。beforeH＝A の始まりより前へ、afterH＝A の終わりより後へ。 */
export interface Tolerance {
  beforeH: number;
  afterH: number;
}

const RELATIONS: readonly Relation[] = ["overlaps", "precedes", "follows"];

function checkRelation(rel: Relation): void {
  if (!RELATIONS.includes(rel)) throw new Error(`関係が分からない（${String(rel)}）`);
}

/** 許す差：渡すなら beforeH・afterH の両方が 0 以上の有限の数（型によらず確かめる：中間審査 MI-01）。 */
function checkTolerance(t: Tolerance | undefined): void {
  if (t === undefined) return;
  if (t === null || typeof t !== "object") throw new Error(`許す差は { beforeH, afterH }（${String(t)}）`);
  for (const k of ["beforeH", "afterH"] as const) {
    const x = (t as unknown as Record<string, unknown>)[k];
    if (typeof x !== "number" || !Number.isFinite(x) || x < 0) throw new Error(`許す差 ${k} は 0 以上の数（${String(x)}）`);
  }
}

function checkCandidate(c: Candidate, side: string, i: number): void {
  if (!c || typeof c !== "object") throw new Error(`${side}[${i}]：候補ではない`);
  checkSpan(c.span);
  if (c.ok !== true && c.ok !== false && c.ok !== null) throw new Error(`${side}[${i}]：ok は true・false・null（${String(c.ok)}）`);
}

export interface Related {
  rel: Relation;
  ok: boolean;
  /** 実際の区間で成り立ったか、許す差で成り立ったか（成り立たないときは無い）。 */
  by?: "actual" | "tolerance";
  /** overlaps が実際の区間で成り立ったときの、実際の共通の時間。 */
  common?: { start: number; end: number };
  /** precedes・follows の差（時間）。 */
  gapH?: number;
}

/** 2つの区間の関係。 */
export function relate(a: TimeSpan, b: TimeSpan, rel: Relation, tol?: Tolerance): Related {
  checkRelation(rel);
  checkSpan(a);
  checkSpan(b);
  checkTolerance(tol);
  if (rel === "overlaps") {
    const s = Math.max(a.start, b.start);
    const e = Math.min(a.end, b.end);
    if (e > s) return { rel, ok: true, by: "actual", common: { start: s, end: e } };
    if (tol && (tol.beforeH > 0 || tol.afterH > 0)) {
      const ws = Math.max(a.start - tol.beforeH * MS_H, b.start);
      const we = Math.min(a.end + tol.afterH * MS_H, b.end);
      if (we > ws) return { rel, ok: true, by: "tolerance" };
    }
    return { rel, ok: false };
  }
  if (rel === "precedes") {
    if (a.end > b.start) return { rel, ok: false };
    const gapH = (b.start - a.end) / MS_H;
    return tol && gapH > tol.afterH ? { rel, ok: false, gapH } : { rel, ok: true, by: "actual", gapH };
  }
  if (rel === "follows") {
    if (a.start < b.end) return { rel, ok: false };
    const gapH = (a.start - b.end) / MS_H;
    return tol && gapH > tol.beforeH ? { rel, ok: false, gapH } : { rel, ok: true, by: "actual", gapH };
  }
  throw new Error(`関係が分からない（${String(rel)}）`);
}

/** 候補：条件を満たした区間（ok true）・満たさない区間（false）・欠測で判定できなくなった候補の区間（null と理由）。 */
export interface Candidate {
  span: TimeSpan;
  ok: boolean | null;
  why?: string;
}

/** 3値の論理の積（Kleene）：どれかが false なら false、そうでなく null があれば null、ほかは true。 */
export function and3(...xs: (boolean | null)[]): boolean | null {
  if (xs.some((x) => x === false)) return false;
  if (xs.some((x) => x === null)) return null;
  return true;
}

export interface Pair {
  /** as・bs の中の番号。 */
  a: number;
  b: number;
  ok: boolean | null;
  related: Related;
  why?: string;
}

export interface RelateAll {
  /** 全体の答え：成り立つ組が1つでもあれば match、無く不明が残れば unknown、ほかは no。 */
  state: "match" | "no" | "unknown";
  /** 不明の組が残らない（成り立つ組をすべて見つけた）。state が match でも false になりうる。 */
  complete: boolean;
  matches: Pair[];
  unknown: Pair[];
  counts: { a: number; b: number; pairs: number; matches: number; unknown: number; no: number };
}

/** 候補のすべての組の関係（単純な総当たり）。 */
export function relateAll(as: readonly Candidate[], bs: readonly Candidate[], rel: Relation, tol?: Tolerance): RelateAll {
  // 入口の検査は、総当たりの前に1回。候補が空でも、不正な呼び出しを気象の「不成立」として返さない（中間審査 MI-01）。
  checkRelation(rel);
  checkTolerance(tol);
  if (!Array.isArray(as) || !Array.isArray(bs)) throw new Error("候補は配列で渡す");
  as.forEach((c, i) => checkCandidate(c, "as", i));
  bs.forEach((c, i) => checkCandidate(c, "bs", i));
  const matches: Pair[] = [];
  const unknown: Pair[] = [];
  let no = 0;
  as.forEach((ca, i) =>
    bs.forEach((cb, j) => {
      const related = relate(ca.span, cb.span, rel, tol);
      const ok = and3(ca.ok, cb.ok, related.ok);
      const why = [ca.ok === null ? ca.why : undefined, cb.ok === null ? cb.why : undefined].filter(Boolean).join("・") || undefined;
      if (ok === true) matches.push({ a: i, b: j, ok, related });
      else if (ok === null) unknown.push({ a: i, b: j, ok, related, ...(why ? { why } : {}) });
      else no += 1;
    }),
  );
  const state = matches.length ? "match" : unknown.length ? "unknown" : "no";
  return {
    state,
    complete: unknown.length === 0,
    matches,
    unknown,
    counts: { a: as.length, b: bs.length, pairs: as.length * bs.length, matches: matches.length, unknown: unknown.length, no },
  };
}

/**
 * 解析の共通の条件（MD-05）：地点・観測か予報か・asOf・区切り・対象の期間・入力の期間を、系列の組から1つにまとめる。
 * そろわなければ投げる（呼ぶ側の誤り）。対象の期間（判定する日）と、入力の期間（変化を求めるために前の日から借りる分を含む）を分ける。
 * 由来（地点など）は区間ごとに複製せず、ここと Evidence から参照する。
 */
export interface AnalysisFrame {
  where: string;
  origin: NonNullable<Series["origin"]>;
  asOf?: string;
  band?: string;
  target: { from: string; to: string };
  input: { from: string; to: string };
}

export function analysisFrame(series: Readonly<Record<string, Series>>, target: { from: string; to: string }, who = "解析"): AnalysisFrame {
  const all = Object.entries(series);
  if (!all.length) throw new Error(`${who}：系列が無い`);
  const one = <T>(f: (s: Series) => T | undefined, what: string, need = true): T | undefined => {
    const xs = all.map(([, s]) => f(s));
    if (need && xs.some((x) => x === undefined || x === "")) throw new Error(`${who}：${what}が無い系列がある（${all.filter(([, s]) => f(s) === undefined).map(([k]) => k).join("・")}）`);
    if (new Set(xs).size > 1) throw new Error(`${who}：系列の${what}がそろっていない（${[...new Set(xs)].join("・")}）`);
    return xs[0];
  };
  const where = one((s) => s.where, "地点")!;
  const origin = one((s) => s.origin, "観測・予報の別")!;
  const asOf = one((s) => s.asOf?.cutoff, "受け取った時点（asOf）", origin === "fc");
  const band = bandMismatch(all.map(([, s]) => s));
  if (band) throw new Error(`${who}：${band}`);
  // 区切りの本当の境目（その日の 0:00 からの分）・端に寄せたかも同じか（中間審査 MI-04：同じ区切りの名前でも、境目が違えば合わせない）
  const edges = new Set(all.map(([, s]) => (s.band ? JSON.stringify([s.band.fromMin, s.band.toMin, s.band.snapped === true]) : "")));
  if (edges.size > 1) throw new Error(`${who}：系列の区切りの本当の境目がそろっていない（${[...edges].join("・")}）`);
  // 対象の期間も入力の系列の期間も、区間と同じ厳しい読み方で（中間審査 MI-02）
  const read = (t: string, what: string) => {
    try {
      return strictMsOf(t);
    } catch {
      throw new Error(`${who}：${what}の時刻が読めない（${String(t)}）`);
    }
  };
  const tf = read(target.from, "対象の期間");
  const tt = read(target.to, "対象の期間");
  if (tt <= tf) throw new Error(`${who}：対象の期間が読めないか逆転（${target.from}〜${target.to}）`);
  let from = Number.POSITIVE_INFINITY;
  let to = Number.NEGATIVE_INFINITY;
  for (const [k, s] of all) {
    if (!s.frame) throw new Error(`${who}：${k} に期間（frame）が無い`);
    const f = read(s.frame.from, `${k} の期間`);
    const t = read(s.frame.to, `${k} の期間`);
    if (t <= f) throw new Error(`${who}：${k} の期間が逆転（${s.frame.from}〜${s.frame.to}）`);
    if (!(f <= tf && t >= tt)) throw new Error(`${who}：${k} の期間（${s.frame.from}〜${s.frame.to}）が対象の期間（${target.from}〜${target.to}）を覆っていない`);
    from = Math.min(from, f);
    to = Math.max(to, t);
  }
  const bandName = all[0][1].band ? `${all[0][1].band.set}:${all[0][1].band.id}` : undefined;
  return {
    where,
    origin,
    ...(asOf ? { asOf } : {}),
    ...(bandName ? { band: bandName } : {}),
    target: { ...target },
    input: { from: new Date(from).toISOString().slice(0, 16), to: new Date(to).toISOString().slice(0, 16) },
  };
}
