// The decisions behind three screens, kept out of the components so they can be tested (#86:
// 画面の流れに自動テストがない). The components only draw what these return.
//   - 選好の表示 (PreferenceDay): answers only while learning, then the lean in words and the index.
//   - 通知の勧め (NotifySection): the 時間帯 with few reports and no notification in them yet.
//   - 研究用の分析の比較ボタン (ResearchSheet): pooling the per-person comparison into cells.

import type { PrefLearning, PrefPrediction } from "../beta/preferenceModel";
import { bandOf, LEARNING_RULES, TIME_BANDS, type TimeBand } from "../beta/engine/learning";
import { dayParts } from "../../shared/dayParts";
import type { Cell } from "../research/analysis";

// ---- 選好の表示 -----------------------------------------------------------------------------

export interface PreferenceKindText {
  title: string;
  plus: string;
  minus: string;
  labels: readonly { id: string; label: string }[];
}

/** The difference from oneself before that is worth saying (index units). */
export const PAST_DIFF_MIN = 0.2;

const signed = (v: number) => `${v > 0 ? "+" : v < 0 ? "−" : "±"}${Math.abs(v).toFixed(2)}`;
const pct = (v: number) => `${Math.round(v * 100)}%`;

/**
 * One preference line. No answers: say so. Rules not met (MATH-09): the answers so far and what
 * is missing, never an index. Met: the lean in words (none when the 95% interval holds 0), the
 * index and its interval, the three probabilities, and the change from oneself `pastDays` before.
 */
export function preferenceText(
  k: PreferenceKindText,
  counts: [number, number, number],
  at: PrefPrediction | null,
  learning: PrefLearning,
  past: { index: number; shown: boolean } | null,
  pastDays: number,
): { state: "none" | "learning" | "shown"; text: string } {
  if (counts[0] + counts[1] + counts[2] === 0) return { state: "none", text: `${k.title}：まだ答えがありません（記録画面の任意の質問）。` };
  if (!learning.show || !at)
    return {
      state: "learning",
      text: `${k.title}：これまでの答え ${k.labels.map((l, i) => `${l.label} ${counts[i]}件`).join("・")}。指数はまだ出しません（足りないもの：${learning.missing.join("、")}）。`,
    };
  const [lo, hi] = at.indexInterval;
  const lean = lo <= 0 && hi >= 0 ? "はっきりした傾きはありません" : at.index > 0 ? `${k.plus}寄り` : `${k.minus}寄り`;
  const diff = past?.shown ? at.index - past.index : null;
  const then =
    diff == null
      ? ""
      : Math.abs(diff) >= PAST_DIFF_MIN
        ? `。同じ条件で、${pastDays}日より前の自分と比べて ${diff > 0 ? k.plus : k.minus}を選ぶことが多くなっています（${signed(diff)}）`
        : `。${pastDays}日より前の自分と、ほぼ同じです（${signed(diff)}）`;
  return {
    state: "shown",
    text: `${k.title}：${lean}（指数 ${signed(at.index)}、95%：${signed(lo)}〜${signed(hi)}。${k.labels.map((l, i) => `${l.label} ${pct(at.probs[2 - i])}`).join("・")}）${then}`,
  };
}

// ---- 通知の勧め -----------------------------------------------------------------------------

/**
 * 学習の帯ごとに勧める通知の時刻：その日・その地点の太陽で、帯の中ほど（30分に丸め、帯から外れれば10分に丸める）。
 * 帯は太陽で決まるので、時計で固定すると季節で外れる（11/30 の独立レビュー：夏の 19:00 は夕方で、夜の通知を足しても
 * 案内が出続けていた）。夜は暗い時間全部なので、市民薄明の終わりから1時間半あと。
 */
export function nudgeTime(band: TimeBand, station: string, day: string): string {
  const p = Object.fromEntries(dayParts(day, station).map((w) => [w.id, w]));
  const mid = (a: number, b: number) => (a + b) / 2;
  const target =
    band === "morning" ? mid(p.morning.from, p.morning.to) : band === "day" ? p.forenoon.to : band === "evening" ? mid(p.evening.from, p.evening.to) : p.night.from + 90;
  const hhmm = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(Math.round(m) % 60).padStart(2, "0")}`;
  const at = (m: number) => Date.parse(`${day}T${hhmm(m)}:00+09:00`);
  const r30 = Math.round(target / 30) * 30;
  return hhmm(bandOf(at(r30), station) === band ? r30 : Math.round(target / 10) * 10);
}
export const MAX_NOTIFY_TIMES = 6;

/**
 * The bands to suggest a notification for: fewer reports than the learning needs in a band and no
 * notification time in it yet (by `day`'s sun at the station). Nothing before the first learning.
 * `full`: the times are at their maximum, so a suggestion cannot be added.
 */
export function nudgeBands(
  counts: Record<TimeBand, number> | null | undefined,
  learningState: string,
  times: string[],
  station: string,
  day: string,
): { few: { id: TimeBand; label: string; reports: number; time: string }[]; full: boolean } | null {
  if (!counts || learningState === "untrained") return null;
  const at = (t: string) => Date.parse(`${day}T${t}:00+09:00`);
  const few = TIME_BANDS.filter((b) => counts[b.id] < LEARNING_RULES.minPerBand && !times.some((t) => bandOf(at(t), station) === b.id)).map((b) => ({
    id: b.id,
    label: b.label,
    reports: counts[b.id],
    time: nudgeTime(b.id, station, day),
  }));
  return few.length ? { few, full: times.length >= MAX_NOTIFY_TIMES } : null;
}

// ---- 研究用の分析の比較ボタン -----------------------------------------------------------------

export interface PersonCompare {
  n: number;
  rpsA: number;
  rpsB: number;
  ref: number;
}

const round3 = (v: number) => Math.round(v * 1000) / 1000;

/**
 * The comparison's cells: each score pooled two ways — by reports (each person weighted by their
 * number of reports) and by people (each person once). Nothing when no one had reports to compare.
 */
export function compareCells(per: PersonCompare[], names: { a: string; b: string; ref: string }, section: string): Cell[] {
  if (!per.length) return [];
  const n = per.reduce((s, c) => s + c.n, 0);
  const pooled = (k: "rpsA" | "rpsB" | "ref") => round3(per.reduce((s, c) => s + c[k] * c.n, 0) / n);
  const perPerson = (k: "rpsA" | "rpsB" | "ref") => round3(per.reduce((s, c) => s + c[k], 0) / per.length);
  return (
    [
      [names.a, "rpsA"],
      [names.b, "rpsB"],
      [names.ref, "ref"],
    ] as const
  ).flatMap(([item, k]) => [
    { section, item: `${item}・件数で平均`, value: pooled(k), people: per.length, reports: n },
    { section, item: `${item}・人ごとに平均`, value: perPerson(k), people: per.length, reports: n },
  ]);
}
