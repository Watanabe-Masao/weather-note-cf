// 第1層：共通の特徴量（外部レビュー第2回 R2-07・08、第3回 R3-03〜07・12、2026-12-02）。
//
// 1つの時系列を時間の格子（shared/wpe/grid.ts）に置き、どの気象要素にも使える特徴量を出す。降水専用ではない。
// 型（集中・持続 …）はここで決めない（第2層 shared/wpe/patterns.ts）。
//
// 時間（第3回）：
//   - カバレッジは、対象の期間（frame）にあるはずの時間を分母にする（点の数ではない。先頭・末尾の欠測も数える：R3-03）。
//   - 値の時刻は対象区間の終わり。12時の降水は 11〜12時（R3-04）。
//   - 区間の値（降水）は「超えた時間」を時間で、瞬間・前10分の値（湿度・風速）は「続けて超えた観測の回数」で言う（R3-04）。
//     瞬間の値から「その間ずっと超えていた」とは言わないので、continuous（時間）は区間の値のときだけ出す。
//   - 出来事（閾値を超えるまとまり）ごとに、幅（span：中の欠測・短い切れ目も含む）・確かめた時間（hit）・
//     確かめられる連続（continuous）を分ける（R3-05）。持続の判定は continuous か、続けて超えた回数（runs）で。
//   - 変化量・集中度は、格子の上でちょうど win 時間の区間で数える（添字ではない。刻みの倍数でない win は断る：R3-06）。
// 欠測（R3-07）：特徴量ごとに要るデータの条件を持つ。
//   - 欠測があれば、回数・時間・合計は「確かめた分」（下限）として lower に入れる。
//   - 期間の合計・集中度・後半優勢度は、欠測があれば求められない（insufficient）。
//   - 雨が無いので集中度が無い、は定義されない（undefined）。
// 第4回（R3-07 継続）：欠測があるとき、確かめた値から出す数を3つに分ける。
//   下限・上限（lower・upper）… 数学的に保証できる境界：回数・時間・合計・最大（以上の向きのピーク）・いちばん大きな変化
//   推定（estimated）       … 欠測で向きまで変わり得る：平均・変動性・傾き・前後の差・時間の偏り。厳密なパターン判定には使わない
//   不明（unknown）         … 求められない：期間の合計・集中度 …
// 版 3（第4回）：上の区別と、対象の期間が win より短いときの集中度（0 にせず不明：R4-01）。
// 版 4（12/2 渡辺さん）：欠測があるときの出来事の数は、欠測をいちばんつながるように見た数（確かな下限）。確かめた値だけで切った数は eventsObserved（参考）。
//   欠測の値しだいで出来事の始まり・終わりが広がり得るなら、後半優勢度は求められない。
// 丸めない（R3-12）：判定は丸める前の値で行い、丸めは表示の側で。−0 は 0 にする（JSON で往復しても同じに）。
import type { Point } from "../op";
import { defineOp } from "../op";
import { type Grid, gridOf, isoOf, MS_H, slotsFor } from "../grid";
import type { EventSpan, Finding } from "../types";
import { varOf } from "../vars";

const z = (v: number) => v || 0;

/**
 * 欠測がどの値でもあり得るとして、出来事のまとまりを最も少なく見たもの（12/2 渡辺さんの指摘「断続」の誤判定）。
 * 欠測を「超えた」とみなすと、まとまりはいちばんつながる。確かめた「超えた」時間を1つも含まないまとまりは数えない（欠測を超えないとみなせば消える）。
 * 返すのは、そのまとまりのうち確かめた「超えた」時間を含む物の区間（始まり・終わりのミリ秒）。数は出来事の数の確かな下限。
 */
export function eventGroupsMin(g: Grid, at: number, above: boolean, gapH: number): { s: number; e: number }[] {
  const hit = (v: number | null) => v !== null && (above ? v >= at : v <= at);
  const out: { s: number; e: number; real: boolean }[] = [];
  let cur: { s: number; e: number; real: boolean } | null = null;
  let dryH = 0;
  for (const x of g.slots) {
    if (hit(x.v) || x.v === null) {
      if (!cur || dryH >= gapH) {
        if (cur) out.push(cur);
        cur = { s: x.start, e: x.end, real: false };
      }
      cur.e = x.end;
      if (x.v !== null) cur.real = true;
      dryH = 0;
    } else dryH += g.stepH;
  }
  if (cur) out.push(cur);
  return out.filter((x) => x.real).map(({ s, e }) => ({ s, e }));
}

/** 閾値を超える（above＝1 なら以上、0 なら以下）出来事を、格子の上で切り分ける。 */
export function eventsOf(g: Grid, at: number, above: boolean, gapH: number): EventSpan[] {
  const hit = (v: number | null) => v !== null && (above ? v >= at : v <= at);
  type E = { s: number; e: number; hit: number; runs: number; best: number; run: number; cont: number; bestCont: number; missing: number; pendingMissing: number };
  const out: E[] = [];
  let cur: E | null = null;
  let dryH = 0;
  for (const x of g.slots) {
    if (hit(x.v)) {
      if (cur && dryH < gapH) {
        cur.missing += cur.pendingMissing;
      } else {
        if (cur) out.push(cur);
        cur = { s: x.start, e: x.end, hit: 0, runs: 0, best: 0, run: 0, cont: 0, bestCont: 0, missing: 0, pendingMissing: 0 };
      }
      cur.pendingMissing = 0;
      cur.e = x.end;
      cur.hit += g.stepH;
      cur.run += 1;
      cur.cont += g.stepH;
      cur.best = Math.max(cur.best, cur.run);
      cur.bestCont = Math.max(cur.bestCont, cur.cont);
      dryH = 0;
    } else {
      if (cur) {
        cur.run = 0;
        cur.cont = 0;
        if (x.v === null) cur.pendingMissing += g.stepH;
      }
      // 値のある「超えない」時間だけが、まとまりを分ける（欠測は分けない：分断しない）。
      if (x.v !== null) dryH += g.stepH;
    }
  }
  if (cur) out.push(cur);
  return out.map((e) => ({
    start: isoOf(e.s),
    end: isoOf(e.e),
    spanH: (e.e - e.s) / MS_H,
    hitH: e.hit,
    continuousH: g.kind === "interval" ? e.bestCont : null,
    runs: e.best,
    missingH: e.missing,
  }));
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

/** ちょうど k 区間の変化（両端の値がある組だけ）。上がり・下がりのいちばん大きなものと、閾値を超えるすべての候補。 */
export function changesOf(g: Grid, k: number): { d: number; start: number; end: number }[] {
  const out: { d: number; start: number; end: number }[] = [];
  for (let i = 0; i + k < g.slots.length; i++) {
    const a = g.slots[i];
    const b = g.slots[i + k];
    // 時刻は区間の終わり：i の終わりから i+k の終わりまでが、ちょうど k 区間（win 時間）。
    if (a.v !== null && b.v !== null) out.push({ d: b.v - a.v, start: a.end, end: b.end });
  }
  return out;
}

/**
 * 閾値を超えた区間が続く「ひとまとまり」（第4回 R3-09 継続）：欠測・超えない時間をはさまない、実際に条件を満たした区間。
 * 出来事（eventsOf）は短い切れ目や欠測をはさんだ外形、こちらはその中で本当に超えていた区間。複合の時間の関係に使う。
 */
export function runsOf(g: Grid, at: number, above: boolean): { start: number; end: number; i0: number; i1: number }[] {
  const hit = (v: number | null) => v !== null && (above ? v >= at : v <= at);
  const out: { start: number; end: number; i0: number; i1: number }[] = [];
  g.slots.forEach((x, i) => {
    if (!hit(x.v)) return;
    const last = out[out.length - 1];
    if (last && last.i1 === i - 1) (last.end = x.end), (last.i1 = i);
    else out.push({ start: x.start, end: x.end, i0: i, i1: i });
  });
  return out;
}

export const seriesFeatures = defineOp({
  id: "series.features",
  version: 4,
  stage: 2,
  label: "時系列の共通の特徴量（時間の格子の上で：出来事の幅・確かめた時間・連続・回数、ピーク・変動性・傾き・前後の差・変化量・集中度）",
  unit: "（系列の単位・時間）",
  grain: "1h",
  axis: "time",
  needs: ["hour.*"],
  time: ["instant", "sum", "mean", "max", "min"],
  params: {
    at: { value: 0.5, unit: "（系列の単位）", basis: "閾値：既定は降水の気象庁のいちばん小さい単位（0.5mm）。要素ごとに型の定義が上書きする" },
    above: { value: 1, unit: "1＝以上・0＝以下", basis: "閾値を超える向き", min: 0, max: 1, int: true },
    gap: { value: 3, unit: "時間", basis: "出来事を分ける、値のある「超えない」時間の長さ（仮。高知の観測で確かめる）", min: 0 },
    win: { value: 3, unit: "時間", basis: "変化量・集中度を見る幅（刻みの倍数だけ。それ以外は断る：R3-06）", min: 1 },
    cover: { value: 0.9, unit: "割合", basis: "対象の期間のうち値のある時間の割合の下限（仮）", min: 0, max: 1 },
  },
  enough: (pts, p, s) => {
    const g = gridOf(s, pts);
    const n = g.slots.length;
    const need = Math.ceil(n * p.cover);
    const have = g.slots.filter((x) => x.v !== null).length;
    return have >= need && have > 0 ? null : { have: have * g.stepH, need: Math.max(need, 1) * g.stepH, of: "時間（対象の期間のうち）" };
  },
  compute: (pts: readonly Point[], p, s) => {
    const g = gridOf(s, pts);
    const above = p.above === 1;
    const k = slotsFor(g, p.win);
    const obs = g.slots.filter((x): x is { start: number; end: number; v: number } => x.v !== null);
    const complete = g.missingH === 0;
    const events = eventsOf(g, p.at, above, p.gap);
    // 欠測があると、欠測の値しだいでまとまりがつながり、数が減ることもある（確かめた数は下限にならない）。いちばん少なく見た数を下限にする。
    const groups = complete ? null : eventGroupsMin(g, p.at, above, p.gap);
    const unknown: NonNullable<Finding["unknown"]> = {};
    const lower: string[] = [];
    const upper: string[] = [];
    // 第4回（R3-07 継続）：欠測があれば、確かめた値から出す数は推定。平均・変動性・傾き・前後の差・時間の偏りは、欠測で向きまで変わり得る。
    const estimated: string[] = complete ? [] : ["mean", "sd", "slope", "rise", "bias"];
    const claim: Finding["claim"] = {
      frameFrom: isoOf(g.from),
      frameTo: isoOf(g.to),
      stepH: g.stepH,
      coverage: g.coverage,
      missingH: g.missingH,
      durationKind: g.kind === "interval" ? "interval" : "samples",
      win: p.win,
      events: groups ? groups.length : events.length,
      hitH: events.reduce((a, e) => a + e.hitH, 0),
      longestRuns: events.reduce((a, e) => Math.max(a, e.runs), 0),
      longestSpanH: events.reduce((a, e) => Math.max(a, e.spanH), 0),
    };
    if (!complete) {
      lower.push("events", "hitH", "longestRuns");
      claim.eventsObserved = events.length; // 参考：欠測を「超えない」とみなしたときの数（確かめた値だけで切った数）
    }
    if (g.kind === "interval") {
      claim.longest = events.reduce((a, e) => Math.max(a, e.continuousH ?? 0), 0);
      if (!complete) lower.push("longest");
    } else unknown.longest = "undefined"; // 瞬間の値から、その間ずっと超えていた時間は言わない（R3-04）
    if (events.length) Object.assign(claim, { start: events[0].start, end: events[events.length - 1].end });

    // ピーク・平均・変動性・傾き（確かめた値から）
    const peak = obs.reduce((a, x) => (above ? (x.v > a.v ? x : a) : x.v < a.v ? x : a), obs[0]);
    const mean = obs.reduce((a, x) => a + x.v, 0) / obs.length;
    Object.assign(claim, {
      peak: peak.v,
      peakAt: isoOf(peak.end),
      mean: z(mean),
      sd: z(Math.sqrt(obs.reduce((a, x) => a + (x.v - mean) ** 2, 0) / obs.length)),
      slope: z(slopeOf(obs.map((x) => ({ h: (x.end - g.from) / MS_H, v: x.v })))),
    });
    // 前後の差：期間を時間で半分に分けた、後の半分の平均 − 前の半分の平均（両方に値があるとき）
    const mid = (g.from + g.to) / 2;
    const half = (xs: typeof obs) => (xs.length ? xs.reduce((a, x) => a + x.v, 0) / xs.length : null);
    const early = half(obs.filter((x) => x.end <= mid));
    const late = half(obs.filter((x) => x.end > mid));
    if (early !== null && late !== null) claim.rise = z(late - early);
    else unknown.rise = "insufficient";
    // 時間の偏り：超えた区間の中ほどの重心（期間の始め 0〜終わり 1）
    const hits = obs.filter((x) => (above ? x.v >= p.at : x.v <= p.at));
    if (hits.length) claim.bias = z(hits.reduce((a, x) => a + ((x.start + x.end) / 2 - g.from), 0) / hits.length / (g.to - g.from));
    else unknown.bias = "undefined";
    // ピーク：欠測の時間にもっと大きな（以下の向きならもっと小さな）値があったかもしれない。確かめた最大は本当の最大の下限。
    if (!complete) (above ? lower : upper).push("peak");
    // ちょうど win 時間の変化量（R3-06）。確かめた組の最大は、本当の最大の下限（欠けた時間の組にもっと大きな変化があり得る）。
    const ch = changesOf(g, k);
    if (ch.length) {
      const up = ch.reduce((a, x) => (x.d > a.d ? x : a));
      const down = ch.reduce((a, x) => (x.d < a.d ? x : a));
      Object.assign(claim, { maxRise: z(up.d), maxRiseStart: isoOf(up.start), maxRiseEnd: isoOf(up.end), maxFall: z(-down.d), maxFallStart: isoOf(down.start), maxFallEnd: isoOf(down.end) });
      if (!complete) lower.push("maxRise", "maxFall");
    } else (unknown.maxRise = "insufficient"), (unknown.maxFall = "insufficient");

    // 区間積算の変数（降水・日照・日射）だけ
    if (varOf(s.var)?.time === "sum") {
      const observed = obs.reduce((a, x) => a + x.v, 0);
      claim.totalObserved = z(observed);
      if (complete) claim.total = z(observed);
      else (unknown.total = "insufficient"), lower.push("totalObserved");
      // 集中度：win 時間のいちばん多い量 ÷ 合計。欠測があれば、欠けた時間の雨で変わるので求められない（R3-07）。
      // 第4回 R4-01：対象の期間が win より短いと、win 時間の区間が1つも無い（0 にしない）。
      if (g.slots.length < k) (unknown.peakWin = "insufficient"), (unknown.concentration = "insufficient");
      else if (!complete) (unknown.peakWin = "insufficient"), (unknown.concentration = "insufficient");
      else if (observed <= 0) (unknown.concentration = "undefined"), (claim.peakWin = 0);
      else {
        let top = 0;
        for (let i = 0; i + k <= g.slots.length; i++) top = Math.max(top, g.slots.slice(i, i + k).reduce((a, x) => a + (x.v ?? 0), 0));
        claim.peakWin = top;
        claim.concentration = top / observed;
      }
      // 後半優勢度（R3-14：強まりそのものではなく、後半に多いか）：最初の出来事の始まり〜最後の出来事の終わりを時間で前後に分けた (後 − 前)/合計。
      if (!events.length) unknown.lateShare = "undefined";
      else {
        const s0 = Date.parse(`${events[0].start}:00Z`);
        const s1 = Date.parse(`${events[events.length - 1].end}:00Z`);
        const inside = g.slots.filter((x) => x.start >= s0 && x.end <= s1);
        // 欠測が出来事の中にあるか、欠測の値しだいで出来事の始まり・終わりが広がり得る（まとまりにつながり得る）なら求められない。
        const reach = groups?.length ? { s: Math.min(s0, groups[0].s), e: Math.max(s1, groups[groups.length - 1].e) } : { s: s0, e: s1 };
        const widened = g.slots.some((x) => x.v === null && x.start >= reach.s && x.end <= reach.e);
        if (inside.some((x) => x.v === null) || widened) unknown.lateShare = "insufficient";
        else {
          const m = (s0 + s1) / 2;
          const sum = (xs: typeof inside) => xs.reduce((a, x) => a + (x.v ?? 0), 0);
          const tot = sum(inside);
          if (tot > 0) claim.lateShare = z((sum(inside.filter((x) => x.start >= m)) - sum(inside.filter((x) => x.end <= m))) / tot);
          else unknown.lateShare = "undefined";
        }
      }
    }
    return { __full: true as const, claim, unknown, lower, upper, estimated, events };
  },
});
