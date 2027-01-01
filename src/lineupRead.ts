// 並べるの読み取り（1/1 渡辺さん「並べるは気象の特徴を発見するための道具」）：対象日が、並べた日の全体の中でどこにあるか。
// 順位と統計値の計算は WPE の演算（shared/wpe/publicPeriod.ts の placeAmong）。ここは、並べた日の値の集め方と言葉だけ。
// 決まり（docs/data-selection.md DS-11 と同じ）：表示の桁で比べる・同じ値は同じ順位・値の無い日は数えない・予報は「見込み」・今日ここまでの値には順位を付けない。
import { changesBetween } from "../shared/availability";
import type { CompareMode } from "../shared/facts";
import { roundJma } from "../shared/numbers";
import { meets, TH } from "../shared/weatherThresholds";
import type { Stats } from "../shared/wpe/ops/standing";
import { placeAmong } from "../shared/wpe/publicPeriod";
import type { Lineup } from "./lineup";

/** 並べる数の選び方（もとの日を除いた、さかのぼる数）。 */
export const LINE_SIZES = [5, 10, 30] as const;
export type LineSize = (typeof LINE_SIZES)[number];
/** 順位を言うのに要る、並べた日の数。 */
const MIN_OTHERS = 3;

const UNIT: Record<Exclude<CompareMode, "custom">, string> = { sameDate: "年", sameWeekday: "年", lastWeek: "週", nextWeek: "週", yesterday: "日" };
export const sizeText = (mode: CompareMode, n: number) => (mode === "custom" ? `選んだ${n}日` : `${mode === "nextWeek" ? "先" : "過去"}${n}${UNIT[mode]}`);
/** 並べた日の呼び方：「過去10年の同じ日付」。 */
export const setName = (mode: CompareMode, n: number) => sizeText(mode, n) + (mode === "sameDate" ? "の同じ日付" : mode === "sameWeekday" || mode === "lastWeek" || mode === "nextWeek" ? "の同じ曜日" : "");
/** 読み取りの欄の題。個別で、対象日が並びのもとの日と違うときは、もとの日も言う。label は日付の書き方。 */
export function lineTitle(target: string, l: Lineup, mode: CompareMode, label: (d: string) => string): string {
  if (!l.slots.some((s) => s.date && s.date !== target)) return `${label(target)}と並べる日がまだありません`;
  const n = mode === "custom" ? l.slots.filter((s) => s.date !== target).length : l.slots.length - 1;
  return `${label(target)}と、${mode !== "custom" && l.base !== target ? `${label(l.base)}・` : ""}${setName(mode, n)}`;
}
/** 並べた日（対象日を除く）。 */
export const othersOf = (l: Lineup, target: string): string[] => l.slots.flatMap((s) => (s.date && s.date !== target ? [s.date] : []));

/**
 * 並べた日と対象日の間に、測り方の変わり目（shared/availability.ts の台帳）があるか。あれば、いちばん新しい変わり目の日。
 * 風は 2023 年に測る高さが 15.5m から 58.8m に、日照も同じ時に置き場所が変わったので、またいだ順位と平均は言わない
 * （1978 年からの順位で日照を広げないのと同じ。shared/claims/sameSeason.ts）。高知での日付を確かめた変わり目だけを使う。
 */
export const changeIn = (key: string, target: string, days: readonly string[]): string | null =>
  days.flatMap((d) => changesBetween(key, d, target)).filter((c) => c.confirmed).map((c) => c.from).sort().at(-1) ?? null;

/** 大きい側・小さい側の言い方。 */
const SIDES: Record<string, [string, string]> = { rain: ["多い", "少ない"], sun: ["長い", "短い"], radiation: ["多い", "少ない"], wind: ["強い", "弱い"], pmMean: ["多い", "少ない"], dustMax: ["多い", "少ない"], visibilityMin: ["良い", "悪い"], spread: ["大きい", "小さい"] };
/** 視程計の上限（km）。それより遠い日も 20 になる。 */
export const VISIBILITY_CAP = 20;
/** 上限に届かない日の呼び方（数は上限そのもので、その日の値ではない）。 */
export const HAZY = "20kmに届かない日";
const sidesOf = (key: string) => SIDES[key] ?? ["高い", "低い"];

export interface Place {
  key: string;
  now: number | null;
  /** 並べた日（もとの日を除く）の値。表示の桁。 */
  others: number[];
  stats: Stats | null;
  /** 順位の言葉（「低い方から2番目」）。言えないときは null。 */
  word: string | null;
  /** 対象日を入れた数。 */
  of: number;
  /** 同じ値の日がほかにあるか。 */
  tie: boolean;
  /** 1mm 以上の雨の日の数（降水だけ）。 */
  wet: number | null;
  /** 視程が上限（20km）に届かない日の数（視程だけ）。 */
  hazy: number | null;
  /** 並びの途中で測り方が変わった日（またいだ順位と平均は言わない）。 */
  changed: string | null;
}

export function placeOf(key: string, now: number | null, values: readonly (number | null)[], digits: number, soFar: boolean, changed: string | null = null): Place {
  const r = (v: number) => roundJma(v, digits);
  const others = values.filter((v): v is number => v != null).map(r);
  const v = now == null ? null : r(now);
  const { stats, ranks } = placeAmong(others, v);
  const base = { key, changed, now: v, others, stats, of: others.length + 1, wet: key === "rain" ? others.filter((x) => meets(TH.rainDay, x)).length : null, hazy: key === "visibilityMin" ? others.filter((x) => x < VISIBILITY_CAP).length : null };
  // 降らない日は同じ 0mm が、見通しのよい日は同じ上限の 20km がならぶので、順位でなく日の数で言う。
  if (v == null || !ranks || soFar || changed || others.length < MIN_OTHERS || (key === "rain" && v === 0) || (key === "visibilityMin" && v >= VISIBILITY_CAP)) return { ...base, word: null, tie: false };
  const { high, low, same } = ranks, [up, down] = sidesOf(key);
  const word = high <= low ? (high === 1 ? `いちばん${up}` : `${up}方から${high}番目`) : low === 1 ? `いちばん${down}` : `${down}方から${low}番目`;
  return { ...base, word, tie: same > 0 };
}
