// この先の雨の言葉の並び（地図の板と、1 日の画面のカードで同じ形）。文は src/rainRadar.ts から届いたまま描く。
import type { Ahead } from "../../rainRadar";
import { SaidText } from "../SaidText";
import "./rainNow.css";

export function AheadSay({ items }: { items: readonly Ahead[] }) {
  return (
    <div className="rn-say">
      {items.map(({ id, label, value, sub }) => (
        <div key={id} className="rn-say-item">
          <small>
            <SaidText said={label} />
          </small>
          <b>
            <SaidText said={value} />
          </b>
          {sub && (
            <span>
              <SaidText said={sub} />
            </span>
          )}
        </div>
      ))}
    </div>
  );
}
