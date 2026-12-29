// きのうの振り返りの材料に入れる「体感が前の日と違ったわけ」（2026-12-29、設計書「計算した値の台帳と表、体感を比べるAPI」の 9 章の段4）。
// 計算も、言えるかの線も、今日のページの札と同じ状態の層（shared/claims/feelReason.ts）。ここは書く役が読む行にするだけで、数えない・判定しない。
// 4 つに分けた数と、時間帯の平均の値は行に出さない（JSON の claim.bands にある。数を増やすと、記事の数の照らしが何でも通す）。いちばん効いた要因は、状態の層が言えると決めたときだけ出す。
import { type Factor, type FeelBand, type FeelGap, feelReasonOf, type FeelSide, isGap, type Way } from "../shared/claims/feelReason";
import { readSaid as t } from "../shared/said";
import type { WeatherRow } from "../shared/types";
import { EXPOSURE_NAME, hoursSaid, onlySaid, PART_NAME, REASON } from "../shared/words/feelReason";
import type { Fact } from "./lookback-facts";

/** 札と同じく、高知だけ。 */
const STATION = "47893";
const WAY = { warmer: "暖かい側", colder: "寒い側" } as const;

/** 1 つの面（日なた・日かげ）の、前の日との差。 */
function sideText({ total, say }: FeelSide): string {
  const size = Math.abs(total).toFixed(1);
  const d = Number(size) === 0 ? "差が0.0℃" : `${size}℃${total > 0 ? "高い" : "低い"}`;
  const why = (f: Factor, way: Way) => t(REASON[f][way]);
  switch (say.kind) {
    case "same":
      return `${d}（ほぼ同じ）`;
    case "cancel":
      return `${d}（ほぼ同じ。${why(say.though, say.thoughWay)}${WAY[say.thoughWay]}、${why(say.by, say.byWay)}${WAY[say.byWay]}に、どちらも大きく効いた）`;
    case "unclear":
      return "暖かい側か寒い側か言えない（照らし合わせた別の式と合わない）";
    case "change":
      return `${d}（いちばん効いた要因は言えない）`;
    case "against":
      return `${d}（平均気温の動きとは逆。いちばん効いた要因は${say.by ? `「${why(say.by, say.way)}」` : "言えない"}）`;
    case "reason":
      return `${d}（いちばん効いた要因は「${why(say.by, say.way)}」${say.flatTemp ? "。平均気温はほぼ同じ" : ""}）`;
  }
}
function bandLine(b: FeelBand | FeelGap): string {
  const name = `${t(PART_NAME[b.id])}（${t(hoursSaid(b))}）の体感温度`;
  if (isGap(b)) return `${name}：分からない（値がそろわないか、風速計が移った前と後）`;
  const [sun, shade] = [sideText(b.sun), sideText(b.shade)];
  const [SUN, SHADE] = [t(EXPOSURE_NAME.sun), t(EXPOSURE_NAME.shade)];
  return `${name}${b.only === null ? "" : `（うち${t(onlySaid(b.only))}）`}：${sun === shade ? `${SUN}も${SHADE}も${sun}` : `${SUN}は${sun}、${SHADE}は${shade}`}${b.noBeam ? "。2日とも直射は無い" : ""}`;
}

/** その日と前の日の観測から。前の日の行が無い・高知でないときは、わけを付けて「言えない」。 */
export function feelFactOf(station: string, date: string, hours: readonly WeatherRow[]): Fact {
  const head = { type: "feelReasonOf", of: "体感温度（UTCI、計算）の、前の日の同じ時間との差（時間帯の平均。日なたは空が開けた場所、日かげは建物や木のかげ。気温の差ではない）" };
  if (station !== STATION) return { ...head, ok: false, why: "高知だけ" };
  const r = feelReasonOf(station, date, hours, hours);
  return r ? { ...head, ok: true, claim: { bands: r.bands, 言えること: r.bands.map(bandLine) } } : { ...head, ok: false, why: "1時間ごとの値がそろう時間帯が無い" };
}
