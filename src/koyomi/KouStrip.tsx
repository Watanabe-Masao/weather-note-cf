// 候のページの上の部品：72 候の細い目盛り（一年のどこの話か）と、この候の日々（KouStory.tsx から分けた）。
import { ORDER } from "./kouOrder";

const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;

/** 72 候の細い目盛りと、この候の点と節気の名前。節気の始まり（初候）は少し長い。 */
export function KouStrip({ index }: { index: number }) {
  const W = 288;
  const step = W / 71;
  const x = index * step;
  return (
    <svg className="koyomi-kou-strip" viewBox={`-4 0 ${W + 8} 28`} aria-hidden>
      {ORDER.map((k, i) => (
        <line key={k.name} x1={i * step} x2={i * step} y1={k.part === "初候" ? 3 : 5} y2={11} />
      ))}
      <circle cx={x} cy={7} r={3.5} className="koyomi-kou-strip-dot" />
      <text x={x} y={25} textAnchor="middle">
        {ORDER[index].term}
      </text>
    </svg>
  );
}

/** この候の日々：日ごとの点（過ぎた日・今日・これから）と始まりと終わりの日。今日がこの候の中のときだけ今日の点。 */
export function KouDays({ days, today }: { days: readonly string[]; today: string }) {
  if (!days.length) return null;
  const inside = days.includes(today);
  const label = inside ? `この候の${days.indexOf(today) + 1}日目（${days.length}日のうち）` : `${md(days[0])}から${days.length}日`;
  return (
    <p className="koyomi-story-days" aria-label={label}>
      <span aria-hidden>
        {days.map((d) => (
          <i key={d} data-when={d < today ? "past" : d === today ? "today" : "ahead"} />
        ))}
      </span>
      <small>
        {md(days[0])}–{md(days[days.length - 1])}
      </small>
    </p>
  );
}

