// 台風の文（#220）：まとめの先頭の1文と、その日の要約のカードが同じ文を使う（shared/insights の day.typhoon）。
// 2026-11-30：このファイルにあった「その日の要約の一言」（dayComment、#176）と、風がいちばん強かった時刻
// （windPeakHour）は消した（渡辺さんの OK）。一言は、まとめと同じ候補（shared/insights）から作る。

/** 台風の文（まとめの見出しと、気づきの候補 day.typhoon が同じ文を使う）。 */
export function typhoonSentence(typhoon: { number: number; area: "storm" | "gale" | "warning" } | null | undefined): string | null {
  if (!typhoon) return null;
  return typhoon.area === "warning" ? `台風${typhoon.number}号の暴風警戒域に入る予報（気象庁）。` : `台風${typhoon.number}号の${typhoon.area === "storm" ? "暴風域" : "強風域"}に入った日。`;
}
