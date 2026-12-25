// 前後の日との差を、向きと大きさの名前（shared/claims/dayInsight.ts NearGap）にする所。「ほぼ同じ」と添えるかの線（WORD_BOUNDS.nearSame.word）も、
// ここで当てる。1 日の気づき（day.ts）と、ひと目の差の棒（src/ui/nearBars）が同じものを使う。文は shared/words/nearGap.ts。
import type { NearGap } from "../claims/dayInsight";
import type { NearView } from "../x1/near";
import { nearSame } from "./words";

type Gap = NonNullable<NearView["vsSeen"]>;
const BOUND = { fixed: "exact", lower: "orMore", upper: "orLess" } as const;
/**
 * その日 − 見ている日の差を、相手の日を主語にした向きで。差 0 で幅があるときは「同じか高い／低い」までしか言えない（12/25 渡辺さん「正しい向きに直す」）。
 * 下限で正（d 以上高い）・上限で負（|d| 以上低い）はどちらも「以上」。向きの決まらない組（下限で負など）は nearView が vsSeen を作らない。
 */
export const nearGapOf = ({ d, kind }: Gap): NearGap =>
  d === 0 ? { kind: "level", bound: BOUND[kind] } : { kind: "apart", way: d > 0 ? "more" : "less", by: Math.abs(d), atLeast: kind !== "fixed", near: kind === "fixed" && nearSame(d) };
const TURNED = { fixed: "fixed", lower: "upper", upper: "lower" } as const;
/** 見ている日を主語にした差（前との比べの文）。 */
export const seenGapOf = ({ d, kind }: Gap): NearGap => nearGapOf({ d: d === 0 ? 0 : -d, kind: TURNED[kind] });
