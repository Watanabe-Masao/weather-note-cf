// 言葉：年・月の日ごとの記録の届き具合の 1 行。状態（shared/claims/dayStateNote.ts）から選ぶだけ。
import type { DayStateNote } from "../claims/dayStateNote";
import { type Said, say } from "../said";

/** 年・月の概要の下の 1 行。取れなかった日は「取れなかった」、行の無い日は「記録が見つからない」（12/12 渡辺さん J2）。 */
export function dayStateNoteSaid(n: DayStateNote): Said {
  if (n.kind === "loading") return say`記録を読み込んでいます（${n.done}/${n.total}日）。`;
  const failed = n.failed === null ? null : say`取れなかった日 ${n.failed}日`;
  const none = n.none === null ? null : say`記録が見つからない日 ${n.none}日`;
  const days = failed && none ? say`${failed}・${none}` : (failed ?? none ?? say``);
  return say`${days}があります（欠けとして数えています）。`;
}
