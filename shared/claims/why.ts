// 主張の不明のわけの名前（段3 の最初の条件 1、12/14 渡辺さん：正本は NoValueWhy）。データの側のわけは値が無いわけの正本の名前
// （shared/availability.ts の NO_VALUE）をそのまま使い、主張の側だけの 4 つは CLAIM_ONLY_WHY から。時間の単位へ広げるとき、
// 画面の言葉はここを通す（同じわけを場所ごとに別の言葉で言わない）。
import { NO_VALUE } from "../availability";
import { CLAIM_ONLY_WHY, type ClaimOnlyWhy, type UnknownWhy } from "./types";

const isClaimOnly = (w: UnknownWhy): w is ClaimOnlyWhy => w in CLAIM_ONLY_WHY;

/** 不明のわけの名前（「判定できない」「読み込み中」など）。 */
export function claimWhyName(why: UnknownWhy): string {
  return isClaimOnly(why) ? CLAIM_ONLY_WHY[why] : NO_VALUE[why].label;
}
