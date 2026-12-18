// 「今日」のページ（12/18 渡辺さん「比較、1日とは別ページにしてそこを入り口にしてください」、札「今日の答え＋概要の札」）。
// アプリを開くと最初にここが出る（段3「今日の答えまで押さずに 0 回」）。上に今日の答え（矢印の 3 枠とこの先 3 日）、
// 下に今日と相手の日の概要の札（比較のまとめの概要と同じ CompareSummary、今日の答えと重なる気温・降水の札は出さない）。
// 相手は比べ方に合わせる（12/18）。比較のまとめのシートには今日の答えを出さない（同じ差を 2 か所で言わない）。
import { lazy, Suspense, useEffect } from "react";
import type { WeatherStore } from "../data/store";
import { CompareSummary } from "./CompareSummary";
import { TodayAnswer } from "./todayAnswer/TodayAnswer";
import type { CompareMode } from "../compare";

// 前後の日との言葉は、あとから読む（言葉の台帳と雨の続きの入口の分。最初に読む JS の上限、12/18）。概要の札の下なので、あとから出ても上は動かない。
const NearWords = lazy(() => import("./todayAnswer/NearWords").then((m) => ({ default: m.NearWords })));

export function TodayPage({ store, station, today, mode, partnerOf }: { store: WeatherStore | null; station: string; today: string; mode: CompareMode; partnerOf: (d: string) => string | null }) {
  const other = partnerOf(today);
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
      <CompareSummary store={store} station={station} target={today} other={other} today={today} all face="overview" top={<TodayAnswer store={store} station={station} today={today} mode={mode} partnerOf={partnerOf} />} bottom={<Suspense fallback={null}><NearWords store={store} station={station} today={today} /></Suspense>} />
    </section>
  );
}
