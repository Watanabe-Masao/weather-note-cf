// ---- 図の辞書 (docs/design-system.md 4.1a、2026-12-19 渡辺さん「一つのグラフの種類に一つの意味」) ----------------
//
// 札・カードの中の小さな図（src/ui/figures）の寸法。大きさは 3 つ：s 札の中（ものさしの字なし）、m 全幅のカード
// （両端の字）、l シート・広い面（途中の目盛りも）。値の線と棒の見た目は lineLook / barLook から受け取る。
export type FigureSize = "s" | "m" | "l";
export const FIGURE = {
  /** 図の高さ（字を含む）と、ものさしの字の行の高さ。 */
  size: {
    s: { height: 22, ruler: 0, ticks: false },
    m: { height: 38, ruler: 13, ticks: false },
    l: { height: 64, ruler: 13, ticks: true },
  },
  /** 左右の余白（点の半径が端で切れない幅）。 */
  pad: 6,
  /** 縦のものさし（目盛りの数）を置く左の幅と、数と線の間。 */
  yAxis: { width: 28, gap: 4, text: 3, cap: 8 },
  /**
   * ものさしの字の幅の見積もり（chart-tick は 11px、数の字体）：全角の字は 1 字 11px、半角は 0.6 字分。動く真ん中の字（いま・ふつう・
   * 箱の名前）と両端の字の間に要るすき間。足りなければ真ん中の字を書かない（字を重ねない。12/20 渡辺さん、3 つの図で同じ決まり）。
   */
  tickText: { wide: 11, narrow: 6.6, gap: 4 },
  /** 点と帯：この日の点（塗り）・比べる日の点（枠）・帯の高さ（図の描く所に対する割合）。 */
  dot: { target: 5, compare: 4.2, compareStroke: 1.6, band: 0.72 },
  /** 0 からの棒 2 本（この日・比べる日）の太さと間。 */
  pair: { bar: 6, gap: 4, zeroTick: 2 },
  /** 今日のたまった量（SoFarBar）：棒の太さ、済んだ分とこれからの間、これからの面の濃さ（面の色に項目の色を混ぜる %）。 */
  soFar: { bar: 12, gap: 2, rest: 38 },
  /** 輪：直径と線の太さ。 */
  ring: { s: { d: 28, w: 4 }, m: { d: 38, w: 5 }, l: { d: 56, w: 7 } },
  /** ます・ヒートマップ：ますの間と角、行の高さ。 */
  cell: { gap: 1.2, radius: 2, row: { s: 8, m: 12, l: 16 }, label: 34 },
  /** 幅の棒：太さ（列の幅に対する割合と上限）。 */
  range: { share: 0.34, max: 8 },
  /** 順に並べた棒・時間の棒：棒の太さ（列の幅に対する割合）。 */
  bars: { share: 0.7 },
  /**
   * 1 日の流れ（src/ui/day/DayCurve.tsx）：全体の高さ、気温の線を描く上端と下端、日照の帯の高さ、雨の棒の下端と高さ、
   * 線の下の面の濃さ（面の色に項目の色を混ぜる割合 %、上 → 下）、数の字の大きさと点。
   */
  dayCurve: { height: 206, top: 24, floor: 92, bottom: 112, sun: 7, sunGap: 8, rainBase: 178, rain: 30, area: [42, 0], text: 14, dot: 3.5, now: 5.5, markHalf: 28, nowText: 72 },
  /** 朝と夕方の折り返しの図（src/ui/todayAnswer/sunCards.tsx）：「（1/4〜1/13 同じ）」まで付く谷底の字の幅、線の向きの字を上げる量と、今日の時刻が近いとみなす横・縦の幅（px）。 */
  sunTurn: { flatLabel: 160, hintUp: 14, hintNear: 102, hintClear: 17 },
  /** 線の図の点の数の字（.day-curve-num）の置き場所（src/ui/figures/scale.ts numbersAt）：字の幅の半分（数だけ・単位つき）、点から字の下端まで（上に置く・下に置く）、横へ寄せる間、字の高さ、線の太さの分の余白、点の下へ移すときに線を上げる量（日の字が 1 行・2 行の図）。 */
  curveNum: { half: 15, halfUnit: 22.4, above: 11, below: 20, aside: 2, tall: 11, gap: 2, lift: 14, liftSmall: 7 },
  /** 点に付ける言葉（src/ui/figures/scale.ts wordsAt）：点から字の下端まで（上・下）、字の高さ、すき間、離す段。 */
  wordAt: { above: 8, below: 17, tall: 10, gap: 2, steps: [0, 12, 24, 36] },
  /** 発表と実績の主役の表（IssueTable）：天気の絵の大きさ。 */
  issueTable: { icon: 20 },
  /**
   * 季節の中の最高気温（src/ui/todayAnswer/seasonCard.tsx）：全体の高さ、上の余白、軸の下の字の幅、右に空ける幅（今日の数の字）、
   * ふつうの幅の帯の濃さ（%）、ふだんの窓（今日からの日数）、窓を広げる刻みと余白、月の名前を書かない近さ（px）、点（今日・交点）、これまでの日の線の濃さ（項目の色を混ぜる %）、軸の上の帯の太さ、「これまでの日」の字の幅（px）。
   */
  /** 去年のこの時期の札（12/19、UI 担当の直し）：去年の 31 日が占めた幅の面（fill ％）と線、右に今日の列（col px、間 colGap）。
   *  pad は今日の点の外側に取る字 1 行ぶんの余白、bracket は差の括弧の横の長さ、name は図の上の説明の字の幅。 */
  lastYear: { height: 156, top: 22, axis: 22, now: 5.5, hit: 4, col: 78, colGap: 12, fill: 16, pad: 24, bracket: 4, name: 165 },
  seasonCurve: { height: 160, top: 20, axis: 22, right: 40, band: 16, from: -75, to: 45, widen: 15, margin: 10, near: 30, now: 5.5, hit: 4, pastMix: 50, span: 4, labelWidth: 84, pastAhead: -30, seasonTick: 10, halo: 3, numRoom: 44 },
  /** 統計のものさしの図（src/ui/StandRulers.tsx）：上の余白（この日の数）、行の高さ、行の名前の位置、帯の位置、帯の高さの半分、端の印の半分、この日の点、軸の高さ、間、端から数を離す量。 */
  standRulers: { top: 26, row: 68, name: 18, say: 35, bar: 52, box: 7, cap: 4, dot: 5.5, axis: 26, gap: 5, edge: 30, ends: 16 },
  /** 前の日との差を日付の順に並べた棒（src/ui/ChangeBars.tsx）：全体の高さ、上と下の余白（数の字）、軸の字の行、ほかの日の棒の濃さ、吹き出しの天気の絵。 */
  changeBars: { height: 132, pad: 16, axis: 18, dim: 0.42, icon: 28 },
  /** 統計の面の日々の流れ（StandFlow）：高さ、描く所の上下、線の下の面の濃さ（上・下 %）、点、この日の点、数の字。 */
  standFlow: { height: 184, top: 18, bottom: 160, area: [32, 0], dot: 2.5, self: 6, text: 14, bandName: 150 },
  /** 10 日の点（DotDays）：高さ、点の間と半径、軸の高さ、軸から字まで、まとまりの帯の角。 */
  dotDays: { height: 114, step: 15, r: 6, axis: 92, tick: 17, radius: 8 },
  /** 年ごとの点の図（src/ui/todayAnswer/pastCard.tsx）：高さ、点の間と半径、昨日の点、軸の位置、軸から字まで、昨日の字の下端と線の上端。 */
  yearDots: { height: 92, step: 7, r: 2.6, now: 5, axis: 70, tick: 16, name: 12, line: 18, pad: 8, side: 36 },
  /** 1 時間ごとの棒の図（同じ pastCard.tsx）：高さ、軸の位置、いちばん高い棒、棒の間と角、上の字と軸の下の字、上の字を端から離す幅。 */
  hourBars: { height: 104, axis: 84, rise: 62, gap: 2, radius: 1.5, name: 13, tick: 16, side: 58 },
  /** 一日の気温の線の図（同じ pastCard.tsx）：高さ、帯の上の字と上の端、線の上と下、軸、軸の下の字、点の上と下の字、2 つの点、端に寄せる幅。 */
  dayLine: { height: 132, name: 13, band: 18, top: 34, bottom: 92, axis: 112, tick: 16, above: 10, below: 18, r: 4, now: 5, side: 36 },
  /** 値が無い・これから の印（点線）。 */
  dash: { none: "2 4", pending: "1.5 1.5", tick: "1 2" },
  /** 統計の図：箱の高さ（描く所に対する割合）、ヒストグラムの棒の太さ（列に対する割合）、散布図の高さと点。 */
  stat: { box: 0.6, whiskerCap: 0.3, hist: 0.9, scatter: { s: 56, m: 104, l: 160 }, point: 2.2, axis: 22 },
  /** ヒートマップの濃さの段（面の色に項目の色を混ぜる割合 %、薄い → 濃い）。 */
  heat: { 3: [30, 62, 100], 5: [18, 38, 58, 78, 100] },
  /** 体感の一日の流れの棒：0 の線から上・下の長さ、その外の数の行、棒から数の字の下端まで（上・下）、いちばん小さい目盛り（差がこれより小さい日も、これで描く）、
   * いちばん短い棒、棒の幅の割合と上限、角、下の字の行の高さと、行の上から字の下端まで、「夜明け前」の字の幅、数を小さい字にする列の幅。 */
  feelFlow: { half: 30, num: 18, above: 6, below: 15, least: 4, thin: 2, bar: 0.72, barMax: 36, radius: 4, row: 15, name: 12, nameWidth: 45, tight: 38 },
  /** 体感が変わったわけの段（昨日の高さから今日の高さまで）：描く所の高さ、上下の字の行、いちばん小さい目盛りの幅（体感の差がこれより小さい日も、これで描く）、
   * 列（下の表と同じ：時間帯・体感の差の幅と、列の間。まん中の 4 列は残りを等分）、棒の数を小さくする列の幅、棒の幅の割合と上限、角、向きの印を付ける高さ、昨日・今日の点。 */
  feelSteps: { plot: 36, room: { end: 41, start: 25 }, least: 4, cols: { name: 56, total: 44, gap: 3 }, tight: 44, bar: 0.72, barMax: 40, radius: 5, arrowFrom: 20, arrow: 6, before: 6, after: 7, num: { above: 7, below: 16, lead: 18 }, day: { near: 13, far: 22, value: 16 } },
} as const;

/** ヒートマップの 1 ますの色：level 1..steps（0 は「無い」で、ますの地の色）。 */
export function heatFill(color: string, level: number, steps: 3 | 5 = 5): string {
  const ramp = FIGURE.heat[steps];
  // level は整数（段に分けるのは呼ぶ側）。段の外は端に寄せる。
  const pct = level <= 1 ? ramp[0] : (ramp[level - 1] ?? ramp[ramp.length - 1]);
  return `color-mix(in srgb, ${color} ${pct}%, var(--surface-inset))`;
}

/** 吹き出し（FloatNote）：押した所との間、画面の端との間、矢の大きさと角からの距離（px）。 */
export const FLOAT = { gap: 8, edge: 8, arrow: 8, arrowInset: 10 } as const;
