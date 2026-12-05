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
// 丸めない（R3-12）：研究と同じ数で判定する。
import { defineOp, type Point } from "../op";
import { type Grid, gridOf, MS_H, slotsFor } from "../grid";
import type { Finding } from "../types";
import { changesOf } from "./features";
import { TEMP_RISE_NORMAL_STATION, TEMP_RISE_NORMAL_W1 } from "../tempNormals";

const z = (v: number) => v || 0;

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

export const tempChange = defineOp({
  id: "temp.change",
  version: 1,
  stage: 2,
  label: "気温の変化（ちょうど win 時間の組ごと：いちばん大きな上がり・下がり、いつもより大きい上がり）",
  unit: "℃",
  grain: "1h",
  needs: ["hour.temp"],
  time: ["instant"],
  axis: "time",
  quality: ["normal"],
  params: {
    win: { value: 1, unit: "時間", basis: "変化を見る幅（研究の win。刻みの倍数だけ）", min: 1, max: 6, int: true },
    x: { value: 2, unit: "℃", basis: "いつもより大きい上がりを見る組の、実際の上がりの下限（研究の D の X）", min: 0 },
  },
  enough: (pts) => (pts.length > 0 ? null : { have: 0, need: 1, of: "時間（気温の値）" }),
  compute: (pts: readonly Point[], p, s) => {
    const g: Grid = gridOf(s, pts);
    const k = slotsFor(g, p.win);
    const complete = g.missingH === 0;
    const pairs = changesOf(g, k);
    const unknown: NonNullable<Finding["unknown"]> = {};
    const lower: string[] = [];
    const claim: Finding["claim"] = { frameFrom: s.frame!.from, frameTo: s.frame!.to, win: p.win, pairs: pairs.length, missingH: g.missingH };
    if (pairs.length) {
      const up = pairs.reduce((a, x) => (x.d > a.d ? x : a));
      const down = pairs.reduce((a, x) => (x.d < a.d ? x : a));
      Object.assign(claim, { maxRise: z(up.d), maxFall: z(-down.d) });
      if (!complete) lower.push("maxRise", "maxFall");
    } else (unknown.maxRise = "insufficient"), (unknown.maxFall = "insufficient");

    // いつもより大きい上がり
    if (normalRise(s.where, p.win, g.to) === undefined) unknown.riseDev = "insufficient";
    else {
      let best: number | null = null;
      let unsure = !complete;
      for (const x of pairs) {
        const m = normalRise(s.where, p.win, x.end);
        if (m == null) {
          unsure = true; // 研究と同じ：いつもの値が無い組は分からない
          continue;
        }
        if (x.d >= p.x) best = best === null ? x.d - m : Math.max(best, x.d - m);
      }
      if (best !== null) {
        claim.riseDev = z(best);
        if (unsure) lower.push("riseDev");
      } else unknown.riseDev = unsure ? "insufficient" : "undefined";
    }
    return { __full: true as const, claim, unknown, lower };
  },
});
