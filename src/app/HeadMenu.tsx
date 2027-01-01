// 見出しの右端の「…」：記録と設定を 1 つにまとめる（1/1 渡辺さん B 案：タブが 4 つになり、題字が縮むため）。
import { useEffect, useRef, useState } from "react";
import { useEscLayer } from "../ui/escLayers";
import { GearIcon, MoreIcon } from "../ui/icons";
import { Button, CheckGlyph, IconButton } from "../ui/kit";

export function HeadMenu({ report, onSettings }: { report: { saved: boolean; onOpen: () => void }; onSettings: () => void }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const close = () => setOpen(false);
  // 外を押すか Esc で閉じる（Esc は escLayers.ts が、いちばん手前の物だけに渡す）。
  useEscLayer(close, { active: open });
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => void (box.current?.contains(e.target as Node) || setOpen(false));
    document.addEventListener("pointerdown", away);
    return () => document.removeEventListener("pointerdown", away);
  }, [open]);
  const go = (fn: () => void) => () => {
    close();
    fn();
  };
  return (
    <div className="head-menu" ref={box}>
      <IconButton label={report.saved ? "記録と設定。記録しました" : "記録と設定"} onClick={() => setOpen(!open)} expanded={open}>
        {report.saved ? <CheckGlyph /> : <MoreIcon />}
      </IconButton>
      {open && (
        <div className="head-menu-list">
          <Button kind="quiet" className="head-report" onClick={go(report.onOpen)} aria-label={report.saved ? "記録しました。もう一度記録する" : "今の観察を記録する"}>
            {report.saved && <CheckGlyph />}
            記録
          </Button>
          <Button kind="quiet" onClick={go(onSettings)} aria-label="設定">
            <GearIcon />
            設定
          </Button>
        </div>
      )}
    </div>
  );
}
