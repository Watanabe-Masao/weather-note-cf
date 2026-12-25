// 言葉：肌感の学習（β）の段階・まだ足りないもの・学習に使わない記録のわけ。状態（shared/claims/learning.ts）の名前から選ぶだけ。
// 「、」でつなぐ所・書き出しの表が受けるので、文字で返す。
import type { LearningStage, LearnMiss, ParamPlace, UnfitWhy } from "../claims/learning";

export const LEARNING_LABELS: Readonly<Record<LearningStage, string>> = {
  untrained: "未学習",
  sparse: "情報不足",
  provisional: "暫定",
  testable: "検証可能",
  verified: "検証済み",
};

export function learnMissText(m: LearnMiss): string {
  switch (m.kind) {
    case "noReports":
      return "感じ方の記録がまだありません";
    case "bothSides":
      return "暑くも寒くもないより寒い側と暑い側の両方の答え";
    case "feelSpan":
      return `肌感の幅（今 ${m.now}、${m.need}以上）`;
    case "days":
      return `記録した日（今 ${m.now}日、${m.need}日以上）`;
    case "centreWidth":
      return `中心（暑くも寒くもない）の幅（今 ${m.now}、${m.need}以下）`;
    case "bands":
      return `記録の時間帯（${m.perBand}件以上ある時間帯が今 ${m.now}つ、${m.need}つ以上）`;
    case "checked":
      return `検証用の予測（今 ${m.now}件、${m.need}件以上）`;
    case "beatsPlain":
      return "過去の答えの割合より当たる予測";
  }
}

export function unfitText(w: UnfitWhy): string {
  switch (w.kind) {
    case "noTemp":
      return "その時刻の気温がない";
    case "forecastTemp":
      return "気温が予報の値（観測がまだない）";
    case "stale":
      return `観測が記録より${w.hours}時間以上前`;
    case "future":
      return "観測の時刻が記録より後";
    case "noHistory":
      return "最近の基準の履歴がない";
    case "noFeel":
      return "肌感（日なた・日かげ）が計算できない";
  }
}

const PLACE: Readonly<Record<ParamPlace, string>> = { centre: "中心", range: "範囲", place: "場所" };
export const paramText = (place: ParamPlace, key: string): string => `${PLACE[place]}:${key}`;

/** 肌感の中心の欄の説明。missing は、まだ足りないものをつないだ字。 */
export const centreUnknownText = (missing: string): string => `暑くも寒くもない肌感は記録からまだ特定できません（${missing}）。`;
export const CENTRE_NOTE = "中心も範囲も、最近の気温への慣れや湿度で動きます。記録から学ぶ研究中の推定です。日なた・日かげは、中心からの差です。";
/** 記録の同期が、わけの分からないまま失敗したとき。 */
export const SYNC_FAILED = "同期に失敗しました。";
