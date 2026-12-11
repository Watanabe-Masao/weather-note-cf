// 比べる表（CompareBoard）で、列の状態・値を出すか・無いわけを付けるか・差の欄を決める所（段1 比べ、rd-1a）。
// 部品は受け取って描くだけ。ここは 12/11 に部品の中から移しただけで、決め方は変えていない。
import { signedDiff } from "./design/format";

/** 表の行（系列）が読む行の項目。1日の値を時別から出す系列は、その時別の項目。 */
const SERIES_FIELD: Record<string, string> = {
  visibilityMin: "visibility",
  visibilityMax: "visibility",
  visibilityMedian: "visibility",
  pressureMax: "pressure",
  pressureMin: "pressure",
  brightHours: "sun",
};
export const seriesField = (key: string) => SERIES_FIELD[key] ?? key;

/** 行の項目ではなく、計算で出す系列（無いときは理由を付けず、今までどおり空ける）。 */
export const COMPUTED_SERIES: ReadonlySet<string> = new Set(["range", "feel", "baseline", "usualLight"]);

/** 列の状態：範囲の外の薄い日は、読み込めていなければ「範囲外」。それ以外は日の状態（無ければ読み込み中） */
export const columnState = <S extends string>(faded: boolean, dayState: S | undefined): S | "outside" | "empty" =>
  faded && dayState !== "ready" ? "outside" : (dayState ?? "empty");

/** 予報にしか無い系列（降水確率など）は、予報の日でなければ出さない */
const forecastOnlyHidden = (forecastOnly: boolean | undefined, rowType: string | undefined) => !!forecastOnly && rowType !== "forecast";

/** 値の文字を作るか：読み込めた日で、予報だけの系列を予報でない日に出さないとき */
export const cellShowsValue = (state: string, forecastOnly: boolean | undefined, rowType: string | undefined): boolean =>
  state === "ready" && !forecastOnlyHidden(forecastOnly, rowType);

/** 無いわけの印を付けるか：読み込めた日で、値の文字が空か「—」で、計算の系列でなく、予報だけの系列を隠していないとき */
export const cellNeedsWhy = (state: string, text: string, seriesKey: string, forecastOnly: boolean | undefined, rowType: string | undefined): boolean =>
  state === "ready" && (!text || text === "—") && !COMPUTED_SERIES.has(seriesKey) && !forecastOnlyHidden(forecastOnly, rowType);

/**
 * 差の欄（比べる日の列の、対象の日との差）。
 * - text：符号つきの差。作れなければ「—」
 * - apart：両方に値があるが、観測の方法が違う日どうし（2020-02-03 までの目視の視程など）。差を出さずに「比べられない」（11/25 渡辺さん）。
 *   comparable は両方に値があるときだけ呼ぶ（日が無いときは呼ばない）
 */
export function boardDiffCell(a: number | null, b: number | null, unit: string, comparable: () => boolean): { text: string; apart: boolean } {
  return { text: signedDiff(a, b, unit) || "—", apart: a != null && b != null && !comparable() };
}

/** 比べる表が過去の日の行だけにするか：比べる日が無いか、今日より前（予報の日なら予報だけの行も出す） */
export const comparePastOf = (compareDate: string | null | undefined, today: string): boolean => !(compareDate && compareDate >= today);
