// 気温の変化（WPE Phase 3、wpe-30）：研究（research/wpe-phase3/、評価の決まり v3）で確かめた、気温の急な下がり・上がりの特徴量。
//
// 研究の lib.ts の判定を、そのまま本体の演算の形にしたもの。2016〜2025 の全部の日で、研究と同じ判定になることを照らし合わせた
// （research/wpe-phase3/port.ts parity）。数え方を変えたら版を上げる。
//
// 時間（研究の 3-1）：格子の上で、ちょうど win 時間の組（両端の値がある組）ごとの変化。日の型にするときは、呼ぶ側が対象の期間を
//   「その日の 0時の win 時間前〜24時」にする（変化は終わりの時刻の日に入れ、前日の値は変化の計算にだけ借りる）。
// 品質（K7）：正常の値だけ（準正常 ) ・資料不足 ] は使わない）。
// 欠測：組の片方が欠けると、その組は分からない。欠測があれば、確かめた組のいちばん大きな変化は本当の値の下限（lower）。
//   条件が「以上」なら、満たせば成り立ち、満たさなければ判定できない（研究の3値：1つでも成り立てば成り立つ、無ければ分からない組があれば不明）。
// いつもより大きい上がり（riseDev）：上がりが x 以上の組の中で、（上がり − その月・終わりの時刻のいつもの上がり）のいちばん大きなもの。
//   いつもの上がりは高知（47893）の 2016〜2022 の表（tempNormals.ts、win 1 だけ）。ほかの地点・ほかの win では求めない（insufficient）。
//   研究と同じく、いつもの値が無い組（30 個未満）があれば下限にする。上がりが x 以上の組が無く、欠測も無ければ「定義されない」（不成立）。
// 版 2（12/5 外部レビュー）：変化は観測の刻みどおり 0.1℃ に、いつもからのずれは 0.01℃ に丸めて比べる（R3-18：5.1−1.6 が 3.4999… で
//   「3.5 以上」を外さない）。疑問値（#）は使わない（R3-05）。いちばん大きな上がり・下がり・ずれの始まりと終わりを返す（R3-07。
//   条件を満たしたすべての組は Phase 5 の前に）。日の型は patterns.ts の patternsOfDay で（R3-04：その日に終わる組だけ）。
import { defineOp, type Point } from "../op";
import { type Grid, gridOf, isoOf, MS_H, slotsFor } from "../grid";
import type { Finding } from "../types";
import { TEMP_RISE_NORMAL_STATION, TEMP_RISE_NORMAL_W1 } from "../tempNormals";

const z = (v: number) => v || 0;
/** 0.1℃・0.01℃ の刻み（研究の lib.ts の round1・round2 と同じ）。 */
export const round1 = (x: number) => Math.round(x * 10) / 10;
export const round2 = (x: number) => Math.round(x * 100) / 100;

/** 終わりの時刻（ミリ秒、日本時間をそのまま UTC として持つ）の、月（1〜12）と時刻（1〜24。0時は前日の 24時）。 */
export function monthHourOf(endMs: number): { month: number; hour: number } {
  const d = new Date(endMs);
  const h = d.getUTCHours();
  const day = h === 0 ? new Date(endMs - MS_H) : d;
  return { month: day.getUTCMonth() + 1, hour: h === 0 ? 24 : h };
}

/** いつもの1時間の上がり（℃）。表が無い（地点・win が違う）なら undefined、数が足りないかぎは null。 */
export function normalRise(where: string | undefined, win: number, endMs: number): number | null | undefined {
  if (where !== TEMP_RISE_NORMAL_STATION || win !== 1) return undefined;
  const { month, hour } = monthHourOf(endMs);
  return TEMP_RISE_NORMAL_W1[month - 1]?.[hour - 1] ?? null;
}

/**
 * 気温の変化の共通の計算（M1a PR 4、設計審査 MD-17）：ちょうど k 区間（win 時間）の、すべての組。両端の値があれば 0.1℃ に丸めた差、
 * 一方でも欠けていれば d は null（欠けた端の時刻つき）。中の欠測は、両端があれば計算する（T12）。
 * 格子は、この演算の前処理（usable：正常値だけ・疑問値を除く）を通った点で作る。temp.change のいちばん大きな変化と、
 * 組み合わせ（recipe.rainCool）のすべての候補の両方が、これを使う（閾値だけ同じにした別の計算を作らない）。
 */
export function tempChangePairs(g: Grid, k: number): { d: number | null; start: number; end: number; missing: number[] }[] {
  const out: { d: number | null; start: number; end: number; missing: number[] }[] = [];
  for (let i = 0; i + k < g.slots.length; i++) {
    const a = g.slots[i];
    const b = g.slots[i + k];
    const missing = [...(a.v === null ? [a.end] : []), ...(b.v === null ? [b.end] : [])];
    out.push({ d: a.v !== null && b.v !== null ? round1(b.v - a.v) : null, start: a.end, end: b.end, missing });
  }
  return out;
}

export const tempChange = defineOp({
  id: "temp.change",
  version: 2,
  stage: 2,
  label: "気温の変化（ちょうど win 時間の組ごと：いちばん大きな上がり・下がり、いつもより大きい上がり）",
  unit: "℃",
  grain: "1h",
  needs: ["hour.temp"],
  time: ["instant"],
  axis: "time",
  quality: ["normal"],
  doubtful: "exclude",
  params: {
    win: { value: 1, unit: "時間", basis: "変化を見る幅（研究の win。刻みの倍数だけ）", min: 1, max: 6, int: true },
    x: { value: 2, unit: "℃", basis: "いつもより大きい上がりを見る組の、実際の上がりの下限（研究の D の X）", min: 0 },
  },
  enough: (pts) => (pts.length > 0 ? null : { have: 0, need: 1, of: "時間（気温の値）" }),
  compute: (pts: readonly Point[], p, s) => {
    const g: Grid = gridOf(s, pts);
    const k = slotsFor(g, p.win);
    const complete = g.missingH === 0;
    const pairs = tempChangePairs(g, k).flatMap((x) => (x.d === null ? [] : [{ d: x.d, start: x.start, end: x.end }]));
    const unknown: NonNullable<Finding["unknown"]> = {};
    const lower: string[] = [];
    const claim: Finding["claim"] = { frameFrom: s.frame!.from, frameTo: s.frame!.to, win: p.win, pairs: pairs.length, missingH: g.missingH };
    if (pairs.length) {
      const up = pairs.reduce((a, x) => (x.d > a.d ? x : a));
      const down = pairs.reduce((a, x) => (x.d < a.d ? x : a));
      Object.assign(claim, { maxRise: z(up.d), maxRiseStart: isoOf(up.start), maxRiseEnd: isoOf(up.end), maxFall: z(-down.d), maxFallStart: isoOf(down.start), maxFallEnd: isoOf(down.end) });
      if (!complete) lower.push("maxRise", "maxFall");
    } else (unknown.maxRise = "insufficient"), (unknown.maxFall = "insufficient");

    // いつもより大きい上がり
    if (normalRise(s.where, p.win, g.to) === undefined) unknown.riseDev = "insufficient";
    else {
      let best: { dev: number; start: number; end: number } | null = null;
      let unsure = !complete;
      for (const x of pairs) {
        const m = normalRise(s.where, p.win, x.end);
        if (m == null) {
          unsure = true; // 研究と同じ：いつもの値が無い組は分からない
          continue;
        }
        const dev = round2(x.d - m);
        if (x.d >= p.x && (best === null || dev > best.dev)) best = { dev, start: x.start, end: x.end };
      }
      if (best !== null) {
        Object.assign(claim, { riseDev: z(best.dev), riseDevStart: isoOf(best.start), riseDevEnd: isoOf(best.end) });
        if (unsure) lower.push("riseDev");
      } else unknown.riseDev = unsure ? "insufficient" : "undefined";
    }
    return { __full: true as const, claim, unknown, lower };
  },
});
