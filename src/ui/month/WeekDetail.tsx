// 月の概要の「曜日」：曜日ごとの値を並べ、2 つの組で比べる。値は src/monthWeek.ts。
import { type ReactNode, useContext, useState } from "react";
import { weekDays, weekDiff, weekGroupText, type WeekMeasure, weekPair, weekText, type WeekVal, weekValue } from "../../monthWeek";
import { DATA } from "../../design/tokens";
import type { WeatherStore } from "../../data/store";
import type { WeatherRow } from "../../../shared/types";
import { bandsFor, FeelContext } from "../FeelBar";
import { feelOn } from "../../feelSeason";
import { DAYTIME_BANDS, levelOf } from "../../../shared/feel";
import { sameWeekdayBack } from "../../../shared/prevYear";
import type { AggDay, PairDiff } from "../../../shared/wpe/publicPeriod";
import { aggDayOf } from "../../bandRow";
import { WEEK } from "./MonthCalendar";
import { diffOrNone } from "../DiffText";
import { shareDiffSaid, signedDiff } from "../../shownDiff";
import { Chip } from "../kit";
import { DayWeatherIcon } from "../WeatherIcon";
import { TH } from "../../../shared/weatherThresholds";

const GROUP_NAMES = ["ひとつめ", "ふたつめ"];
// ---- 曜日の傾向（詳しく） -----------------------------------------------------------------------------
const WEEK_MEASURES: { id: WeekMeasure; label: string; unit: string; tone: keyof typeof DATA; digits: number; count?: boolean }[] = [
  { id: "max", label: "最高", unit: "℃", tone: "hot", digits: 1 },
  { id: "min", label: "最低", unit: "℃", tone: "cold", digits: 1 },
  { id: "rainDays", label: "雨の日", unit: "日", tone: "rain", digits: 0, count: true },
  { id: "rain", label: "降水量", unit: "mm", tone: "rain", digits: 1 },
  { id: "sun", label: "日照", unit: "h", tone: "sun", digits: 1 },
  { id: "sunnyDays", label: "晴れの日", unit: "日", tone: "sun", digits: 0, count: true },
  { id: "warmNoon", label: "日中の肌感", unit: "日", tone: "feel", digits: 0, count: true },
];

/**
 * The weekdays in detail: one measure at a time (最高・最低・雨の日・降水量・日照・晴れの日・昼の肌感),
 * a bar per weekday (this month filled, 前年同曜日 as an outline mark), its value and the difference,
 * the dates' weather beside it, and two groups of weekdays the viewer puts together (no line ranking the
 * weekdays: 12/9). The days are chosen at the top only (one place); a chosen weekday is framed.
 */
export function WeekDetail({
  store,
  station,
  days,
  rows,
  rowsB,
  picked,
}: {
  store: WeatherStore | null;
  station: string;
  days: string[];
  rows: (WeatherRow | null)[];
  rowsB: (WeatherRow | null)[];
  picked: ReadonlySet<string>;
}) {
  const base = useContext(FeelContext);
  const [measure, setMeasure] = useState<WeekMeasure>("max");
  // Two groups of weekdays to set side by side, chosen freely (at first 月〜金 and 土日).
  const [groups, setGroups] = useState<number[][]>([
    [0, 1, 2, 3, 4],
    [5, 6],
  ]);
  const toggleGroup = (gi: number, w: number) =>
    setGroups(groups.map((ws, i) => (i !== gi ? ws : ws.includes(w) ? ws.filter((x) => x !== w) : [...ws, w].sort())));
  const m = WEEK_MEASURES.find((x) => x.id === measure)!;
  const dow = (d: string) => (new Date(`${d}T00:00:00Z`).getUTCDay() + 6) % 7;
  // 日中（太陽基準：昼前＋昼過ぎ＋夕方）の肌感の段（11/30 の独立レビュー R6：前は「昼」と呼んで、昼過ぎだけの値だった）。
  const noonLevel = (d: string) => {
    const s = feelOn(store, station, d, base);
    const f = bandsFor(store, station, d, s);
    if (!f?.exact) return null;
    const fs = DAYTIME_BANDS.map((id) => f.bands.find((b) => b.window?.id === id)?.feel ?? null);
    if (fs.some((v) => v == null)) return null;
    return levelOf((fs as number[]).reduce((a, b) => a + b, 0) / fs.length, s);
  };
  // The days of a weekday, and of 前年同曜日 (same index, 52 weeks back).
  const of = (w: number) => days.map((d, i) => ({ d, a: rows[i], b: rowsB[i], dB: sameWeekdayBack(d) })).filter((x) => dow(x.d) === w);
  // 集計の入口に渡す日（P6、12/12）。読み込み中の日があれば、値も差も出さない（欠けと取り違えない）。
  const loading = days.some((d) => store?.getDay(station, d).state === "empty" || store?.getDay(station, sameWeekdayBack(d)).state === "empty");
  const agg = (date: string, row: WeatherRow | null): AggDay => aggDayOf(store, station, date, row);
  const sides = (g: ReturnType<typeof of>) => ({ a: g.map((x) => agg(x.d, x.a)), b: g.map((x) => agg(x.dB, x.b)) });
  const valOf = (g: ReturnType<typeof of>) => {
    const s = sides(g);
    const lv = (ds: string[]) => (measure === "warmNoon" ? ds.map(noonLevel) : []);
    const none = { v: null, expected: g.length, used: 0, lower: false };
    return loading
      ? { a: none, b: none, p: null }
      : { a: weekValue(measure, station, s.a, lv(g.map((x) => x.d))), b: weekValue(measure, station, s.b, lv(g.map((x) => x.dB))), p: weekPair(measure, station, s.a, s.b) };
  };
  const cols = WEEK.map((name, w) => {
    const g = of(w);
    return { name, w, g, ...valOf(g) };
  });
  const all = cols.flatMap((c) => [c.a.v, c.b.v]).filter((v): v is number => v != null);
  const lo = m.count || measure === "rain" || measure === "sun" ? 0 : Math.floor(Math.min(...all) - 1);
  const hi = Math.max(lo + 1, ...all);
  const pct = (v: number | null) => (v == null ? 0 : ((v - lo) / (hi - lo)) * 100);
  const color = DATA[m.tone];
  // 平日 and 土日 side by side: the days pooled, not the weekdays' values averaged. 日数は割合（分母はまとめた日の数、下限なら「少なくとも」）。
  const groupVals = groups.map((ws) => valOf(ws.flatMap((w) => of(w))));
  const show = (x: WeekVal) => weekGroupText(x, m);
  const showDiff = (p: PairDiff | null): ReactNode => {
    if (!p) return null;
    if (!m.count) return diffOrNone(weekDiff(p, m.digits));
    const share = signedDiff((p.a / p.pairs) * 100, (p.b / p.pairs) * 100, 0);
    return diffOrNone(share && shareDiffSaid(share));
  };
  return (
    <div className="week-detail">
      <div className="chip-row chip-row-scroll" role="group" aria-label="曜日の傾向の項目">
        {WEEK_MEASURES.map((x) => (
          <Chip key={x.id} size="sm" on={measure === x.id} tone={DATA[x.tone]} onClick={() => setMeasure(x.id)}>
            {x.label}
          </Chip>
        ))}
      </div>
      <div className="week-detail-rows">
        {cols.map((c) => {
          const on = c.g.length > 0 && c.g.every((x) => picked.has(x.d));
          return (
            <div key={c.name} className={`week-detail-row${on ? " on" : ""}`}>
              <b className={c.w === 5 ? "tone-saturday" : c.w === 6 ? "tone-holiday" : ""}>{c.name}</b>
              {/* This month filled, 前年同曜日 outlined under it (the bars' rule: filled / outlined). */}
              <span className="week-detail-bar">
                <i style={{ width: `${pct(c.a.v)}%`, background: color }} />
                <em style={{ width: `${pct(c.b.v)}%`, borderColor: color }} aria-label="前年同曜日" />
              </span>
              <span className="week-detail-num">
                <i style={{ color }}>
                  {weekText(c.a, !!m.count, m.digits)}
                  {c.g.length ? <small>{weekDays(c.a, !!m.count, m.id === "rain")}</small> : null}
                </i>
                <small>{diffOrNone(weekDiff(c.p, m.count ? 0 : m.digits))}</small>
              </span>
              <span className="week-detail-icons">
                {c.g.map((x) => (
                  <span key={x.d}>{x.a ? <DayWeatherIcon row={x.a} station={station} size={12} /> : null}</span>
                ))}
              </span>
            </div>
          );
        })}
      </div>
      <div className="week-groups" role="group" aria-label="曜日をまとめて比べる">
        {groups.map((ws, gi) => (
          <div key={gi} className="week-group">
            <span className="chip-row week-group-days">
              {WEEK.map((name, w) => (
                <Chip key={name} size="sm" on={ws.includes(w)} onClick={() => toggleGroup(gi, w)} aria-label={`${GROUP_NAMES[gi]}に${name}曜日を${ws.includes(w) ? "入れない" : "入れる"}`}>
                  <span className={w === 5 ? "tone-saturday" : w === 6 ? "tone-holiday" : ""}>{name}</span>
                </Chip>
              ))}
            </span>
            <span className="week-group-val">
              <b style={{ color }}>{ws.length ? show(groupVals[gi].a) : "—"}</b>
              <small>前年同曜日 {ws.length ? show(groupVals[gi].b) : "—"}</small>
              <small>{ws.length && groupVals[gi].p ? <>差 {showDiff(groupVals[gi].p)}</> : ""}</small>
            </span>
          </div>
        ))}
      </div>
      <p className="week-detail-note">
        {/* 「いちばん多いのは〇曜」の文は言わない（12/9 渡辺さん、統計の相談）：曜日は天気に意味の無い区切りで、7 つから選ぶいちばんは偶然でも出る。数と棒（この月に起きたこと）だけを見せる。 */}
        太い塗りの棒はこの月、細い枠の棒は前年同曜日。{m.id === "sun" ? "日照は1日あたりの平均。" : ""}
        {m.id === "sunnyDays" ? `晴れの日は日照 ${TH.sunnyDay.value}時間以上。` : ""}
        {m.id === "warmNoon" ? "日中（昼前〜夕方）の肌感が「暖かい」以上の日。" : ""}
        {m.count ? "まとめた曜日は日数の割合。" : ""}
        選んだ曜日は枠で示す（選ぶのは上の「日」から）。
      </p>
    </div>
  );
}
