// 画面が要る日を、取得の置き場（store）に伝える：見ている 2 日・ほかの比べ方の先読み・気温の行と 24 時間の図の時間ごとの値。
import { useEffect } from "react";
import { addDays } from "../../shared/dates";
import { COMPARE_MODES, matchDate } from "../compare";
import { type Lineup, nearSlots } from "../lineup";
import type { WeatherStore } from "../data/store";
import { Priority } from "../data/plan";
import type { MetricHead } from "../metricNames";
import { noteCompareStartup } from "../startupTiming";
import type { ViewState } from "../state";
import type { Detent } from "../ui/GraphSheet";
import type { SheetFace } from "./SheetHead";

const PREFETCH_IDLE_MS = 1_000;
const PREFETCH_RADIUS = 14;

export function useStoreNeeds({ store, view, compareDate, direction, metric, partner, face, sheetDetent, compareSummary, lineup, wide }: {
  store: WeatherStore | null;
  view: ViewState;
  compareDate: string | null;
  direction: -1 | 0 | 1;
  metric: MetricHead;
  /** その日と組になる日（比べ方のとおり）。 */
  partner: (d: string) => string | null;
  face: SheetFace;
  sheetDetent: Detent;
  compareSummary: boolean;
  /** 並べるの並び（切っているときは null）。 */
  lineup: Lineup | null;
  wide: boolean;
}) {
  // Tell the store what is on screen (both sides, so neither stays empty).
  useEffect(() => {
    store?.setView(
      view.station,
      [view.target, compareDate].filter((d): d is string => !!d),
      direction,
    );
  }, [store, view.station, view.target, compareDate, direction]);

  // 並べる：見えている列と、その外の数列だけ（1 列が 1 か月ぶんの取得になるので、並び全部は頼まない）。滑って止まったら、そこの列を頼む。
  useEffect(() => {
    if (!store) return;
    const seen = wide ? 4 : 3;
    // 前後 3 日も（上のドラムを滑らせると、下の列の中身も一緒に動く）。月をまたがなければ取得は増えない。
    const near = lineup ? nearSlots(lineup, seen + 2).flatMap((d) => Array.from({ length: 7 }, (_, i) => addDays(d, i - 3))) : [];
    store.prefetch(view.station, near, "lineup", Priority.Visible);
    store.wantHours(view.station, lineup && (view.metric === "temp" || metric.needsHours) ? nearSlots(lineup, seen) : [], 2, "lineup");
  }, [store, view.station, view.metric, metric, lineup, wide]);

  // Once the screen is still, fetch the other comparison rules' days quietly.
  useEffect(() => {
    if (!store) return;
    const t = setTimeout(() => {
      const days = new Set<string>();
      for (const { mode } of COMPARE_MODES) {
        if (mode === "custom" || mode === view.mode) continue;
        for (let n = -PREFETCH_RADIUS; n <= PREFETCH_RADIUS; n++) {
          const d = matchDate(addDays(view.target, n), mode);
          if (d) days.add(d);
        }
      }
      store.prefetch(view.station, [...days]);
      // 比較で開いた起動の記録に、先読みを始めた時刻と日の数を足す（1日で開いた回は何もしない、rv-9）。
      noteCompareStartup("prefetch", days.size);
    }, PREFETCH_IDLE_MS);
    return () => clearTimeout(t);
  }, [store, view.station, view.target, view.mode]);

  // The feel row wants hourly data for the visible days, after the daily values (low priority).
  useEffect(() => {
    if (!store) return;
    // Temperature: for the feel row. Radiation: the day's total is added up from the hours.
    if (view.metric !== "temp" && !metric.needsHours)
      return store.wantHours(view.station, [], 2, "table");
    // The visible week plus the daily graph's buffer (it is drawn beyond the edges for swiping).
    const days = Array.from({ length: 15 }, (_, i) =>
      addDays(view.target, i - 7),
    );
    const partners = days.map(partner).filter((d): d is string => !!d);
    store.wantHours(view.station, [...days, ...partners], 2, "table");
  }, [store, view.station, view.target, view.metric, metric, partner]);

  // The 時間帯 face wants the two days' hours, first, while it can be seen.
  useEffect(() => {
    if (!store) return;
    // 1日モード: the day told below the week wants its hours first, always.
    // 比較の「まとめ」も、気圧・視程・風向などを時間ごとの値から作るので、開いている間は 2 日の時間を先に読む
    // （外部の確かめ 12/10：別の画面で時間を読んだかに左右されていた）。
    const open = view.single || ((face === "hours" || compareSummary) && sheetDetent !== "min");
    const days = [view.target, compareDate].filter((d): d is string => !!d);
    store.wantHours(view.station, open ? days : [], 0, "sheet");
  }, [store, face, sheetDetent, view.station, view.target, compareDate, view.single, compareSummary]);
}
