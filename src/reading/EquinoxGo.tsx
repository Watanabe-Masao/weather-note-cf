// 暦の豆知識「春分の日と秋分の日は、どう決まる？」への入口。読みものの途中の 1 行と、暦のカレンダーの春分・秋分の扉の両方で使う。
import { useState } from "react";
import { ChevronIcon } from "../ui/icons";
import { Button } from "../ui/kit";
import { EquinoxDaysSheet } from "./screens";
import { EQUINOX_DAYS_TITLE } from "./catalog";

export function EquinoxGo({ lead = "暦の豆知識" }: { lead?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button kind="quiet" aria-haspopup="dialog" onClick={() => setOpen(true)}>
        <small>{lead}</small>
        <b>{EQUINOX_DAYS_TITLE}</b>
        <ChevronIcon dir="right" />
      </Button>
      {open && <EquinoxDaysSheet onClose={() => setOpen(false)} />}
    </>
  );
}
