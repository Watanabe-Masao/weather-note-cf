// 引き出しの見出し：何を見せているか（項目の日別・時間帯・移り変わり・まとめ）と、比べ方の欄。
import type { ReactNode } from "react";
import type { MetricHead } from "../metricNames";
import { ChevronIcon, ItemIcon } from "../ui/icons";
import { Button } from "../ui/kit";

/** 引き出しの面：日別・時間帯・明るさの移り変わり（日照だけ）。 */
export type SheetFace = "chart" | "hours" | "trend";

export function SheetHead({ summary, face, metric, modeSelect, onFace, lined = false }: { summary: boolean; face: SheetFace; metric: MetricHead; modeSelect: ReactNode; onFace: (f: SheetFace) => void; /** 並べる：図の横の並びが、毎日でない。 */ lined?: boolean }) {
  return (
    // The item bar stays visible under the sheet, so the sheet only says what it shows.
    <div className="sheet-head">
      {summary ? (
        <>
          <span className="sheet-head-title"><ItemIcon id="summary" /><span className="sheet-head-text">{lined ? "並びのまとめ" : "まとめ"}</span></span>
          <span className="sheet-head-end">{modeSelect}</span>
        </>
      ) : face === "trend" ? (
        <>
          <button className="back-btn" onClick={() => onFace("chart")} aria-label="日別に戻る">
            <ChevronIcon />
            日別
          </button>
          <span className="sheet-head-title"><ItemIcon id="light" /><span className="sheet-head-text">明るさの移り変わり</span></span>
          <span className="sheet-head-end">{modeSelect}</span>
        </>
      ) : face === "hours" ? (
        <>
          <button
            className="back-btn"
            onClick={() => onFace("chart")}
            aria-label="日別に戻る"
          >
            <ChevronIcon />
            日別
          </button>
          <span className="sheet-head-title"><ItemIcon id={metric.id} long={(metric.title ?? metric.label).length > 4} /><span className="sheet-head-text">{`${metric.title ?? metric.label}の時間帯`}</span></span>
          <span className="sheet-head-end">{modeSelect}</span>
        </>
      ) : (
        <>
          {/* 日照 has a button here too, so its title is the chip's own word (日照), which fits at 360. */}
          <span className="sheet-head-title"><ItemIcon id={metric.id} /><span className="sheet-head-text">{`${metric.id === "light" ? metric.label : (metric.title ?? metric.label)}の${lined ? "並び" : "日別"}`}</span></span>
          {metric.id === "light" ? (
            <Button size="sm" className="trend-btn" onClick={() => onFace("trend")}>
              移り変わり
            </Button>
          ) : (
            <span className="sheet-head-hint">{lined && metric.id !== "visibility" ? "日をタップで差" : "日をタップで時間帯"}</span>
          )}
          {!lined && <span className="sheet-head-end">{modeSelect}</span>}
        </>
      )}
    </div>
  );
}
