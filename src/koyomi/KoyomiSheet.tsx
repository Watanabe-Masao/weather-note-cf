// 暦のカレンダー（12/21 渡辺さん「ここあたりに暦のカレンダーを」、見出しの下の暦の 1 行から開く）。
// 伝えたいこと：今日は暦の 1 年のどこにいて、次の区切りはいつ来るか。次に、暦の季節と気象の季節がいつずれるか。
// 組み立て（12/21 UI 担当とアートディレクター役に相談して決めた）：
//   1. 今（浮いた面）：節気の名前を大きく、その期間、暦の季節（「暦の上では」を付ける）、次の節気とあと何日。
//   2. 1 年のあらまし：細い帯 2 本（上＝暦の季節、下＝気象の季節）。切り替わりのずれが食い違う日。今日に縦の線、下で見ている 3 か月に枠。
//   3. 3 か月のます（主役）：1 日 1 ます、上の半分が暦・下の半分が気象。食い違う日は縁、節気の日に点と名前、今日に輪。‹ › で 3 か月ずつ。
//   4. その年の二十四節気（国立天文台 暦要項）。今の節気を強く、過ぎた節気は控えめに。
// 季節の差し色（season.*）は季節の名前を表すこの塗りだけ（docs/design-system.md 2 章）。気温の数は出さない。今日の印はアクセントの緑にしない（緑は選んでいる印）。
import { useMemo, useState } from "react";
import { addDays } from "../../shared/dates";
import { KOYOMI_PARTS, KOYOMI_PREFIX } from "../../shared/koyomiSeason";
import type { SeasonName } from "../../shared/seasonCalendar";
import { SOLAR_TERMS, calendarDays } from "../../shared/solarTerms";
import { RADIUS, STROKE } from "../design/tokens";
import { ChevronIcon } from "../ui/icons";
import { IconButton } from "../ui/kit";
import { ModalSheet } from "../ui/ModalSheet";
import { CALENDAR_YEARS, type KoyomiPage, koyomiNow, koyomiPage, koyomiYear, pageOf, stepPage, termsOfYear } from "./koyomiNow";

const SEASON_VAR: Record<SeasonName, string> = {
  春: "var(--season-spring)",
  夏: "var(--season-summer)",
  秋: "var(--season-autumn)",
  冬: "var(--season-winter)",
};
const SEASONS: SeasonName[] = ["春", "夏", "秋", "冬"];

const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;
const hm = (t: string) => `${Number(t.slice(0, 2))}:${t.slice(3, 5)}`;
const partOf = (ja: string) => KOYOMI_PARTS.find((p) => SOLAR_TERMS.find((t) => t.id === p.from)?.ja === ja)?.name ?? null;
const hasPage = (p: KoyomiPage) => koyomiPage(p) != null;

export function KoyomiSheet({ today, onClose }: { today: string; onClose: () => void }) {
  const now = useMemo(() => koyomiNow(today), [today]);
  const [page, setPage] = useState<KoyomiPage>(() => {
    const p = pageOf(today);
    if (hasPage(p)) return p;
    // 表の外の年：表のある近い側の端へ。
    const y = +today.slice(0, 4) < CALENDAR_YEARS[0] ? CALENDAR_YEARS[0] : CALENDAR_YEARS[CALENDAR_YEARS.length - 1];
    return pageOf(`${y}-${y === CALENDAR_YEARS[0] ? "03" : "09"}-01`);
  });
  const months = useMemo(() => koyomiPage(page), [page]);
  // 1 年のあらましと一覧は、見ている 3 か月に今日があれば今日の年、無ければ真ん中の月の年。
  const hasToday = !!months?.some((m) => m.days.some((d) => d.date === today));
  const bandYear = !months || hasToday ? +today.slice(0, 4) : months[1].year;
  const prev = stepPage(page, -1);
  const next = stepPage(page, 1);

  return (
    <ModalSheet title="暦のカレンダー" onClose={onClose} className="koyomi-sheet" size="fit">
      {now.kind === "ok" && <NowCard now={now} today={today} />}
      <YearBand year={bandYear} today={today} page={months} />
      {months && (
        <section className="koyomi-months" aria-label="3 か月の暦">
          <div className="koyomi-nav">
            <IconButton label="前の 3 か月" size="sm" onClick={() => setPage(prev)} disabled={!hasPage(prev)}>
              <ChevronIcon dir="left" />
            </IconButton>
            <h3>
              {months[0].year}年{months[0].month}月〜{months[2].year !== months[0].year ? `${months[2].year}年` : ""}
              {months[2].month}月
            </h3>
            <IconButton label="次の 3 か月" size="sm" onClick={() => setPage(next)} disabled={!hasPage(next)}>
              <ChevronIcon dir="right" />
            </IconButton>
          </div>
          {months.map((m) => (
            <MonthGrid key={`${m.year}-${m.month}`} month={m.month} days={m.days} today={today} />
          ))}
        </section>
      )}
      <TermList year={bandYear} today={today} current={now.kind === "ok" ? now.term.date : null} />
    </ModalSheet>
  );
}

function NowCard({ now, today }: { now: Extract<ReturnType<typeof koyomiNow>, { kind: "ok" }>; today: string }) {
  const from = now.term.date as string;
  const nextDate = now.next?.date ?? null;
  const left = nextDate ? calendarDays(today, nextDate) : null;
  return (
    <section className="koyomi-now" aria-label="今の暦">
      <p className="koyomi-now-head">
        {now.onDay && <span className="koyomi-now-kicker">今日は</span>}
        <b className="koyomi-now-name">{now.term.ja}</b>
        {nextDate && <span className="koyomi-now-span">{md(from)}〜{md(addDays(nextDate, -1))}</span>}
      </p>
      <p className="koyomi-now-part">
        {KOYOMI_PREFIX}
        <b>{now.season.part}</b>
      </p>
      {now.next && nextDate && (
        <p className="koyomi-now-next">
          次は<b>{now.next.ja}</b> {md(nextDate)} {hm(now.next.at)}
          {left != null && left > 0 && <>（あと{left}日）</>}
        </p>
      )}
    </section>
  );
}

// 1 年のあらまし（viewBox の単位はほぼ px。390 幅のシートで約 350px に伸びる）。
const BAND = { w: 360, left: 30, h: 8, label: 12 } as const;
const BAND_GAP = BAND.h / 2;

function YearBand({ year, today, page }: { year: number; today: string; page: ReturnType<typeof koyomiPage> }) {
  const grid = useMemo(() => koyomiYear(year), [year]);
  if (!grid) return null;
  const days = grid.flat();
  const dw = (BAND.w - BAND.left) / days.length;
  const x = (i: number) => BAND.left + i * dw;
  const idx = (d: string) => days.findIndex((k) => k.date === d);
  // 同じ季節が続く所を 1 本の帯に。
  const runs = (key: "koyomi" | "meteo") => {
    const out: { from: number; to: number; s: SeasonName }[] = [];
    days.forEach((d, i) => {
      const last = out[out.length - 1];
      if (last && last.s === d[key]) last.to = i + 1;
      else out.push({ from: i, to: i + 1, s: d[key] });
    });
    return out;
  };
  const differ = days.filter((d) => d.koyomi !== d.meteo).length;
  const ti = idx(today);
  const y2 = BAND.h * 2 + BAND_GAP;
  const pageFrom = page ? idx(page[0].days[0].date) : -1;
  const lastDays = page?.[2].days;
  const pageTo = lastDays ? idx(lastDays[lastDays.length - 1].date) : -1;
  const H = y2 + BAND.label + 4;
  return (
    <figure className="koyomi-band">
      <svg viewBox={`0 0 ${BAND.w} ${H}`} role="img" aria-label={`${year} 年の暦の季節と気象の季節。食い違う日は ${differ} 日`}>
        <text x={0} y={BAND.h - 0.5} className="koyomi-band-label">暦</text>
        <text x={0} y={y2 - 0.5} className="koyomi-band-label">気象</text>
        {runs("koyomi").map((r) => (
          <rect key={`k${r.from}`} x={x(r.from)} y={0} width={(r.to - r.from) * dw} height={BAND.h} fill={SEASON_VAR[r.s]} />
        ))}
        {runs("meteo").map((r) => (
          <rect key={`m${r.from}`} x={x(r.from)} y={BAND.h + BAND_GAP} width={(r.to - r.from) * dw} height={BAND.h} fill={SEASON_VAR[r.s]} />
        ))}
        {grid.map((m, mi) => {
          const i = idx(m[0].date);
          return (
            <text key={mi} x={x(i) + 1} y={H - 2} className="koyomi-band-month">
              {mi + 1}
            </text>
          );
        })}
        {pageFrom >= 0 && pageTo >= 0 && (
          <rect x={x(pageFrom)} y={-0.5} width={(pageTo - pageFrom + 1) * dw} height={y2 + 1} rx={RADIUS.tick} className="koyomi-band-page" />
        )}
        {pageFrom < 0 && pageTo >= 0 && (
          <rect x={x(0)} y={-0.5} width={(pageTo + 1) * dw} height={y2 + 1} rx={RADIUS.tick} className="koyomi-band-page" />
        )}
        {pageFrom >= 0 && pageTo < 0 && (
          <rect x={x(pageFrom)} y={-0.5} width={(days.length - pageFrom) * dw} height={y2 + 1} rx={RADIUS.tick} className="koyomi-band-page" />
        )}
        {ti >= 0 && <line x1={x(ti) + dw / 2} x2={x(ti) + dw / 2} y1={-1} y2={y2 + 1} className="koyomi-band-today" />}
      </svg>
      <figcaption>
        <span className="koyomi-legend">
          {SEASONS.map((s) => (
            <span key={s}>
              <i style={{ background: SEASON_VAR[s] }} />
              {s}
            </span>
          ))}
        </span>
        <span>
          {year} 年：上＝暦の上の季節、下＝気象の季節（気象庁）。食い違う日 {differ} 日
        </span>
      </figcaption>
    </figure>
  );
}

// 3 か月のます：1 か月を 2 段（1〜16 日、17 日〜）。1 ますは約 20px。
const GRID_W = 360;
const CELL = { w: 20, half: 10, name: 14, rowGap: 6, gap: (GRID_W - 16 * 20) / 15 } as const;
const ROW_H = CELL.name + CELL.half * 2 + CELL.rowGap;

function MonthGrid({ month, days, today }: { month: number; days: ReturnType<typeof koyomiYear> extends (infer R)[] | null ? R : never; today: string }) {
  const rows = [days.slice(0, 16), days.slice(16)];
  return (
    <figure className="koyomi-month">
      <figcaption>{month}月</figcaption>
      <svg viewBox={`-2 0 ${GRID_W + 4} ${ROW_H * 2}`} role="img" aria-label={`${month}月の暦の季節と気象の季節`}>
        {rows.map((row, ri) =>
          row.map((d, di) => {
            const x = di * (CELL.w + CELL.gap);
            const top = ri * ROW_H + CELL.name;
            const off = d.koyomi !== d.meteo;
            const isToday = d.date === today;
            return (
              <g key={d.date} data-date={d.date} data-differ={off || undefined} data-today={isToday || undefined}>
                <rect x={x} y={top} width={CELL.w} height={CELL.half} fill={SEASON_VAR[d.koyomi]} className={off ? undefined : "koyomi-same"} />
                <rect x={x} y={top + CELL.half} width={CELL.w} height={CELL.half} fill={SEASON_VAR[d.meteo]} className={off ? "koyomi-meteo" : "koyomi-same koyomi-meteo"} />
                {off && <rect x={x} y={top} width={CELL.w} height={CELL.half * 2} rx={RADIUS.tick} className="koyomi-differ" />}
                {isToday && <rect x={x - STROKE.focus} y={top - STROKE.focus} width={CELL.w + STROKE.focus * 2} height={CELL.half * 2 + STROKE.focus * 2} rx={RADIUS.xs} className="koyomi-today" />}
                {d.term && (
                  <>
                    <circle cx={x + CELL.w / 2} cy={top + CELL.half} r={2.5} className="koyomi-dot" />
                    <text x={x + CELL.w / 2} y={top - 3} className="koyomi-term" textAnchor="middle">
                      {d.term}
                    </text>
                  </>
                )}
                {/* 今日の名前は、隣に節気の名前があれば出さない（字が重なる。輪で分かる）。 */}
                {(di === 0 || (isToday && !row[di - 1]?.term && !row[di + 1]?.term)) && !d.term && (
                  <text x={x + CELL.w / 2} y={top - 3} className={isToday ? "koyomi-day is-today" : "koyomi-day"} textAnchor="middle">
                    {isToday ? "今日" : Number(d.date.slice(8))}
                  </text>
                )}
              </g>
            );
          }),
        )}
      </svg>
    </figure>
  );
}

function TermList({ year, today, current }: { year: number; today: string; current: string | null }) {
  const terms = useMemo(() => termsOfYear(year), [year]);
  if (!terms) return null;
  return (
    <section className="koyomi-terms" aria-label={`${year} 年の二十四節気`}>
      <h3>{year} 年の二十四節気</h3>
      <ol>
        {terms.map((t) => {
          const part = partOf(t.ja);
          const isNow = current === t.date;
          const past = !isNow && t.date <= today;
          return (
            <li key={t.date} className={isNow ? "is-now" : past ? "is-past" : undefined} aria-current={isNow ? "date" : undefined}>
              <b>{t.ja}</b>
              <span className="koyomi-terms-date">{md(t.date)}</span>
              <span className="koyomi-terms-at">{hm(t.at)}</span>
              {part && (
                <span className="koyomi-terms-part">
                  {KOYOMI_PREFIX}
                  {part}の始まり
                </span>
              )}
            </li>
          );
        })}
      </ol>
      <p className="ds-note">
        日と時刻は国立天文台の暦要項（中央標準時）。暦要項の出ている年だけ出します（翌年の分は毎年 2 月ごろ公表）。暦の季節は日の名前で、気温や天気から決めたものではありません。
      </p>
    </section>
  );
}
