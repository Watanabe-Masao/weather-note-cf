// 吹き出しの基本部品（docs/design-system.md 4.2a、2026-12-19 渡辺さん「Floating UI は基本としてコンポーネント化」）。
// 図のます・点・札を押したときに、その値と言葉を、押した所のすぐそばに出す。置き場所は Floating UI が決める：
// 上に出し、入らなければ下へ（flip）、画面の端では内へ寄せる（shift）、小さな矢が押した所を指す（arrow）。
// 中身（値・言葉）は呼ぶ側が正本から渡す。閉じるのは、外を押す・Esc・もう一度同じ所を押す（呼ぶ側）。
import { arrow, autoUpdate, flip, offset, shift, useFloating, type Placement } from "@floating-ui/react-dom";
import { type ReactNode, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { FLOAT } from "../../design/figure";
import "./figures.css";

/** 押した所：要素（SVG のますも可）か、画面の上の四角。 */
export type FloatAnchor = Element | { getBoundingClientRect: () => DOMRect } | null;

export function FloatNote({
  anchor,
  open,
  onClose,
  placement = "top",
  title,
  children,
}: {
  anchor: FloatAnchor;
  open: boolean;
  onClose: () => void;
  placement?: Placement;
  /** 小さな見出し（何の値か：日付・時刻・項目）。 */
  title?: ReactNode;
  children: ReactNode;
}) {
  const tip = useRef<HTMLSpanElement>(null);
  const { refs, floatingStyles, middlewareData, placement: placed, isPositioned } = useFloating({
    open,
    placement,
    strategy: "fixed",
    whileElementsMounted: autoUpdate,
    middleware: [offset(FLOAT.gap), flip({ padding: FLOAT.edge }), shift({ padding: FLOAT.edge }), arrow({ element: tip, padding: FLOAT.arrowInset })],
  });
  useEffect(() => {
    refs.setReference(anchor);
  }, [anchor, refs]);
  // 外を押す・Esc で閉じる。押した所（anchor）自身は外に数えない（もう一度押して閉じるのは呼ぶ側が決める）。
  useEffect(() => {
    if (!open) return;
    const down = (e: PointerEvent) => {
      const t = e.target as Node | null;
      if (t && (refs.floating.current?.contains(t) || (anchor instanceof Element && anchor.contains(t)))) return;
      onClose();
    };
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("pointerdown", down, true);
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("pointerdown", down, true);
      document.removeEventListener("keydown", key);
    };
  }, [open, onClose, anchor, refs]);
  if (!open || !anchor || typeof document === "undefined") return null;
  const side = placed.split("-")[0];
  const a = middlewareData.arrow;
  return createPortal(
    <div ref={refs.setFloating} className="float-note" data-side={side} data-ready={isPositioned || undefined} role="status" aria-live="polite" style={floatingStyles}>
      {title != null && <p className="float-note-title">{title}</p>}
      <div className="float-note-body">{children}</div>
      <span ref={tip} className="float-note-tip" style={{ left: a?.x != null ? a.x : undefined, top: a?.y != null ? a.y : undefined }} />
    </div>,
    document.body,
  );
}
