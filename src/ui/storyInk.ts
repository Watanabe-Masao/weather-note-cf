// あとがきの字が、滲みからくっきりへ浮かぶ動きの後始末（2026-12-25、iPhone のメモリ）。滲み（filter: blur）は、終わって blur(0px) に
// なっても、まだ出ていなくても、付いているだけで字の一段ごとに別の層を持つ。浮かんでいる途中だけ残し、ほかは外す。
export function dropBlur(els: readonly HTMLElement[]): void {
  for (const e of els) {
    const o = Number(e.style.opacity);
    if (o <= 0 || o >= 1) e.style.filter = "none";
  }
}
