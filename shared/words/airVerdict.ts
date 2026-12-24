// 言葉：空気のひとこと。状態（shared/claims/airVerdict.ts）の名前から選ぶだけで、数えない・比べない。材料ごとに誰の値かを添える（design-system 4.0a）。
// 「ふだんの目安」は環境省の基準ではなく Weather Note の集計なので、そう書く（11/25 渡辺さん「基準値が欲しい」）。
import type { AirFactState, AirVerdictState } from "../claims/airVerdict";
import type { HourSpan } from "../claims/airSummary";
import { type Said, say, sayNumber } from "../said";

export interface AirFactSaid {
  key: AirFactState["key"];
  text: Said;
  /** 誰の値か。 */
  who: Said;
}

/** 続いた時を「9時・13〜16時」のように。実測の時は、その 1 時間の始まりなので「時台」。 */
function spansSaid([first, ...more]: readonly HourSpan[], suffix: Said): Said {
  const { from, to } = first!;
  const span = to == null ? say`${from}${suffix}` : say`${from}〜${to}${suffix}`;
  return more.length ? say`${span}・${spansSaid(more, suffix)}` : span;
}
const AT = say`時`;
const WITHIN = say`時台`;
const manySaid = (spans: readonly HourSpan[], suffix: Said): Said => (spans.length ? say`（多いのは ${spansSaid(spans, suffix)}）` : say``);
/** 値と目安（µg/m³、整数）。 */
const amountSaid = (v: number, usual: number): Said => say`${sayNumber(v, 0)} µg/m³（ふだんの目安 ${sayNumber(usual, 0)}）`;

function factSaid(f: AirFactState): AirFactSaid {
  switch (f.key) {
    case "dust":
      return { key: f.key, text: say`黄砂がふだんより多い日${manySaid(f.many, AT)}`, who: say`CAMS・日最大 ${amountSaid(f.max, f.usual)}` };
    case "pm": {
      const measured = f.by === "measured";
      const by = f.by === "measured" ? say`介良局の実測` : f.measuredTo == null ? say`CAMS` : say`CAMS（介良局の実測は ${f.measuredTo}時台まで）`;
      return { key: f.key, text: say`PM2.5 がふだんより多い日${manySaid(f.many, measured ? WITHIN : AT)}`, who: say`${by}・日平均 ${amountSaid(f.mean, f.usual)}` };
    }
    case "vis":
      return { key: f.key, text: say`見通しが ${f.under}km 未満（${spansSaid(f.hours, AT)}）`, who: say`気象台の観測` };
  }
}
const QUIET: Readonly<Record<NonNullable<AirVerdictState["quiet"]>, Said>> = { same: say`ふだんと大きな違いはありません`, unknown: say`ふだんと比べる値がそろっていません` };

/** ふだんと違うところ（無ければ空）と、無いときの 1 文。 */
export const airVerdictSaid = ({ facts, quiet }: AirVerdictState): { facts: AirFactSaid[]; quiet: Said | null } => ({ facts: facts.map(factSaid), quiet: quiet && QUIET[quiet] });
