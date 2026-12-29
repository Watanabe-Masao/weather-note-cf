// 重さの線の表（2026-12-24、重さの層）。札に出すか・どの重さで言うかを決める線を、値・版・確かさ・根拠の場所の組で持つ。
// 行の形は根拠の台帳の GroundsEntry（shared/claims/grounds.ts）と同じ。値を変えたら版を上げる（test/weight/lines.test.ts）。
// 状態を決める線（1℃ の「ほぼ同じ」＝ WORD_BOUNDS.nearSame、続きの線）は状態の側なので、ここには入れない。
// oneDegree：その線を数えたときに 1℃ の線を使ったか。使った行だけ版を書く。使った記録が無い行は "unused"。
import type { GroundsEntry } from "../claims/grounds";

export interface WeightLine extends GroundsEntry {
  oneDegree: "unused" | { line: "nearSame"; version: number };
}

export const WEIGHT_LINES = {
  // 季節の中の最高気温の札：段の大きさ（散らばりの 80% 点の外）。編集上の境目（高知の 5 年で 1 年に約 69 日、設計 第 3 版）。
  "season.step": { says: "季節の札に出す、平年との差の段の大きさ（段）", value: { step: 2 }, version: 1, grounds: "provisional", ref: "設計 第 3 版（季節の中の最高気温の札）・PR #1173", oneDegree: "unused" },
  // 季節の中の最高気温の札：交点の代表日が今日から離れる日数（旬より細かいずれは言わない）。
  "season.days": { says: "季節の札に出す、交点の代表日が今日から離れる日数（日）", value: { days: 14 }, version: 1, grounds: "provisional", ref: "設計 第 3 版（季節の中の最高気温の札）・PR #1173", oneDegree: "unused" },
  // この時季としての段の札：±2＝高め・低め以上（物差しの 10〜90% 点の外）。±1 では 2 日に 1 日ほど当たり、毎日のように出る。季節の札の段とは意味が違うので別の行。
  "usual.cardStep": { says: "この時季としての段の札に出す、段の大きさ（段）", value: { step: 2 }, version: 1, grounds: "provisional", ref: "12/22 渡辺さん「おすすめで」（今日の札の決まり）", oneDegree: "unused" },
  // 今冬のいちばん低い最低気温との比べの札：「あと x℃」の x（見せる差）の上限。並んだ・下回った日には掛けない。
  "minLow.card": { says: "今冬のいちばん低い最低気温まで「あと x℃」の札に出す、差の上限（℃）", value: { within: 2 }, version: 1, grounds: "provisional", ref: "12/19 渡辺さん 決定、案 C・PR #1169", oneDegree: "unused" },
  // 雨が無い日の続きの札：続いた日数の下限（12/18 の「1 日でも出す」から変えた）。
  "rainDry.card": { says: "1 mm 以上の雨が無い日の続きの札に出す、日数の下限（日）", value: { days: 3 }, version: 1, grounds: "provisional", ref: "12/19 渡辺さん 決定、案 A・PR #1169", oneDegree: "unused" },
  // 今月の雨の日の札：比べられた日の数の下限（月の初めの数日の差は、たまたまの 1 日で向きが変わる。MR-09：暦の日数ではなく組の数で見る）。
  "monthRain.pairs": { says: "今月の雨の日の札に出す、前年と比べられた日の数の下限（日）", value: { days: 6 }, version: 1, grounds: "provisional", ref: "12/19 外部設計レビュー 第 2 版 MR-09・PR #1172", oneDegree: "unused" },
  // 今月の雨の日の札：前年との差の下限（言葉の境目の取り決め。意味のある差の検定ではない。月の概要の WORD_BOUNDS と同じ扱い、判断 3）。
  "monthRain.diff": { says: "今月の雨の日の札に出す、前年との日数の差の下限（日）", value: { days: 3 }, version: 1, grounds: "provisional", ref: "12/19 外部設計レビュー 第 2 版 判断 3・PR #1172", oneDegree: "unused" },
  // 今月の雨の札の、降った量：差と倍の両方を越えたときだけ「多い・少ない」と言う（差だけだと梅雨のころの小さな割合の差、倍だけだと冬の数 mm の差で言ってしまう）。
  // 高知の 2017-01〜2026-12 で、月の 7 日目から数えた 2,929 日のうち 48%。日数の線（monthRain.diff）は 44%。
  "monthRain.amountDiff": { says: "今月の雨の札で、降った量が前年より多い・少ないと言う、差の下限（mm）", value: { mm: 20 }, version: 1, grounds: "provisional", ref: "12/28 渡辺さん 案A（見本に添えた線）", oneDegree: "unused" },
  "monthRain.amountTimes": { says: "今月の雨の札で、降った量が前年より多い・少ないと言う、多い方が少ない方の何倍以上か（倍）", value: { times: 2 }, version: 1, grounds: "provisional", ref: "12/28 渡辺さん 案A（見本に添えた線）", oneDegree: "unused" },
  // 1978 年からの順位の札：何番目までを出すか。高知の 2021-12〜2026-11 で、1 年に約 14 日（10 番目までだと約 37 日）。
  "sinceRank.top": { says: "昨日の最高・最低・雨の量が、1978 年からの前後 7 日の中で何番目までなら札に出すか（番目）", value: { rank: 3 }, version: 1, grounds: "provisional", ref: "12/28 渡辺さん「3つとも作る」（札の条件に書いた線）", oneDegree: "unused" },
  // 雨の降り方の札：昨日の雨の量の下限。高知の 2021-12〜2026-11 で、強まった時間も言える日は 1 年に約 44 日。
  "rainShape.card": { says: "昨日の雨の降り方の札に出す、一日の雨の量の下限（mm）", value: { mm: 10 }, version: 1, grounds: "provisional", ref: "12/29 渡辺さん「この形と条件で作る」（札の条件に書いた線）", oneDegree: "unused" },
  // いつもと違う時間に出た日の札：日の最高（最低）と、日中（朝）の中のいちばんの値との差の下限。最低が朝の外で出る日は 1 年に約 71 日あり、そのままでは出すぎる。
  "edgeTime.gap": { says: "昨日の最高・最低が、日中・朝の時間帯の外で出た札に出す、時間帯の中の値との差の下限（℃）", value: { gap: 2 }, version: 1, grounds: "provisional", ref: "12/29 渡辺さん「2℃以上違う日だけ出す」", oneDegree: "unused" },
} as const satisfies Record<string, WeightLine>;
export type WeightLineId = keyof typeof WEIGHT_LINES;
