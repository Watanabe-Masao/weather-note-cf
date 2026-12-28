// 言葉：体感が変わったわけの札（12/28 渡辺さん）。状態（shared/claims/feelReason.ts）の名前から文を選ぶだけで、数えない・比べない。
// 気温の差と取り違えないよう、「気温が下がる」でなく「寒く感じられそう」と言い、注記で UTCI の差だと書く。
import type { Exposure, Factor, FeelBand, FeelContrast, FeelSay, FeelSpan, FeltWord, Way } from "../claims/feelReason";
import { type Said, say, sayNumber } from "../said";

export const FEEL_REASON_HEAD: Said = say`体感が変わったわけ`;
export const EXPOSURE_NAME: Readonly<Record<Exposure, Said>> = { sun: say`日なた`, shade: say`日かげ` };
export const FACTOR_NAME: Readonly<Record<Factor, Said>> = { sun: say`日差し`, wind: say`風`, temp: say`気温`, humidity: say`湿度` };
export const PART_NAME: Readonly<Record<FeelBand["id"], Said>> = { morning: say`朝`, forenoon: say`昼前`, noon: say`昼過ぎ`, evening: say`夕方`, night: say`夜` };
export const BEFORE: Said = say`昨日`;
export const AFTER: Said = say`今日`;
export const TOTAL_HEAD: Said = say`体感の差`;
/** 昨日も今日も日が差さない時間帯の印（日なたの面）。 */
export const NO_BEAM_MARK: Said = say`直射なし`;
export const FORECAST_MARK: Said = say`見込み`;
export const GAP_ROW: Said = say`値がそろわないので、比べられません`;
/** 色の凡例。季節によらない言い方にする（12/28 渡辺さんの問い「暖かく感じる側は適切な言葉ですか？」）。 */
export const RAISE_KEY: Said = say`体感を上げる要因`;
export const LOWER_KEY: Said = say`体感を下げる要因`;
export const LEAD_KEY: Said = say`いちばん効いた要因`;
export const FEEL_REASON_NOTE: Said = say`UTCI による体感温度の差で、気温の差ではありません。`;
export const FEEL_REASON_WAIT: Said = say`昨日の1時間ごとの値を読み込んでいます`;
export const FEEL_REASON_NONE: Said = say`1時間ごとの値がそろっていないので、比べられません`;

const FELT: Readonly<Record<FeltWord, Said>> = { warm: say`暖かく`, hot: say`暑く`, cold: say`寒く`, cool: say`涼しく` };
/** わけの言い方：その物がどう変わって、暖かい・寒い側へ動いたか。 */
const REASON: Readonly<Record<Factor, Readonly<Record<Way, Said>>>> = {
  sun: { warmer: say`日差しが増えて`, colder: say`日差しが減って` },
  wind: { warmer: say`風が弱まって`, colder: say`風が強まって` },
  temp: { warmer: say`気温が上がって`, colder: say`気温が下がって` },
  humidity: { warmer: say`湿度が変わって`, colder: say`湿度が変わって` },
};

/** 「〜でも」の側の言い方（打ち消し・気温と逆）。湿度は使わない（cancelOf）。 */
const THOUGH: Readonly<Record<Factor, Readonly<Record<Way, Said>>>> = {
  sun: { warmer: say`日差しは増えても、`, colder: say`日差しは減っても、` },
  wind: { warmer: say`風は弱まっても、`, colder: say`風は強まっても、` },
  temp: { warmer: say`気温は上がっても、`, colder: say`気温は下がっても、` },
  humidity: { warmer: say`湿度は変わっても、`, colder: say`湿度は変わっても、` },
};
const FELT_THOUGH: Readonly<Record<FeltWord, Said>> = { warm: say`暖かくても、`, hot: say`暑くても、`, cold: say`寒くても、`, cool: say`涼しくても、` };

/** 時間帯の名前の下に、いつも添える時間（「11〜15時」）。 */
export const hoursSaid = (b: FeelSpan): Said => say`${b.from}〜${b.to}時`;

/** 一言（2 行に分けて描く）。 */
export function feelSaid(s: FeelSay, shade: boolean): readonly [Said, Said] {
  const than = shade ? say`日かげなら、昨日より` : say`昨日より`;
  switch (s.kind) {
    case "same":
      return [shade ? say`日かげなら、` : say`昨日と比べて、`, shade ? say`昨日とほぼ同じ体感になりそう` : say`体感はほぼ同じになりそう`];
    case "cancel":
      return [say`${shade ? say`日かげなら、` : say``}${THOUGH[s.though][s.thoughWay]}${REASON[s.by][s.byWay]}`, say`体感は昨日とほぼ同じになりそう`];
    case "against":
      return [say`${shade ? say`日かげなら、` : say``}${THOUGH.temp[s.way === "warmer" ? "colder" : "warmer"]}`, feltSaid(s)];
    case "unclear":
      return [shade ? say`日かげなら、昨日と比べて` : say`昨日と比べて`, say`暖かいか寒いか、はっきりしません`];
    case "change":
      return [than, feltSaid({ ...s, by: null })];
    case "reason":
      return [s.flatTemp && !shade ? say`平均気温はほぼ同じでも、` : than, feltSaid(s)];
  }
}
/** 「（日差しが減って）（少し）寒く感じられそう」。 */
const feltSaid = (s: { by: Factor | null; way: Way; felt: FeltWord; slight: boolean }): Said => say`${s.by ? REASON[s.by][s.way] : say``}${s.slight ? say`少し` : say``}${FELT[s.felt]}感じられそう`;

/** 2 つの側の対比（「日かげは昨日とほぼ同じでも、日なたは／日差しが減って寒く感じられそう」）。band は開いた時間帯。 */
export function contrastSaid(c: FeelContrast, band: FeelSpan["id"], shade: boolean): readonly [Said, Said] {
  const [other, here] = c.kind === "exposures" ? [EXPOSURE_NAME[c.other.exposure], EXPOSURE_NAME[shade ? "shade" : "sun"]] : [say`${shade ? say`日かげの` : say``}${PART_NAME[c.other.band]}`, PART_NAME[band]];
  return [say`${other}は昨日${c.other.felt ? say`より${FELT_THOUGH[c.other.felt]}` : say`とほぼ同じでも、`}${here}は`, feltSaid(c)];
}

/** どの時間を比べたか。一部の時刻だけ・予報が入る・日が差さないときは、それも言う。 */
export const spanSaid = (b: FeelBand, side: Exposure): Said =>
  say`今日の${partSaid(b)}を昨日と比べて${b.forecast ? say`。予報が入る見込みです` : say``}${side === "sun" && b.noBeam ? say`。日は差しませんが、空からの明るさの分は入っています` : say``}`;
const partSaid = (b: FeelBand): Said => say`${PART_NAME[b.id]}（${hoursSaid(b)}${b.only === null ? say`` : say`のうち${b.only}時間`}）`;
/** 朝と昼過ぎの対比のとき：両方の時間を言う。 */
export const spansSaid = (morning: FeelBand, noon: FeelBand): Said => say`今日の${partSaid(morning)}と${partSaid(noon)}を昨日と比べて${morning.forecast || noon.forecast ? say`。予報が入る見込みです` : say``}`;

/** 実際の値（昨日 → 今日）と単位。 */
export function valueSaid(f: Factor, v: { before: number; after: number }): { before: Said; after: Said; unit: Said } {
  const { before, after } = v;
  switch (f) {
    case "sun":
      return { before: sayNumber(before, 1), after: sayNumber(after, 1), unit: say`時間` };
    case "wind":
      return { before: sayNumber(before, 1), after: sayNumber(after, 1), unit: say`m/s` };
    case "temp":
      return { before: sayNumber(before, 1), after: sayNumber(after, 1), unit: say`℃` };
    case "humidity":
      return { before: sayNumber(before, 0), after: sayNumber(after, 0), unit: say`%` };
  }
}
