// WPE の型の研究の、期間とデータ利用の制御（docs/wpe-research-rules.md 3章、v4）。
// Phase 3 の外部レビュー R3-10・R3-11、工程D の最終審査、v4 の外部レビュー V4-11〜V4-17 を受けたもの。
//
// - 使ってよい要素・期間は、研究ごとの設定（S1 で承認した study.json）だけから決める。呼ぶ側は期間を渡せない（V4-14）。
// - 評価の期間（S3）は、承認の印を研究・段階・要素・期間・固定のコミット・固定したファイルと照らし合わせてから開く（V4-11〜V4-13）。
// - 保証の水準は「研究の利用の制御」：使ってはいけない要素・日を解析の関数に渡さない。開いた年のファイルは、全体を読んでから
//   要素・日で絞る。厳密に「触れない」ことは保証しない（V4-15。厳密にするなら、評価の期間を別の成果物に分けて取る）。
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, isAbsolute, join, relative } from "node:path";

export type Range = { from: string; to: string };
export type Stage = "S2" | "S3" | "S5";
/** 何に使うか。baseline（いつもの値を作る）は、どの段階でも調整の期間だけ（V4-T12）。 */
export type Use = "analyze" | "baseline";

export interface Study {
  study: string;
  s1: { approvedBy: string; approvedAt: string; note?: string };
  /** 要素ごとの、調整の期間（S2・S3・S5）と評価の期間（S3 で承認の印があるときだけ）。 */
  elements: Record<string, { tuning: Range; eval?: Range }>;
}
export interface Approval {
  study: string;
  stage: "S3";
  elements: Record<string, Range>;
  /** 固定のコミット F（固定するもの.md・研究の設定・演算・評価・入力処理のコード・参照値）。印はそのあとのコミット A で足す。 */
  fixed: string;
  /** F から変わっていないことを確かめるファイル（リポジトリからの相対の道）。研究の設定と固定するもの.md を必ず含む。 */
  fixedFiles: string[];
  approvedBy: string;
  approvedAt: string;
  note?: string;
}

/** 実在する日付（YYYY-MM-DD）か。Date.parse は 2026-02-30 を 3/2 にしてしまうので、ISO に戻して同じか確かめる（V4-16）。 */
export function isDate(s: unknown): s is string {
  if (typeof s !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const t = Date.parse(`${s}T00:00:00Z`);
  return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === s;
}

function checkRange(r: unknown, what: string, bad: (why: string) => Error): Range {
  const x = r as Partial<Range> | undefined;
  if (!x || !isDate(x.from) || !isDate(x.to)) throw bad(`${what} の日付の形が違う・実在しない`);
  if (x.from > x.to) throw bad(`${what} の始まりが終わりより後`);
  return { from: x.from, to: x.to };
}
const inRange = (d: string, r?: Range) => !!r && d >= r.from && d <= r.to;
const overlaps = (a: Range, b: Range) => a.from <= b.to && b.from <= a.to;

/** 研究ごとの設定を読む。形が違う・日付が実在しない・期間が逆・調整と評価の期間が重なるなら止める。 */
export function readStudy(path: string): Study {
  const o = JSON.parse(readFileSync(path, "utf-8")) as Partial<Study>;
  const bad = (why: string) => new Error(`研究の設定 ${path}：${why}`);
  if (typeof o.study !== "string" || !/^[a-z0-9][a-z0-9-]*$/.test(o.study)) throw bad("研究の名前が無い・形が違う");
  if (!o.s1 || typeof o.s1.approvedBy !== "string" || !o.s1.approvedBy) throw bad("S1 を承認した人が無い");
  if (!isDate(o.s1.approvedAt)) throw bad("S1 の承認の日付の形が違う・実在しない");
  const els = o.elements ?? {};
  if (!Object.keys(els).length) throw bad("要素が無い");
  const elements: Study["elements"] = {};
  for (const [k, v] of Object.entries(els)) {
    const tuning = checkRange(v?.tuning, `${k} の調整の期間`, bad);
    const ev = v?.eval === undefined ? undefined : checkRange(v.eval, `${k} の評価の期間`, bad);
    if (ev && overlaps(tuning, ev)) throw bad(`${k} の調整の期間と評価の期間が重なる`);
    elements[k] = ev ? { tuning, eval: ev } : { tuning };
  }
  return { study: o.study, s1: o.s1, elements };
}

/** 承認の印を読み、研究の設定と照らし合わせる（研究・段階・要素・期間）。固定のコミットは verifyFixed で。 */
export function readApproval(path: string, study: Study): Approval {
  const o = JSON.parse(readFileSync(path, "utf-8")) as Partial<Approval> & { stage?: string };
  const bad = (why: string) => new Error(`承認の印 ${path}：${why}`);
  if (o.study !== study.study) throw bad(`研究が違う（印は ${String(o.study)}、設定は ${study.study}）`);
  if (o.stage !== "S3") throw bad(`段階が S3 でない（${String(o.stage)}）。評価の期間を開く印は S3 だけ`);
  if (typeof o.fixed !== "string" || !/^[0-9a-f]{7,40}$/.test(o.fixed)) throw bad("固定のコミットが無い・形が違う");
  if (!Array.isArray(o.fixedFiles) || !o.fixedFiles.every((f) => typeof f === "string" && f && !isAbsolute(f))) throw bad("固定するファイルの一覧が無い・形が違う");
  if (typeof o.approvedBy !== "string" || !o.approvedBy) throw bad("承認した人が無い");
  if (!isDate(o.approvedAt)) throw bad("承認の日付の形が違う・実在しない");
  const els = o.elements ?? {};
  if (!Object.keys(els).length) throw bad("要素が無い");
  const elements: Record<string, Range> = {};
  for (const [k, r] of Object.entries(els)) {
    const range = checkRange(r, `${k} の期間`, bad);
    const ev = study.elements[k]?.eval;
    if (!ev || range.from < ev.from || range.to > ev.to) throw bad(`${k} の期間が、研究の設定（S1）の評価の期間の外`);
    elements[k] = range;
  }
  return { ...(o as Approval), elements };
}

/**
 * 固定のコミットを確かめる（V4-11・V4-13）。
 * - F が実在するコミットで、今のコミット（HEAD）の祖先。
 * - 承認の印は F に無い（印は F のあとのコミット A で足す）。
 * - 固定するファイルは研究の設定と固定するもの.md を含み、どれも F にあって、F から変わっていない（コミットしていない変更も）。
 */
export function verifyFixed(repo: string, approval: Approval, studyRel: string, approvalRel: string): void {
  const git = (...a: string[]) => execFileSync("git", a, { cwd: repo, encoding: "utf-8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  const ok = (...a: string[]) => {
    try {
      git(...a);
      return true;
    } catch {
      return false;
    }
  };
  const bad = (why: string) => new Error(`承認の印 ${approvalRel}：${why}`);
  const doc = join(dirname(studyRel), "固定するもの.md");
  for (const need of [studyRel, doc]) if (!approval.fixedFiles.includes(need)) throw bad(`固定するファイルの一覧に ${need} が無い`);
  if (!ok("rev-parse", "--verify", "--quiet", `${approval.fixed}^{commit}`)) throw bad(`固定のコミット ${approval.fixed} が無い`);
  const F = git("rev-parse", `${approval.fixed}^{commit}`);
  if (!ok("merge-base", "--is-ancestor", F, "HEAD")) throw bad(`固定のコミット ${approval.fixed} が今のコミットの祖先でない`);
  if (ok("cat-file", "-e", `${F}:${approvalRel}`)) throw bad("承認の印が固定のコミットに入っている。固定（F）と承認の印（A）は2つのコミットに分ける");
  for (const f of approval.fixedFiles) {
    if (!ok("cat-file", "-e", `${F}:${f}`)) throw bad(`固定するファイル ${f} が固定のコミットに無い`);
    if (!ok("diff", "--quiet", F, "--", f)) throw bad(`固定するファイル ${f} が固定のコミットから変わっている`);
  }
}

export interface Access {
  study: Study;
  stage: Stage;
  approval?: Approval;
  /** その日のその要素を、その用途に使ってよいか。 */
  allowed(element: string, date: string, use?: Use): boolean;
}

/**
 * 研究の段階を開く。S2・S5 は調整の期間だけで、承認の印を渡したら止める（V4-T01）。
 * S3 は承認の印が要り、研究の設定・固定のコミットと照らし合わせてから、印にある要素・期間を足す。
 * `study`・`approval` はリポジトリ `repo` からの相対の道（絶対の道も可。git の照らし合わせは相対で）。
 */
export function openAccess(o: { repo: string; study: string; stage: Stage; approval?: string }): Access {
  const abs = (p: string) => (isAbsolute(p) ? p : join(o.repo, p));
  const rel = (p: string) => (isAbsolute(p) ? relative(o.repo, p) : p);
  const study = readStudy(abs(o.study));
  let approval: Approval | undefined;
  if (o.stage === "S3") {
    if (!o.approval) throw new Error("段階 S3 には承認の印が要る");
    approval = readApproval(abs(o.approval), study);
    verifyFixed(o.repo, approval, rel(o.study), rel(o.approval));
  } else if (o.approval) {
    throw new Error(`段階 ${o.stage} では承認の印を使わない（評価の期間は S3 だけ）`);
  }
  return {
    study,
    stage: o.stage,
    approval,
    allowed(element, date, use = "analyze") {
      const e = study.elements[element];
      if (!e) return false;
      if (inRange(date, e.tuning)) return true;
      return use === "analyze" && inRange(date, approval?.elements[element]);
    },
  };
}

/** いつもの値（参照値）を作るのに使う日が、すべて調整の期間か。外の日があれば止める（V4-T12）。 */
export function assertTuningOnly(access: Access, element: string, dates: Iterable<string>): void {
  const out = [...dates].filter((d) => !access.allowed(element, d, "baseline"));
  if (out.length) throw new Error(`いつもの値に調整の期間の外の日を使おうとした（${element}）：${out.slice(0, 10).join("・")}${out.length > 10 ? " …" : ""}`);
}

type Row = { n: number; raw: Record<string, string | null> };
/** 取得の記録：ok（行がある）／empty（取れたが行が0：観測の欠測）／failed（取れなかった：判定できない日として数える）。 */
export type Day = { fetch: "ok"; rows: Row[] } | { fetch: "empty" } | { fetch: "failed" };

/**
 * 年ごとのファイル（kochi-<年>.json の hourly）を読み、使ってよい要素・日だけを解析に渡す。
 * - hourly の日付のかぎが取得の記録：行の配列＝取れた、null＝取れなかった。かぎの無い日は記録が無い（assertComplete で止める）。
 * - 使ってよい日が1日も無い年のファイルは開かない。開いたファイルでも、`fields`（欄 → 要素）のうち使ってよい欄・日だけを渡す。
 * - 取れた日で、使う要素の欄がどの行にも無いなら止める（その要素を取っていない＝取得の記録が無い）。値の null は観測の欠測で、止めない。
 * - 観測の時刻（n）が 1〜24 の外・重なるなら止める。
 */
export function loadDays(dir: string, fields: Record<string, string>, access: Access, use: Use = "analyze"): Map<string, Day> {
  const yearOk = (y: number) => {
    // その年の中に使ってよい日がある年だけ開く（前の年の 12/31 だけのために次の年を開かない）。
    const from = `${y}-01-01`;
    const to = `${y}-12-31`;
    return Object.values(fields).some((el) => {
      const e = access.study.elements[el];
      const rs = [e?.tuning, use === "analyze" ? access.approval?.elements[el] : undefined].filter((r): r is Range => !!r);
      return rs.some((r) => r.from <= to && r.to >= from);
    });
  };
  const out = new Map<string, Day>();
  const files = readdirSync(dir)
    .map((f) => ({ f, y: Number(/^kochi-(\d{4})\.json$/.exec(f)?.[1]) }))
    .filter((x) => x.y && yearOk(x.y))
    .sort((a, b) => a.y - b.y);
  for (const { f, y } of files) {
    const data = JSON.parse(readFileSync(join(dir, f), "utf-8")) as { hourly: Record<string, Row[] | null> };
    for (const [date, rows] of Object.entries(data.hourly)) {
      if (!isDate(date)) throw new Error(`${f}：日付の形が違う ${date}`);
      if (out.has(date) && Number(date.slice(0, 4)) !== y) continue; // 前の年の 12/31 は、その年のファイルがあればそちら
      const keep = Object.entries(fields).filter(([, el]) => access.allowed(el, date, use)).map(([k]) => k);
      if (!keep.length) continue;
      if (rows === null) {
        out.set(date, { fetch: "failed" });
        continue;
      }
      if (!rows.length) {
        out.set(date, { fetch: "empty" });
        continue;
      }
      const seen = new Set<number>();
      for (const r of rows) {
        if (!Number.isInteger(r.n) || r.n < 1 || r.n > 24) throw new Error(`${f} ${date}：観測の時刻が 1〜24 の外（${r.n}）`);
        if (seen.has(r.n)) throw new Error(`${f} ${date}：観測の時刻 ${r.n} が重なる`);
        seen.add(r.n);
      }
      for (const k of keep) if (!rows.some((r) => r.raw && k in r.raw)) throw new Error(`${f} ${date}：${k} の欄が無い（その要素の取得の記録が無い）`);
      out.set(date, { fetch: "ok", rows: rows.map((r) => ({ n: r.n, raw: Object.fromEntries(keep.map((k) => [k, r.raw?.[k] ?? null])) })) });
    }
  }
  return new Map([...out].sort(([a], [b]) => (a < b ? -1 : 1)));
}

/** 指定した期間の日の一覧（あるファイルから決めない）。日付が実在しない・始まりが終わりより後なら止める。 */
export function daysBetween(from: string, to: string): string[] {
  if (!isDate(from) || !isDate(to)) throw new Error(`期間の日付の形が違う・実在しない：${from}〜${to}`);
  if (from > to) throw new Error(`期間の始まりが終わりより後：${from}〜${to}`);
  const out: string[] = [];
  for (let t = Date.parse(`${from}T00:00:00Z`); t <= Date.parse(`${to}T00:00:00Z`); t += 86_400_000) out.push(new Date(t).toISOString().slice(0, 10));
  return out;
}

/**
 * 期間のすべての日に取得の記録（取れた・行が0・取れなかった）があるか。記録の無い日があれば止める。
 * 取れなかった日・行が0の日は止めない（対象日に残し、K8 で判定できない日として K3 に数える）。
 */
export function assertComplete(have: ReadonlyMap<string, unknown>, from: string, to: string): void {
  const missing = daysBetween(from, to).filter((d) => !have.has(d));
  if (missing.length) throw new Error(`期間 ${from}〜${to} に取得の記録の無い日が ${missing.length} 日：${missing.slice(0, 10).join("・")}${missing.length > 10 ? " …" : ""}`);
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
