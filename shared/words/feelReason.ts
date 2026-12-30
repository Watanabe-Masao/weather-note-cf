// 言葉：体感が変わったわけの札（12/28 渡辺さん）。状態（shared/claims/feelReason.ts）の名前から文を選ぶだけで、数えない・比べない。
// 気温の差と取り違えないよう、「気温が下がる」でなく「寒く感じられそう」と言い、注記で UTCI の差だと書く。
import type { Exposure, Factor, FeelBand, FeelBaseDay, FeelContrast, FeelFrom, FeelRefusal, FeelSay, FeelSpan, FeltWord, Way } from "../claims/feelReason";
import { type Said, say, sayClock, sayNumber } from "../said";

export const FEEL_REASON_HEAD: Said = say`体感が変わったわけ`;
export const EXPOSURE_NAME: Readonly<Record<Exposure, Said>> = { sun: say`日なた`, shade: say`日かげ` };
export const FACTOR_NAME: Readonly<Record<Factor, Said>> = { sun: say`日差し`, wind: say`風`, temp: say`気温`, humidity: say`湿度` };
export const PART_NAME: Readonly<Record<FeelBand["id"], Said>> = { predawn: say`夜明け前`, morning: say`朝`, forenoon: say`昼前`, noon: say`昼過ぎ`, evening: say`夕方`, night: say`夜`, late: say`夜遅く` };
export const BEFORE: Said = say`昨日`;
export const AFTER: Said = say`今日`;
/** 選んだ 2 日の比べ（「比べる」のページ）の、比べる元の日の名前。short＝図と表、full＝一言と図の題。比べ方の名前（src/compare.ts）と同じ分け方。 */
const PAIR_BASE: Readonly<Record<FeelBaseDay, { short: Said; full: Said }>> = {
  sameDate: { short: say`前年`, full: say`前年の同じ日` },
  sameWeekday: { short: say`前年`, full: say`前年の同じ曜日` },
  yesterday: { short: say`前日`, full: say`前日` },
  lastWeek: { short: say`前週`, full: say`前週の同じ曜日` },
  nextWeek: { short: say`翌週`, full: say`翌週の同じ曜日` },
  custom: { short: say`比較日`, full: say`比較日` },
};
export const beforeName = (pair: FeelBaseDay | null): Said => (pair ? PAIR_BASE[pair].short : BEFORE);
export const afterName = (pair: FeelBaseDay | null): Said => (pair ? say`この日` : AFTER);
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
export const partsNote = (pair: boolean): Said => say`上げ下げした分は、気温や風の差そのものではなく、それで体感温度が動いた分です。四捨五入しているので、足した数が体感の差と少しずれたり、${pair ? say`比べる日` : say`昨日`}と同じ値に見えても分が出たりします。`;
/** 表のますの濃さの上限（heatOf の刻み）。前年との比べでは、これを超える日がある。 */
export const heatNote = (top: number): Said => say`色は${top}℃でいちばん濃くなり、それより大きい分も同じ濃さです。`;
export const FEEL_REASON_NOTE: Said = say`UTCI による体感温度の差で、気温の差ではありません。日差しの分は、日照の時間だけでなく、雨と太陽の高さも合わせて推しています。`;
/** 比べる元の切り替え（2026-12-29 渡辺さん「基準を昨日と時間で切り替え」）。 */
export const basisName = (id: "yesterday" | "previous", pair: FeelBaseDay | null): Said => (id === "previous" ? say`1つ前の時間と` : say`${beforeName(pair)}の同じ時間と`);
export const previousNote = (pair: FeelBaseDay | null): Said => say`夜明け前は${beforeName(pair)}の夜遅くと、ほかは${afterName(pair)}の1つ前の時間と比べた差です。`;
export const waitSaid = (pair: boolean): Said => (pair ? say`2日の体感を比べています` : say`昨日と今日の体感を比べています`);
/** 取れなくて、前の答えも無い。 */
export const FEEL_REASON_LOST: Said = say`いまは読み込めないので、比べられません`;
/** 古くなった答えに添える、取れた時刻。again＝いま取り直している（まだ、できるともできないとも言えない）。 */
export const keptSaid = (clock: string, again: boolean): Said => (again ? say`${sayClock(clock)}に読み込んだ内容です。新しくしています` : say`${sayClock(clock)}に読み込んだ内容です。いまは新しくできません`);
export const FEEL_REASON_NONE: Said = say`1時間ごとの値がそろっていないので、比べられません`;
/** 選んだ 2 日が比べられないわけ。 */
export const REFUSED: Readonly<Record<FeelRefusal, Said>> = {
  few: FEEL_REASON_NONE,
  gauge: say`2023年3月2日に風速計の場所と高さが変わったので、その前と後の体感は比べられません`,
  baseForecast: say`比べる日がまだ予報なので、比べられません`,
};

const FELT: Readonly<Record<Exclude<FeltWord, "eased">, Said>> = { warm: say`暖かく`, hot: say`暑く`, cold: say`寒く`, cool: say`涼しく` };
/** わけの言い方：その物がどう変わって、暖かい・寒い側へ動いたか。 */
export const REASON: Readonly<Record<Factor, Readonly<Record<Way, Said>>>> = {
  sun: { warmer: say`日差しが増えて`, colder: say`日差しが減って` },
  wind: { warmer: say`風が弱まって`, colder: say`風が強まって` },
  temp: { warmer: say`気温が上がって`, colder: say`気温が下がって` },
  humidity: { warmer: say`湿度が変わって`, colder: say`湿度が変わって` },
};

/** 選んだ 2 日の比べのわけの言い方：続いた日でなければ、「増えて・強まって」でなく「多くて・強くて」（whyOf）。 */
const PAIR_REASON: typeof REASON = {
  sun: { warmer: say`日差しが多くて`, colder: say`日差しが少なくて` },
  wind: { warmer: say`風が弱くて`, colder: say`風が強くて` },
  temp: { warmer: say`気温が高くて`, colder: say`気温が低くて` },
  humidity: { warmer: say`湿度が違って`, colder: say`湿度が違って` },
};
const PAIR_THOUGH: typeof REASON = {
  sun: { warmer: say`日差しは多くても、`, colder: say`日差しは少なくても、` },
  wind: { warmer: say`風は弱くても、`, colder: say`風は強くても、` },
  temp: { warmer: say`気温は高くても、`, colder: say`気温は低くても、` },
  humidity: { warmer: say`湿度は違っても、`, colder: say`湿度は違っても、` },
};

/** 「〜でも」の側の言い方（打ち消し・気温と逆）。湿度は使わない（cancelOf）。 */
const THOUGH: Readonly<Record<Factor, Readonly<Record<Way, Said>>>> = {
  sun: { warmer: say`日差しは増えても、`, colder: say`日差しは減っても、` },
  wind: { warmer: say`風は弱まっても、`, colder: say`風は強まっても、` },
  temp: { warmer: say`気温は上がっても、`, colder: say`気温は下がっても、` },
  humidity: { warmer: say`湿度は変わっても、`, colder: say`湿度は変わっても、` },
};
const FELT_THOUGH: Readonly<Record<FeltWord, Said>> = { warm: say`暖かくても、`, eased: say`寒さがやわらいでも、`, hot: say`暑くても、`, cold: say`寒くても、`, cool: say`涼しくても、` };

/** 時間帯の名前の下に、いつも添える時間（「11〜15時」）。 */
export const hoursSaid = (b: FeelSpan): Said => say`${b.from}〜${b.to}時`;

/** 比べる元の時間帯の名前（「昨日の夜遅く」「朝」）。 */
export const baseSaid = (b: FeelFrom, pair: FeelBaseDay | null = null): Said => say`${b.yesterday ? say`${beforeName(pair)}の` : say``}${PART_NAME[b.id]}`;
/** 1 つ前の時間と比べた一言（向きと大きさまで。要因は言わない）。 */
export function stepSaid(s: FeelSay, base: FeelFrom, shade: boolean, over: boolean, pair: FeelBaseDay | null = null): readonly [Said, Said] {
  const from = say`${shade ? say`日かげでは、` : say``}${baseSaid(base, pair)}`;
  if (s.kind === "same") return [say`${from}と比べて、`, say`体感はほぼ同じ${become(over)}`];
  if (s.kind === "unclear" || s.kind === "cancel") return [say`${from}と比べて`, say`暖かいか寒いか、はっきりしません`];
  return [say`${from}より`, feltSaid({ ...s, by: null }, over)];
}
/** 一言（2 行に分けて描く）。日かげの面は「日かげでは、」（2026-12-30 渡辺さん「日かげならより日かげではの方が言葉として適切かも」：もしもの話でなく、日かげの計算の値なので）。 */
export function feelSaid(s: FeelSay, shade: boolean, over: boolean): readonly [Said, Said] {
  const than = shade ? say`日かげでは、昨日より` : say`昨日より`;
  switch (s.kind) {
    case "same":
      return [shade ? say`日かげでは、` : say`昨日と比べて、`, shade ? say`昨日とほぼ同じ体感${become(over)}` : say`体感はほぼ同じ${become(over)}`];
    case "cancel":
      return [say`${shade ? say`日かげでは、` : say``}${THOUGH[s.though][s.thoughWay]}${REASON[s.by][s.byWay]}`, say`体感は昨日とほぼ同じ${become(over)}`];
    case "against":
      return [say`${shade ? say`日かげでは、` : say``}${THOUGH.temp[s.way === "warmer" ? "colder" : "warmer"]}`, feltSaid(s, over)];
    case "unclear":
      return [shade ? say`日かげでは、昨日と比べて` : say`昨日と比べて`, say`暖かいか寒いか、はっきりしません`];
    case "change":
      return [than, feltSaid({ ...s, by: null }, over)];
    case "reason":
      return [s.flatTemp && !shade ? say`平均気温はほぼ同じでも、` : than, feltSaid(s, over)];
  }
}
/** 前日との比べは続いた日なので、昨日との比べと同じ「強まって」。ほかの日とは「強くて」。 */
const whyOf = (pair: FeelBaseDay | null) => (pair && pair !== "yesterday" ? PAIR_REASON : REASON);
const thoughOf = (pair: FeelBaseDay) => (pair === "yesterday" ? THOUGH : PAIR_THOUGH);
/** 選んだ 2 日の一言（2 行）。1 行目で、どの日と比べたかを必ず言う。 */
export function daysSaid(said: FeelSay, pair: FeelBaseDay, shade: boolean, over: boolean): readonly [Said, Said] {
  const { short, full } = PAIR_BASE[pair];
  const at = shade ? say`日かげでは、` : say``;
  const s = "felt" in said ? { ...said, felt: feltFor(said.felt, pair) } : said;
  switch (s.kind) {
    case "same":
      return [say`${at}${full}と比べて、`, say`体感はほぼ同じ${become(over)}`];
    case "cancel":
      return [say`${at}${short}より${thoughOf(pair)[s.though][s.thoughWay]}`, say`${whyOf(pair)[s.by][s.byWay]}体感はほぼ同じ${become(over)}`];
    case "against":
      return [say`${at}${shade ? short : full}より${thoughOf(pair).temp[s.way === "warmer" ? "colder" : "warmer"]}`, feltSaid(s, over, whyOf(pair))];
    case "unclear":
      return [say`${at}${full}と比べて`, say`暖かいか寒いか、はっきりしません`];
    case "change":
      return [say`${at}${full}より`, feltSaid({ ...s, by: null }, over)];
    case "reason":
      return [s.flatTemp && !shade ? say`${short}と平均気温はほぼ同じでも、` : say`${at}${full}より`, feltSaid(s, over, whyOf(pair))];
  }
}
/** 過ぎた時間は「〜のはず」、これからの時間は「〜そう」（体感は計算なので、過ぎた時間も言い切らない）。 */
export const become = (over: boolean): Said => (over ? say`だったはず` : say`になりそう`);
/** 「（少し）寒く感じられ」。まだ寒い時間が昨日より上がったときは「寒さが（少し）やわらぎ」（2026-12-30 渡辺さん）。後ろに「〜、」「〜そう」が付く。 */
const feltStem = (felt: FeltWord, slight: boolean): Said => (felt === "eased" ? say`寒さが${slight ? say`少し` : say``}やわらぎ` : say`${slight ? say`少し` : say``}${FELT[felt]}感じられ`);
/** 向きが変わる日の、文の途中（「暖かく、」「寒さがやわらぎ、」）。 */
export const feltJoin = (felt: FeltWord, slight: boolean): Said => (felt === "eased" ? feltStem(felt, slight) : say`${slight ? say`少し` : say``}${FELT[felt]}`);
/** 続いた日でない比べ（前年の同じ日など）では、日を追って変わったように読めるので「寒さがやわらいだ」と言わず、「暖かく」のまま。 */
const feltFor = <T extends FeltWord | null>(felt: T, pair: FeelBaseDay | null): T | "warm" => (felt === "eased" && pair && pair !== "yesterday" ? "warm" : felt);
/** 「（日差しが減って）（少し）寒く感じられそう」。過ぎた時間は「感じられたはず」。 */
export const feltSaid = (s: { by: Factor | null; way: Way; felt: FeltWord; slight: boolean }, over: boolean, why: typeof REASON = REASON): Said =>
  say`${s.by ? why[s.by][s.way] : say``}${!over ? say`${feltStem(s.felt, s.slight)}そう` : s.felt === "eased" ? say`寒さが${s.slight ? say`少し` : say``}やわらいだはず` : say`${feltStem(s.felt, s.slight)}たはず`}`;

/** 時間帯の一言の頭に、その時間帯の名前を付ける（「昼過ぎは、昨日より」「日かげの昼過ぎは、昨日より」）。一日の話は「体感の一日の流れ」の札がするので、この札はどの時間帯の話かを先に言う（2026-12-29 渡辺さん「札自体を分けて役割を変えますか？」）。lines は、日かげと言わない形。 */
export const partLed = (id: FeelSpan["id"], shade: boolean, [lead, main]: readonly [Said, Said]): readonly [Said, Said] => [say`${shade ? say`日かげの` : say``}${PART_NAME[id]}は、${lead}`, main];

/** 2 つの側の対比（「日かげは昨日とほぼ同じでも、日なたは／日差しが減って寒く感じられそう」）。band は開いた時間帯。 */
export function contrastSaid(c: FeelContrast, band: FeelSpan["id"], shade: boolean, over: boolean, pair: FeelBaseDay | null = null): readonly [Said, Said] {
  const [other, here] = c.kind === "exposures" ? [EXPOSURE_NAME[c.other.exposure], EXPOSURE_NAME[shade ? "shade" : "sun"]] : [say`${shade ? say`日かげの` : say``}${PART_NAME[c.other.band]}`, PART_NAME[band]];
  // 言いたい側だけが過ぎたときは、1 文にすると先の側が見込みだと伝わらないので、時間の順に 2 文で言う
  if (c.other.later) return [say`${shade ? say`日かげでは、` : say``}${PART_NAME[band]}は${beforeName(pair)}より${feltSaid({ ...c, felt: feltFor(c.felt, pair) }, over, whyOf(pair))}。`, say`${PART_NAME[c.other.band]}は${beforeName(pair)}とほぼ同じ体感${become(false)}`];
  return [say`${other}は${beforeName(pair)}${c.other.felt ? say`より${FELT_THOUGH[feltFor(c.other.felt, pair)]}` : say`とほぼ同じでも、`}${here}は`, feltSaid({ ...c, felt: feltFor(c.felt, pair) }, over, whyOf(pair))];
}

/** どの時間を比べたか。昨日の夜遅くと比べることは、すぐ上の一言と図の字が言うので、ここでは「昨日の」を略して 1 行に収める。1 つ前の時間との比べの見込みは、長いので「体感の」も略す（札の題が言う）。すぐ下の図の題も兼ね、数が体感の差（℃）だと言う（2026-12-29 外部のデザイン評価 ③）。一部の時刻だけ・予報が入るときは、それも言う（日が差さないことは、表の印と、畳んだ説明で言う）。 */
export const spanSaid = (b: FeelBand, pair: FeelBaseDay | null = null): Said =>
  say`${b.base ? say`` : say`${afterName(pair)}の`}${partSaid(b)}と${b.base ? say`${PART_NAME[b.base.id]}（${withinSaid(b.base)}）` : beforeName(pair)}の${b.forecast && b.base ? say`差の見込み（℃）` : say`体感の差（℃）${b.forecast ? say`の見込み` : say``}`}`;
const withinSaid = (b: FeelSpan & { only: number | null }): Said => say`${hoursSaid(b)}${b.only === null ? say`` : say`のうち${b.only}時間`}`;
const partSaid = (b: FeelBand): Said => say`${PART_NAME[b.id]}（${withinSaid(b)}）`;
/** 朝と昼過ぎの対比のとき：両方の時間を言う。 */
export const spansSaid = (morning: FeelBand, noon: FeelBand, pair: FeelBaseDay | null = null): Said => say`${partSaid(morning)}と${partSaid(noon)}の${beforeName(pair)}との体感の差（℃）${morning.forecast || noon.forecast ? say`の見込み` : say``}`;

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
