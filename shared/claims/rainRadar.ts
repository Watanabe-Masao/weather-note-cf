// 雨雲レーダーの言葉に要る状態（1 日の画面の「レーダー：…」・まとめの雨の欄・カードと地図の板の「この先」が使う）。文は shared/words/rainRadar.ts。
// - まとめの短い言葉（RadarBrief）：いちばん早い雨の時刻か、雨なしと言える終わり。
// - この先の言葉（AheadItem）：今／降りはじめ・いちばん強い・やむ／その後と、今後の雨（この先N時間）。段で言う（値そのものは画像から読めない）。
// 事実（こまの一覧と、地点の段）は shared/rainNow.ts。
import { clockOf, frameKey, type Level, msOf, RAIN_LEVELS, type RainFrame } from "../rainNow";

type Levels = ReadonlyMap<string, Level>;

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
const strengthOf = (l: number): RainStrength => (l >= 7 ? "violent" : l >= 6 ? "veryHeavy" : l >= 5 ? "heavy" : l >= 4 ? "strong" : l >= 3 ? "ratherStrong" : l >= 1 ? "plain" : "weak");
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
const amountOf = (l: number): RainAmount => ({ strength: strengthOf(l), band: bandOf(l) });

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

/** 今後の雨の 1 枚の見出しの時間：穴があれば始まりと終わりの時刻、無ければ「◯時から N 時間」か「この先 N 時間」。 */
export type HoursTitle = { kind: "range"; from: string; to: string } | { kind: "from"; at: RadarTime; hours: number } | { kind: "ahead"; hours: number };
/** 今後の雨の 1 枚の答え。missed は読めなかった時間の数（無ければ null）、gap は最初の穴（more はほかにも穴があるか）。 */
export interface HoursSay {
  title: HoursTitle;
  rain: { hours: number; most: { from: string; band: RainBand } } | null;
  missed: number | null;
  gap: { from: string; to: string; more: boolean } | null;
}
/** この先の 1 枚の状態。reach は 5 分ごとの予報が届いた長さ（分）で、1 時間なら null。inMinutes は今の時計からの分（過ぎたら null）。 */
export type AheadState =
  | { kind: "loading" }
  | { kind: "noNowcast" }
  | { kind: "now"; amount: RainAmount | null }
  | { kind: "start"; clock: string; inMinutes: number | null }
  | { kind: "dry"; reach: number | null; partial: boolean }
  | { kind: "peak"; clock: string; amount: RainAmount }
  | { kind: "stop"; clock: string; inMinutes: number | null }
  | { kind: "until"; clock: string }
  | { kind: "lost"; reach: number | null; count: number }
  | { kind: "hoursNone"; listed: boolean }
  | { kind: "hoursLoading" }
  | ({ kind: "hours" } & HoursSay);
/**
 * こま 1 枚の言葉の状態。long は今後の雨（この先N時間）の 1 枚（見出しは届いた長さで替わるので、言葉でなくこれで見分ける。12/16）。
 * span はその言葉が言う時間（今からの分、from〜to）。5 分ごとの予報と今後の雨で、同じ時間を言わないことを
 * 試験で確かめるため（12/17 渡辺さん、段3 中の①）。
 */
export interface AheadItem {
  state: AheadState;
  long?: true;
  span?: { from: number; to: number };
}

/** この先の状態：今／降りはじめ・いちばん強い・やむ／その後・この先15時間。nowMs は見ている時計。 */
export function rainAheadOf(now: string, frames: readonly RainFrame[], hours: readonly RainFrame[], levels: Levels, nowMs: number): AheadItem[] {
  // 「◯分後」は今の時計から数える（一覧の時刻からではない。時間が過ぎても「5分後」と言い続けない。過ぎたら言わない。12/16 外部の点検 B10）。
  const passed = Math.max(0, Math.floor((nowMs - msOf(now)) / 60_000));
  const after = (m: number) => (m - passed > 0 ? m - passed : null);
  const lv = (f: RainFrame | undefined) => (f ? levels.get(frameKey(f)) : undefined);
  const cur = frames.find((f) => f.m === 0);
  const ahead = frames.filter((f) => f.kind === "nowcast");
  const ls = ahead.map((f) => ({ f, l: lv(f) }));
  const out: AheadItem[] = [];
  const add = (state: AheadState) => out.push({ state });
  // 5 分ごとの予報の見出しは届いた長さで（30 分で終わるなら「この先30分」。1 時間と決めない。12/18 雨のレビュー RN-03）。
  const end = nowcastEnd(frames);
  const reach = end > 0 && end < 60 ? end : null;
  // 一覧の穴（5 分ごとに並ばない時刻）は、読めなかったこまと同じく「取れなかった」に数える（無い所を雨なしと言わない。RN-02）。
  let holes = 0;
  for (let m = NOWCAST_STEP_MIN; m <= end; m += NOWCAST_STEP_MIN) if (!ahead.some((f) => f.m === m)) holes++;
  if (lv(cur) === undefined || ls.some((x) => x.l === undefined)) return [{ state: { kind: "loading" } }];
  const curL = lv(cur);
  const lost = ls.filter((x) => typeof x.l !== "number").length + holes;
  if (!ahead.length) add({ kind: "noNowcast" });
  else {
    const rain = ls.filter((x): x is { f: RainFrame; l: number } => typeof x.l === "number" && x.l >= 0);
    if (typeof curL !== "number") add({ kind: "now", amount: null });
    else if (curL >= 0) add({ kind: "now", amount: amountOf(curL) });
    else if (rain[0]) add({ kind: "start", clock: clockOf(now, rain[0].f.m), inMinutes: after(rain[0].f.m) });
    else add({ kind: "dry", reach, partial: lost > 0 });
    if (rain.length) {
      const peak = rain.reduce((a, b) => (b.l > a.l ? b : a));
      add({ kind: "peak", clock: clockOf(now, peak.f.m), amount: amountOf(peak.l) });
      // 最初の雨から 5 分ごとに続けて読めた所をたどる。次が雨なしなら「やむ」、次が無い・読めないなら、そこまでの雨で、その先は
      // 分からない（「降り続く」と言い切らない。12/16 外部の点検 B09・B11。穴や読めないこまを飛ばして、やむ・最後まで雨と言わない。RN-02）。
      const at = (m: number) => ls.find((x) => x.f.m === m);
      let last = rain[0].f.m;
      for (let n = at(last + NOWCAST_STEP_MIN); typeof n?.l === "number" && n.l >= 0; n = at(last + NOWCAST_STEP_MIN)) last = n.f.m;
      const stop = at(last + NOWCAST_STEP_MIN);
      add(stop?.l === -1 ? { kind: "stop", clock: clockOf(now, stop.f.m), inMinutes: after(stop.f.m) } : { kind: "until", clock: clockOf(now, last) });
    }
    if (lost) add({ kind: "lost", reach, count: lost });
  }
  // 5 分ごとの予報の言葉が言う時間（今〜届いた終わり）。
  for (const x of out) x.span = { from: 0, to: end };
  // 今後の雨：雨の時間の数と、いちばん多い1時間（段で）。5 分ごとの予報の終わりから先の時間だけ（出どころの違う予報は、同じ時間に
  // ついて言わない。12/17 渡辺さん）。始まりは届いた 5 分ごとの予報の終わりから取る（固定しない）。
  // 5 分ごとの予報の終わりをまたぐ 1 時間は、終わりの時刻も、その 1 時間も雨のときだけ入れる（雨どうしなら逆のことを言わない）。
  const last = lv(ahead.find((f) => f.m === end));
  const over = hours.filter((h) => h.m > end && h.m - 60 < end && h.m - 60 >= 0).filter((h) => typeof last === "number" && last >= 0 && ((l) => typeof l === "number" && l >= 0)(lv(h)));
  const next = [...over, ...hoursAfterNowcast(frames, hours)].map((f) => ({ f, l: lv(f) }));
  if (!next.length) out.push({ long: true, state: { kind: "hoursNone", listed: hours.some((f) => f.m > 0) } });
  else if (next.some((x) => x.l === undefined)) out.push({ long: true, state: { kind: "hoursLoading" } });
  else {
    const ok = next.filter((x): x is { f: RainFrame; l: number } => typeof x.l === "number");
    const missed = next.length - ok.length;
    const rainy = ok.filter((x) => x.l >= 0);
    const most = rainy.reduce<{ f: RainFrame; l: number } | null>((a, b) => (a == null || b.l > a.l ? b : a), null);
    // 見出しは届いた予測の長さで言う（一覧が途中までなら「◯時から7時間」。15 時間と決めて、無い所まで雨なしと言わない。12/16 外部の点検 B08）。
    // 始まりは 5 分ごとの予報の終わり以降の最初のこまの始まり（「11時から13時間」、12/17）。5 分ごとの予報が無ければ今から（「この先◯時間」）。
    const from = next.map((x) => x.f.m - 60).sort((a, b) => a - b)[0]!;
    const to = reachMinutes(next.map((x) => x.f));
    // 時間の長さは、使った 1 時間のこまの数（割り算で出さない：こまの間は 1 時間とは限らず、発表の違うこまが混ざって
    // 「12.1666…時間」になった。12/17 実機 15:01）。
    const hoursLong = next.length;
    // こまの間に穴があれば「◯から N 時間」と続けて言わない（穴をまたいで 1:05〜2:05 と 2:15〜4:15 を「1:05から3時間」と言った。
    // 12/18 雨のレビュー RN-01）。そのときは始まりと終わりの時刻を言い、穴を添える。span は始まり〜終わり（穴を含む外枠）。
    const runs = hourRuns(next.map((x) => x.f));
    const gaps = runs.slice(1).map((r, k) => ({ from: runs[k]!.to, to: r.from }));
    const title: HoursTitle = gaps.length ? { kind: "range", from: clockOf(now, from), to: clockOf(now, to) } : from > 0 ? { kind: "from", at: timeOf(now, from), hours: hoursLong } : { kind: "ahead", hours: hoursLong };
    out.push({
      long: true,
      span: { from, to },
      state: {
        kind: "hours",
        title,
        rain: most && { hours: rainy.length, most: { from: clockOf(now, most.f.m - 60), band: bandOf(most.l) } },
        missed: missed || null,
        gap: gaps[0] ? { from: clockOf(now, gaps[0].from), to: clockOf(now, gaps[0].to), more: gaps.length > 1 } : null,
      },
    });
  }
  return out;
}
