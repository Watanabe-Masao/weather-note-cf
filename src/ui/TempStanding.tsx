// 気温の立ち位置（#646、12/1 渡辺さん「今日や明日の気温は、1週間や1か月の中でどこ？が見て分かる」）。統計の面の下の段。
// 12/20 渡辺さん（見本 8）：古い棒の図を作り直した。言うことは 1 つ＝この期間の日々の流れと、その中のこの日（図は StandFlow）。
// 帯は「ふつう」＝最近 5 年のこの時季に半分の日が入る範囲（shared/usual.ts の 1 か所。平年は使わない）。
// 期間の幅（四分位）は「ふつう」と呼ばず「真ん中の半分」。数は下の 1 つの表で確かめる（「ふつう」と呼ぶのは最後の 1 行だけ）。
// 決まり：docs/data-selection.md DS-11、計算：WPE の演算 standing.stats（範囲の日の統計値）。
// 資料不足（DS-10、12/1 Q10）：点は点線の丸で置き、統計値には入れない。ⓘ で要るデータと足りない資料。
import { useEffect, useState } from "react";
import { INSUFFICIENT, isInsufficient } from "../../shared/availability";
import { addDays } from "../../shared/dates";
import { weekdayOf } from "../../shared/holidays";
import { formatNumber } from "../../shared/numbers";
import type { WeatherRow } from "../../shared/types";
import { usualOf, usualScaleAt } from "../../shared/usual";
import { run } from "../../shared/wpe/op";
import { standingStats } from "../../shared/wpe/ops/standing";
import { seriesOfDays } from "../../shared/wpe/series";
import { Priority } from "../data/plan";
import type { WeatherStore } from "../data/store";
import { num } from "../design/format";
import { FactCard } from "./figures/FactCard";
import { Chip, InfoNote } from "./kit";
import { SeasonWalk } from "./lazyScreens";
import { type FlowDay, StandFlow } from "./StandFlow";
import { r1, type Stats } from "./tempStanding";

type TempKey = "max" | "min" | "temp";
const NAME: Record<TempKey, string> = { max: "最高", min: "最低", temp: "平均" };
const SPANS = [7, 30, 90] as const;
type Span = (typeof SPANS)[number];
const SPAN_NAME: Record<Span, string> = { 7: "1週間", 30: "1か月", 90: "3か月" };

const md = (d: string) => `${+d.slice(5, 7)}/${+d.slice(8, 10)}`;
const range = (a: number, b: number) => `${formatNumber(a, 1)}〜${formatNumber(b, 1)}`;
const datesOf = (end: string, n: number) => Array.from({ length: n }, (_, i) => addDays(end, i - n + 1));

/**
 * 範囲の日の値と統計値（値の無い日・資料不足の日は入れない。統計値は WPE の演算 standing.stats）。
 * ものさしの図（StandRulers）と下の表が、1週間・1か月・3か月を同じ計算で並べるために使う。
 */
export function standOf(tk: TempKey, dates: string[], rowOf: (d: string) => WeatherRow | null): { values: number[]; stats: Stats | null } {
  const values: number[] = [];
  for (const d of dates) {
    const v = num(rowOf(d)?.[tk]);
    if (v != null && !isInsufficient(rowOf(d), tk)) values.push(r1(v));
  }
  const ran = run(standingStats, seriesOfDays(`day.${tk}`, dates, rowOf));
  return { values, stats: "finding" in ran ? (ran.finding.claim as unknown as Stats) : null };
}

export function TempStanding({ store, station, date, today, tk, color, rowOf }: { store: WeatherStore | null; station: string; date: string; today: string; tk: TempKey; color: string; rowOf: (d: string) => WeatherRow | null }) {
  const [span, setSpan] = useState<Span | "season">(30);
  // 範囲は今日までで切る（先の日は予報なので、範囲にも統計値にも入れない）。
  const end = date > today ? today : date;
  // 3か月ぶんの日の値を、見ている日の後で取りに行く（まだ持っていない日だけ、store が数える）。
  useEffect(() => {
    store?.prefetch(station, Array.from({ length: 90 }, (_, i) => addDays(end, -i)), "standing", Priority.Ahead);
    return () => store?.prefetch(station, [], "standing");
  }, [store, station, end]);
  const spanPick = (
    <span className="dg-pick" role="group" aria-label="範囲">
      {SPANS.map((n) => (
        <Chip key={n} size="sm" on={span === n} onClick={() => setSpan(n)}>
          {SPAN_NAME[n]}
        </Chip>
      ))}
      <Chip size="sm" on={span === "season"} onClick={() => setSpan("season")}>
        この季節
      </Chip>
    </span>
  );
  if (span === "season") {
    return (
      <div className="dg-stand">
        <FactCard wide tone={color} label={`${NAME[tk]}気温　この季節の歩み`} tag={spanPick} answer={null} figure={<SeasonWalk store={store} station={station} end={end} today={today} tk={tk} color={color} rowOf={rowOf} />} />
      </div>
    );
  }

  const isToday = date === today;
  const selfName = isToday ? "今日" : date > today ? md(date) : "この日";
  const dates = datesOf(end, span);
  // 範囲の外に置く予報の日：先の日を見ているときはその日、今日を見ているときは明日。平均は予報が無いので置かない（DS-11）。
  const ahead = tk === "temp" ? null : date > today ? date : isToday ? addDays(today, 1) : null;
  const dayOf = (d: string, fc: boolean): FlowDay => {
    const row = rowOf(d);
    const raw = num(row?.[tk]);
    const v = raw == null ? null : r1(raw);
    const ins = !fc && isInsufficient(row, tk);
    return { date: d, v, ins, ahead: fc, scale: usualScaleAt(station, tk, d), word: v == null ? null : (usualOf(station, tk, d, v)?.word ?? null), row };
  };
  const days = [...dates.map((d) => dayOf(d, false)), ...(ahead && num(rowOf(ahead)?.[tk]) != null ? [dayOf(ahead, true)] : [])];
  const insDays = days.filter((x) => x.ins && x.v != null);
  const missing = days.filter((x) => !x.ahead && x.v == null).length;
  const rows = SPANS.map((n) => ({ n, s: standOf(tk, datesOf(end, n), rowOf).stats })).filter((r): r is { n: Span; s: Stats } => r.s != null && r.s.n >= 2);
  const usual = usualScaleAt(station, tk, date);
  if (!rows.length) {
    return (
      <section className="dg-stand" aria-label="日々の流れ">
        <p className="ds-note">日々の流れ：範囲の日の値をそろえています</p>
      </section>
    );
  }
  return (
    <div className="dg-stand">
      <FactCard
        wide
        tone={color}
        label={`${NAME[tk]}気温　日々の流れ`}
        tag={spanPick}
        answer={null}
        figure={<StandFlow days={days} self={date} selfName={selfName} name={NAME[tk]} station={station} color={color} label={`この${SPAN_NAME[span]}の${NAME[tk]}気温の日々の流れと、ふつうの帯`} />}
        basis={usual ? "帯＝ふつう：最近5年のこの時季に、半分の日が入る範囲" : tk === "temp" ? "平均気温の「ふつう」は、5年分の記録がそろってから" : undefined}
        note="線に触れるとその日"
      >
        <p className="ds-note">
          範囲：{isToday || date > today ? "今日" : "この日"}を含む直近{span}日（{md(dates[0])}〜{md(end)}）{missing > 0 ? `。値の無い${missing}日は置いていない` : ""}。{isToday ? "今日はここまでの値。" : ""}
          {ahead ? "予報の日は数に入れない。" : ""}
        </p>
        {insDays.length > 0 && (
          <InfoNote
            className="dg-stand-ins-note"
            more={
              <>
                <span className="dg-stand-ins-h">この機能に要るデータ</span>
                <span>
                  ・気象庁の日ごとの値の表（過去の気象データ）：日{NAME[tk]}気温（{md(dates[0])}〜{md(isToday ? addDays(end, -1) : end)}）
                </span>
                {isToday && <span>・今日：アメダスの今日の値（ここまで）</span>}
                <span className="dg-stand-ins-h">足りない資料</span>
                {insDays.map((x) => (
                  <span key={x.date}>
                    ・{md(x.date)}（{weekdayOf(x.date)}） 日{NAME[tk]}気温 {formatNumber(x.v!, 1)}℃：{INSUFFICIENT.label}
                  </span>
                ))}
                <span>{INSUFFICIENT.note}</span>
              </>
            }
          >
            {INSUFFICIENT.label}（{insDays.length}日）
          </InfoNote>
        )}
      </FactCard>
      <FactCard wide tone="var(--ink-secondary)" label="数で確かめる" answer={null} basis="単位 ℃。資料不足・予報の日は入れない" note={usual ? `ふつうは ${usual.period} の記録から` : undefined}
        figure={
        <table className="stand-table">
          <thead>
            <tr>
              <th />
              <th>真ん中</th>
              <th>真ん中の半分</th>
              <th>低い〜高い</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ n, s }) => (
              <tr key={n} data-span={n}>
                <th>この{SPAN_NAME[n]}</th>
                <td>{formatNumber(s.median, 1)}</td>
                <td>{range(s.q1, s.q3)}</td>
                <td>{range(s.lo, s.hi)}</td>
              </tr>
            ))}
            {usual && (
              <tr className="stand-table-usual" data-span="usual">
                <th>ふつう</th>
                <td>{formatNumber(usual.mid, 1)}</td>
                <td style={{ color }}>{range(usual.usual[0], usual.usual[1])}</td>
                <td>最近5年のこの時季</td>
              </tr>
            )}
          </tbody>
        </table>
        }
      />
    </div>
  );
}
