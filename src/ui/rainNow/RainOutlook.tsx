// 雨の見込みの答え（1 日の画面のカードと地図の板で同じ形）：大きな一言・いまの様子・今から先の雨の帯 1 本（12/25 渡辺さん）。
// 文は src/rainRadar.ts から届いたまま描く。
import { useId } from "react";
import type { OutlookSay } from "../../rainRadar";
import { SaidText } from "../SaidText";
import { RainBand } from "./RainBand";
import "./rainNow.css";

export function RainOutlook({ say: { answer, notes, band } }: { say: OutlookSay }) {
  const id = useId();
  return (
    <div className="rn-say">
      <b id={id} className="rn-say-answer">
        <SaidText said={answer} />
      </b>
      {notes.map((n, k) => (
        <span key={k}>
          <SaidText said={n} />
        </span>
      ))}
      {band && (
        <>
          <RainBand data={band} labelledBy={id} />
          <small>
            <SaidText said={band.scale} />
          </small>
          {band.foot && (
            <small>
              <SaidText said={band.foot} />
            </small>
          )}
        </>
      )}
    </div>
  );
}
