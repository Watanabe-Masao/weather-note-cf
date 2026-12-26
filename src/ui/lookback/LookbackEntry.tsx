// きのうの振り返りの入口の札（2026-12-26 渡辺さん：「発表と実績」の上）。記事がある日だけ出す（無い日・今日・先の日は何も出さない）。
// 札は、題・一日の空と気温（小さい形）・書き出し・「つづきを読む」。押すと記事の面（あとから読む）。
import { useState } from "react";
import { useLookback } from "../../data/lookback";
import { FactCard } from "../figures/FactCard";
import { Chip, Glyph } from "../kit";
import { DaySkyFigure, SkyKey } from "./DaySkyFigure";
import { LOOKBACK_WORDS as W } from "./words";
import "./lookback.css";

import { LookbackSheet } from "../lazyScreens";

export function LookbackEntry({ station, date, dateLabel }: { station: string; date: string; dateLabel: string }) {
  const a = useLookback(station, date);
  const [open, setOpen] = useState(false);
  if (!a) return null;
  return (
    <div className="lb-entry">
      <FactCard
        wide
        label={W.label}
        tag={<span className="lb-kind">{W.kind}</span>}
        answer={null}
        figure={
          <>
            <p className="lb-title">
              {a.title}
            </p>
            <DaySkyFigure day={a.day} compact />
          </>
        }
      >
        <p className="lb-line">{a.lead}</p>
        <div className="lb-foot">
          <SkyKey day={a.day} />
          <Chip size="sm" onClick={() => setOpen(true)}>
            {W.open} <Glyph name="next" />
          </Chip>
        </div>
      </FactCard>
      {open && (
        <LookbackSheet article={a} dateLabel={dateLabel} onClose={() => setOpen(false)} />
      )}
    </div>
  );
}
