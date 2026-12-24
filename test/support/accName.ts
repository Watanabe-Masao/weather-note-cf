/** 図などの読み上げの名前：aria-label か、aria-labelledby が指す（隠した）要素の文字。 */
export const accName = (e: Element | null | undefined): string | null =>
  e?.getAttribute("aria-label") ?? (e?.hasAttribute("aria-labelledby") ? (e.ownerDocument.getElementById(e.getAttribute("aria-labelledby")!)?.textContent ?? null) : null);
