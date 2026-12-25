// 月の概要の「肌感」：時間帯ごとに、肌感の段に入った日数を、前年同曜日と並べた帯。
import { type CSSProperties, useContext } from "react";
import type { WeatherStore } from "../../data/store";
import { bandsFor, FeelContext } from "../FeelBar";
import { SCALE_STEPS } from "../../../shared/feel";
import { PARTS } from "../../../shared/dayParts";
import { feelOn } from "../../feelSeason";
import { FEEL_SCALE_COLORS, feelFillLook, RADIUS } from "../../design/tokens";

/** 肌感 by time band over the month: for each band, how many days fell in each step (the month above, the year before below). */
export function FeelMonth({ store, station, days, daysB }: { store: WeatherStore | null; station: string; days: string[]; daysB: string[] }) {
  const base = useContext(FeelContext);
  const scale = base.scale ?? 7;
  const steps = SCALE_STEPS[scale];
  const count = (ds: string[]) =>
    PARTS.map((_, pi) =>
      steps.map((_, si) =>
        ds.filter((d) => {
          const found = bandsFor(store, station, d, feelOn(store, station, d, base));
          const lv = found?.exact ? found.bands[pi]?.level : null;
          return lv != null && steps[si].of.includes(lv);
        }).length,
      ),
    );
  const a = count(days);
  const b = count(daysB);
  const bar = (c: number[], thin: boolean) => {
    const total = c.reduce((x, y) => x + y, 0);
    if (!total) return <span className={`month-feel-bar${thin ? " thin" : ""} empty`} />;
    return (
      <span className={`month-feel-bar${thin ? " thin" : ""}`}>
        {/* The days of each step written in it (not only in a title, #296). */}
        {c.map((k, i) => (k ? <i key={i} className="feel-fill" style={{ flex: k, ...feelFillLook(FEEL_SCALE_COLORS[scale][i]) } as CSSProperties} aria-label={`${steps[i].label} ${k}日`}>{k}</i> : null))}
      </span>
    );
  };
  return (
    <div className="month-feel">
      {PARTS.map((p, pi) => (
        <div key={p.id} className="month-feel-row">
          <span className="month-feel-name">{p.label}</span>
          <span className="month-feel-bars">
            {bar(a[pi], false)}
            {bar(b[pi], true)}
          </span>
        </div>
      ))}
      <p className="line-legend">
        {steps.map((s, i) => (
          <span key={s.label}>
            <i style={{ background: FEEL_SCALE_COLORS[scale][i], width: 10, height: 10, borderRadius: RADIUS.tick }} />
            {s.label}
          </span>
        ))}
      </p>
      <p className="chart-key-note">太い帯がこの月、細い帯が前の年の同じ月。帯の中の数字と長さはその段の日数。</p>
    </div>
  );
}
