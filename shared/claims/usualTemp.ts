// 主張：今日の最高・最低気温を「ふつう」の物差し（shared/usual.ts usualOf）に置いた答え（12/22 渡辺さん「おすすめで」、今日の札の決まり）。
// 入口の契約は季節の中の最高気温（shared/claims/seasonTemp.ts）と同じ：今日 1 日まるごとの日の値だけを受ける。資料不足・推定は使わない。
// 値の種類：確定・予報はどちらの向きも言える。今日ここまで（最高は下限、最低は上限）は、まだ動きうる向きの段を言わない（言葉の側の条件）。
import { type UsualAnswer, usualOf, usualTableEnd } from "../usual";
import type { Claim } from "./types";

export type UsualTempClaim =
  | {
      kind: "ok";
      item: "max" | "min";
      station: string;
      today: string;
      v: number;
      valueKind: "fixed" | "lower" | "upper";
      guarantee: "observed" | "forecast";
      provisional: boolean;
      answer: UsualAnswer;
      /** 段の向き：ふつうより高い側・ふつう・低い側（answer.step の符号）。 */
      side: "high" | "usual" | "low";
    }
  | { kind: "none"; why: "noValue" | "target" | "quality" | "guarantee" | "valueKind" | "noScale" | "inTable" };

export function usualTempClaimOf(today: string, claim: Claim): UsualTempClaim {
  const key = claim.key;
  if ((key.item !== "max" && key.item !== "min") || claim.value.v == null) return { kind: "none", why: "noValue" };
  if (key.grain !== "day" || key.side !== "value" || key.span.from !== today || key.span.to !== today || key.span.days != null || key.span.bands != null || key.upTo != null) return { kind: "none", why: "target" };
  if (claim.marks.insufficient) return { kind: "none", why: "quality" };
  if (claim.guarantee !== "observed" && claim.guarantee !== "forecast") return { kind: "none", why: "guarantee" };
  const vk = claim.value.kind;
  // 最高の「これ以下」・最低の「少なくとも」は日の値から作らない（作れば入力の取り違え）。
  const ok = vk === "fixed" || (key.item === "max" ? vk === "lower" : vk === "upper");
  if (!ok || (vk !== "fixed" && vk !== "lower" && vk !== "upper")) return { kind: "none", why: "valueKind" };
  const answer = usualOf(key.place, key.item, today, claim.value.v);
  if (!answer) return { kind: "none", why: "noScale" };
  // 物差しを作った期間の日は、その日と後の日の値が物差しに混ざるので言わない（雨の rainRangeOf・seasonSpreadOf と同じ。2027-01-02、2026年1月の記事の材料で分かった）。
  if (today.slice(0, 7) <= usualTableEnd(answer.scale)) return { kind: "none", why: "inTable" };
  return { kind: "ok", item: key.item, station: key.place, today, v: answer.v, valueKind: vk, guarantee: claim.guarantee, provisional: claim.marks.provisional === true, answer, side: answer.step > 0 ? "high" : answer.step < 0 ? "low" : "usual" };
}

type UsualTempOk = Extract<UsualTempClaim, { kind: "ok" }>;
/** 何もない日の一言の材料：最高と最低の答え。pair は、同じ地点の、最高・最低の組か（取り違えなら false）。 */
export interface UsualQuiet<T extends UsualTempOk> {
  max: T;
  min: T;
  pair: boolean;
}
export const usualQuietOf = <T extends UsualTempOk>(max: T, min: T): UsualQuiet<T> => ({ max, min, pair: max.item === "max" && min.item === "min" && max.station === min.station });
