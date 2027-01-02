// 「ふつう」の物差しの入口（2026-12-20 渡辺さん）。画面と言葉が「ふつう」と言うときは、必ずここを通す（「ふつうという言葉を使う時は同じ型を
// 使用するように強制させましょう」）。見張り（ここを通さずに「ふつう」を書くと落ちる）は画面を移す PR で足す。
//
// 意味：「ふつう」＝いまの気候で、この時季に実際によく出る範囲。平年値（1991〜2020）を物差しにしない。
//   物差しは最近 5 年の実際の値だけで作った表 shared/usualRange.ts（作り方と案の比べは research/standing-normal/usual.md）。
//   段：25〜75% 点の内側（真ん中の半分）が「ふつう」、10〜90% 点の内側が「やや」、2.5〜97.5% 点の内側が「高め・低め」、その外が「かなり」。
//   境目ちょうどの値は内側（ふつうの側）に入れる。値は 0.1℃ に丸めてから比べる（表も 0.1℃）。
//   これは、その時季によく出る範囲の中の位置を言う記述で、まれさ・異常の判定ではない（継-1）。
// 平年との比べは別の意味（平年を名指しして言う。shared/wpe/ops/standing.ts の normalStep）で、そちらの段には「ふつう」の名前を付けない。
// 平均気温は実績が 2 年分しか無いので、5 年そろうまで物差しを持たない（null。12/20 渡辺さん）。表に無い地点も null。
import { roundJma } from "./numbers";
import { type UsualBand, USUAL_RANGE } from "./usualRange";

/** 段の名前（−3〜+3 の順）。「ふつう」の言葉の正本。 */
export const USUAL_WORDS = ["かなり低い", "低め", "やや低め", "ふつう", "やや高め", "高め", "かなり高い"] as const;
export type UsualWord = (typeof USUAL_WORDS)[number];
export type UsualStep = -3 | -2 | -1 | 0 | 1 | 2 | 3;

/** その日の物差し（℃）と、物差しを作った実績の期間。帯は図にそのまま描ける（usual＝ふつうの帯、slight＝ややまで、high＝高め・低めまで）。 */
export interface UsualScale {
  key: "max" | "min";
  date: string;
  /** 中心（実際の値の真ん中を、前後 15 日でならした線）。 */
  mid: number;
  usual: readonly [number, number];
  slight: readonly [number, number];
  high: readonly [number, number];
  /** 物差しを作った実績の期間（例 "2021-11〜2026-10"）。ⓘ に書く。 */
  period: string;
}

/** 物差しを作った期間の最後の月（"2026-10"）。 */
export const usualTableEnd = (s: UsualScale): string => s.period.slice(-7);

/** 値をその日の物差しに置いた答え：段・段の名前・物差し。 */
export interface UsualAnswer {
  v: number;
  step: UsualStep;
  word: UsualWord;
  scale: UsualScale;
}

/** 暦の日（"MM-DD"）の、表の中の位置（2/29 を含む 366 日、うるう年の 2024 年で数える）。 */
const mdIndex = (md: string): number => {
  const [m, d] = md.split("-").map(Number);
  return (Date.UTC(2024, m - 1, d) - Date.UTC(2024, 0, 1)) / 86_400_000;
};

/** その地点・その日の物差し。平均気温・表に無い地点・正しくない日付は null。 */
export function usualScaleAt(station: string, key: string, date: string): UsualScale | null {
  if (key !== "max" && key !== "min") return null;
  const row = USUAL_RANGE.find((x) => x.station === station);
  if (!row || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const b: UsualBand | undefined = row.p[key][mdIndex(date.slice(5))];
  if (!b) return null;
  return { key, date, mid: b[3], usual: [b[2], b[4]], slight: [b[1], b[5]], high: [b[0], b[6]], period: row.period[key] };
}

/** 値の段（−3〜+3）。境目ちょうどは内側。値は 0.1℃ に丸めてから比べる。 */
export function usualStepOf(v: number, s: UsualScale): UsualStep {
  const x = roundJma(v, 1);
  const lv = x >= s.usual[0] && x <= s.usual[1] ? 0 : x >= s.slight[0] && x <= s.slight[1] ? 1 : x >= s.high[0] && x <= s.high[1] ? 2 : 3;
  // 向きはふつうの帯のどちら側か（中心は帯の真ん中とは限らない：分布が偏る時季がある）
  return (x < s.usual[0] ? -lv : lv) as UsualStep;
}

/** 「ふつう」の入口：その地点・その日の値を物差しに置く。物差しが無ければ null（段も言葉も出さない）。 */
export function usualOf(station: string, key: string, date: string, v: number): UsualAnswer | null {
  const scale = usualScaleAt(station, key, date);
  if (!scale || !Number.isFinite(v)) return null;
  const step = usualStepOf(v, scale);
  return { v: roundJma(v, 1), step, word: USUAL_WORDS[3 + step], scale };
}
