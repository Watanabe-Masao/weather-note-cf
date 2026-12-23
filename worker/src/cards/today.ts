// 今日の札の一覧：札ごとのファイルを、ここで 1 つに並べる。札はまだ 1 枚も無い。
// 書いてよいのは、札のファイルから読んだ関数に事実を渡して並べる、この形だけ（test/layers の card.ledger）：
//   (facts) => [rainDry(facts), minLow(facts)].flatMap((c) => c ?? [])
import type { CardFacts, SaidCard } from "./card";

export const todayCards = (_facts: CardFacts): readonly SaidCard[] => [];
