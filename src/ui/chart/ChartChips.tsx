// 日別の図の下の、線を出す・隠すボタン（肌感は 日なた → 日かげ → オフ と回る）。
import { useContext } from "react";
import type { ChartMetric } from "../../chartMetrics";
import { FeelContext } from "../FeelBar";
import { Chip } from "../kit";
import { COLORS } from "./ChartMarks";

export function ChartChips({ lines, spread, spreadOn, shown, toggle, onToggleSun }: {
  lines: ChartMetric["series"];
  spread: ChartMetric["spread"];
  spreadOn: boolean;
  shown: (key: string) => boolean;
  toggle: (key: string) => void;
  onToggleSun?: () => void;
}) {
  const feel = useContext(FeelContext);
  return (
    <div className="chip-row chip-row-scroll" role="group" aria-label="表示する線">
      {/* Line switches: the chip shows the line's colour; off is dimmed. */}
      {lines.map((s) => (
        <Chip
          key={s.key}
          size="sm"
          on={shown(s.key)}
          tone={COLORS[s.tone]}
          onClick={() => {
            // 肌感: 肌感（日なた） → 肌感（日かげ） → オフ → 肌感（日なた） …
            if (s.key !== "feel" || !onToggleSun) return toggle(s.key);
            if (!shown("feel")) {
              if (!feel.sun) onToggleSun();
              toggle("feel");
            } else if (feel.sun) onToggleSun();
            else toggle("feel");
          }}
          label={s.key === "feel" && onToggleSun ? `肌感の線：${!shown("feel") ? "オフ" : feel.sun ? "肌感（日なた）" : "肌感（日かげ）"}（タップで切り替え）` : undefined}
        >
          <i className="dot" style={{ background: COLORS[s.tone] }} />
          {s.key === "feel" ? (feel.sun ? "肌感（日なた）" : "肌感（日かげ）") : s.label}
        </Chip>
      ))}
      {spread && (
        <Chip size="sm" on={spreadOn} tone={COLORS.hot} onClick={() => toggle("spread")}>
          <i className="dot band" />
          {spread}
        </Chip>
      )}
    </div>
  );
}
