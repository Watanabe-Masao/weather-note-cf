// 今日の答えの札 3 枚（最高・最低・降水、12/18 渡辺さん「文字ではなく直感的に分かるUIに」案 B）。文・数・矢印は言葉の層（shared/words/todayPair.ts）が、
// 図の点は状態の層（shared/claims/todayPair.ts）が決めた物で、ここは描くだけ。読み上げは 1 文のまま（.ta-say）で、図の名前も同じ文を指す。
// ものさしは、最高と最低で同じ目盛りにそろえる。「ふつう」の帯は、最近 5 年のこの時季に半分の日が入る範囲（shared/usual.ts の 1 か所。平年は使わない）。
import { type ReactNode, useId } from "react";
import { type Plotted, readPlotted } from "../../../shared/plotted";
import { usualScaleAt } from "../../../shared/usual";
import type { PairCardSaid } from "../../../shared/words/todayPair";
import { UNIT } from "../../design/format";
import { DATA } from "../../design/tokens";
import { FactCard } from "../figures/FactCard";
import { AmountPair, PositionFigure, withBandNote } from "../figures/figures";
import { ruled } from "../figures/scale";
import { SaidText } from "../SaidText";
import { axisOf } from "./tiles";

const BAND_NAME = "ふつう"; // 帯の名前（図の下の字と、根拠の行の「帯＝ふつう」）

/** 図の点を、今日と相手の値に分ける。描かない側は null。 */
function pairOf(figure: Plotted | null): { target: number | null; compare: number | null } {
  if (!figure) return { target: null, compare: null };
  const { day, points } = readPlotted(figure);
  return { target: points.find((p) => p.date === day)?.v ?? null, compare: points.find((p) => p.date !== day)?.v ?? null };
}

export function PairCards({ cards, figures, station, today, tag }: { cards: readonly PairCardSaid[]; figures: Readonly<Record<"max" | "min" | "rain", Plotted | null>>; station: string; today: string; tag: ReactNode }) {
  const id = useId();
  // 色はテーマで替わる（applyTheme が DATA を入れ替える）ので、描くたびに読む。
  const tone = { max: DATA.hot, min: DATA.cold, rain: DATA.rain };
  const usual = (key: "max" | "min") => {
    const s = usualScaleAt(station, key, today);
    return s ? { lo: s.usual[0], hi: s.usual[1] } : null;
  };
  const temps = cards.flatMap(({ item }) => (item === "rain" ? [] : [{ ...pairOf(figures[item]), band: usual(item) }]));
  const scale = ruled(axisOf(temps.flatMap((t) => [t.target, t.compare, t.band?.lo ?? null, t.band?.hi ?? null]), 1), 4)?.scale ?? { lo: 0, hi: 1 };
  return (
    <>
      {cards.map((c) => {
        const say = `${id}${c.item}`;
        const color = tone[c.item];
        const { target, compare } = pairOf(figures[c.item]);
        const partner = c.partner && <>{"○ "}<SaidText said={c.partner} /></>;
        const band = c.item === "rain" ? null : usual(c.item);
        const rain = c.item === "rain" ? ruled(axisOf([target, compare], 0, true), 2) : null;
        const top = rain?.scale.hi ?? 1;
        return (
          <FactCard
            key={c.item}
            tone={color}
            label={<SaidText said={c.label} />}
            tag={tag}
            answer={<SaidText said={c.value} />}
            unit={c.unit && <SaidText said={c.unit} />}
            none={!c.unit}
            delta={c.delta && <SaidText said={c.delta} />}
            figure={
              c.item === "rain" ? (
                <AmountPair size="m" color={color} max={top} ticks={rain?.ticks} maxLabel={`${top}${UNIT.rain}`} target={target} compare={compare} label={{ by: say }} />
              ) : (
                <PositionFigure size="m" color={color} scale={scale} unit={UNIT.temp} bandLabel={BAND_NAME} target={target} compare={compare} band={band} label={{ by: say }} />
              )
            }
            basis={withBandNote(partner, band, BAND_NAME)}
            note={<SaidText said={c.note} />}
          >
            <span className="sr-only ta-say" id={say}>
              <SaidText said={c.full} />
            </span>
          </FactCard>
        );
      })}
    </>
  );
}
