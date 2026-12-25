// 雨の見込みの状態：いつ降り出し、いつ強まり、いつ上がるか（1 日の画面のカードと地図の板。12/25 渡辺さん「新しい案で直す」）。
// 今から先を 1 本の並びにして、そこから答えを 1 つ決める。文は shared/words/rainOutlook.ts、帯の図は src/ui/rainNow/RainBand.tsx。
// 事実（こまの一覧と、地点の段）は shared/rainNow.ts。
import { clockOf, frameKey, type Level, msOf, type RainFrame } from "../rainNow";
import { bandOf, NOWCAST_STEP_MIN, nowcastEnd, RADAR_STALE_MIN, type RainAmount, type RainBand, type RainStrength, strengthOf } from "./rainRadar";

/** 「上がる」と言うのに要る、雨なしの続く長さ（分）。短い晴れ間を「上がる」と言わないため。 */
export const DRY_RUN_MIN = 60;

/**
 * 今から先の 1 こま（今からの分、from〜to）。level は段、雨なしは -1、読めなければ null。five は 5 分ごとの強さ（mm/h）、hour は 1 時間の量（mm）。
 * 出どころの違う予報は、同じ時間について言わない（12/17 渡辺さん、段3 中の①）：5 分ごとの予報の終わりまでは five、その先は hour だけ。
 * 終わりをまたぐ 1 時間のこまは、終わりから先の分だけを使う（前は捨てていて、グラフにある強い雨が言葉に出なかった。12/25 実機 7:56）。
 * 5 分ごとの予報の最後のこまは、その時刻だけの値なので from と to が同じ。
 */
export interface RainSlot {
  from: number;
  to: number;
  level: number | null;
  source: "five" | "hour";
}
export interface RainLine {
  slots: RainSlot[];
  /** 予報の無い時間（一覧の穴）。雨なしではない。 */
  holes: { from: number; to: number }[];
  /** 5 分ごとの予報の終わり（今からの分。無ければ 0）。 */
  split: number;
  /** 並びの終わり。 */
  end: number;
}

/** こまを今から先の 1 本に並べる。段をまだ読んでいないこまがあれば null。 */
export function rainLineOf(frames: readonly RainFrame[], hours: readonly RainFrame[], levels: ReadonlyMap<string, Level>): RainLine | null {
  const split = nowcastEnd(frames);
  const slots: RainSlot[] = [];
  const holes: RainLine["holes"] = [];
  let end = 0;
  const add = (f: RainFrame, start: number, to: number, source: RainSlot["source"]): boolean => {
    const l = levels.get(frameKey(f));
    if (l === undefined) return false;
    const from = Math.max(start, end);
    if (from > end) holes.push({ from: end, to: from });
    slots.push({ from, to, level: typeof l === "number" ? l : null, source });
    end = to;
    return true;
  };
  const five = frames.filter((f) => f.kind !== "hourly" && f.m >= 0).sort((a, b) => a.m - b.m);
  for (const f of five) if (!add(f, f.m, Math.min(f.m + NOWCAST_STEP_MIN, split), "five")) return null;
  for (const h of [...hours].sort((a, b) => a.m - b.m)) if (h.m > end && !add(h, h.m - 60, h.m, "hour")) return null;
  return { slots, holes, split, end };
}

/** 時刻（「15:05」の形）と、正時ならその時。tomorrow は見ている時計の日の次の日か（RN-06）。 */
export interface OutlookTime {
  clock: string;
  hour: number | null;
  tomorrow: boolean;
}
/** 雨の始まり：moment は 5 分ごとの予報の時刻、within は 1 時間の量のこま（その 1 時間のどこか）。 */
export type OutlookStart = { kind: "moment"; at: OutlookTime } | { kind: "within"; from: OutlookTime; to: OutlookTime };
/** 並びの先のこと：unknown は予報がそこまで、gap は一覧の穴、lost は読めないこま。 */
export type Beyond = "unknown" | "gap" | "lost";
/**
 * 答え。
 * - dry：今から穴なく続けて雨なしと読めた終わりまで（穴や読めないこまの先は、雨なしの範囲に入れない。RN-02）
 * - rain：start は降り出し（いま雨なら null）。stop は「上がる」時刻＝雨なしが 60 分以上続く最初の所の始まり。60 分続く雨なしが見つからなければ
 *   null で、until（読めた最後の雨の終わり）までと言い、その先を beyond に（上がる・降り続くと言い切らない。12/16 外部の点検 B09・B11）。
 *   stronger は 5 分ごとの予報の中で今（降り出し）より強い段になる時刻（1 時間の量とは比べない）。strength は「やや強い雨」以上のときだけ
 */
export type RainOutlook =
  | { kind: "loading" | "lost" | "old" }
  | { kind: "dry"; until: OutlookTime; beyond: Beyond; nowLost: boolean }
  | {
      kind: "rain";
      now: RainAmount | "dry" | "lost";
      start: OutlookStart | null;
      stronger: { clock: string; strength: RainStrength | null } | null;
      stop: { at: OutlookTime; dryUntil: OutlookTime; again: OutlookStart | null } | null;
      until: OutlookTime;
      beyond: Beyond;
      partial: boolean;
    };

const isDry = (s: RainSlot) => s.level === -1;
const isRain = (s: RainSlot): s is RainSlot & { level: number } => s.level !== null && s.level >= 0;
const dayOf = (ms: number) => new Date(ms + 9 * 3_600_000).toISOString().slice(0, 10);

/** そのこまで言える終わり：5 分ごとの強さはその時刻だけの値なのでその時刻、1 時間の量はその 1 時間の終わり（短い言葉 radarBriefOf と同じ数え方）。 */
const saidEnd = (s: RainSlot) => (s.source === "five" ? s.from : s.to);

/** 続いている雨なし（穴・読めないこま・雨で切れる）。said は言葉で言える終わり。 */
interface DryRun {
  from: number;
  to: number;
  said: number;
}
function dryRunsOf(slots: readonly RainSlot[]): DryRun[] {
  const runs: DryRun[] = [];
  let open = false;
  for (const s of slots) {
    const last = runs.at(-1);
    if (!isDry(s)) open = false;
    else if (open && last && last.to === s.from) {
      last.to = s.to;
      last.said = saidEnd(s);
    } else {
      runs.push({ from: s.from, to: s.to, said: saidEnd(s) });
      open = true;
    }
  }
  return runs;
}

/** 答えと、帯に描く終わり（stop の 60 分先まで。上がると言えないときは並びの終わりまで）。 */
export interface OutlookView {
  outlook: RainOutlook;
  line: RainLine | null;
  /** 帯の右の端（今からの分）。帯を出さないときは null。 */
  to: number | null;
  /** 上がる所（今からの分）。 */
  stopAt: number | null;
}
const only = (kind: "loading" | "lost" | "old"): OutlookView => ({ outlook: { kind }, line: null, to: null, stopAt: null });

/** nowMs は見ている時計。 */
export function rainOutlookOf(now: string, frames: readonly RainFrame[], hours: readonly RainFrame[], levels: ReadonlyMap<string, Level>, nowMs: number): OutlookView {
  if ((nowMs - msOf(now)) / 60_000 > RADAR_STALE_MIN) return only("old");
  const line = rainLineOf(frames, hours, levels);
  if (!line) return only("loading");
  const { slots, holes, end, split } = line;
  if (!slots.some((s) => s.level !== null)) return only("lost");
  const time = (m: number): OutlookTime => {
    const clock = clockOf(now, m);
    return { clock, hour: clock.endsWith(":00") ? +clock.slice(0, -3) : null, tomorrow: dayOf(msOf(now) + m * 60_000) !== dayOf(nowMs) };
  };
  const startOf = (s: RainSlot): OutlookStart => (s.source === "five" ? { kind: "moment", at: time(s.from) } : { kind: "within", from: time(s.from), to: time(s.to) });
  // m のすぐ先が、穴か・読めないこまか・予報の終わりか。
  const beyondOf = (m: number): Beyond => (holes.some((h) => h.from === m) ? "gap" : slots.some((s) => s.from === m && s.level === null) ? "lost" : "unknown");
  const cur = slots.find((s) => s.from === 0 && s.source === "five");
  const first = slots.find(isRain);
  const runs = dryRunsOf(slots);

  if (!first) {
    // いまのこまだけが読めないときは、その次から数える（雨なしの始まりを「いま」とは言わず、いまは取れなかったと添える）。
    const nowLost = !cur || cur.level === null;
    const run = runs[0]!;
    if (run.from > NOWCAST_STEP_MIN || run.to <= 0) return only("lost");
    return { outlook: { kind: "dry", until: time(run.said), beyond: beyondOf(run.to), nowLost }, line, to: null, stopAt: null };
  }

  // 5 分ごとの予報の終わりがまだ雨なら、そこから始まる雨なし（1 時間の量）の始まりは、その 5 分のあとにする（同じ時刻を雨とも上がるとも言わない）。
  const wetEnd = slots.some((s) => s.source === "five" && s.to === split && s.from === split && isRain(s));
  const stopRun = runs.map((r) => (wetEnd && r.from === split ? { ...r, from: r.from + NOWCAST_STEP_MIN } : r)).find((r) => r.from > first.from && r.to - r.from >= DRY_RUN_MIN);
  const rains = slots.filter(isRain);
  const last = rains.at(-1)!;
  const again = stopRun && rains.find((s) => s.from >= stopRun.to);
  // いちばん強い所は、上がるまでの 5 分ごとの予報の中だけで探す（強さ mm/h と 1 時間の量 mm は比べない。R4）。
  const five = rains.filter((s) => s.source === "five" && (!stopRun || s.from < stopRun.from));
  const from = five[0];
  const peak = five.reduce<(typeof five)[number] | null>((a, b) => (a === null || b.level > a.level ? b : a), null);
  const strength = peak && strengthOf(peak.level);
  const named = strength !== "weak" && strength !== "plain" && from !== undefined && strengthOf(from.level) !== strength;
  return {
    outlook: {
      kind: "rain",
      now: !cur || cur.level === null ? "lost" : cur.level < 0 ? "dry" : { strength: strengthOf(cur.level), band: bandOf(cur.level) },
      start: first === cur ? null : startOf(first),
      stronger: peak && from && peak.level > from.level ? { clock: clockOf(now, peak.from), strength: named ? strength : null } : null,
      stop: stopRun ? { at: time(stopRun.from), dryUntil: time(stopRun.said), again: again ? startOf(again) : null } : null,
      until: time(saidEnd(last)),
      beyond: beyondOf(last.to),
      partial: slots.some((s) => s.level === null) || holes.some((h) => h.from < split),
    },
    line,
    to: stopRun ? Math.min(end, stopRun.from + DRY_RUN_MIN) : end,
    stopAt: stopRun ? stopRun.from : null,
  };
}

/** 帯の上に書く 1 時間の量の段：同じ段が続く所を 1 つにまとめる。 */
export function amountRuns(slots: readonly RainSlot[]): { from: number; to: number; level: number; band: RainBand }[] {
  const out: { from: number; to: number; level: number; band: RainBand }[] = [];
  for (const s of slots) {
    if (s.source !== "hour" || !isRain(s)) continue;
    const last = out.at(-1);
    if (last && last.to === s.from && last.level === s.level) last.to = s.to;
    else out.push({ from: s.from, to: s.to, level: s.level, band: bandOf(s.level) });
  }
  return out;
}
