// 第1層：共通の特徴量（外部レビュー第2回 R2-07・08、承認の注意②、マージ判断の注意 2026-12-02）。
//
// 1つの時系列（時刻の古い順）から、どの気象要素にも使える特徴量を出す。降水専用ではない：
//   閾値を超える続き（spell）… 降水（0.5mm 以上）・高湿（90% 以上）・強風（10 m/s 以上）・視程の低下（2 km 未満）…
//   形 … ピーク・変動性・変化率（傾き）・前後の差・win 時間のいちばん大きな上がり・下がりとその区間・時間の偏り・集中度（区間積算の変数だけ）
// 型（集中・持続・強まり …）はここで決めない（第2層 shared/wpe/patterns.ts が、ここの数と版のある定義で決める）。
//
// 時間は点の数ではなく実際の時刻で数える（条件3）：
//   t は ISO の時刻（"2026-12-02T10:00"、日本時間）。続きの長さは、最初の時刻から最後の時刻まで＋1刻み。
//   刻み（step）は系列の細かさ（1h・10m）。値の無い時刻は、超えた・超えないのどちらにも数えない
//   （続きはそこで切れるが、まとまりを分ける「超えない時間」にも入れない。日付をまたいでも、時刻が続けば1つの続き）。
// 値のある時間の割合が cover に届かなければ足りない（判定できない、条件5）。十分なら、超えた時間が 0 でも「見つからない」は言える。
//
// 主張には区間を持つ（承認の注意③：先行・遅行・包含を後で足せるように）：start・end（最初の続きの始まりと最後の続きの終わり）、
// longestStart・longestEnd（いちばん長い続き）。ピークの時刻 peakAt、時間の偏り bias（超えた時間の重心、窓の始め 0〜終わり 1）。
import { defineOp, type Point } from "../op";
import type { Series } from "../types";
import { varOf } from "../vars";

// 丸め：−0 は 0 に（JSON で往復すると −0 が 0 になり、結果が変わって見えるため）。
const r1 = (v: number) => Math.round(v * 10) / 10 || 0;
const r2 = (v: number) => Math.round(v * 100) / 100 || 0;
const r3 = (v: number) => Math.round(v * 1000) / 1000 || 0;

const STEP_MIN: Record<Series["grain"], number> = { "10m": 10, "1h": 60, "1d": 1440 };
const HOUR = 3_600_000;

/** 時刻（ミリ秒）。ISO の時刻でなければ投げる（呼ぶ側の誤り：続きの長さを数えられない）。 */
function msOf(t: string): number {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(t)) throw new Error(`特徴量の系列の時刻は ISO の時刻だけ（${t}）`);
  return Date.parse(`${t.slice(0, 16)}:00Z`);
}

const iso = (ms: number) => new Date(ms).toISOString().slice(0, 16);

export interface Spell {
  start: string;
  end: string;
  /** 実際の長さ（時間）：最初の時刻から最後の時刻＋1刻み。 */
  hours: number;
  /** 超えた値の時間（値のある時刻だけ。欠けた時刻は入らない）。 */
  wetHours: number;
}

/** 閾値を超える（above＝1 なら以上、0 なら以下）続きを、値の無い時刻をはさんでも切り分ける。 */
export function spellsOf(pts: readonly { ms: number; v: number | null }[], at: number, above: boolean, gapH: number, stepH: number): Spell[] {
  const hit = (v: number | null) => v !== null && (above ? v >= at : v <= at);
  const out: { s: number; e: number; wet: number }[] = [];
  let dryH = Infinity;
  for (const p of pts) {
    if (hit(p.v)) {
      const last = out[out.length - 1];
      if (last && dryH < gapH) {
        last.e = p.ms;
        last.wet += stepH;
      } else out.push({ s: p.ms, e: p.ms, wet: stepH });
      dryH = 0;
    } else if (p.v !== null) dryH += stepH;
  }
  return out.map((x) => ({ start: iso(x.s), end: iso(x.e + stepH * HOUR), hours: r2((x.e - x.s) / HOUR + stepH), wetHours: r2(x.wet) }));
}

/** 最小二乗の傾き（1時間あたり）。 */
function slopeOf(xs: { h: number; v: number }[]): number {
  if (xs.length < 2) return 0;
  const mh = xs.reduce((a, x) => a + x.h, 0) / xs.length;
  const mv = xs.reduce((a, x) => a + x.v, 0) / xs.length;
  const num = xs.reduce((a, x) => a + (x.h - mh) * (x.v - mv), 0);
  const den = xs.reduce((a, x) => a + (x.h - mh) ** 2, 0);
  return den ? num / den : 0;
}

export const seriesFeatures = defineOp({
  id: "series.features",
  version: 1,
  stage: 2,
  label: "時系列の共通の特徴量（閾値を超える続き・ピーク・変動性・傾き・前後の差・集中度・時間の偏り）",
  unit: "（系列の単位・時間）",
  grain: "1h",
  axis: "time",
  needs: ["hour.*"],
  time: ["instant", "sum", "mean", "max", "min"],
  params: {
    at: { value: 0.5, unit: "（系列の単位）", basis: "閾値：既定は降水の気象庁のいちばん小さい単位（0.5mm）。要素ごとに型の定義が上書きする" },
    above: { value: 1, unit: "1＝以上・0＝以下", basis: "閾値を超える向き", min: 0, max: 1, int: true },
    gap: { value: 3, unit: "時間", basis: "続きを分ける、超えない時間の長さ（仮。高知の観測で確かめる）", min: 0 },
    win: { value: 3, unit: "時間", basis: "集中度を見る時間の幅（区間積算の変数だけ）", min: 1 },
    cover: { value: 0.9, unit: "割合", basis: "値のある時間の割合の下限（仮：1日で 2 時間まで欠けてよい）", min: 0, max: 1 },
  },
  enough: (pts, p, s) => {
    const need = Math.ceil(s.points.length * p.cover);
    return pts.length >= need && pts.length > 0 ? null : { have: pts.length, need: Math.max(need, 1), of: "時刻" };
  },
  compute: (pts: readonly Point[], p, s) => {
    const stepH = STEP_MIN[s.grain] / 60;
    const at = new Map(pts.map((x) => [x.t, x.v]));
    const all = s.points.map((x) => ({ ms: msOf(x.t), t: x.t, v: at.get(x.t) ?? null }));
    const t0 = all[0].ms;
    const span = (all[all.length - 1].ms - t0) / HOUR + stepH;
    const vals = all.filter((x): x is { ms: number; t: string; v: number } => x.v !== null);
    const spells = spellsOf(all, p.at, p.above === 1, p.gap, stepH);
    const longest = spells.reduce<Spell | null>((a, x) => (!a || x.hours > a.hours ? x : a), null);
    const hitHours = spells.reduce((a, x) => a + x.wetHours, 0);
    // ピーク：超える向きの端（以上なら最大、以下なら最小）。
    const peak = vals.reduce((a, x) => (p.above === 1 ? (x.v > a.v ? x : a) : x.v < a.v ? x : a), vals[0]);
    const mean = vals.reduce((a, x) => a + x.v, 0) / vals.length;
    const sd = Math.sqrt(vals.reduce((a, x) => a + (x.v - mean) ** 2, 0) / vals.length);
    const slope = slopeOf(vals.map((x) => ({ h: (x.ms - t0) / HOUR, v: x.v })));
    // 前後の差：窓を時刻で半分に分けた、後の半分の平均 − 前の半分の平均。
    const mid = t0 + (span * HOUR) / 2;
    const half = (xs: typeof vals) => (xs.length ? xs.reduce((a, x) => a + x.v, 0) / xs.length : null);
    const early = half(vals.filter((x) => x.ms < mid));
    const late = half(vals.filter((x) => x.ms >= mid));
    // 時間の偏り：超えた時刻の重心（窓の始め 0〜終わり 1）。超えた時刻が無ければ持たない。
    const hits = vals.filter((x) => (p.above === 1 ? x.v >= p.at : x.v <= p.at));
    const bias = hits.length ? hits.reduce((a, x) => a + (x.ms - t0) / HOUR + stepH / 2, 0) / hits.length / span : null;
    const claim: Record<string, number | string> = {
      span: r2(span),
      covered: r2(vals.length * stepH),
      events: spells.length,
      hitHours: r2(hitHours),
      frequency: r3(hitHours / (vals.length * stepH)),
      longest: longest ? longest.hours : 0,
      peak: r2(peak.v),
      peakAt: peak.t,
      mean: r2(mean),
      sd: r2(sd),
      slope: r3(slope),
      ...(early != null && late != null ? { rise: r2(r2(late) - r2(early)) } : {}),
      ...(bias != null ? { bias: r3(bias) } : {}),
      ...(spells.length ? { start: spells[0].start, end: spells[spells.length - 1].end } : {}),
      ...(longest ? { longestStart: longest.start, longestEnd: longest.end } : {}),
    };
    // いちばん大きな上がり・下がり（win 時間の間の変化、急変）と、その区間（承認の注意③：複合の時間の整合に使う）。
    {
      const n = Math.max(1, Math.round(p.win / stepH));
      let up: { d: number; s: number; e: number } | null = null;
      let down: { d: number; s: number; e: number } | null = null;
      for (let i = 0; i + n < all.length; i++) {
        const a0 = all[i].v;
        const a1 = all[i + n].v;
        if (a0 === null || a1 === null) continue;
        const d = a1 - a0;
        if (!up || d > up.d) up = { d, s: all[i].ms, e: all[i + n].ms };
        if (!down || d < down.d) down = { d, s: all[i].ms, e: all[i + n].ms };
      }
      if (up) Object.assign(claim, { maxRise: r2(up.d), maxRiseStart: iso(up.s), maxRiseEnd: iso(up.e) });
      if (down) Object.assign(claim, { maxFall: r2(-down.d), maxFallStart: iso(down.s), maxFallEnd: iso(down.e) });
    }
    // 区間積算（降水・日照・日射）だけ：合計と、win 時間のいちばん多い量・その割合（集中度）。
    if (varOf(s.var)?.time === "sum") {
      const total = vals.reduce((a, x) => a + x.v, 0);
      const n = Math.max(1, Math.round(p.win / stepH));
      let top = 0;
      for (let i = 0; i < all.length; i++) {
        let sum = 0;
        for (let j = i; j < Math.min(all.length, i + n); j++) sum += all[j].v ?? 0;
        top = Math.max(top, sum);
      }
      claim.total = r1(total);
      claim.peakWin = r1(top);
      if (total > 0) claim.concentration = r2(top / total);
      // 強まり：続き（最初から最後）を時刻で前後に分けた、(後 − 前) / 合計。
      if (spells.length) {
        const s0 = msOf(spells[0].start);
        const s1 = msOf(spells[spells.length - 1].end);
        const m = (s0 + s1) / 2;
        const inSpan = vals.filter((x) => x.ms >= s0 && x.ms < s1);
        const sum = (xs: typeof vals) => xs.reduce((a, x) => a + x.v, 0);
        if (total > 0) claim.build = r2((sum(inSpan.filter((x) => x.ms >= m)) - sum(inSpan.filter((x) => x.ms < m))) / total);
      }
    }
    return claim;
  },
});
