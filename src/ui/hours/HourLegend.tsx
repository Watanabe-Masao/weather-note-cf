// 24 時間の図の凡例の 1 本（押すと薄くする・戻す）。
import type { LineLook } from "../../design/tokens";
import { LineSample } from "../kit";

/** A line's name in the legend, in its own line form; a tap sets it aside (grey) or brings it back. */
export function LegendLine({ look, label, on, onToggle }: { look: LineLook; label: string; on: boolean; onToggle: () => void }) {
  return (
    <button className={on ? "legend-line" : "legend-line off"} onClick={onToggle} aria-pressed={on} aria-label={`${label}（${on ? "表示中・押すと薄く" : "薄く表示中・押すと戻す"}）`}>
      <LineSample look={look} />
      {label}
    </button>
  );
}
