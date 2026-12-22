// 候のページの上の部品：この候の日々（KouStory.tsx から分けた）。72 候の目盛りは上の糸（KouThreadBar.tsx）に替えた（12/22）。

const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;

/** この候の日々：日ごとの点（過ぎた日・今日・これから）と始まりと終わりの日。今日がこの候の中のときだけ今日の点。 */
export function KouDays({ days, today }: { days: readonly string[]; today: string }) {
  if (!days.length) return null;
  const inside = days.includes(today);
  const label = inside ? `この候の${days.indexOf(today) + 1}日目（${days.length}日のうち）` : `${md(days[0])}から${days.length}日`;
  return (
    <p className="koyomi-story-days" aria-label={label}>
      {/* 両わきに始まりと終わりの日、今日の点の下に「今日」（12/22 見直し 13）。めくるページの印に見えないように */}
      <small>{md(days[0])}</small>
      <span aria-hidden>
        {days.map((d) => (
          <i key={d} data-when={d < today ? "past" : d === today ? "today" : "ahead"}>
            {d === today && <em>今日</em>}
          </i>
        ))}
      </span>
      <small>{md(days[days.length - 1])}</small>
    </p>
  );
}

