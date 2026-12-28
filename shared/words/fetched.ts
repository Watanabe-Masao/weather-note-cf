// 言葉：記録・予報の届き具合。状態（shared/claims/fetched.ts）の名前から選ぶだけで、店は見ない。
import type { AirMiss, ChartEmpty, ComfortMiss, Missing, WxMiss } from "../claims/fetched";
import { type Said, say } from "../said";

const THING: Readonly<Record<Missing["what"], { record: Said; outlook: Said }>> = {
  day: { record: say`この日の記録`, outlook: say`この日の予報` },
  hours: { record: say`時間ごとの値`, outlook: say`時間ごとの予報` },
};
/**
 * 値が無いときの言い方。取得失敗は「取れませんでした」（12/12 渡辺さん J2）。行の無い過ぎた日は無いと言い切らず「見つかりません」
 * （正本 whyMissing の判定できない、S-05）。先の日（予報）で行が無いのは予報の範囲の外（対象外）なので「ありません」のまま。
 */
export function missingSaid({ state, what, future }: Missing): Said {
  const thing = future ? THING[what].outlook : THING[what].record;
  if (state === "failed") return say`${thing}を取れませんでした`;
  return future ? say`${thing}はありません` : say`${thing}が見つかりません（まだ出ていないのか、観測していないのかは分かりません）`;
}

/** 1 日の画面の時間ごとの面を読んでいる間。 */
export const HOURS_WAIT: Said = say`時間ごとの値を読み込み中…`;

/** ひと目のグラフに描く値が無いとき。 */
export function chartEmptySaid(e: ChartEmpty): Said {
  if (e.kind === "loading") return say`時間ごとの値を読み込んでいます…`;
  if (e.kind === "missing") return say`この日の${missingSaid(e.of)}。`;
  return e.air ? say`この日の空気の時間ごとの値はありません。` : say`この日の時間ごとの値はありません。`;
}

const AIR_MISS: Readonly<Record<AirMiss, Said>> = { failed: say`取れませんでした`, noValue: say`値なし`, loading: say`読み込み中` };
export const airMissSaid = (m: AirMiss): Said => AIR_MISS[m];

/** 札の中の「判定できない」：1 語では、初めての人には壊れて見えた（12/18 初見の予行）。意味は正本の undetermined と同じ。 */
export const UNSURE_SAID: Said = say`記録から値を確かめられません`;

/** 雨雲の一覧を読んでいる間と、取れなかったとき。 */
export const radarListSaid = (s: "loading" | "failed"): Said => (s === "loading" ? say`読んでいます…` : say`雨雲の一覧が取れませんでした（雨がないという意味ではありません）。`);

/** 肌感の欄に値が無いとき。 */
const COMFORT_MISS: Readonly<Record<ComfortMiss, Said>> = { later: say`記録後に表示`, unknownCentre: say`未特定`, loading: say`読み込み中`, shortHistory: say`履歴不足` };
export const comfortMissSaid = (m: ComfortMiss): Said => COMFORT_MISS[m];

/** 天気の印が無い時刻の説明（印の読み上げの名前につなぐので、文字で返す）。 */
export function wxMissText(m: WxMiss): string {
  switch (m.kind) {
    case "codes":
      return `気象庁の天気の番号 ${m.codes.join("・")} は届きましたが、表示の文字に変換できない番号です（まだ確かめていない番号）`;
    case "absent":
      return "気象庁の記録で、この時刻の天気は欠測（×）";
    case "unobserved":
      return "気象庁の記録で、この時刻の天気は欠測または未観測を示す記号（///）";
    case "blank":
      return "この時刻の天気の記録が空欄です。まだ出ていないのか、観測していないのかは、記録からは決められません";
  }
}
