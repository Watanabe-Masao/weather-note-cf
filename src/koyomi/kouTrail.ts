// 暦の本の戻る道（12/22 渡辺さん「戻る動線設計」）：候のページ・節気の扉・七十二候の糸のあいだを移るたびに、いた所を積む。
// 決まり（docs/koyomi.md 3g）：
// - 左上の「‹ 戻る先」は戻る専用。1 つ戻ると、離れたときの画面・候・スクロールの位置・ほどいていた糸に戻る。
// - 左右にめくって隣の候へ移るのは同じ読みの続きなので積まない。最初に開いたページには戻る先が無い。閉じる × はいつでも全部を閉じる。
// - 扉の「〇〇の候 ›」のように、行き先が一つ前にいた候のページなら、戻るとして動く（戻る先を積み重ねない）。

/** 本の中の居場所：候のページ（null）・節気の扉・七十二候の糸（選んだ糸と、真ん中に寄せる節気）。 */
export type View = { door: string; all?: boolean } | { index: true; thread?: string; term?: string } | null;
/** 積む 1 つ：画面・候の番号・スクロールの位置。 */
export type Place = { view: View; at: number; top: number };

/** 「‹ 」のあとに書く戻る先の名前。候のページは候の名前、扉は節気の名前、糸は「七十二候の糸」。積みが空なら null。 */
export const backName = (trail: readonly Place[], nameAt: (at: number) => string): string | null => {
  const last = trail[trail.length - 1];
  if (!last) return null;
  if (last.view === null) return nameAt(last.at);
  return "door" in last.view ? last.view.door : "七十二候の糸";
};

/** 候 at のページへ行くのが、一つ前にいた所へ戻ることか（そうなら積まずに戻る）。 */
export const isBackTo = (trail: readonly Place[], at: number): boolean => {
  const last = trail[trail.length - 1];
  return !!last && last.view === null && last.at === at;
};
