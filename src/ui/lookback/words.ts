// きのうの振り返りの、画面の決まった言葉（記事の文は記事のまま。ここは札と面の見出し・図の注・材料から出す一行だけ）。
import type { LookbackSky } from "../../../shared/lookback";
import { formatNumber } from "../../../shared/numbers";

const f1 = (v: number) => formatNumber(v, 1);

export const SKY_WORD: Record<LookbackSky, string> = { clear: "晴れ", cloud: "くもり", rain: "雨", sleet: "みぞれ", snow: "雪", thunder: "雷" };

export const LOOKBACK_WORDS = {
  /**
   * 記事が海面水温に触れた所の注（2026-12-28 渡辺さん「海面水温と冷え込みの関係性は注約で解説しておくべきですね」）。
   * 数の出どころは research/sea-night/README.md。数え直したら、ここも直す。
   */
  seaWord: "海面水温",
  seaNoteTitle: "注：海面水温と、冷え込みの関係",
  seaNote: [
    "2016〜2025年の10〜4月、2,079の夜を数えると、土佐湾の海面水温が高い時は、高知の夜の最低気温も高めでした。海面水温が1℃高い時に、0.5〜0.8℃の差です（季節と、前の1週間の気温をそろえた比べ）。",
    "ただ、海が冷え込みを弱めた、とは言えませんでした。昼に海からの風が入らなかった日にも同じくらいの差があり、数日続いた暖かい空気が、海と陸の両方を暖めたのかもしれません。このため記事では、海面水温を冷え込みのわけにせず、並べて書いています。",
  ],
  /** 入口の札・まとめの行の見出し。 */
  label: "この日の振り返り",
  /** 予報の札と混ざらないよう、何の読み物かを添える。 */
  kind: "記録からの読みもの",
  open: "つづきを読む",
  /** カレンダーの点：読み上げ・月の下の一行・確かめられなかったとき。 */
  calSpoken: "振り返りの記事あり",
  calNote: "振り返りの記事がある日",
  calFailed: "振り返りの記事がある日を確かめられませんでした。",
  sheetTitle: "の振り返り",
  nums: { max: "最高", min: "最低", sun: "日照", rain: "雨" },
  unit: { temp: "℃", sun: "時間", rain: "mm" },
  dry: "なし",
  /** 一日の最高・最低が、1 時間ごとの記録の端から 0.5℃ 以上離れた日の一行。 */
  gapMax: (day: number, hourly: number) => `一日の最高${f1(day)}℃は、1時間ごとの記録（${f1(hourly)}℃まで）のあいだに出た値です。`,
  gapMin: (day: number, hourly: number) => `一日の最低${f1(day)}℃は、1時間ごとの記録（${f1(hourly)}℃まで）のあいだに出た値です。`,
  figure: "一日の空",
  posLabel: "この日の位置の根拠",
  posHere: "この日",
  posBand: "真ん中の半分",
  posMany: "多い",
  posFew: "少ない",
  posOver: "図の上にはみ出す",
  posCounted: "数え方：",
  figTemp: "気温",
  figRad: "日差しの強さ",
  figRain: "雨（1時間）",
  radZeroUntil: (h: number) => `${h}時までは0`,
  nightClear: "夜の晴れ",
  trace: "0.5mmに届かない雨",
  figureNote: "日差しの強さは、その時刻までの1時間に地面が受けた日の光の量（日射量）です。棒の高さは、どの日も同じ目盛り（上の端が1,000W/㎡）。棒の無い時間は、日が出ていない時間です。",
  find: "この日の発見",
  splitHours: "時間の長さ",
  splitAmount: "降った量",
  splitCells: "1時間ごとの雨の強さ",
  rainClass: ["降っていない", "0.5mmに届かない", "0.5〜1mm未満", "1〜3mm未満", "3〜5mm未満", "5mm以上"],
  cutNote: (h: number, a: string, b: string) => `たて線は${h}時。量の帯は、${a}と${b}です。`,
  flow: "一日の流れ",
  forecast: "前の日の予報と比べると",
  /** 予報の引用の見出し。発表の日時は日付で出す（来年読む人にも分かるように）。 */
  forecastQuote: (issued: string) => `${issued}の予報（高知県中部）`,
  cmp: { fc: "予報", day: "一日の記録", same: "同じ時間帯の1時間ごとの記録", max: "最高（9〜18時）", min: "最低（0〜9時）" },
  three: "3時間ごとの予報と、実際の天気",
  threeCols: ["時間", "予報の天気", "1時間ごとの天気の記録", "予報の風"],
  /** 支える図「予報と記録を同じ軸に」。 */
  axisFc: "予報の天気（3時間ごと、高知県中部）",
  axisObs: "記録の天気（1時間ごと、高知）",
  axisFcTop: (h: number, v: number) => `予報 ${h}時 ${formatNumber(v, 0)}℃`,
  axisObsTop: (h: number, v: number) => `記録 ${h}時 ${f1(v)}℃`,
  axisKeyFc: "予報の気温（3時間ごと、高知）",
  axisKeyObs: "記録の気温",
  axisLabel: (fh: number, fv: number, oh: number, ov: number | null) => `予報と記録を同じ時間の軸に並べた図。予報の気温のいちばん高い所は${fh}時の${formatNumber(fv, 0)}℃${ov == null ? "" : `、1時間ごとの記録のいちばん高い所は${oh}時の${f1(ov)}℃`}。`,
  axisNote: "予報は高知県中部という広がりへの発表（気温は高知）、記録は高知の観測所1地点の値です。同じ軸に並べていますが、違いがそのまま当たり外れを表すわけではありません。点は3時間ごとの予報の値で、予報の最高（9〜18時のいちばん高い値）とはべつの数です。線は1時間ごとの記録で、分まで見た一日の最高・最低とは少し違います。",
  /** 記録の線が 0 時から始まる記事だけ、上の注に続ける。 */
  axisNote0: "記録の0時は、前の日の24時の値です。",
  /** 支える図「前の日との比べ」。 */
  prevTitle: "前の日との比べ",
  prevMax: (date: string) => `前の日（${date}）の最高`,
  prevDay: "この日の最低と最高",
  prevBandCap: "最高の、この時季の幅",
  prevMinNum: (v: number) => `最低 ${f1(v)}℃`,
  prevMaxNum: (v: number) => `最高 ${f1(v)}℃`,
  prevDiff: (d: number) => `最高の差 ${d > 0 ? "+" : d < 0 ? "−" : ""}${f1(Math.abs(d))}℃`,
  prevLabel: (date: string, pmax: number, min: number, max: number) => `前の日（${date}）の最高は${f1(pmax)}℃。この日は最低${f1(min)}℃、最高${f1(max)}℃。`,
  prevBand: (lo: number, hi: number) => `帯は、最高気温の、最近5年のこの時季（前後15日）の真ん中の半分（${f1(lo)}〜${f1(hi)}℃）です。最低気温の幅ではありません。`,
  prevNote: (minAt: string, maxAt: string) => `線は、この日の最低から最高までの幅です。時間の流れは表していません（最低は${minAt}、最高は${maxAt}）。`,
  thinking: "考えられること",
  thinkingTag: "ここからは仮説です",
  idea: "ひとつの見方",
  against: "それだけでは合わない事実",
  unknown: "まだ分からないこと",
  /** 挿絵の見分け方と断り（絵ごとに書かせず、ここで毎回同じ言葉を出す）。 */
  sketchRec: "実線と白い札＝記録",
  sketchIdea: "点線と模様＝考え",
  sketchMap: "地図：Natural Earth。",
  sketchNote: "考えを絵にした物です。点線と模様の所は観測ではありません。大きさや高さは実際の通りではありません。",
  ahead: "これからへ",
  /** いつの時点の記録で書いたか（あとから書き足した記事もあるので、「書きました」とは言わない）。 */
  aheadWrote: (when: string) => `${when}の時点で`,
  aheadNote: "書き手の所感",
  aheadNoteTag: "記録から感じたことです",
  /** 予報は 1 つ引くだけ。独自の予報は出さない（気象業務法の線。docs/lookback.md 3 章）。 */
  aheadFc: (issued: string, text: string) => `${issued}に気象庁が出した、その日の予報（高知県中部）：「${text}」`,
  aheadSrc: "予報は気象庁の発表（高知県中部。気温は高知）の言葉と数を、変えずに引いたものです。Weather Note は、独自の予報を出しません。",
  after: "あとから足した一行",
  memo: "根拠の控え（数の出どころ）",
  source: "予報は高知県中部に向けた物で、記録は高知の観測所1地点の値です。予報の最高は9〜18時、最低は0〜9時が対象です。出典：気象庁ホームページの観測と予報を加工して作成。",
  by: "この記事を作った AI",
  byWrite: "書いた",
  byReview: "記録と照らして確かめた",
  byRead: "読み手の目で読んだ",
} as const;
