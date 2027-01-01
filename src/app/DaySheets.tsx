// 日を選ぶ・日や月を見るシート：肌感の地図・カレンダー・年と月の概要・条件から選ぶ。開いている物の状態は App が持つ。
import type { ContextType, Dispatch, SetStateAction } from "react";
import { addDays, FIRST_DAY } from "../../shared/dates";
import type { Conditions } from "../../shared/conditions";
import { BetaContext } from "../beta/settings";
import type { WeatherStore } from "../data/store";
import type { useViewState, ViewState } from "../state";
import type { CalendarSide } from "../ui/CalendarModal";
import { FeelContext } from "../ui/FeelBar";
import { CalendarModal, ConditionSheet, FeelSheet, MonthReview, YearReview } from "../ui/lazyScreens";

interface Open {
  feelMap: boolean;
  calendar: CalendarSide | null;
  yearReview: string | null;
  monthReview: string | null;
  conditions: boolean;
  /** 前の台風の日と比べる（TyphoonCard）：条件から選ぶを、台風の日で開く。 */
  conditionsPreset: Partial<Conditions> | undefined;
}
type Setters = { [K in keyof Open as `set${Capitalize<K>}`]: Dispatch<SetStateAction<Open[K]>> };
type Moves = Pick<ReturnType<typeof useViewState>, "last" | "bounds" | "compareDate" | "moveTarget" | "pickCompare" | "setMode">;

export function DaySheets({ open, set, store, view, today, last, bounds, compareDate, partner, beta, feelSettings, moveTarget, pickCompare, setMode }: Moves & {
  open: Open;
  set: Setters;
  store: WeatherStore | null;
  view: ViewState;
  today: string;
  partner: (d: string) => string | null;
  beta: ContextType<typeof BetaContext>;
  feelSettings: ContextType<typeof FeelContext>;
}) {
  const { feelMap, calendar, yearReview, monthReview, conditions, conditionsPreset } = open;
  const { setFeelMap, setCalendar, setYearReview, setMonthReview, setConditions, setConditionsPreset } = set;
  return (
    <>
      {feelMap && (
        <BetaContext.Provider value={beta}>
          <FeelContext.Provider value={feelSettings}>
            <FeelSheet
              store={store}
              station={view.station}
              target={view.target}
              partner={partner}
              onStep={(n) => moveTarget(addDays(view.target, n))}
              onClose={() => setFeelMap(false)}
            />
          </FeelContext.Provider>
        </BetaContext.Provider>
      )}

      {calendar && (
        <CalendarModal
          side={calendar}
          target={view.target}
          compare={compareDate}
          single={view.single}
          mode={view.line.on ? view.line.mode : view.mode}
          min={calendar === "target" ? bounds.min : FIRST_DAY}
          max={calendar === "target" ? bounds.max : last}
          store={store}
          station={view.station}
          today={today}
          partnerOf={partner}
          onTarget={moveTarget}
          onCompare={pickCompare}
          onPreset={setMode}
          onClose={() => setCalendar(null)}
          onMonthReview={(m) => {
            setCalendar(null);
            setMonthReview(m);
          }}
          onYearReview={(y) => {
            setCalendar(null);
            setYearReview(y);
          }}
        />
      )}

      {yearReview && (
        <FeelContext.Provider value={feelSettings}>
          <YearReview store={store} station={view.station} year={yearReview} today={today} onClose={() => setYearReview(null)} onMonth={setMonthReview} />
        </FeelContext.Provider>
      )}

      {monthReview && (
        <FeelContext.Provider value={feelSettings}>
          <MonthReview store={store} station={view.station} month={monthReview} today={today} onClose={() => setMonthReview(null)} />
        </FeelContext.Provider>
      )}

      {conditions && (
        <ConditionSheet
          store={store}
          station={view.station}
          target={view.target}
          compareDate={compareDate}
          onPick={pickCompare}
          preset={conditionsPreset}
          onClose={() => {
            setConditions(false);
            setConditionsPreset(undefined);
          }}
        />
      )}
    </>
  );
}
