// 体感の一日の流れの状態（2026-12-29 渡辺さん「明け方から夕方にかけては前日よりは気温により暖かく感じられたが、夜にかけては冷える見込み　の型」、
// 同日「もしくは札自体を分けて役割を変えますか？」）：時間帯ごとの体感の差（feelReason.ts）を縦に読み、一日について 1 つだけ言うことを決める。
// 文は shared/words/feelFlow.ts、画面は src/ui/today/FeelFlow.tsx。前の日の同じ時間との比べだけに使う（数えて確かめたのがそれだけ）。
//   区間 … 差が 1 以上で同じ向きの、隣り合う時間帯。区間の差・要因・言えるかは、区間を 1 つの長い時間帯とみなして、時間帯と同じ計算（feelCompareOf）に通す
//   反転 … 言える区間がちょうど 2 つで、向きが逆。高知の 2021-11〜2026-11 で、日なた年 68 日・日かげ年 56 日
//   予報 … 前の区間が全部観測で終わってから言う。後の区間の向きは、前日の予報（3 つのモデル）で 83〜100% 合った。要因は言わない
import type { WeatherRow } from "../types";
import { type Exposure, type Factor, type FeelBand, type FeelContrast, type FeelPart, type FeelReason, type FeelSay, type FeltWord, FEEL_REASON_LINES, feelCompareOf, isGap, type Way } from "./feelReason";

/** 線（どれも仮。日数を数える前に決めた）。 */
export const FEEL_FLOW_LINES = {
  /** 時間帯の差がこれ以上なら、その向きの区間に入れる。 */
  lean: 1,
  /** どちらの区間にも入らない時間帯の数の上限。 */
  loose: 2,
  /** 長い方の区間の、時間帯の数の下限。 */
  long: 2,
} as const;

/** 同じ向きが続く区間。 */
export interface FeelRun {
  first: FeelPart;
  last: FeelPart;
  /** 時間帯 1 つだけの区間か。 */
  alone: boolean;
  way: Way;
  felt: FeltWord;
  slight: boolean;
  /** 区間の全体でいちばん効き、どの時間帯でも同じ向きに効いた物。予報が入る・言えないときは null。 */
  by: Factor | null;
  forecast: boolean;
}
/** 一日について言うこと。どちらの面（日なた・日かげ）も、いつもどれか 1 つ。 */
export type FeelFlow =
  /** 向きが 1 回変わる。 */
  | { kind: "turn"; runs: readonly [FeelRun, FeelRun] }
  /** 2 つの側の対比（日なたと日かげ・朝と昼過ぎ）。 */
  | { kind: "contrast"; band: FeelPart; over: boolean; contrast: FeelContrast }
  /** どの時間帯も、比べる日とほぼ同じ。 */
  | { kind: "same"; over: boolean }
  /** 流れとしては言えない：いちばん違う時間帯。ahead＝比べた中に予報が入る（順は、このあと入れ替わりうる）。 */
  | { kind: "top"; band: FeelPart; over: boolean; ahead: boolean; say: FeelSay }
  /** 値のそろわない時間帯があり、一日の話として言えない。 */
  | { kind: "gap" };

/** 比べる 2 日と、その時間ごとの行。 */
interface Days {
  station: string;
  base: string;
  target: string;
  before: readonly WeatherRow[];
  after: readonly WeatherRow[];
}

/** 同じ向きの、隣り合う時間帯のまとまり。 */
function groupsOf(bands: readonly FeelBand[], exposure: Exposure): { way: Way; bands: FeelBand[] }[] {
  const groups: { way: Way | null; bands: FeelBand[] }[] = [];
  for (const b of bands) {
    const { total } = b[exposure];
    const way = Math.abs(total) < FEEL_FLOW_LINES.lean ? null : total > 0 ? "warmer" : "colder";
    const last = groups[groups.length - 1];
    if (last && last.way === way) last.bands.push(b);
    else groups.push({ way, bands: [b] });
  }
  return groups.flatMap(({ way, bands: g }) => (way ? [{ way, bands: g }] : []));
}

/** 反転：言える区間がちょうど 2 つで、向きが逆。当たらなければ null。bands は、値のそろった一日の全部の時間帯。 */
export function turnOf(days: Days, bands: readonly FeelBand[], exposure: Exposure): readonly [FeelRun, FeelRun] | null {
  const { station, base, target, before, after } = days;
  const told = groupsOf(bands, exposure).flatMap(({ way, bands: g }) => {
    const [a, z] = [g[0]!, g[g.length - 1]!];
    const r = feelCompareOf(station, { date: base, from: a.from, to: z.to }, { date: target, from: a.from, to: z.to }, before, after);
    if ("refused" in r) return [];
    const { say, lead } = r[exposure];
    if (!("felt" in say) || say.way !== way) return [];
    // 0（日の出前の日差しなど、効いていない）は、同じ向きに効いたと数えない
    const steady = lead !== null && g.every((b) => b[exposure].parts[lead] * (way === "warmer" ? 1 : -1) > 0);
    return [{ size: g.length, run: { first: a.id, last: z.id, alone: g.length === 1, way, felt: say.felt, slight: say.slight, by: steady ? lead : null, forecast: r.forecast } }];
  });
  const [one, two] = told;
  if (!one || !two || told.length > 2 || one.run.way === two.run.way || one.run.forecast) return null;
  const { loose, long } = FEEL_FLOW_LINES;
  return Math.max(one.size, two.size) >= long && bands.length - one.size - two.size <= loose ? [one.run, two.run] : null;
}

function flowOf(days: Days, reason: FeelReason, exposure: Exposure): FeelFlow {
  const bands = reason.bands.filter((b): b is FeelBand => !isGap(b));
  const whole = bands.length === reason.bands.length;
  const runs = whole ? turnOf(days, bands, exposure) : null;
  if (runs) return { kind: "turn", runs };
  const head = reason.head[exposure];
  const at = bands.find((b) => b.id === head.band);
  if (head.contrast && at) return { kind: "contrast", band: at.id, over: at.over, contrast: head.contrast };
  if (!whole) return { kind: "gap" };
  const top = bands.reduce((a, b) => (Math.abs(b[exposure].total) > Math.abs(a[exposure].total) ? b : a));
  if (Math.abs(top[exposure].total) < FEEL_REASON_LINES.same) return { kind: "same", over: bands.every((b) => b.over) };
  return { kind: "top", band: top.id, over: top.over, ahead: bands.some((b) => b.forecast), say: top[exposure].say };
}

/** 一日の流れ（面ごと）。reason は、同じ 2 日の時間帯ごとの比べ（feelPairOf）。 */
export const feelFlowsOf = (days: Days, reason: FeelReason): Readonly<Record<Exposure, FeelFlow>> => ({ sun: flowOf(days, reason, "sun"), shade: flowOf(days, reason, "shade") });
