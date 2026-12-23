// 今日の札の一覧：札ごとのファイルの関数を、ここで 1 つに並べる。札はまだ 1 枚も無い。
// 書いてよいのは、札のファイルから読んだ関数の名前を並べる、この形だけ（test/layers の card.ledger）：[rainDry, minLow]
// 呼ぶのは出口（cardDoor.ts）で、1 枚ずつ呼ぶ（1 枚が落ちても、ほかの札は出る）。
import type { CardMaker } from "./card";

export const todayCards: readonly CardMaker[] = [];
