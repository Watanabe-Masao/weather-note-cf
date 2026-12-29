// 言葉：体感が変わったわけの札（12/28 渡辺さん）。状態（shared/claims/feelReason.ts）の名前から文を選ぶだけで、数えない・比べない。
// 気温の差と取り違えないよう、「気温が下がる」でなく「寒く感じられそう」と言い、注記で UTCI の差だと書く。
import type { Exposure, Factor, FeelBand, FeelContrast, FeelFrom, FeelSay, FeelSpan, FeltWord, Way } from "../claims/feelReason";
import { type Said, say, sayClock, sayNumber } from "../said";

export const FEEL_REASON_HEAD: Said = say`体感が変わったわけ`;
export const EXPOSURE_NAME: Readonly<Record<Exposure, Said>> = { sun: say`日なた`, shade: say`日かげ` };
export const FACTOR_NAME: Readonly<Record<Factor, Said>> = { sun: say`日差し`, wind: say`風`, temp: say`気温`, humidity: say`湿度` };
export const PART_NAME: Readonly<Record<FeelBand["id"], Said>> = { predawn: say`夜明け前`, morning: say`朝`, forenoon: say`昼前`, noon: say`昼過ぎ`, evening: say`夕方`, night: say`夜`, late: say`夜遅く` };
export const BEFORE: Said = say`昨日`;
export const AFTER: Said = say`今日`;
export const TOTAL_HEAD: Said = say`体感の差`;
/** 表の下半分の見出し：上の実際の値と、下の体感温度の上げ下げを分ける。 */
export const PARTS_HEAD: Said = say`体感を上げ下げした分（℃）`;
/** 昨日も今日も日が差さない時間帯の印（日なたの面）。 */
export const NO_BEAM_MARK: Said = say`直射なし`;
/** 「直射なし」の印の説明（印のある日だけ、畳んだ説明の中に）。 */
export const NO_BEAM_NOTE: Said = say`「直射なし」は、日は差しませんが、空からの明るさの分は入っています。`;
export const FORECAST_MARK: Said = say`見込み`;
/** 一部の時刻だけで計算した時間帯の印（うち何時間か）。 */
export const onlySaid = (n: number): Said => say`${n}時間分`;
export const GAP_ROW: Said = say`値がそろわないので、比べられません`;
/** 色の凡例。季節によらない言い方にする（12/28 渡辺さんの問い「暖かく感じる側は適切な言葉ですか？」）。 */
export const RAISE_KEY: Said = say`体感を上げる要因`;
export const LOWER_KEY: Said = say`体感を下げる要因`;
export const LEAD_KEY: Said = say`いちばん効いたと言える要因`;
/** 札の下の、畳んだ説明を開く所。 */
export const HOW_TO_READ: Said = say`表の見方`;
/** 枠の無い行のわけ（2026-12-29 渡辺さんの画面録画：いちばん大きい数に枠が無く、付け忘れに見えた）。 */
export const LEAD_NOTE: Said = say`別の計算でも同じ答えになり、はっきりしているときだけ枠を付けます。`;
/** 上の実際の値の差と、体感の上げ下げが違うわけ（2026-12-29 外部のデザイン評価 ②）。4 つの分は丸める前なら足すと差にちょうど一致する（splitFeel）。 */
export const PARTS_NOTE: Said = say`上げ下げした分は、気温や風の差そのものではなく、それで体感温度が動いた分です。四捨五入しているので、足した数が体感の差と少しずれたり、昨日と同じ値に見えても分が出たりします。`;
export const FEEL_REASON_NOTE: Said = say`UTCI による体感温度の差で、気温の差ではありません。日差しの分は、日照の時間だけでなく、雨と太陽の高さも合わせて推しています。`;
/** 比べる元の切り替え（2026-12-29 渡辺さん「基準を昨日と時間で切り替え」）。 */
export const BASIS_NAME = { yesterday: say`昨日の同じ時間と`, previous: say`1つ前の時間と` } as const;
export const PREVIOUS_NOTE: Said = say`夜明け前は昨日の夜遅くと、ほかは今日の1つ前の時間と比べた差です。`;
export const FEEL_REASON_WAIT: Said = say`昨日と今日の体感を比べています`;
/** 取れなくて、前の答えも無い。 */
export const FEEL_REASON_LOST: Said = say`いまは読み込めないので、比べられません`;
/** 古くなった答えに添える、取れた時刻。again＝いま取り直している（まだ、できるともできないとも言えない）。 */
export const keptSaid = (clock: string, again: boolean): Said => (again ? say`${sayClock(clock)}に読み込んだ内容です。新しくしています` : say`${sayClock(clock)}に読み込んだ内容です。いまは新しくできません`);
export const FEEL_REASON_NONE: Said = say`1時間ごとの値がそろっていないので、比べられません`;

const FELT: Readonly<Record<FeltWord, Said>> = { warm: say`暖かく`, hot: say`暑く`, cold: say`寒く`, cool: say`涼しく` };
/** わけの言い方：その物がどう変わって、暖かい・寒い側へ動いたか。 */
export const REASON: Readonly<Record<Factor, Readonly<Record<Way, Said>>>> = {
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

/** 比べる元の時間帯の名前（「昨日の夜遅く」「朝」）。 */
export const baseSaid = (b: FeelFrom): Said => say`${b.yesterday ? say`昨日の` : say``}${PART_NAME[b.id]}`;
/** 1 つ前の時間と比べた一言（向きと大きさまで。要因は言わない）。 */
export function stepSaid(s: FeelSay, base: FeelFrom, shade: boolean, over: boolean): readonly [Said, Said] {
  const from = say`${shade ? say`日かげなら、` : say``}${baseSaid(base)}`;
  if (s.kind === "same") return [say`${from}と比べて、`, say`体感はほぼ同じ${become(over)}`];
  if (s.kind === "unclear" || s.kind === "cancel") return [say`${from}と比べて`, say`暖かいか寒いか、はっきりしません`];
  return [say`${from}より`, feltSaid({ ...s, by: null }, over)];
}
/** 一言（2 行に分けて描く）。 */
export function feelSaid(s: FeelSay, shade: boolean, over: boolean): readonly [Said, Said] {
  const than = shade ? say`日かげなら、昨日より` : say`昨日より`;
  switch (s.kind) {
    case "same":
      return [shade ? say`日かげなら、` : say`昨日と比べて、`, shade ? say`昨日とほぼ同じ体感${become(over)}` : say`体感はほぼ同じ${become(over)}`];
    case "cancel":
      return [say`${shade ? say`日かげなら、` : say``}${THOUGH[s.though][s.thoughWay]}${REASON[s.by][s.byWay]}`, say`体感は昨日とほぼ同じ${become(over)}`];
    case "against":
      return [say`${shade ? say`日かげなら、` : say``}${THOUGH.temp[s.way === "warmer" ? "colder" : "warmer"]}`, feltSaid(s, over)];
    case "unclear":
      return [shade ? say`日かげなら、昨日と比べて` : say`昨日と比べて`, say`暖かいか寒いか、はっきりしません`];
    case "change":
      return [than, feltSaid({ ...s, by: null }, over)];
    case "reason":
      return [s.flatTemp && !shade ? say`平均気温はほぼ同じでも、` : than, feltSaid(s, over)];
  }
}
/** 過ぎた時間は「〜のはず」、これからの時間は「〜そう」（体感は計算なので、過ぎた時間も言い切らない）。 */
const become = (over: boolean): Said => (over ? say`だったはず` : say`になりそう`);
/** 「（日差しが減って）（少し）寒く感じられそう」。過ぎた時間は「感じられたはず」。 */
const feltSaid = (s: { by: Factor | null; way: Way; felt: FeltWord; slight: boolean }, over: boolean): Said => say`${s.by ? REASON[s.by][s.way] : say``}${s.slight ? say`少し` : say``}${FELT[s.felt]}${over ? say`感じられたはず` : say`感じられそう`}`;

/** 2 つの側の対比（「日かげは昨日とほぼ同じでも、日なたは／日差しが減って寒く感じられそう」）。band は開いた時間帯。 */
export function contrastSaid(c: FeelContrast, band: FeelSpan["id"], shade: boolean, over: boolean): readonly [Said, Said] {
  const [other, here] = c.kind === "exposures" ? [EXPOSURE_NAME[c.other.exposure], EXPOSURE_NAME[shade ? "shade" : "sun"]] : [say`${shade ? say`日かげの` : say``}${PART_NAME[c.other.band]}`, PART_NAME[band]];
  return [say`${other}は昨日${c.other.felt ? say`より${FELT_THOUGH[c.other.felt]}` : say`とほぼ同じでも、`}${here}は`, feltSaid(c, over)];
}

/** どの時間を比べたか。昨日の夜遅くと比べることは、すぐ上の一言と図の字が言うので、ここでは「昨日の」を略して 1 行に収める。1 つ前の時間との比べの見込みは、長いので「体感の」も略す（札の題が言う）。すぐ下の図の題も兼ね、数が体感の差（℃）だと言う（2026-12-29 外部のデザイン評価 ③）。一部の時刻だけ・予報が入るときは、それも言う（日が差さないことは、表の印と、畳んだ説明で言う）。 */
export const spanSaid = (b: FeelBand): Said =>
  say`${b.base ? say`` : say`今日の`}${partSaid(b)}と${b.base ? say`${PART_NAME[b.base.id]}（${withinSaid(b.base)}）` : say`昨日`}の${b.forecast && b.base ? say`差の見込み（℃）` : say`体感の差（℃）${b.forecast ? say`の見込み` : say``}`}`;
const withinSaid = (b: FeelSpan & { only: number | null }): Said => say`${hoursSaid(b)}${b.only === null ? say`` : say`のうち${b.only}時間`}`;
const partSaid = (b: FeelBand): Said => say`${PART_NAME[b.id]}（${withinSaid(b)}）`;
/** 朝と昼過ぎの対比のとき：両方の時間を言う。 */
export const spansSaid = (morning: FeelBand, noon: FeelBand): Said => say`${partSaid(morning)}と${partSaid(noon)}の昨日との体感の差（℃）${morning.forecast || noon.forecast ? say`の見込み` : say``}`;

/** 実際の値（昨日 → 今日）と単位。perHour＝日差しが 1 時間あたりの分（1 つ前の時間との比べ）。 */
export function valueSaid(f: Factor, v: { before: number; after: number }, perHour = false): { before: Said; after: Said; unit: Said } {
  const { before, after } = v;
  switch (f) {
    case "sun":
      if (perHour) return { before: sayNumber(before, 0), after: sayNumber(after, 0), unit: say`分/時` };
      return { before: sayNumber(before, 1), after: sayNumber(after, 1), unit: say`時間` };
    case "wind":
      return { before: sayNumber(before, 1), after: sayNumber(after, 1), unit: say`m/s` };
    case "temp":
      return { before: sayNumber(before, 1), after: sayNumber(after, 1), unit: say`℃` };
    case "humidity":
      return { before: sayNumber(before, 0), after: sayNumber(after, 0), unit: say`%` };
  }
}
