// ひと目の気温のグラフの補助線（12/27 渡辺さん「最高、最低、平均をグラフに補助線を入れてください」）：
// ［最高｜最低｜平均］で選んでいる値の高さに、横の線を 1 本。値と見出しは、上の気温の札（GlanceTiles・DayTiles）と同じ主張から
// （今日なら「ここまでの最高」「平均の見込み」）。線はこの日に添える基準なので、参照の色の細い実線（design-system 4.1、lineLook）。
// 資料不足の値には線を引かない（DS-10：図の中に置かない）。
import { isInsufficient } from "../../../shared/availability";
import { dayValueClaim } from "../../../shared/claims/day";
import { type TempHead, type TempKey, tempHeadOf } from "../../../shared/claims/dayTile";
import type { WeatherRow } from "../../../shared/types";
import { claimUnitInText, claimValueText } from "../../claimWords";
import { formatValue, num } from "../../design/format";
import { DATA, lineLook } from "../../design/tokens";
import { guideLabelSpot, labelWidth } from "../glanceLine";
import { SaidText } from "../SaidText";
import { tempHeadSaid } from "./tileWords";

export interface TempGuide {
  key: TempKey;
  v: number;
  /** 線の名前（「ここまでの最高」）と、値の文字（「8.8」）。 */
  head: TempHead;
  value: string;
}
/** 名前の字の数（置き場を決めるための幅の見積もり。字そのものは shared/words/dayTile.ts）。 */
const HEAD_CHARS: Record<TempHead["as"], number> = { soFar: 7, outlook: 6, plain: 2 };

/** その日の最高・最低・平均の補助線（値の無い物・資料不足の物は入れない）。 */
export function tempGuidesOf(row: WeatherRow | null, station: string, date: string, today: string): TempGuide[] {
  if (!row) return [];
  return (["max", "min", "temp"] as const).flatMap((key) => {
    const c = key === "temp" ? null : dayValueClaim(row, station, key);
    const v = c ? c.value.v : num(row.temp);
    if (v == null || isInsufficient(row, key)) return [];
    const value = c ? claimValueText(c, 1, claimUnitInText(c) ? "℃" : "") : formatValue(v, "℃");
    return [{ key, v, head: tempHeadOf(row, station, date, today, key), value }];
  });
}

/** 選んでいる値の補助線と名前。lines は名前が避ける線（図の座標）。 */
export function TempGuideLine({ guide, y, left, right, bottom, lines }: { guide: TempGuide; y: number; left: number; right: number; bottom: number; lines: readonly (readonly { x: number; y: number }[])[] }) {
  const spot = guideLabelSpot({ side: guide.key === "max" ? "above" : guide.key === "min" ? "below" : "free", y, width: labelWidth(HEAD_CHARS[guide.head.as], guide.value), left: left + 3, right: right - 3, bottom, lines });
  return (
    <g data-guide={guide.key}>
      <line x1={left} x2={right} y1={y} y2={y} {...lineLook("target", "", { kind: "reference", weight: "minor" })} />
      <text x={spot.x} y={y + spot.dy} textAnchor={spot.anchor} className="chart-tick dg-guide" style={{ fill: guide.key === "min" ? DATA.cold : DATA.hot }}>
        <SaidText said={tempHeadSaid(guide.head)} /> {guide.value}
      </text>
    </g>
  );
}
