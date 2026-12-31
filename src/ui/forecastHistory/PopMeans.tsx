// 発表と実績の面・先の日：いま見ている発表の降水確率と同じ確率の予報で、これまで実際に 1mm 以上降った割合（12/31 渡辺さん「見本の形で出す」）。
// 気象庁の確率の表（IssueTable）とは札を分ける：こちらは Weather Note の集計（design-system 4.0a）。状態は shared/claims/popMeans.ts、言葉は shared/words/popMeans.ts。
import type { ReactElement } from "react";
import { popMeansOf } from "../../../shared/claims/popMeans";
import { forecastFact } from "../../../shared/forecastCompare";
import type { Slot } from "../../../shared/forecastHistoryModel";
import { popMeansAnswerSaid, popMeansHeadSaid, popMeansSourceSaid } from "../../../shared/words/popMeans";
import { DATA } from "../../design/tokens";
import { FactCard } from "../figures/FactCard";
import { SaidText } from "../SaidText";
import { whole } from "./IssueTable";

/** slot：いちばん新しい発表。確率が 1 日分そろっていない発表（府県予報の途中の時間帯まで、値の無い時間帯がある物）では出さない。 */
export function PopMeans({ slot, day, station }: { slot: Slot | null; day: string; station: string }): ReactElement | null {
  if (!slot) return null;
  const f = forecastFact(slot, "pop", { day, station });
  const m = popMeansOf({ station, lead: slot.lead, pop: whole(f) ? f.v : null });
  // default を書かない：状態を足すと、ここが型の検査で止まる。
  switch (m.kind) {
    case "none":
      return null;
    case "ok":
      return (
        <FactCard wide tone={DATA.rain} label={<span className="pm-head"><SaidText said={popMeansHeadSaid(m)} /></span>} answer={<SaidText said={popMeansAnswerSaid(m)} />}>
          <p className="mu-src">
            <SaidText said={popMeansSourceSaid(m)} />
          </p>
        </FactCard>
      );
  }
}
