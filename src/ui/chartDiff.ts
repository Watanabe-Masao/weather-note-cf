// 日のグラフの値の表と、比較のまとめの 1 行の値と差。試験できるよう .tsx から分けた。差の 1 文は src/dayDiff.ts。

import { censorOf } from "../../shared/wpe/vars";
import { comparable } from "../../shared/availability";
import { cappedText, type DiffSaid, shownDiffOf } from "../shownDiff";
import { formatNumber } from "../../shared/numbers";

/**
 * 項目の上限（そこで止まる値＝「それ以上」）：取得元の打ち切りの仕様（shared/wpe/vars.ts の censorOf）から。
 * 視程は 20（20 km以上）。打ち切りの無い項目は undefined。
 */
export function atLeastCapOf(metricId: string): number | undefined {
  const cut = censorOf(`hour.${metricId}`);
  return cut?.bound === "atLeast" ? cut.at : undefined;
}

/**
 * 値の表の1行（見ている日・比べる日・差）。`cap`（上限）があれば、差の 1 文（src/dayDiff.ts）と同じ判定：上限の値は「20以上」、どちらも上限なら差は
 * 「不明」、片方だけなら下の端どうしの差を切り捨てて「+7.9以上」「−7.9以下」（12/4 レビュー：前は 20.0／20.0、差 ±0 と出ていた）。
 */
export function tableCells(
  a: number | null,
  b: number | null,
  digits: number,
  cap?: number,
  opts: { unit?: string; apart?: boolean; insufficient?: { a?: boolean; b?: boolean } } = {},
): { a: string; b: string; diff: DiffSaid | null } {
  const text = (v: number | null) => (v == null ? "—" : cap != null && v >= cap ? cappedText(cap) : formatNumber(v, digits));
  // 資料不足（「]」）：値は札つき、差は出さない（DS-10、12/12 渡辺さん。グラフの読み取りの表も比べの表・まとめと同じ）。
  const ins = opts.insufficient ?? {};
  if (ins.a || ins.b) {
    const mark = (t: string, on?: boolean) => (on && /\d$/.test(t) ? `${t}]` : t);
    return { a: mark(text(a), ins.a), b: mark(text(b), ins.b), diff: null };
  }
  // 観測の方法が違う日どうし（comparable）は値を残して差だけ「比べられない」（12/4 19:51 渡辺さん）。上限がからむ差の決まりは shared/claims/shownDiff.ts
  // （時刻ごとの読み取りと同じ 1 か所。12/12 R-01）。
  return { a: text(a), b: text(b), diff: shownDiffOf(a, b, digits, { cap, apart: opts.apart, unit: opts.unit }) };
}

/**
 * 比較のまとめ（CompareSummary）の行のうち、上限を保つ行と、その上限を取る項目（外部レビュー第8回 R8-04）。
 * 視程最小だけ。同じまとまり（大気）の PM2.5・黄砂などには当てない。
 */
const SUMMARY_CAPPED: Record<string, string> = { visibilityMin: "visibility" };
/** その行の単位（差の言葉「長い・短い」を選ぶ）。 */
const SUMMARY_UNIT: Record<string, string> = { visibilityMin: "km" };

/**
 * 比較のまとめの1行の文字（見ている日・比べる日・差）。上限のある行（視程最小）は値の表（tableCells）と同じ判定で
 * 「20以上」「不明」「+7.9以上」「−8.0以下」。ほかの行はこれまでどおり：値は `figure`（まとめは日の値の書き方 dayFigure を渡す）、
 * 差は表に出す値どうし（src/shownDiff.ts）。値が無いときは "—"、差が出せないときは null。
 */
export function summaryCells(
  key: string,
  a: number | null,
  b: number | null,
  digits: number,
  figure: (v: number, side: "a" | "b") => string = (v) => formatNumber(v, digits),
  opts: { dates?: [string | null | undefined, string | null | undefined]; insufficient?: { a?: boolean; b?: boolean } } = {},
): { a: string; b: string; diff: DiffSaid | null } {
  const fin = (v: number | null) => (v != null && Number.isFinite(v) ? v : null);
  const x = fin(a);
  const y = fin(b);
  const metric = SUMMARY_CAPPED[key];
  const cap = metric ? atLeastCapOf(metric) : undefined;
  // 観測の方法が違う日どうし（CompareBoard の差の列と同じ comparable）。方法の変わり目を持つ項目（視程）だけに効く。
  const apart = !!metric && !!opts.dates && !comparable(metric, opts.dates[0], opts.dates[1]);
  if (cap != null) return tableCells(x, y, digits, cap, { unit: SUMMARY_UNIT[key], apart });
  // 資料不足（「]」）：値は札つきで出し、差は出さない（DS-10、12/12 渡辺さん）。
  const ins = opts.insufficient ?? {};
  const mark = (t: string, on?: boolean) => (on && /\d$/.test(t) ? `${t}]` : t);
  const cells = { a: mark(x == null ? "—" : figure(x, "a"), ins.a), b: mark(y == null ? "—" : figure(y, "b"), ins.b) };
  return { ...cells, diff: shownDiffOf(x, y, digits, { insufficient: ins.a || ins.b }) };
}
