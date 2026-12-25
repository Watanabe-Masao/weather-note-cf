// 雨雲レーダーの短い言葉に要る状態（1 日の画面の「レーダー：…」・まとめの雨の欄が使う）。文は shared/words/rainRadar.ts。
// カードと地図の板の「雨の見込み」は shared/claims/rainOutlook.ts。
// - まとめの短い言葉（RadarBrief）：いちばん早い雨の時刻か、雨なしと言える終わり。
// 事実（こまの一覧と、地点の段）は shared/rainNow.ts。
import { clockOf, frameKey, type Level, msOf, RAIN_LEVELS, type RainFrame } from "../rainNow";

type Levels = ReadonlyMap<string, Level>;

/** 時間の長さ。 */
export interface Span {
  h: number;
  m: number;
}
const spanOf = (min: number): Span => ({ h: Math.floor(min / 60), m: min % 60 });
/** こまの、今からの隔たり：1 つの時刻（now・ago・ahead）か、1 時間の量の始まりと終わり（across＝今をまたぐ、hours＝正時どうし）。 */
export type FrameGap = { kind: "now" } | { kind: "ago" | "ahead"; at: Span } | { kind: "across" | "between"; from: Span; to: Span } | { kind: "hours"; from: number; to: number };
export function frameGapOf(f: Pick<RainFrame, "m" | "kind">): FrameGap {
  if (f.kind !== "hourly") return f.m === 0 ? { kind: "now" } : f.m < 0 ? { kind: "ago", at: spanOf(-f.m) } : { kind: "ahead", at: spanOf(f.m) };
  const a = f.m - 60;
  if (a < 0) return { kind: "across", from: spanOf(-a), to: spanOf(f.m) };
  return a % 60 === 0 ? { kind: "hours", from: a / 60, to: f.m / 60 } : { kind: "between", from: spanOf(a), to: spanOf(f.m) };
}

export const RADAR_STALE_MIN = 60;
/** 5 分ごとの予報のこまの間（分）。この間で並ばない所は、一覧の穴（その時刻の予報が無い）。 */
export const NOWCAST_STEP_MIN = 5;

/**
 * 届いたこまのうち、いちばん先の時刻（今からの分）。予測の届く範囲を言うためで、気象の値の集計ではない
 * （calc-sites の数える形にしないのは、雨の量などの値でなく、こまの時刻の並びだから）。こまが無ければ 0。
 */
export function reachMinutes(frames: readonly RainFrame[]): number {
  return frames.map((f) => f.m).sort((a, b) => a - b).at(-1) ?? 0;
}

/**
 * 出どころの違う予報は、同じ時間について言わない（12/17 渡辺さん、段3 中の①：1 日の画面で「降りはじめ 10:20ごろ」の隣に
 * 「この先14時間 雨の予測なし」と並び、10〜11 時について 2 つの予報が逆のことを言っていた）。
 * 5 分ごとの予報（降水ナウキャスト）が届いた終わり（今からの分）。5 分ごとのこまは、その時刻の強さ。無ければ 0（今）。
 */
export function nowcastEnd(frames: readonly RainFrame[]): number {
  return reachMinutes(frames.filter((f) => f.kind !== "hourly" && f.m >= 0));
}
/**
 * 今後の雨（1 時間の量のこま。こまは m−60〜m の 1 時間）のうち、5 分ごとの予報の終わりから先の時間だけ。始まりは固定でなく、
 * 届いた 5 分ごとの予報の終わりから取る（1 時間のこまが終わりをまたぐなら、そのこまは使わず次のこまから）。
 */
export function hoursAfterNowcast(frames: readonly RainFrame[], hours: readonly RainFrame[]): RainFrame[] {
  const end = nowcastEnd(frames);
  return hours.filter((h) => h.m > 0 && h.m - 60 >= end);
}
/**
 * 1 時間のこま（m−60〜m の 1 時間、今からの分）を、続いている所ごとにまとめる（12/18 雨のレビュー RN-01）。隣どうし（終わり＝次の始まり）
 * だけつなぎ、すき間は埋めない。こまの数を続いた時間の長さにしないため。
 */
export function hourRuns(hours: readonly RainFrame[]): { from: number; to: number }[] {
  const runs: { from: number; to: number }[] = [];
  for (const m of [...new Set(hours.map((h) => h.m))].sort((a, b) => a - b)) {
    const last = runs.at(-1);
    if (last && m - 60 <= last.to) last.to = Math.max(last.to, m);
    else runs.push({ from: m - 60, to: m });
  }
  return runs;
}

/** 時刻（「15:05」の形）と、正時ならその時。 */
export interface RadarTime {
  clock: string;
  hour: number | null;
}
const timeOf = (now: string, m: number): RadarTime => {
  const clock = clockOf(now, m);
  return { clock, hour: clock.endsWith(":00") ? +clock.slice(0, -3) : null };
};
/** 強さの段の名前（気象庁の「雨の強さと降り方」：10〜20 やや強い、20〜30 強い、30〜50 激しい、50〜80 非常に激しい、80以上 猛烈な）。 */
export type RainStrength = "weak" | "plain" | "ratherStrong" | "strong" | "heavy" | "veryHeavy" | "violent";
export const strengthOf = (l: number): RainStrength => (l >= 7 ? "violent" : l >= 6 ? "veryHeavy" : l >= 5 ? "heavy" : l >= 4 ? "strong" : l >= 3 ? "ratherStrong" : l >= 1 ? "plain" : "weak");
/** 段の幅（from 以上 to 未満）。いちばん下の段は from が null、いちばん上の段は to が null。 */
export type RainBand = { from: null; to: number } | { from: number; to: number | null };
export function bandOf(l: number): RainBand {
  const { from, to } = RAIN_LEVELS[l]!;
  return from === 0 ? { from: null, to } : { from, to: to === Infinity ? null : to };
}
export interface RainAmount {
  strength: RainStrength;
  band: RainBand;
}

/** 雨の始まり：5 分ごとの予報の時刻、1 時間のこまの始まり（正時）、正時でない 1 時間の始まりと終わり。 */
export type RainStart = { kind: "moment"; clock: string } | { kind: "hour"; hour: number } | { kind: "span"; clock: string; end: string };
/**
 * まとめの雨の行の横の短い言葉の状態（#551、11/29 渡辺さん OK の案）：雨雲レーダー（実況・この先1時間・今後の雨 15 時間）で、
 * いちばん早い雨の時刻だけ。行は 1 時間ごとの予報だけで言い、レーダーはここに分ける（出どころを 1 行に混ぜない）。
 *   - こまの段がまだ読めていなければ loading。雨なしとは言わない
 *   - どのこまも読めなければ lost。一部だけ読めずに雨が無ければ、雨なしに beyond: "lost" を添える
 *   - 一覧が古い（実況が 60 分より前）ときは old
 *   - tomorrow は、その時刻が今日（日本時間）でないとき（23時台に「0:00ごろ」と言うとき）。今日かどうかは見ている時計で決める
 *     （一覧の時刻でない。23:55 の一覧を 0:05 に見て、その日の予報を「あす」と言わない。12/18 雨のレビュー RN-06）
 *   - 雨なしは、今から穴なく続けて読めた所まで（12/18 雨のレビュー RN-02）。一覧の穴（5 分ごとの予報の抜け、1 時間のこまの間）や
 *     読めなかったこまの先は、その先が雨なしでも雨なしの範囲に入れない。その先のわけを beyond に（gap＝穴、lost＝読めない、unknown＝分からない）
 * 今後の雨（1 時間の量）の時刻は、その 1 時間の始まり（「1時台」）。始まりが正時でなければ「1:05〜2:05」と 1 時間を言う
 * （「1時台」と言うと、2 時台に降る分を 1 時台と言う。RN-06）。
 */
export type RadarBrief =
  | { kind: "lost" | "old" | "loading" | "raining" }
  | { kind: "dry"; tomorrow: boolean; until: string; beyond: "unknown" | "gap" | "lost" | null }
  | { kind: "rain"; tomorrow: boolean; start: RainStart };

const dayOfMs = (ms: number) => new Date(ms + 9 * 3_600_000).toISOString().slice(0, 10);

/** nowMs は見ている時計。 */
export function radarBriefOf(now: string | null, frames: readonly RainFrame[], hours: readonly RainFrame[], levels: Levels, nowMs: number): RadarBrief {
  if (!now) return { kind: "lost" };
  if ((nowMs - msOf(now)) / 60_000 > RADAR_STALE_MIN) return { kind: "old" };
  // 今後の雨は 5 分ごとの予報の終わりから先だけ（同じ時間を 2 つの予報で言わない。12/17）。
  const ahead = [...frames.filter((f) => f.kind !== "hourly" && f.m >= 0), ...hoursAfterNowcast(frames, hours)];
  if (!ahead.length) return { kind: "lost" };
  const ls = ahead.map((f) => ({ f, l: levels.get(frameKey(f)) }));
  if (ls.some((x) => x.l === undefined)) return { kind: "loading" };
  const ok = ls.filter((x): x is { f: RainFrame; l: number } => typeof x.l === "number");
  if (!ok.length) return { kind: "lost" };
  const cur = ok.find((x) => x.f.kind !== "hourly" && x.f.m === 0);
  if (cur && cur.l >= 0) return { kind: "raining" };
  const rain = ok.filter((x) => x.l >= 0).map((x) => ({ x, start: x.f.kind === "hourly" ? x.f.m - 60 : x.f.m })).sort((a, b) => a.start - b.start)[0];
  // 「あす」は見ている時計の日と比べる（一覧の時刻と比べない。RN-06）。
  const tomorrow = (m: number) => dayOfMs(msOf(now) + m * 60_000) !== dayOfMs(nowMs);
  if (rain) {
    const { clock, hour } = timeOf(now, rain.start);
    const start: RainStart = rain.x.f.kind !== "hourly" ? { kind: "moment", clock } : hour != null ? { kind: "hour", hour } : { kind: "span", clock, end: clockOf(now, rain.x.f.m) };
    return { kind: "rain", tomorrow: tomorrow(rain.start), start };
  }
  // 雨が無いときは、今から穴なく続けて雨なしと読めた所までと言う（届いたこまの終わりまでとしない。途中の穴や読めないこまの先を
  // 雨なしとしない。12/16 外部の点検 B08、12/18 雨のレビュー RN-02）。
  const dry = new Set(ok.map((x) => frameKey(x.f)));
  const known = (f: RainFrame | undefined) => f != null && dry.has(frameKey(f));
  let t = 0;
  let why: "gap" | "lost" | "unknown" | null = null;
  for (;;) {
    const nc = ahead.find((f) => f.kind !== "hourly" && f.m === t + NOWCAST_STEP_MIN);
    const hr = ahead.find((f) => f.kind === "hourly" && f.m - 60 === t);
    const step = known(nc) ? nc : known(hr) ? hr : undefined;
    if (step) {
      t = step.m;
      continue;
    }
    // 5 分ごとの予報の終わりと次の 1 時間のこまの間は、終わりをまたぐ 1 時間のこま（今後の雨の言葉には使わないこま）が雨なしなら、
    // その 1 時間も雨なしの根拠なので埋める（12/18 渡辺さん、雨のレビューの PR-A）。雨なら埋めない（その先は分からない）。
    const bridge = !nc && !hr ? hours.find((f) => f.m > t && f.m - 60 < t) : undefined;
    const bl = bridge ? levels.get(frameKey(bridge)) : null;
    if (bl === undefined) return { kind: "loading" };
    if (bridge && bl === -1) {
      t = bridge.m;
      continue;
    }
    if (t < reachMinutes(ahead)) why = nc || hr ? "lost" : !bridge ? "gap" : typeof bl === "number" ? "unknown" : "lost";
    break;
  }
  if (t <= 0) return { kind: "lost" };
  return { kind: "dry", tomorrow: tomorrow(t), until: clockOf(now, t), beyond: why ?? (ok.length < ls.length ? "lost" : null) };
}
