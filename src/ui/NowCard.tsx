// いまの値（今日、2026-11-24 渡辺さん「今の気温や湿度は個別の項目別として切り出す」）：アメダスのいちばん新しい 10 分の観測から。
// 日ごとの項目の画面（DayDetail、仲間の項目だけ）と、今日のページの上の 1 行（group="today"、12/20 渡辺さん）が同じ形・同じ元を使う。
import type { WeatherRow } from "../../shared/types";
import { nowValues } from "../daySummaryLines";
import { BASIS, noteText } from "../partText";

export function NowCard({ latest, group }: { latest: WeatherRow; group: string }) {
  const { at, items } = nowValues(latest, group);
  if (!items.length) return null;
  return (
    <div className="dd-now" role="group" aria-label="いまの値">
      <p className="dd-now-head">{BASIS.now}{at ? <small>{at} {BASIS.observed}</small> : null}</p>
      <div className="dd-now-vals">
        {items.map((x) => (
          <span key={x.key} className="dd-now-val">
            <small>{x.label}</small>
            <b className={`tone-${x.tone}`}>{x.text}</b>
            <small>
              {x.unit}
              {x.note ? noteText(x.note) : ""}
            </small>
          </span>
        ))}
      </div>
    </div>
  );
}
