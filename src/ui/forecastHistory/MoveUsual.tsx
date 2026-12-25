// 発表と実績の面・先の日：いま見ている週間予報と同じ日数前の予報が、これまでどれくらい動いたか（「ふだんの動き」、12/25 渡辺さん「案A」）。
// 気象庁の予報の表（IssueTable）とは札を分ける：こちらは Weather Note の集計（design-system 4.0a）。状態は shared/claims/moveUsual.ts、言葉は shared/words/moveUsual.ts。
import { type MoveUsual as Usual, moveUsualOf } from "../../../shared/claims/moveUsual";
import { MOVE_AROUND, MOVE_LAST, MOVE_MARKS, MOVE_SIZE_NAME, MOVE_WITHIN, moveAroundSaid, moveFigureSaid, moveItemSaid, moveNearSaid, moveSourceSaid, moveUntilSaid, moveUsualHeadSaid } from "../../../shared/words/moveUsual";
import { useId } from "react";
import type { Slot } from "../../../shared/forecastHistoryModel";
import { DATA } from "../../design/tokens";
import { DotDays } from "../figures/DotDays";
import { FactCard } from "../figures/FactCard";
import { SaidText } from "../SaidText";

const valueOf = (v: { s: string; v?: number | string } | null | undefined) => (v?.s === "value" && Number.isFinite(Number(v.v)) ? Number(v.v) : null);

function Half({ item, m, issue }: { item: "max" | "min"; m: Usual; issue: number | null }) {
  const name = useId();
  const tone = item === "max" ? DATA.hot : DATA.cold;
  if (m.kind === "none" || issue == null) return null;
  return (
    <div className="mu-half">
      <b style={{ color: tone }}>
        <SaidText said={moveItemSaid(item)} />
      </b>
      {m.kind === "last" ? (
        <p className="mu-last">
          <SaidText said={MOVE_LAST} />
        </p>
      ) : (
        <>
          <p className="mu-say">
            <span className="mu-days">
              <SaidText said={moveNearSaid(m)} strong />
            </span>
            <span>
              <SaidText said={moveUntilSaid(item)} />
            </span>
            <span>
              <SaidText said={MOVE_WITHIN} />
            </span>
            <span className="mu-around">
              <SaidText said={MOVE_AROUND} /> <span><SaidText said={moveAroundSaid(m)} /></span>
            </span>
          </p>
          <DotDays color={tone} columns={m.columns.map((c) => ({ tick: <SaidText said={MOVE_SIZE_NAME[c.size]} />, dots: c.dots, near: c.near }))} label={{ by: name }} />
          <span className="sr-only" id={name}>
            <SaidText said={moveFigureSaid(m, issue)} />
          </span>
        </>
      )}
    </div>
  );
}

/** slot：いちばん新しい発表。週間予報（2 日前まで）でなければ出さない（府県の最低は朝の値で、続きが無い）。 */
export function MoveUsual({ slot, day, station }: { slot: Slot | null; day: string; station: string }) {
  if (!slot || slot.kind !== "VPFW50") return null;
  const issue = { max: valueOf(slot.values?.max), min: valueOf(slot.values?.min) };
  const of = (item: "max" | "min") => moveUsualOf({ station, item, day, lead: slot.lead, issue: issue[item] });
  const [max, min] = [of("max"), of("min")];
  const counted = max.kind === "ok" ? max : min.kind === "ok" ? min : null;
  if (!counted) return null;
  return (
    <FactCard
      wide
      label={<SaidText said={moveUsualHeadSaid(slot.lead)} />}
      answer={null}
      figure={
        <div className="mu-two">
          <Half item="max" m={max} issue={issue.max} />
          <Half item="min" m={min} issue={issue.min} />
        </div>
      }
      basis={<SaidText said={MOVE_MARKS} />}
    >
      <p className="mu-src">
        <SaidText said={moveSourceSaid(counted)} />
      </p>
    </FactCard>
  );
}
