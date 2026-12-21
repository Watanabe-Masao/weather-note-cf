// 決まり：docs/koyomi.md（役目・立ち振る舞い・中身の選び方）。
// 暦のカレンダーの上の面：今日を起点に季節の移ろいを見せる（12/21 渡辺さんの見本「今日を起点に季節の移ろいを見せる」）。
// 上から：日付と「暦の上では〈呼び名〉」、節気の名前（大）と次の節気まで、小さな冬の日の絵（飾り）、
// 前後の節気の線（今の節気の始まり・次・その次。間の長さは日数のとおり。始まりから今日までを濃く、今日に点）、
// 線と丘の色は今の暦の季節の差し色（--koyomi-tone）。暦の季節と気象の季節を並べて（名前の前に必ず「暦の季節」「気象の季節」と言う。暦の季節は日の名前で、気温から決めたものではない）。
import type { CSSProperties } from "react";
import { addDays } from "../../shared/dates";
import { KOYOMI_PREFIX } from "../../shared/koyomiSeason";
import { seasonOf } from "../../shared/seasonCalendar";
import { calendarDays } from "../../shared/solarTerms";
import { SEASON_VAR } from "./KoyomiFigures";
import type { koyomiNow } from "./koyomiNow";

type Now = Extract<ReturnType<typeof koyomiNow>, { kind: "ok" }>;
const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;
const ymd = (d: string) => `${d.slice(0, 4)}年${Number(d.slice(5, 7))}月${Number(d.slice(8, 10))}日`;

function untilNext(now: Now, today: string): string | null {
  const next = now.next?.date;
  if (!now.next || !next) return null;
  const left = calendarDays(today, next);
  if (now.onDay) return `今日から。次は${md(next)}の${now.next.ja}`;
  if (left === 1) return `明日は${now.next.ja}`;
  return `あと${left}日で${now.next.ja}`;
}

export function NowCard({ now, today }: { now: Now; today: string }) {
  const from = now.term.date as string;
  const next = now.next?.date ?? null;
  const after = now.after?.date ?? null;
  const span = after ? calendarDays(from, after) : 0;
  const at = (d: string) => `${(calendarDays(from, d) / span) * 100}%`;
  const meteo = seasonOf(today).name;
  return (
    <section className="koyomi-now" aria-label="今の暦" style={{ "--koyomi-tone": SEASON_VAR[now.season.season] } as CSSProperties}>
      <p className="koyomi-now-date">
        {ymd(today)}・{KOYOMI_PREFIX}
        {now.season.part}
      </p>
      <div className="koyomi-now-main">
        <div>
          <p className="koyomi-now-name">{now.term.ja}</p>
          <p className="koyomi-now-next">{untilNext(now, today)}</p>
        </div>
        <WinterSun />
      </div>
      {next && after && now.next && now.after && (
        <div className="koyomi-flow" role="img" aria-label={`${now.term.ja} ${md(from)}、${now.next.ja} ${md(next)}、${now.after.ja} ${md(after)}。今日は ${md(today)}`}>
          <div className="koyomi-flow-line">
            <i className="koyomi-flow-done" style={{ width: at(today) }} />
          </div>
          {[
            { d: from, ja: now.term.ja },
            { d: next, ja: now.next.ja },
            { d: after, ja: now.after.ja },
          ].map((p, i) => (
            <span key={p.d} className={`koyomi-flow-stop${i === 0 ? " first" : i === 2 ? " last" : ""}`} style={{ left: at(p.d) }}>
              <i className="koyomi-flow-dot" />
              <b>{p.ja}</b>
              <small>{md(p.d)}</small>
            </span>
          ))}
          <span className="koyomi-flow-today" style={{ left: at(today) }}>
            <small>今日</small>
            <i />
          </span>
        </div>
      )}
      <dl className="koyomi-now-pair">
        <div>
          <dt>暦の季節</dt>
          <dd>{now.season.part}</dd>
        </div>
        <div>
          <dt>気象の季節</dt>
          <dd>{meteo}</dd>
        </div>
      </dl>
      {next && <p className="ds-note">{now.term.ja}は {md(from)} から {md(addDays(next, -1))} まで。</p>}
    </section>
  );
}

/** 小さな冬の日の絵（飾り。読み上げない）：低い弧の上の日と、なだらかな丘。 */
function WinterSun() {
  return (
    <svg className="koyomi-sun" viewBox="0 0 120 64" aria-hidden>
      <path d="M8 52 Q60 4 112 52" className="koyomi-sun-arc" />
      <circle cx="60" cy="20" r="14" className="koyomi-sun-disc" />
      <path d="M0 50 Q30 40 60 48 T120 44 V64 H0 Z" className="koyomi-sun-hill" />
    </svg>
  );
}
