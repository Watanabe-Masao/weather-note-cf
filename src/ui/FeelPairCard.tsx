// 「比べる」と「日ごと」のまとめの、体感が変わったわけの札（2026-12-29 渡辺さんの札「「比べる」から作る」、同日「日ごとの画面にそのまま入れておくと過去の天気の体感の移り変わりが見れるので」）。
// 札の本体と文は「今日」のページの札と同じ（src/ui/today/FeelReason.tsx の FeelCard）。ここは、どの 2 日を比べるかを渡すだけ。
import { presetOf } from "../compare";
import { addDays } from "../../shared/dates";
import type { WeatherStore } from "../data/store";
import { useFeelPair } from "../data/useFeelPair";
import { DryLine } from "./today/DryLine";
import { FEEL_STATION, FeelCard, FeelCards } from "./today/FeelReason";

/** まだ来ていない日は出さない：わけは、観測がそろってから言う物なので。 */
const shows = (station: string, base: string | null, target: string, today: string): base is string => station === FEEL_STATION && !!base && base !== target && base <= today && target <= today;

/** 「比べる」：選んだ比較日と。 */
export function FeelPairCard({ station, base, target, today }: { station: string; base: string | null; target: string; today: string }) {
  return shows(station, base, target, today) ? <Pair station={station} base={base} target={target} today={today} /> : null;
}
function Pair({ station, base, target, today }: { station: string; base: string; target: string; today: string }) {
  const { answer, waiting } = useFeelPair(station, base, target, today);
  return <FeelCard day={`${base}/${target}`} answer={answer && { same: answer.reason }} waiting={waiting} pair={presetOf(target, base) ?? "custom"} refused={answer?.refused ?? null} />;
}

/** 「日ごと」：「今日」のページの札と同じに、前の日の同じ時間とも、その日の 1 つ前の時間とも比べる。今日を見ているときは、言い方も「今日」のページと同じ（昨日・今日）。 */
export function FeelDayCard({ store, station, date, today }: { store: WeatherStore; station: string; date: string; today: string }) {
  return shows(station, addDays(date, -1), date, today) ? <Day store={store} station={station} date={date} today={today} /> : null;
}
function Day({ store, station, date, today }: { store: WeatherStore; station: string; date: string; today: string }) {
  const { answer, waiting } = useFeelPair(station, addDays(date, -1), date, today);
  return <FeelCards day={date} answer={answer && { same: answer.reason, previous: answer.previous, flow: answer.flow, cozy: answer.cozy }} waiting={waiting} pair={date === today ? null : "yesterday"} refused={answer?.refused ?? null} dry={<DryLine store={store} station={station} today={date} />} />;
}
