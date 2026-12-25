// 比べ方を選ぶ欄（比べる側の見出しと、引き出しの見出しに同じ物を置く）。
import { COMPARE_MODES, type CompareMode } from "../compare";

const BY_CONDITIONS = "__conditions";

export function ModeSelect({ mode, disabled, onMode, onConditions }: { mode: CompareMode; disabled: boolean; onMode: (m: CompareMode) => void; onConditions: () => void }) {
  return (
    <select
      className="chip sm mode"
      value={mode}
      disabled={disabled}
      onChange={(e) => {
        // 条件から選ぶ is a way of choosing the day, not a rule: it opens the sheet and the menu stays as it was.
        if (e.target.value === BY_CONDITIONS) onConditions();
        else onMode(e.target.value as CompareMode);
      }}
      aria-label="比較のしかた"
    >
      {COMPARE_MODES.map((m) => (
        <option key={m.mode} value={m.mode}>
          {m.label}
        </option>
      ))}
      <option value={BY_CONDITIONS}>条件から選ぶ…</option>
    </select>
  );
}
