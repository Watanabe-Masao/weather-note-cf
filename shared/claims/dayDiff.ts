// 見ている日と、比べる相手の日の差の 1 文に要る状態（比べるのグラフ・表・まとめ、日ごとの札と棒が使う）。文は shared/words/dayDiff.ts。
// - 値の範囲（DayScope）：今日ここまでの観測か、予報か、決まった値か。今日ここまでの観測なら、このあとの予報（RestAhead）を添える。
// - 差（DayDiff）：向きと大きさ、出せないわけ。符号の差（pairDiffState）と同じ決まりで決める。
// - 相手（DiffVersus）：比べ方の名前か、日付。
import { roundJma } from "../numbers";
import { type RestTemp, restOutlook } from "../restTemp";
import type { CompareMode } from "../facts";
import type { WeatherRow } from "../types";
import { dayValueClaim } from "./day";
import { type DiffWay, pairDiffState, type ShownDiff } from "./shownDiff";

/** 今日の値の範囲を分ける項目。 */
export type SoFarItem = "max" | "min" | "rain";
export const isSoFarItem = (key: string): key is SoFarItem => key === "max" || key === "min" || key === "rain";

/** 今日ここまでの値に添える、このあとのこと。 */
export interface RestAhead {
  item: SoFarItem;
  /** このあとの予報の気温（from〜to 時。見せる桁に丸めた、低い方と高い方。同じ数なら high は null）。 */
  range: { from: number; to: number; low: number; high: number | null; digits: number } | null;
  /** 予報が今の値を越えうる・予報の無い時間が残る（雨は、相手以下のとき）・変わらない。 */
  later: "crosses" | "open" | null;
}
/** 値の範囲。rest は、今日ここまでの観測で、添えることがあるときだけ。 */
export type DayScope = { target: "soFar"; rest: RestAhead | null } | { target: "forecast" } | { target: "settled" };

/** 今日ここまでの最高・最低に添えること。何も無ければ null。 */
export function restAheadOf(item: "max" | "min", so: number | null, rest: RestTemp | null, digits: number): RestAhead | null {
  const later = restOutlook(item, so, rest, digits);
  const range = rangeOf(rest, digits);
  return range || later ? { item, range, later } : null;
}
function rangeOf(rest: RestTemp | null, digits: number): RestAhead["range"] {
  if (!rest || rest.min == null || rest.max == null) return null;
  const [low, high] = [roundJma(rest.min, digits), roundJma(rest.max, digits)];
  return { from: rest.from, to: rest.to, low, high: low === high ? null : high, digits };
}

export interface ScopeInput {
  a: number | null;
  b: number | null;
  digits: number;
  day: string;
  today: string;
  rest: RestTemp | null;
}
/**
 * 値の範囲（12/15 再審査 3 回目 K4-01）：見ている日が今日で、項目が最高・最低・雨なら、日の主張（1 日の画面・ひと目・日のまとめと同じ）
 * から「今日ここまでの観測」か「予報のまま」かを読む。12/15 21:16 渡辺さんの決定 ①：今日ここまでの観測なら、差は観測から出た事実として言う
 * （予報ではないので「見込み」は付けない）。「見込み」は予報の値（予報のままの今日、今日より先）だけ。
 * 気温に添えることは、過ぎたこととこれからを分ける（12/16 23:42 実機、渡辺さん「過ぎたこととこれからの事を分けて言うのはどうですか？」、段3 中の決まり①）。
 * 雨は、向きがまだ決まらないとき（相手以下）だけ添える（#1123・B05 で残りの雨の言い方が決まってから同じ形に）。
 * rest（このあとの予報、src/ui/restTemp.ts）は呼ぶ側が必ず渡す（今日でない日・時間の行が無いときは null）。
 */
export function dayScope(row: WeatherRow | null | undefined, station: string, key: string, { a, b, digits, day, today, rest }: ScopeInput): DayScope {
  const marks = day === today && row && station && isSoFarItem(key) ? dayValueClaim(row, station, key).marks : null;
  if (marks?.soFar && isSoFarItem(key)) {
    if (key !== "rain") return { target: "soFar", rest: restAheadOf(key, a, rest, digits) };
    const d = pairDiffState(a, b, digits);
    return { target: "soFar", rest: d.kind === "differs" && d.way === "more" ? null : { item: key, range: null, later: "open" } };
  }
  return { target: day > today || marks?.forecast ? "forecast" : "settled" };
}

/** 差の言葉を持つ単位。 */
const DIFF_UNITS = ["℃", "mm", "cm", "%", "m/s", "h", "hPa", "km"] as const;
export type DiffUnit = (typeof DIFF_UNITS)[number];
const isDiffUnit = (u: string): u is DiffUnit => (DIFF_UNITS as readonly string[]).includes(u);

export type DayDiffResult =
  /** 値はあるが、資料不足（「]」）の値がある（DS-10）。 */
  | { kind: "insufficient" }
  | { kind: "missing"; side: "self" | "partner" }
  | { kind: "bothCapped"; cap: number }
  | { kind: "same"; value: number; digits: number }
  | { kind: "wayOnly"; way: DiffWay }
  | Extract<ShownDiff, { kind: "apart" | "atLeast" | "differs" }>;
export interface DayDiff {
  unit: DiffUnit;
  scope: DayScope;
  result: DayDiffResult;
}

/**
 * 差の 1 文の状態。どちらの日にも値が無い・差の言葉を持たない単位なら null。
 * cap は項目の上限（視程の 20）、apart は観測の方法が違う日どうし（shared/availability.ts comparable、12/4 19:51 渡辺さん）。
 */
export function dayDiff(a: number | null, b: number | null, unit: string, digits: number, scope: DayScope, { cap, apart = false, insufficient = false }: { cap?: number; apart?: boolean; insufficient?: boolean } = {}): DayDiff | null {
  if (!isDiffUnit(unit) || (a == null && b == null)) return null;
  const of = (result: DayDiffResult): DayDiff => ({ unit, scope, result });
  if (a == null || b == null) return of({ kind: "missing", side: b == null ? "partner" : "self" });
  if (insufficient) return of({ kind: "insufficient" });
  const d = pairDiffState(a, b, digits, { cap, apart });
  switch (d.kind) {
    case "none":
      return null;
    case "bothCapped":
      return of({ kind: "bothCapped", cap: cap! });
    case "same":
      return of({ kind: "same", value: roundJma(a, digits), digits });
    default:
      return of(d);
  }
}

/** 比べる相手：比べ方の名前（見ている日が今日か）か、日付（曜日。見ている日と違う年か）。 */
export type DiffVersus = { kind: "mode"; mode: Exclude<CompareMode, "custom">; fromToday: boolean } | { kind: "date"; date: string; weekday: number; otherYear: boolean };
/** 比べ方の名前で呼ぶ相手。日付を選んだときは null（日付で呼ぶ）。 */
export const versusMode = (mode: CompareMode, day: string, today: string): DiffVersus | null => (mode === "custom" ? null : { kind: "mode", mode, fromToday: day === today });
export const versusDate = (date: string, day: string): DiffVersus => ({ kind: "date", date, weekday: new Date(`${date}T00:00:00Z`).getUTCDay(), otherYear: date.slice(0, 4) !== day.slice(0, 4) });
