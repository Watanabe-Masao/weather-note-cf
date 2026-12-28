// 「今日」のページ（12/18 渡辺さん「比較、1日とは別ページにしてそこを入り口にしてください」、札「今日の答え＋概要の札」）。
// アプリを開くと最初にここが出る（段3「今日の答えまで押さずに 0 回」）。上に今日の答え（矢印の 3 枠とこの先 3 日）、
// 下に今日と相手の日の概要の札（比較のまとめの概要と同じ CompareSummary、今日の答えと重なる気温・降水の札は出さない）。
// 相手は比べ方に合わせる（12/18）。比較のまとめのシートには今日の答えを出さない（同じ差を 2 か所で言わない）。
import { lazy, Suspense, useEffect, useState } from "react";
import type { WeatherStore } from "../data/store";
import { CompareSummary } from "./CompareSummary";
import { Button } from "./kit";
import { TodayBoard } from "./today/TodayBoard";
import type { CompareMode } from "../compare";
import { FIRST_DAY, monthOf } from "../../shared/dates";
import { CalendarModal } from "./lazyScreens";
import "./todayPage.css";

// 前後の日との言葉は、あとから読む（言葉の台帳と雨の続きの入口の分。最初に読む JS の上限、12/18）。概要の札の下なので、あとから出ても上は動かない。
const NearWords = lazy(() => import("./todayAnswer/NearWords").then((m) => ({ default: m.NearWords })));

/**
 * 今月・今年のふり返りへの入口（段3「今月・今年の答えまで 1 回」。12/18 初見の予行：カレンダーの奥にあり、3 人とも 5 回以上か、たどり着けなかった）。
 * 今日・この先 3 日の答えのすぐ下に置き、視線の流れを 今日 → この先 → 今月・今年 にする。押すと月・年の概要のシート（カレンダーからと同じ）。名前は月・年の概要の名前のまま（design-system 4.14：「ふり返り」は 11/22 に「概要」に替えた）。ボタンは「補う」（quiet、4.12：詳しく見る）。
 */
function LookBack({ today, onMonth, onYear }: { today: string; onMonth: (month: string) => void; onYear: (year: string) => void }) {
  const month = monthOf(today);
  const year = today.slice(0, 4);
  return (
    <nav className="today-lookback" aria-label="今月・今年の概要">
            <Button kind="quiet" size="sm" onClick={() => onMonth(month)}>
        {Number(month.slice(5))}月の概要
      </Button>
      <Button kind="quiet" size="sm" onClick={() => onYear(year)}>
        {year}年の概要
      </Button>
    </nav>
  );
}

export function TodayPage({ store, station, today, mode, partnerOf, onMonth, onYear, last, onPickCompare }: { store: WeatherStore | null; station: string; today: string; mode: CompareMode; partnerOf: (d: string) => string | null; onMonth: (month: string) => void; onYear: (year: string) => void; /** 選べる最後の日（予報の最後）。 */ last: string; /** 比較日のカレンダーで選んだとき（今日を基に、state.ts todayPick）。 */ onPickCompare: (pick: { date: string } | { mode: CompareMode }) => void }) {
  const other = partnerOf(today);
  // 比較日を押すとカレンダー（12/20 渡辺さん「ここをタップすると比較日が選べるように」）。今日の側は押せない（今日は動かさない）。
  const [calendar, setCalendar] = useState(false);
  // 表の画面が無いので、このページの 2 日（日の値と、気圧・風向などを作る時間ごとの値）を自分で頼む。
  useEffect(() => {
    if (!store) return;
    const days = [today, other].filter((d): d is string => !!d);
    store.prefetch(station, days, "today-page", 0);
    store.wantHours(station, days, 0, "today-page");
    return () => {
      store.prefetch(station, [], "today-page");
      store.wantHours(station, [], 0, "today-page");
    };
  }, [store, station, today, other]);
  return (
    <section className="today-page" aria-label="今日">
      <CompareSummary store={store} station={station} target={today} other={other} today={today} all face="overview" foldable={false} pick={() => setCalendar(true)} pickSides={["compare"]} top={<TodayBoard store={store} station={station} today={today} mode={mode} partnerOf={partnerOf} />} bottom={
          <>
            <Suspense fallback={null}><NearWords store={store} station={station} today={today} /></Suspense>
            <LookBack today={today} onMonth={onMonth} onYear={onYear} />
          </>
        } />
      {calendar && (
        <Suspense fallback={null}>
          <CalendarModal
            side="compare"
            target={today}
            compare={other}
            mode={mode}
            min={FIRST_DAY}
            max={last}
            store={store}
            station={station}
            today={today}
            partnerOf={partnerOf}
            onTarget={() => {}}
            onCompare={(date) => onPickCompare({ date })}
            onPreset={(m) => onPickCompare({ mode: m })}
            onClose={() => setCalendar(false)}
            onMonthReview={(m) => {
              setCalendar(false);
              onMonth(m);
            }}
            onYearReview={(y) => {
              setCalendar(false);
              onYear(y);
            }}
          />
        </Suspense>
      )}
    </section>
  );
}
