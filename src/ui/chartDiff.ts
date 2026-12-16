// 日のグラフの差の 1 文（Chart.tsx の値の表のいちばん上の行）。試験できるよう .tsx から分けた。

import { censorOf } from "../../shared/wpe/vars";
import { signedDiff } from "../design/format";
import { comparable, INCOMPARABLE } from "../../shared/availability";
import { cappedDiff } from "../dayDetail";
import { formatNumber, roundJma } from "../../shared/numbers";
import { dayValueClaim } from "../../shared/claims/day";
import type { WeatherRow } from "../../shared/types";
import type { RestTemp } from "../todaySplit";

/**
 * 今日の値の範囲（12/15 再審査 3 回目 K4-01）：見ている日が今日で、項目が最高・最低・雨なら、日の主張（1 日の画面・ひと目・日のまとめと同じ）
 * から「今日ここまでの観測」か「予報のまま」かを読む。12/15 21:16 渡辺さんの決定 ①：今日ここまでの観測なら、いつも主語を「今日ここまでの」にして
 * 差を言う（数は観測から出た事実。予報ではないので「見込み」は付けない）。今日ここまでの最高・雨は下限、最低は上限なので、向きがまだ決まらない側
 * （最高・雨が相手以下、最低が相手以上）だけ「このあと上がる（増える・下がる）ことがある」と添えていた（note）。「見込み」は予報の値（予報のままの今日、今日より先）だけ。
 *
 * 12/16 23:42 の実機（残り 18 分・いま 11.7℃・このあとの予報は約 12℃ なのに「ここまでの最低は、このあと下がることがある」）から、気温の添え書きは
 * 過ぎたこととこれからを分けて言う（渡辺さん「過ぎたこととこれからの事を分けて言うのはどうですか？」、段3 中の決まり①）：
 *   - 「このあと（◯〜24時）の予報は ◯℃」（幅なら ◯〜◯℃）。ここまでは観測で「見込み」を付けず、予報の側だけ「予報」と言う（決定①）
 *   - このあとの予報がここまでの値を越えうるときだけ「まだ下がりそう／上がりそう」（最低ならこのあとの予報の最低 ≤ ここまでの最低。最高は逆）
 *   - 予報の無い時間が残るとき（観測待ちで観測も予報も無い時間を含む）は「このあと変わることがある」
 * rest（このあとの予報、src/todaySplit.ts restTempOf）は呼ぶ側が必ず渡す（今日でない日・時間の行が無いときは null）。雨は今の言い方のまま
 * （#1123・B05 で残りの雨の言い方が決まってから同じ形に）。
 */
export function todayLead(row: WeatherRow | null | undefined, station: string, s: { key: string; label: string }, a: number | null, b: number | null, digits: number, day: string, today: string, rest: RestTemp | null): { label: string; future: boolean; soFar: boolean; note?: string } {
  const scope = day === today && row && station && (s.key === "max" || s.key === "min" || s.key === "rain") ? dayValueClaim(row, station, s.key).marks : null;
  const d = a == null || b == null ? 0 : roundJma(roundJma(a, digits) - roundJma(b, digits), digits);
  // 今日ここまでの観測（12/15 21:16 渡辺さんの決定 ①）：数は今日ここまでの観測から出た事実なので、主語を「今日ここまでの」にして言う。
  // 予報ではないので「見込み」は付けない。向きがまだ決まらない側（最高・雨が相手以下、最低が相手以上）だけ、このあと変わりうることを添える。
  if (scope?.soFar && (s.key === "max" || s.key === "min")) {
    const note = restNote(s.key, a, rest, digits);
    return { label: `今日ここまでの${s.label}`, future: false, soFar: true, ...(note ? { note } : {}) };
  }
  if (scope?.soFar) {
    const certain = (s.key === "min" && d < 0) || (s.key !== "min" && d > 0);
    return { label: `今日ここまでの${s.label}`, future: false, soFar: true, ...(certain ? {} : { note: `このあと${s.key === "min" ? "下がる" : s.key === "rain" ? "増える" : "上がる"}ことがある` }) };
  }
  return { label: s.label, future: day > today || !!scope?.forecast, soFar: false };
}

/** 今日ここまでの最高・最低の添え書き（todayLead）。見せる桁で比べる。 */
function restNote(key: "max" | "min", so: number | null, rest: RestTemp | null, digits: number): string | undefined {
  if (!rest) return "このあと変わることがある";
  const r = (v: number) => roundJma(v, digits);
  const parts: string[] = [];
  if (rest.min != null && rest.max != null) {
    const range = r(rest.min) === r(rest.max) ? formatNumber(rest.min, digits) : `${formatNumber(rest.min, digits)}〜${formatNumber(rest.max, digits)}`;
    parts.push(`このあと（${rest.from}〜${rest.to}時）の予報は ${range}℃`);
  }
  const ahead = key === "min" ? rest.min : rest.max;
  const crosses = so != null && ahead != null && (key === "min" ? r(ahead) <= r(so) : r(ahead) >= r(so));
  if (crosses) parts.push(key === "min" ? "まだ下がりそう" : "まだ上がりそう");
  else if (!rest.complete) parts.push("このあと変わることがある");
  return parts.length ? parts.join("、") : undefined;
}

/** 差を言う言葉（単位ごと）：気温は高い・低い、雨は多い・少ない（11/29）。 */
const MORE_LESS: Record<string, [string, string]> = {
  "℃": ["高い", "低い"],
  mm: ["多い", "少ない"],
  cm: ["多い", "少ない"],
  "%": ["高い", "低い"],
  "m/s": ["強い", "弱い"],
  h: ["長い", "短い"],
  hPa: ["高い", "低い"],
  km: ["長い", "短い"],
};

/**
 * 項目の上限（そこで止まる値＝「それ以上」）：取得元の打ち切りの仕様（shared/wpe/vars.ts の censorOf）から。
 * 視程は 20（20 km以上）。打ち切りの無い項目は undefined。
 */
export function atLeastCapOf(metricId: string): number | undefined {
  const cut = censorOf(`hour.${metricId}`);
  return cut?.bound === "atLeast" ? cut.at : undefined;
}

/** 上限つきの値の下の端どうしの差を、表の桁で切り捨てる（下限は切り上げない：20 km以上と 12.04 km は 7.9。12/4 レビュー）。 */
const floorTo = (x: number, digits: number) => {
  const k = 10 ** digits;
  return Math.floor(x * k + 1e-9) / k;
};

/**
 * 差の 1 文（11/29 渡辺さんの言葉の案）：値の表のいちばん上の行（気温なら最高）で言う。
 * 差は表に出す桁に丸めた値どうし。0 なら「どちらも」、片方が無ければ「確認できず」。見ている日が今日より先なら「見込み」。
 * `cap`（上限、視程の 20）を渡すと、上限の値は「それ以上」の下の端として扱う（時間ごとの visibilityDiff と同じ考え方）。
 * 上限かは丸める前の値で見る（19.97 km は上限ではない。12/4 レビュー）：どちらも上限なら差は分からない、片方だけなら「少なくとも」で、
 * 差は下の端どうしを表の桁で切り捨てる（言い切れる大きさだけ）。
 */
export function diffSentence(label: string, unit: string, a: number | null, b: number | null, digits: number, who: string, future: boolean, cap?: number, apart = false, insufficient = false, note?: string): string | null {
  const words = MORE_LESS[unit];
  if (!words) return null;
  if (a == null && b == null) return null;
  // 資料不足（「]」）の値からは差の文を作らない（DS-10「まとめの文には入れない」、12/12 渡辺さん）。
  if (insufficient && a != null && b != null) return `${label}は資料不足の値があるため、差は出せません`;
  if (a == null || b == null) return `${b == null ? `${who}の` : "この日の"}${label}を確認できず、差は出せません`;
  // 観測の方法が違う日どうし（高知の視程・天気は 2020-02-03 に目視から自動に、shared/availability.ts の comparable）は差を言わない（12/4 19:51 渡辺さん）。
  if (apart) return `${label}は、観測の方法が違う日どうしなので比べません`;
  const capA = cap != null && a >= cap;
  const capB = cap != null && b >= cap;
  // note：今日ここまでの観測で向きがまだ決まらないときの添え書き（todayLead）。
  const tail = future ? "見込み" : note ? `（${note}）` : "";
  if (capA && capB) return `${label}は両日とも${cap} ${unit}以上。差は分かりません`;
  if (capA || capB) {
    // 上限の側は「それ以上」なので、差は少なくともこの大きさ（向きは上限の側が大きい）。
    const word = capA ? words[0] : words[1];
    const least = floorTo(capA ? cap! - b : cap! - a, digits);
    // 上限の側（20以上）は上限のすぐ下（19.97）より必ず大きいので「同じか」とは言わない。差の大きさは表の桁で言えない（12/4 19:51 渡辺さん）。
    if (least <= 0) return `${label}は${who}より${word}（差は分かりません）${tail}`;
    return `${label}は、${who}より少なくとも${formatNumber(least, digits)} ${unit}${word}${tail}`;
  }
  // 画面用の差（N9）：表に出す値どうしの差。
  const ar = roundJma(a, digits);
  const br = roundJma(b, digits);
  const d = roundJma(ar - br, digits);
  if (d === 0) return `${label}はどちらも ${formatNumber(ar, digits)}${unit}${note ? `（${note}）` : ""}`;
  return `${label}は${who}より ${formatNumber(Math.abs(d), digits)}${unit} ${d > 0 ? words[0] : words[1]}${tail}`;
}

/**
 * 値の表の1行（見ている日・比べる日・差）。`cap`（上限）があれば、上の 1 文と同じ判定：上限の値は「20以上」、どちらも上限なら差は
 * 「不明」、片方だけなら下の端どうしの差を切り捨てて「+7.9以上」「−7.9以下」（12/4 レビュー：前は 20.0／20.0、差 ±0 と出ていた）。
 */
export function tableCells(
  a: number | null,
  b: number | null,
  digits: number,
  signedDiff: (a: number | null, b: number | null, d: number) => string,
  cap?: number,
  opts: { unit?: string; apart?: boolean; insufficient?: { a?: boolean; b?: boolean } } = {},
): { a: string; b: string; diff: string } {
  const text = (v: number | null) => (v == null ? "—" : cap != null && v >= cap ? `${cap}以上` : formatNumber(v, digits));
  // 資料不足（「]」）：値は札つき、差は出さない（DS-10、12/12 渡辺さん。グラフの読み取りの表も比べの表・まとめと同じ）。
  const ins = opts.insufficient ?? {};
  if (ins.a || ins.b) {
    const mark = (t: string, on?: boolean) => (on && /\d$/.test(t) ? `${t}]` : t);
    return { a: mark(text(a), ins.a), b: mark(text(b), ins.b), diff: "" };
  }
  // 観測の方法が違う日どうし（comparable）：両日の値は残し、差だけ「比べられない」（12/4 19:51 渡辺さん）。
  if (opts.apart && a != null && b != null) return { a: text(a), b: text(b), diff: INCOMPARABLE.label };
  if (cap == null || a == null || b == null || (a < cap && b < cap)) return { a: text(a), b: text(b), diff: signedDiff(a, b, digits) };
  // 上限がからむ差の決まりは cappedDiff（src/dayDetail.ts、時刻ごとの読み取りと同じ 1 か所。12/12 R-01）。
  // 下限が表の桁で 0 のとき（20以上と 19.97）は「長い（差は不明）」（12/4 19:51 渡辺さん。「±0」は確定した差の書き方と紛れる）。
  return { a: text(a), b: text(b), diff: cappedDiff(a, b, digits, cap, MORE_LESS[opts.unit ?? ""] ?? ["大きい", "小さい"]) };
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
 * 差は表に出す値どうし（signedDiff）。値が無いときは "—"、差が出せないときは ""。
 */
export function summaryCells(
  key: string,
  a: number | null,
  b: number | null,
  digits: number,
  figure: (v: number, side: "a" | "b") => string = (v) => formatNumber(v, digits),
  opts: { dates?: [string | null | undefined, string | null | undefined]; insufficient?: { a?: boolean; b?: boolean } } = {},
): { a: string; b: string; diff: string } {
  const fin = (v: number | null) => (v != null && Number.isFinite(v) ? v : null);
  const x = fin(a);
  const y = fin(b);
  const metric = SUMMARY_CAPPED[key];
  const cap = metric ? atLeastCapOf(metric) : undefined;
  // 観測の方法が違う日どうし（CompareBoard の差の列と同じ comparable）。方法の変わり目を持つ項目（視程）だけに効く。
  const apart = !!metric && !!opts.dates && !comparable(metric, opts.dates[0], opts.dates[1]);
  if (cap != null) return tableCells(x, y, digits, signedDiff, cap, { unit: SUMMARY_UNIT[key], apart });
  // 資料不足（「]」）：値は札つきで出し、差は出さない（DS-10、12/12 渡辺さん）。
  const ins = opts.insufficient ?? {};
  const mark = (t: string, on?: boolean) => (on && /\d$/.test(t) ? `${t}]` : t);
  const cells = { a: mark(x == null ? "—" : figure(x, "a"), ins.a), b: mark(y == null ? "—" : figure(y, "b"), ins.b) };
  return { ...cells, diff: ins.a || ins.b ? "" : signedDiff(x, y, digits) };
}
