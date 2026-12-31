// 発表と実績の面・先の日：いちばん新しい発表が週間予報のとき、その降水確率と同じ確率の週間予報で、これまで実際に 1mm 以上降った割合（12/31 渡辺さん「見本の形で出す」）。
// 気象庁の確率の表（IssueTable）とは札を分ける：こちらは Weather Note の集計（design-system 4.0a）。状態は shared/claims/popMeans.ts、言葉は shared/words/popMeans.ts。
import type { ReactElement } from "react";
import { popMeansOf } from "../../../shared/claims/popMeans";
import { forecastFact } from "../../../shared/forecastCompare";
import type { Slot } from "../../../shared/forecastHistoryModel";
import { popMeansAnswerSaid, popMeansHeadSaid, popMeansSeasonSaid, popMeansSourceSaid } from "../../../shared/words/popMeans";
import { DATA } from "../../design/tokens";
import { FactCard } from "../figures/FactCard";
import { SaidText } from "../SaidText";

/** slot：いちばん新しい発表。府県予報（6 時間ごとの確率）の日は、1 日の確率と別の値なので出さない。 */
export function PopMeans({ slot, day, station }: { slot: Slot | null; day: string; station: string }): ReactElement | null {
  if (!slot) return null;
  const f = forecastFact(slot, "pop", { day, station });
  const m = popMeansOf({ station, day, stat: f.stat, lead: slot.lead, pop: f.v });
  // default を書かない：状態を足すと、ここが型の検査で止まる。
  switch (m.kind) {
    case "none":
      return null;
    case "ok": {
      const season = popMeansSeasonSaid(m);
      return (
        <FactCard wide tone={DATA.rain} label={<span className="pm-head"><SaidText said={popMeansHeadSaid(m)} /></span>} answer={<SaidText said={popMeansAnswerSaid(m)} />}>
          {season && (
            <p className="pm-season">
              <SaidText said={season} />
            </p>
          )}
          <p className="mu-src">
            <SaidText said={popMeansSourceSaid(m)} />
          </p>
        </FactCard>
      );
    }
  }
}
