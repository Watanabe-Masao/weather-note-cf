// 主張：雨の降り方（12/23 渡辺さん「雨の型もお願いします」。一覧は試験が作る docs/rain-shape.md）。画面では、昨日の雨の札（rainShapeCard.ts）が使う。
// 1 時間ごとの雨の並び（観測・予報）と対象の時間から、降り方を 2 つに分けて言う。
//   時間の形（state）：9 つのうち、必ずちょうど 1 つ。雨なし・ごく弱い雨だけ・短い・ひと続き・降り続く・途中で切れる・2 回・降ったりやんだり・分からない。
//   量の寄り方（leans）：0 個以上。集中・ピーク・同じ強さ・強まる・弱まる・山が 2 つ。どれを言うかは言葉の層（shared/words/rainShape.ts）が決める。
// 「雨の時間」は 1 時間 0.5mm 以上（TH.hourRainLikely）。0.5mm 未満の時間は「なし」と同じにしない（zero で分ける）。
// 切れ目 3 時間・持続 6 時間・集中 7 割は、研究で確かめた雨の型（shared/wpe/patterns.ts の rain.*）と同じ値（食い違えば試験が落ちる）。
//   研究で確かめたのは高知の観測だけ。予報の並びにも当てるが、その妥当さは確かめていない（言葉は「見込み」で終える）。
// 決まり（何が壊れるか、から）：
//   - 1 時間でも欠けたら、形も寄り方も言わない（part）。欠けた時間の値しだいで、つながりも合計も変わる。
//   - 過ぎた時間に残った予報は使わない（分からない）。まだ来ていない時間の観測も使わない。
//   - 予報は 1 つの出どころだけ（混ぜない）。雪・みぞれが降る時間があれば「雨」と言わないので断る。
//   - 対象の時間の端に雨がかかるときは、外側の 1 時間を見る。続いていれば「短い」と言わない。いちばん強い時間が端にあって、
//     外がもっと強いかもしれなければ、集中・ピーク・強まる・弱まるを言わない。
import { isDoubtful } from "../availability";
import { familyOf, skiesOf, weatherOf } from "../ids/weather";
import { roundJma } from "../numbers";
import type { WeatherRow } from "../types";
import { meets, TH } from "../weatherThresholds";
import { type RainTimes, rainTimesOf } from "./rainTimes";

/** 降り方の線（この型の中だけで使う）。研究の型と同じ値のものは、試験が PATTERNS と照らす。 */
export const RAIN_SHAPE = {
  /** 雨の時間のつながりの間がこれ以上あけば「2 回」（rain.intermittent の gap と同じ）。 */
  gapH: 3,
  /** これ以上のつながりは「降り続く」（rain.steady の longest と同じ）。 */
  longH: 6,
  /** これ以下のつながりは「短い雨」（段階5：1〜3 時間の短い雨の日は、集中を見分けられない）。 */
  shortH: 3,
  /** 3 時間に集中：続く 3 時間の量 ÷ 全体。雨の時間は 4 時間以上（rain.burst の win・concentration・hitH と同じ）。 */
  burstH: 3,
  burstShare: 0.7,
  burstWetH: 4,
  /** 寄り方（同じ強さを除く）を言う下限：いちばん強い 1 時間（気象庁の用語「弱い雨」は 1 時間 3mm 未満）。 */
  strongMm: 3,
  /** 1 時間に集中：その 1 時間の量 ÷ 全体（仮）。 */
  hourShare: 0.5,
  /** 集中のとき、ほかの時間はいちばん強い時間のこの割合以下（仮）。山と山の境もこれ。 */
  restShare: 0.5,
  /** ピークに入れる時間：いちばん強い時間のこの割合以上（仮）。 */
  hotShare: 0.7,
  /** ピークの長さの上限（時間、仮）。 */
  peakH: 3,
  /** 同じ強さ・だんだん：つながりの長さの下限（時間、仮）。 */
  steadyH: 4,
  /** 同じ強さ：いちばん多い時間と少ない時間の差が、真ん中の値のこの割合か、evenMm まで（仮）。 */
  evenShare: 0.4,
  evenMm: 1,
  /** だんだん：端の値が、もう片方の端の何倍以上か（仮）。 */
  slopeTimes: 2,
  /** だんだん：1 時間の変わりが、全体の変わりのこの割合まで（1 時間で跳ねる雨を「だんだん」と言わない、仮）。 */
  slopeStep: 0.6,
} as const;

/** 時間の形。 */
export const RAIN_STATES = ["dry", "weak", "short", "run", "long", "pause", "twice", "onoff", "part"] as const;
export type RainState = (typeof RAIN_STATES)[number];
/** 量の寄り方。even は、ほかの寄り方と同時に成り立たない（同じ強さと、集中・ピークは食い違う）。 */
export const RAIN_LEANS = ["even", "rise", "fall", "hour", "burst", "twoPeaks", "peak"] as const;
export type RainLean = (typeof RAIN_LEANS)[number];

/** 時間のまとまり：s 時から e 時まで（対象の日の 0 時から数えた時。24 を超えたら翌日）。 */
export interface HourSpan {
  s: number;
  e: number;
}
/** 対象の時間の端の外側：雨が続いているか。touch は、雨の時間が端に接しているか。 */
export type Beyond = "wet" | "dry" | "unknown";
export interface Edge {
  touch: boolean;
  beyond: Beyond;
}

export interface RainShape {
  kind: "ok";
  station: string;
  /** 時刻の 0 になる日。 */
  date: string;
  frame: HourSpan;
  /** 観測の終わり（これより後は予報）。対象の時間の中の時。 */
  nowH: number;
  state: RainState;
  /** 使った値：観測だけ・予報だけ・両方。分かっている時間が無ければ断るので、必ず決まる。 */
  by: "observed" | "forecast" | "both";
  provisional: boolean;
  /** 値の分かった時間の数と、そのうち雨の時間の数。 */
  known: number;
  wet: number;
  /** 分かった時間の合計（mm、0.1 の桁）。part では全体の合計ではない。 */
  total: number;
  /** 雨の時間のつながり（part では空：欠けた時間でつながりが変わる）。 */
  runs: HourSpan[];
  /** つながりの間の時間が、全部「降っていない」と確かか（予報の 0mm、観測の「--」）。間が無ければ true。 */
  gapsZero: boolean;
  start: Edge;
  end: Edge;
  /** 太陽基準の「日中」とほぼ重なる、ひと続きの雨か（呼ぶ側が日中の時間を渡したときだけ）。 */
  daytime: boolean;
  leans: { [K in RainLean]?: { spans: HourSpan[]; mm: number } };
  /** 「雨の時間」とみる 1 時間の量の線（mm、TH.hourRainLikely）。文が線の数を言うため。 */
  lineMm: number;
  /** 言葉が読む、時刻の言い分け（shared/claims/rainTimes.ts）。 */
  times: RainTimes;
}
export type RainShapeRefusal = "noValue" | "snow" | "mixedForecast";
export type RainShapeClaim = RainShape | { kind: "none"; why: RainShapeRefusal };

export interface RainShapeInput {
  station: string;
  /** 時刻の 0 になる日（YYYY-MM-DD）。 */
  date: string;
  /** 対象の時間（s < e）。例：1 日 {0, 24}、15 時台からあと {15, 24}。 */
  frame: HourSpan;
  /** 今の時刻（date の 0 時から数えた時。切り捨て）。これより前は観測、後は予報だけを使う。過ぎた日は frame.e 以上。 */
  nowH: number;
  /** 時別の行（date と、端の外を見るための前後の日）。n は区間の終わり（15 の値は 14〜15 時）。 */
  rows: readonly WeatherRow[];
  /** 太陽基準の「日中」の n（shared/timeBands.ts の hoursOf(sunDaytime(…))）。 */
  daytime?: readonly number[];
}

const DAY_MS = 86_400_000;
/** 小数の足し算の誤差を落として比べる。 */
const tidy = (v: number) => roundJma(v, 6);

interface Hour {
  v: number;
  zero: boolean;
  fc: boolean;
  provider: string;
  provisional: boolean;
  snow: boolean;
}

/** 1 つの行 → 使える 1 時間か（使えなければ null＝分からない）。h は区間の終わり。 */
function hourOf(r: WeatherRow | undefined, h: number, nowH: number): Hour | null {
  if (!r) return null;
  const fc = r.type === "forecast";
  if (fc !== h > nowH) return null;
  const v = r.rain;
  if (typeof v !== "number" || !Number.isFinite(v) || v < 0) return null;
  const q = r.quality?.rain;
  if (q === "insufficient" || q === "missing" || isDoubtful(r, "rain")) return null;
  const w = v > 0 ? weatherOf(r.weather) : null;
  const snow = v > 0 && ((typeof r.snow === "number" && r.snow > 0) || (w != null && skiesOf(w).some((s) => familyOf(s) === "snow")));
  return { v, zero: v === 0 && (fc || q === "none"), fc, provider: r.provider, provisional: !fc && r.provisional === true, snow };
}

const isWet = (v: number) => meets(TH.hourRainLikely, v);

/** 降り方の主張。入力の取り違え（時間の並び・同じ時刻の行が 2 つ）は投げる。 */
export function rainShapeOf(x: RainShapeInput): RainShapeClaim {
  const made = shapeOf(x);
  return made.kind === "ok" ? { ...made, times: rainTimesOf(made) } : made;
}
function shapeOf(x: RainShapeInput): Omit<RainShape, "times"> | Extract<RainShapeClaim, { kind: "none" }> {
  const { s, e } = x.frame;
  if (!Number.isInteger(s) || !Number.isInteger(e) || !Number.isInteger(x.nowH) || s < 0 || e <= s) throw new Error(`雨の降り方：対象の時間が読めない（${s}〜${e}、今 ${x.nowH}）`);
  const base = Date.parse(`${x.date}T00:00:00Z`);
  const at = new Map<number, WeatherRow>();
  for (const r of x.rows) {
    const h = ((Date.parse(`${r.date}T00:00:00Z`) - base) / DAY_MS) * 24 + r.n;
    if (!Number.isInteger(h) || r.n < 1 || r.n > 24) throw new Error(`雨の降り方：時別の行ではない（${r.date} の ${r.n}）`);
    if (at.has(h)) throw new Error(`雨の降り方：同じ時刻の行が 2 つある（${r.date} の ${r.n} 時）`);
    at.set(h, r);
  }
  const get = (h: number) => hourOf(at.get(h), h, x.nowH);
  // 対象の時間：i 番目は s+i 〜 s+i+1 時（行の時刻は s+i+1）
  const hours = Array.from({ length: e - s }, (_, i) => get(s + i + 1));
  const got = hours.filter((h): h is Hour => h != null);
  if (!got.length) return { kind: "none", why: "noValue" };
  if (got.some((h) => h.snow)) return { kind: "none", why: "snow" };
  if (new Set(got.filter((h) => h.fc).map((h) => h.provider)).size > 1) return { kind: "none", why: "mixedForecast" };

  const wet = got.filter((h) => isWet(h.v)).length;
  const total = roundJma(got.reduce((a, h) => a + h.v, 0), 1);
  const common = {
    kind: "ok" as const,
    station: x.station,
    date: x.date,
    frame: { s, e },
    nowH: x.nowH,
    by: got.every((h) => h.fc) ? ("forecast" as const) : got.some((h) => h.fc) ? ("both" as const) : ("observed" as const),
    provisional: got.some((h) => h.provisional),
    lineMm: TH.hourRainLikely.value,
    known: got.length,
    wet,
    total,
  };
  const none: Edge = { touch: false, beyond: "unknown" };
  if (got.length < hours.length) return { ...common, state: "part", runs: [], gapsZero: false, start: none, end: none, daytime: false, leans: {} };

  const vs = got.map((h) => h.v);
  const runs: HourSpan[] = [];
  vs.forEach((v, i) => {
    if (!isWet(v)) return;
    const last = runs.at(-1);
    if (last && last.e === s + i) last.e += 1;
    else runs.push({ s: s + i, e: s + i + 1 });
  });
  const before = get(s);
  const after = get(e + 1);
  const edge = (touch: boolean, h: Hour | null): Edge => ({ touch, beyond: h == null ? "unknown" : isWet(h.v) ? "wet" : "dry" });
  const start = edge(runs[0]?.s === s, before);
  const end = edge(runs.at(-1)?.e === e, after);
  if (!runs.length) return { ...common, state: isWet(total) ? "weak" : "dry", runs, gapsZero: true, start, end, daytime: false, leans: {} };

  const gaps = runs.slice(1).map((r, i) => ({ s: runs[i]!.e, e: r.s }));
  const gapsZero = gaps.every((g) => got.slice(g.s - s, g.e - s).every((h) => h.zero));
  const first = runs[0]!;
  const len = first.e - first.s;
  const cut = (start.touch && start.beyond !== "dry") || (end.touch && end.beyond !== "dry");
  const state: RainState =
    runs.length > 2 ? "onoff" : runs.length === 2 ? (gaps[0]!.e - gaps[0]!.s >= RAIN_SHAPE.gapH ? "twice" : "pause") : len >= RAIN_SHAPE.longH ? "long" : len <= RAIN_SHAPE.shortH && !cut ? "short" : "run";
  const d = x.daytime;
  const daytime = !!d?.length && runs.length === 1 && !cut && Math.abs(first.s + 1 - d[0]!) <= 1 && Math.abs(first.e - d.at(-1)!) <= 1;
  return { ...common, state, runs, gapsZero, start, end, daytime, leans: leansOf(vs, s, runs, before?.v ?? null, after?.v ?? null) };
}

/** 量の寄り方。vs は欠けの無い 1 時間ごとの量（i 番目は s+i 〜 s+i+1 時）。before・after は対象の時間の外の 1 時間（分からなければ null）。 */
function leansOf(vs: readonly number[], s: number, runs: readonly HourSpan[], before: number | null, after: number | null): RainShape["leans"] {
  const R = RAIN_SHAPE;
  const out: RainShape["leans"] = {};
  const top = Math.max(...vs);
  const sum = tidy(vs.reduce((a, v) => a + v, 0));
  const wetN = vs.filter(isWet).length;
  const one = runs.length === 1 ? vs.slice(runs[0]!.s - s, runs[0]!.e - s) : null;
  const span = (i0: number, i1: number): HourSpan => ({ s: s + i0, e: s + i1 + 1 });

  // 同じ強さ：ひと続きで、どの時間もほぼ同じ量。成り立てば、ほかの寄り方は言わない（4 時間同じ量なら、3 時間に 75% 入って「集中」にもなってしまう）。
  if (one && one.length >= R.steadyH) {
    const lo = Math.min(...one);
    const mid = tidy((top + lo) / 2);
    if (tidy(top - lo) <= Math.max(R.evenMm, tidy(mid * R.evenShare))) return { even: { spans: [runs[0]!], mm: mid } };
  }
  if (top < R.strongMm) return out;

  // いちばん強い時間が対象の時間の端にあって、外の 1 時間が分からない・まだ強いなら、その山は途中で切れている。
  const calm = (v: number | null) => v != null && v < tidy(top * R.restShare);
  const whole = (i0: number, i1: number) => (i0 > 0 || calm(before)) && (i1 < vs.length - 1 || calm(after));
  const put = (k: RainLean, idx: [number, number][], mm = top) => {
    if (idx.every(([a, b]) => whole(a, b))) out[k] = { spans: idx.map(([a, b]) => span(a, b)), mm };
  };
  const iTop = vs.indexOf(top);
  const iTopLast = vs.lastIndexOf(top);

  // だんだん強まる・弱まる：ひと続きで、一度も戻らず、1 時間で跳ねない。mm はいちばん強い時間の量、区間はその時間。
  if (one && one.length >= R.steadyH) {
    const slope = (xs: readonly number[]) => {
      const d = xs.slice(1).map((v, i) => tidy(v - xs[i]!));
      const all = tidy(xs.at(-1)! - xs[0]!);
      return d.every((v) => v >= 0) && xs.at(-1)! >= tidy(xs[0]! * R.slopeTimes) && Math.max(...d) <= tidy(all * R.slopeStep);
    };
    if (slope(one)) put("rise", [[iTop, iTopLast]]);
    if (slope([...one].reverse())) put("fall", [[iTop, iTopLast]]);
  }
  // 1 時間に集中：全体の半分以上で、ほかのどの時間もその半分以下。
  const rest = (i0: number, i1: number) => vs.every((v, i) => (i >= i0 && i <= i1) || v <= tidy(top * R.restShare));
  if (wetN >= 2 && top >= tidy(sum * R.hourShare) && rest(iTop, iTop)) put("hour", [[iTop, iTop]]);
  // 3 時間に集中：続く 3 時間に 7 割以上で、その外はどの時間もいちばん強い時間の半分以下。端の雨の無い時間は区間から外す。いちばん多い 3 時間が 2 通りなら言わない。
  if (wetN >= R.burstWetH) {
    const wins = new Map<string, { a: number; b: number; v: number }>();
    for (let i = 0; i + R.burstH <= vs.length; i++) {
      let [a, b] = [i, i + R.burstH - 1];
      while (a < b && !isWet(vs[a]!)) a++;
      while (b > a && !isWet(vs[b]!)) b--;
      // 量は、言う区間（外したあと）で数える：外した時間の弱い雨を「この区間に 7 割」に入れない。
      const v = tidy(vs.slice(a, b + 1).reduce((p, q) => p + q, 0));
      wins.set(`${a}-${b}`, { a, b, v });
    }
    const most = Math.max(...[...wins.values()].map((w) => w.v));
    const best = [...wins.values()].filter((w) => w.v === most);
    if (best.length === 1 && best[0]!.b > best[0]!.a && most >= tidy(sum * R.burstShare) && rest(best[0]!.a, best[0]!.b)) put("burst", [[best[0]!.a, best[0]!.b]], most);
  }
  // 山：いちばん強い時間の半分以上が続く所のうち、7 割以上の時間を含むもの。
  const hills: [number, number][] = [];
  let hill: number[] = [];
  const close = () => {
    const hot = hill.filter((i) => vs[i]! >= tidy(top * R.hotShare));
    if (hot.length) hills.push([hot[0]!, hot.at(-1)!]);
    hill = [];
  };
  vs.forEach((v, i) => (v >= tidy(top * R.restShare) ? hill.push(i) : close()));
  close();
  const size = hills.reduce((a, [p, q]) => a + q - p + 1, 0);
  // 強い時間が雨の時間の半分を超えたら、山ではなく「ずっと強い」。
  if (hills.every(([p, q]) => q - p + 1 <= R.peakH) && size * 2 <= wetN) {
    if (hills.length === 1) put("peak", hills);
    if (hills.length === 2) put("twoPeaks", hills);
  }
  return out;
}
