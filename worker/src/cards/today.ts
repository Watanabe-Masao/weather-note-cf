// 今日の札の一覧：札ごとのファイルの関数を、ここで 1 つに並べる。
// 書いてよいのは、札のファイルから読んだ関数の名前を並べる、この形だけ（test/layers の card.ledger）：[rainDry, minLow]
// 呼ぶのは出口（cardDoor.ts）で、1 枚ずつ呼ぶ（1 枚が落ちても、ほかの札は出る）。並べる順は出す順ではない：どれを何枚出すかは、出口が札選び（shared/todaySelect.ts）に通して決める。
import type { CardMaker } from "./card";
import { edgeMax } from "./edgeMax";
import { edgeMin } from "./edgeMin";
import { firstCold } from "./firstCold";
import { firstWarm } from "./firstWarm";
import { maxFlow } from "./maxFlow";
import { monthRainRank } from "./monthRainRank";
import { nightFall } from "./nightFall";
import { rainShape } from "./rainShape";
import { sinceMax } from "./sinceMax";
import { sinceMin } from "./sinceMin";
import { sinceRain } from "./sinceRain";
import { spreadDew } from "./spreadDew";
import { spreadRange } from "./spreadRange";
import { spreadSun } from "./spreadSun";

export const todayCards: readonly CardMaker[] = [firstCold, firstWarm, edgeMax, edgeMin, nightFall, spreadRange, spreadSun, spreadDew, rainShape, sinceMax, sinceMin, sinceRain, maxFlow, monthRainRank];
