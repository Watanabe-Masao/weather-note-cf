// 状態：肌感の学習（β）の段階・まだ足りないもの・学習に使わない記録のわけ。決めるのは src/beta/engine/learning.ts・src/beta/quality.ts、文は shared/words/learning.ts。

/** 学習の段階（src/beta/engine/prediction.ts の Learning と同じ名前）。 */
export type LearningStage = "untrained" | "sparse" | "provisional" | "testable" | "verified";

/** まだ足りないもの。now は今の数、need は要る数（幅は℃、1 けたにそろえた値）。 */
export type LearnMiss =
  | { kind: "noReports" | "bothSides" | "beatsPlain" }
  | { kind: "feelSpan" | "days" | "centreWidth" | "checked"; now: number; need: number }
  | { kind: "bands"; now: number; need: number; perBand: number };

/** 学習に使わない記録のわけ。 */
export type UnfitWhy = { kind: "noTemp" | "forecastTemp" | "future" | "noHistory" | "noFeel" } | { kind: "stale"; hours: number };

/** モデルの数の持ち場：中心（暑くも寒くもない肌感）・範囲・場所。 */
export type ParamPlace = "centre" | "range" | "place";
