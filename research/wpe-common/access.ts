// WPE の型の研究の、期間とデータ利用の制御（docs/wpe-research-rules.md 3章、v4）。
// Phase 3 の外部レビュー R3-10（承認の印が存在だけで、要素・期間・固定のコミットと照らし合わせない）・R3-11（期間をあるファイルから決めた）、
// 工程D の最終審査（読み込む段階での期間の制御）を受けて、どの研究からも使う形にした。
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

export type Range = { from: string; to: string };
/** 要素ごとの、印が無くても使ってよい期間（調整の期間）。 */
export type Tuning = Record<string, Range>;
export interface Approval {
  stage: string;
  elements: Record<string, Range>;
  /** 固定するもの.md を足したコミット。 */
  fixed: string;
  approvedBy: string;
  approvedAt: string;
  note?: string;
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const isDate = (s: unknown): s is string => typeof s === "string" && DATE.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`));

/** その日のその要素を使ってよいか。調整の期間はいつでも、評価の期間は承認の印にある要素・期間だけ。決めていない要素は使わない。 */
export function allowedOn(element: string, date: string, tuning: Tuning, approval?: Approval): boolean {
  const t = tuning[element];
  if (t && date >= t.from && date <= t.to) return true;
  const a = approval?.elements[element];
  return !!a && date >= a.from && date <= a.to;
}

/** 承認の印を読む。形が違えば止める（要素・期間・固定のコミット・承認者・日付）。 */
export function readApproval(path: string): Approval {
  const o = JSON.parse(readFileSync(path, "utf-8")) as Partial<Approval>;
  const bad = (why: string) => new Error(`承認の印 ${path}：${why}`);
  if (typeof o.stage !== "string" || !o.stage) throw bad("段階が無い");
  if (typeof o.fixed !== "string" || !/^[0-9a-f]{7,40}$/.test(o.fixed)) throw bad("固定のコミットが無い・形が違う");
  if (typeof o.approvedBy !== "string" || !o.approvedBy) throw bad("承認した人が無い");
  if (!isDate(o.approvedAt)) throw bad("承認の日付の形が違う");
  const els = o.elements ?? {};
  if (!Object.keys(els).length) throw bad("要素が無い");
  for (const [k, r] of Object.entries(els)) {
    if (!r || !isDate(r.from) || !isDate(r.to)) throw bad(`${k} の期間の形が違う`);
    if (r.from > r.to) throw bad(`${k} の始まりが終わりより後`);
  }
  return o as Approval;
}

/** 印のファイルがあれば読む（無ければ undefined：調整の期間だけ）。 */
export const approvalIfAny = (path: string): Approval | undefined => (existsSync(path) ? readApproval(path) : undefined);

type Row = { n: number; raw: Record<string, string | null> };

/**
 * 年ごとのファイル（kochi-<年>.json の hourly）を、読み込む段階で制御して読む。
 * - 使ってよい日が1日も無い年のファイルは開かない。
 * - 開いたファイルでも、`fields`（欄 → 要素）にある欄だけを、その要素を使ってよい日だけ渡す。ほかの欄・日は渡さない。
 */
export function loadDays(dir: string, fields: Record<string, string>, tuning: Tuning, approval?: Approval): Map<string, Row[]> {
  const ranges = Object.values(fields).flatMap((el) => [tuning[el], approval?.elements[el]].filter((r): r is Range => !!r));
  // その年の中に使ってよい日がある年だけ開く。年のファイルには前の年の 12/31 も入っているが、それだけのために次の年（評価の期間かもしれない）を開かない。
  const yearOk = (y: number) => ranges.some((r) => r.from <= `${y}-12-31` && r.to >= `${y}-01-01`);
  const out = new Map<string, Row[]>();
  const files = readdirSync(dir)
    .map((f) => ({ f, y: Number(/^kochi-(\d{4})\.json$/.exec(f)?.[1]) }))
    .filter((x) => x.y && yearOk(x.y))
    .sort((a, b) => a.y - b.y);
  for (const { f, y } of files) {
    const data = JSON.parse(readFileSync(join(dir, f), "utf-8")) as { hourly: Record<string, Row[] | null> };
    for (const [date, rows] of Object.entries(data.hourly)) {
      if (!rows) continue;
      if (out.has(date) && Number(date.slice(0, 4)) !== y) continue; // 前の年の 12/31 は、その年のファイルがあればそちら
      const keep = Object.entries(fields).filter(([, el]) => allowedOn(el, date, tuning, approval)).map(([k]) => k);
      if (!keep.length) continue;
      out.set(
        date,
        rows.map((r) => ({ n: r.n, raw: Object.fromEntries(keep.map((k) => [k, r.raw?.[k] ?? null])) })),
      );
    }
  }
  return new Map([...out].sort(([a], [b]) => (a < b ? -1 : 1)));
}

/** 指定した期間の日の一覧（あるファイルから決めない）。 */
export function daysBetween(from: string, to: string): string[] {
  const out: string[] = [];
  for (let t = Date.parse(`${from}T00:00:00Z`); t <= Date.parse(`${to}T00:00:00Z`); t += 86_400_000) out.push(new Date(t).toISOString().slice(0, 10));
  return out;
}

/** 期間のすべての日がそろっているか。足りなければ、足りない日を書いて止める。 */
export function assertComplete(have: ReadonlyMap<string, unknown>, from: string, to: string): void {
  const missing = daysBetween(from, to).filter((d) => !have.has(d));
  if (missing.length) throw new Error(`期間 ${from}〜${to} に足りない日が ${missing.length} 日：${missing.slice(0, 10).join("・")}${missing.length > 10 ? " …" : ""}`);
}

export interface Counts {
  days: number;
  match: number;
  unknown: number;
  version: string;
}

/** 数（日数・成り立つ日・判定できない日・判定の版）が記録と違えば止める（再現性、D-04）。 */
export function assertCounts(got: Counts, expected: Counts): void {
  const diff = (Object.keys(expected) as (keyof Counts)[]).filter((k) => got[k] !== expected[k]);
  if (diff.length) throw new Error(`数が記録と違う：${diff.map((k) => `${k} ${got[k]}（${expected[k]} のはず）`).join("、")}`);
}
