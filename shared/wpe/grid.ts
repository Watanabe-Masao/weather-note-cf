// 時間の格子（外部レビュー第3回 R3-03・04・06、2026-12-02）：点の並びではなく、時間で数えるための共通の土台。
//
// 系列（Series）の対象の期間 frame [from, to) を、刻み（系列の細かさ）ごとの区間 [start, end) に分ける。
// 値の時刻は「対象区間の終わり」（shared/wpe/vars.ts の stamp: end）。12時の値は 11〜12時の区間に入る。
//   - 区間の値（降水・日照・日射：period ＝ 刻み）は、その区間全体の値。
//   - 瞬間の値・前10分の値（気温・湿度・風速：period ＜ 刻み）は、区間の終わりの1回の観測。区間全体を代表しない（R3-04）。
// 期間の中で値の無い区間は v: null（欠測）。先頭・末尾の欠測も、点が無いまま区間として数える（R3-03）。
// 時刻が刻みにそろっていない・期間の外・同じ区間に2つ、は呼ぶ側の誤りとして投げる。
// 特徴量・出来事・複合は、すべてこの格子の上で時間を数える（添字で時間を数えない：R3-06）。
import type { Point } from "./op";
import type { Series } from "./types";
import { type Variable, varOf } from "./vars";

export const MS_H = 3_600_000;
const STEP_MIN: Record<Series["grain"], number> = { "10m": 10, "1h": 60, "1d": 1440 };

/** 日本時間の ISO の時刻（秒・時差なし）をミリ秒に（計算の中だけで使う。時差は持たない）。 */
export const msOf = (t: string): number => Date.parse(`${t.slice(0, 16)}:00Z`);
export const isoOf = (ms: number): string => new Date(ms).toISOString().slice(0, 16);

/**
 * 時刻の文字を厳しく読む（WPE M1a、中間審査 MI-02）：区間・対象の期間・入力の期間の入口は、すべてこれで読む。
 * 受けるのは日本時間の壁時計の "YYYY-MM-DDTHH:MM"（後ろに ":00"・"+09:00" が付いてもよい）だけ。後ろに余計な文字があるもの・
 * 存在しない日付（2月30日。Date.parse は翌月へ繰り越す）・24:00 は投げる。読みは msOf と同じ（+09:00 の有無で値は変わらない）。
 */
const STRICT_T = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2})(?::00)?(?:\+09:00)?$/;
export function strictMsOf(t: string): number {
  const m = typeof t === "string" ? STRICT_T.exec(t) : null;
  const ms = m ? msOf(m[1]) : Number.NaN;
  if (!m || !Number.isFinite(ms) || isoOf(ms) !== m[1]) throw new Error(`時刻が読めない（${String(t)}）`);
  return ms;
}

export interface Slot {
  /** 区間 [start, end)、ミリ秒。 */
  start: number;
  end: number;
  /** 値（欠測は null）。 */
  v: number | null;
}

export interface Grid {
  from: number;
  to: number;
  /** 刻み（時間）。 */
  stepH: number;
  /** 値が区間全体のものか（区間の値）、区間の終わりの1回の観測か（瞬間・前10分）。 */
  kind: "interval" | "samples";
  slots: Slot[];
  /** 値のある区間の時間 ÷ 期間の時間。 */
  coverage: number;
  missingH: number;
}

/** 変数の値が、刻みの区間全体を表すか。 */
export const isInterval = (v: Pick<Variable, "period">, stepH: number) => v.period >= stepH * 60;

/** 系列（演算の前処理を通った点）を格子にする。対象の期間（frame）が無ければ投げる。 */
export function gridOf(s: Series, pts: readonly Point[]): Grid {
  if (!s.frame) throw new Error(`${s.var}：対象の期間（frame）が無い（時間で数える演算には要る）`);
  const def = varOf(s.var);
  if (!def) throw new Error(`登録に無い変数 ${s.var}`);
  const stepMs = STEP_MIN[s.grain] * 60_000;
  const from = msOf(s.frame.from);
  const to = msOf(s.frame.to);
  if (!(to > from) || (to - from) % stepMs !== 0 || from % stepMs !== 0) throw new Error(`${s.var}：対象の期間が刻みにそろっていない（${s.frame.from}〜${s.frame.to}）`);
  const n = (to - from) / stepMs;
  const slots: Slot[] = Array.from({ length: n }, (_, i) => ({ start: from + i * stepMs, end: from + (i + 1) * stepMs, v: null }));
  const seen = new Set<number>();
  for (const p of s.points) {
    const end = msOf(p.t);
    if ((end - from) % stepMs !== 0) throw new Error(`${s.var}：時刻 ${p.t} が刻みにそろっていない`);
    const i = (end - from) / stepMs - 1;
    if (i < 0 || i >= n) throw new Error(`${s.var}：時刻 ${p.t} が対象の期間の外（${s.frame.from}〜${s.frame.to}、時刻は区間の終わり）`);
    if (seen.has(i)) throw new Error(`${s.var}：時刻 ${p.t} が2つある`);
    seen.add(i);
  }
  for (const p of pts) slots[(msOf(p.t) - from) / stepMs - 1].v = p.v;
  const stepH = stepMs / MS_H;
  const have = slots.filter((x) => x.v !== null).length;
  return { from, to, stepH, kind: isInterval(def, stepH) ? "interval" : "samples", slots, coverage: have / n, missingH: (n - have) * stepH };
}

/** 格子の区間を、ちょうど h 時間の幅で取る（刻みの倍数でなければ投げる：R3-06 の 2.5 時間を黙って丸めない）。 */
export function slotsFor(g: Grid, h: number): number {
  const k = h / g.stepH;
  if (!Number.isInteger(k) || k < 1) throw new Error(`幅 ${h} 時間は刻み ${g.stepH} 時間の倍数でない`);
  return k;
}
