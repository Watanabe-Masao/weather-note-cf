// MATH-07: how far the learning has got.
// Contract: research/comfort-model/mathematical-contract.md

import type { LearnMiss } from "../../../shared/claims/learning";
import { partAt, type PartId } from "../../../shared/dayParts";
import { learnMissText } from "../learningText";
import { type Report, SCALE_VERSION, teaches } from "../reports";
import { type Ensemble } from "./ensemble";
import { type Observation } from "./estimation";
import { referenceProbs, rps } from "./evaluation";
import { burstWeights, observationsOf, placeTempOf } from "./observations";
import { type Learning, muIntervalOf } from "./prediction";
import { r1 } from "./util";

//
// Not a count of reports: a centre can be found only when the answers lie on both sides of ちょうどよい,
// over a spread of temperatures, on several days, and the interval of μ is narrow. Verified needs
// the predictions made in advance to beat a plain reference. The thresholds are provisional: they
// are to be set from the data once there is some (README 8).

export const LEARNING_RULES = {
  /** The answers' place temperatures must span at least this (℃). */
  minSpan: 5,
  /** Reports on at least this many different days. */
  minDays: 3,
  /** The 95% interval of μ at most this wide (℃) to be testable. */
  maxMuWidth: 4,
  /** Predictions made while testable, needed before verdict. */
  minChecked: 20,
  /** Time bands with at least `minPerBand` reports each, needed to be testable (#62 B): a centre
   *  learned only in the mornings mixes in the morning's clothes and activity. */
  minBands: 2,
  minPerBand: 3,
} as const;

/**
 * Bands of the day for how evenly a person's reports cover it (#62 B), made of the parts of the
 * day by the sun's altitude (shared/dayParts.ts): 昼前 and 昼過ぎ together (the same clothes and
 * activity, the sun high); 夜（宵〜明け方） is all of the dark, after dusk and before dawn.
 */
export const TIME_BANDS = [
  { id: "morning", label: "朝", parts: ["morning"] },
  { id: "day", label: "昼前・昼過ぎ", parts: ["forenoon", "noon"] },
  { id: "evening", label: "夕方", parts: ["evening"] },
  // 暗い時間全部（宵〜明け方）。8つの区分の「夜」（天文薄明の終わりから）より広いので、名前に範囲を添える（2026-11-30）。
  { id: "night", label: "夜（宵〜明け方）", parts: ["night"] },
] as const satisfies readonly { id: string; label: string; parts: readonly PartId[] }[];
export type TimeBand = (typeof TIME_BANDS)[number]["id"];

/** The band of a moment at a station (by its sun that day). */
export function bandOf(at: string | number, station: string | null | undefined): TimeBand {
  const part = partAt(new Date(at).getTime(), station);
  return TIME_BANDS.find((b) => (b.parts as readonly PartId[]).includes(part))!.id;
}

/**
 * Reports that teach the model, counted by band — with the weights of reports in a row (#62 A), so
 * three reports in ten minutes count as the one moment they are (review 2026-11-12).
 */
export function bandCounts(reports: Report[]): Record<TimeBand, number> {
  const out = { morning: 0, day: 0, evening: 0, night: 0 } as Record<TimeBand, number>;
  const used = reports.filter((r) => teaches(r) && placeTempOf(r) != null);
  const w = burstWeights(used.map((r) => Date.parse(r.at)));
  used.forEach((r, i) => (out[bandOf(r.at, r.station)] += w[i]));
  for (const k of Object.keys(out) as TimeBand[]) out[k] = Math.round(out[k] * 100) / 100;
  return out;
}

/** The JST date of a moment (days are counted in Japan's days, not UTC's). */
const jstDay = (at: string) => new Date(Date.parse(at) + 9 * 3_600_000).toISOString().slice(0, 10);

/** How many bands have enough reports. */
export const bandsCovered = (c: Record<TimeBand, number>) => Object.values(c).filter((n) => n >= LEARNING_RULES.minPerBand).length;

export { LEARNING_LABELS } from "../learningText";

export interface LearningView {
  state: Learning;
  /** What is still missing, in words (empty when nothing is). */
  missing: string[];
  muInterval: [number, number] | null;
  /** Reports that teach the model, by band of the day (absent when not known). */
  bands?: Record<TimeBand, number>;
}


export function learningOf(reports: Report[], ens: Ensemble): LearningView {
  const live = reports.filter((r) => !r.deleted).sort((a, b) => (a.at < b.at ? -1 : 1));
  // Judged the same way as the track record (evaluation.ts): on the current scale version only,
  // the reference from the earlier reports that had a prediction.
  const same = live.filter((r) => (r.scaleVersion ?? 1) === SCALE_VERSION && r.comfort);
  const checked = same
    .map((r, i) => ({ r, earlier: same.slice(0, i).map((x) => x.sensation as number) }))
    .filter(({ r }) => r.comfort!.learning === "testable" || r.comfort!.learning === "verified")
    .map(({ r, earlier }) => ({ probs: r.comfort!.probs, y: r.sensation as number, earlier }));
  // Days with a report that teaches the model, in JST (review 2026-11-12: UTC days counted one
  // Japanese morning as two days).
  const days = new Set(live.filter((r) => teaches(r) && placeTempOf(r) != null).map((r) => jstDay(r.at))).size;
  const bands = bandCounts(live);
  // In time order, so "the latest" observation is the latest report.
  return { ...learningFrom(observationsOf(live, ens.alpha), days, checked, ens, bandsCovered(bands)), bands };
}

/** The rule itself, on observations (testable without whole reports). */
export function learningFrom(obs: Observation[], days: number, checked: { probs: number[]; y: number; earlier: number[] }[], ens: Ensemble, bands: number = TIME_BANDS.length): LearningView {
  if (!obs.length) return { state: "untrained", missing: [learnMissText({ kind: "noReports" })], muInterval: null };
  const missing: LearnMiss[] = [];
  const ys = obs.map((o) => o.y);
  if (!ys.some((y) => y < 0) || !ys.some((y) => y > 0)) missing.push({ kind: "bothSides" });
  const es = obs.map((o) => o.e);
  const span = Math.max(...es) - Math.min(...es);
  if (span < LEARNING_RULES.minSpan) missing.push({ kind: "feelSpan", now: r1(span), need: LEARNING_RULES.minSpan });
  if (days < LEARNING_RULES.minDays) missing.push({ kind: "days", now: days, need: LEARNING_RULES.minDays });
  const muInterval = muIntervalOf(ens, obs[obs.length - 1]);
  if (missing.length) return { state: "sparse", missing: missing.map(learnMissText), muInterval };
  const width = muInterval[1] - muInterval[0];
  if (width > LEARNING_RULES.maxMuWidth) return { state: "provisional", missing: [learnMissText({ kind: "centreWidth", now: r1(width), need: LEARNING_RULES.maxMuWidth })], muInterval };
  if (bands < LEARNING_RULES.minBands)
    return { state: "provisional", missing: [learnMissText({ kind: "bands", now: bands, need: LEARNING_RULES.minBands, perBand: LEARNING_RULES.minPerBand })], muInterval };
  // Verified: predictions made in advance while testable, better (RPS) than the plain reference.
  if (checked.length < LEARNING_RULES.minChecked)
    return { state: "testable", missing: [learnMissText({ kind: "checked", now: checked.length, need: LEARNING_RULES.minChecked })], muInterval };
  const model = checked.reduce((s, c) => s + rps(c.probs, c.y), 0) / checked.length;
  const ref = checked.reduce((s, c) => s + rps(referenceProbs(c.earlier), c.y), 0) / checked.length;
  return model < ref ? { state: "verified", missing: [], muInterval } : { state: "testable", missing: [learnMissText({ kind: "beatsPlain" })], muInterval };
}

/** States where the person's centre is not yet known: show the distribution, not a centre. */
export const centreUnknown = (s: Learning | undefined) => s === "untrained" || s === "sparse";
