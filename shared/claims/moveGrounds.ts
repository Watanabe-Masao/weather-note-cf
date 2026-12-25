// 根拠の台帳のうち、予報がこの先動きそうかの手がかりの分（shared/claims/forecastMove.ts）と、ふだんの動きの分。形と決まりは grounds.ts と同じ：
// 値・版・確かさ・根拠の場所を 1 つの組で持ち、値か確かさを変えたら版を上げる（test/forecast-move.test.ts が見張る）。
// ファイルを分けたのは、grounds.ts が最初に読む JS に入るため。最初に読む JS を増やさない。
//
// 線は高知の過去の 2 期間のどちらでも関係があった物だが、同じ過去のデータで見つけて重ねた数えで、これからの予報ではまだ確かめていない（仮置き）。
import type { GroundsEntry } from "./grounds";

const REF = "research/forecast-move/README.md";

export const MOVE_GROUNDS = {
  "move.clue.models": { says: "モデルの真ん中が気象庁の予報から離れている線（℃）と、場所のくせを引くための日数", value: { gap: 1, biasDays: 60, biasMin: 40 }, version: 1, grounds: "provisional", ref: REF },
  "move.clue.issue": { says: "1 日前に出た予報から大きく動いたばかりの線（℃）", value: { step: 2 }, version: 1, grounds: "provisional", ref: REF },
  "move.clue.rain": { says: "降水確率が高い線（％、最高だけ）", value: { pop: 50 }, version: 1, grounds: "provisional", ref: REF },
  // 「ふだんの動き」（shared/claims/moveUsual.ts）。動きは 1℃ きざみの予報どうしの差なので、1℃ 以内＝同じか 1 つ隣。点の数は見本（12/25 渡辺さん「案A」）
  "move.usual": { says: "予報がそのあと小さくしか動かなかったと数える線（℃）と、図の点の数（10 日ぶん）", value: { near: 1, dots: 10 }, version: 1, grounds: "provisional", ref: REF },
} as const satisfies Record<string, GroundsEntry>;
export type MoveGroundsId = keyof typeof MOVE_GROUNDS;
