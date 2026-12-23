// 主張の鍵の文字（12/23 に shared/claims/period.ts から移した。中身は同じ）。読む物は型だけで、集計・演算には届かない。
// 言葉の層は鍵の文字を自分で作らず、主張と組になった物（keyed）を受け取る（R8-03 の許す一覧を空にする 2 本目）。
import type { Claim, ClaimKey, ClaimSet } from "./types";

const setText = (sp: ClaimSet) => [`${sp.from}..${sp.to}`, sp.days ?? "", sp.bands ?? ""].join("|");

/**
 * 鍵を 1 本の文字にする（同じ鍵＝同じ文字）。食い違い 0 を鍵で確かめるときの比べ方。書式の版 v3（12/15 意味の鍵の再審査 MK-07）：
 * 差は相手の集まりと比べ方を持ち、定義は版つき、最後に決まりの版（rules）。前の書式（v1・v2）の文字とは比べない（まだ保存していない）。
 */
export function claimKeyText(k: ClaimKey): string {
  const tail = k.side === "diff" ? [setText(k.against), k.partner] : ["", ""];
  // 1〜T 時の T（X1）は、持つ鍵だけ最後に足す（持たない鍵の文字は v3 のまま変わらない）。
  return ["v3", k.place, k.item, k.grain, setText(k.span), k.side, ...tail, `${k.def}@${k.rev}`, k.rules, ...(k.upTo === undefined ? [] : [`T${k.upTo}`])].join("|");
}

/** 主張と、その鍵の文字。 */
export interface KeyedClaim {
  readonly claim: Claim;
  readonly keyText: string;
}
/** 組はここだけで作る（別の主張の鍵の文字と組にしない）。 */
export const keyed = (claim: Claim): KeyedClaim => ({ claim, keyText: claimKeyText(claim.key) });
