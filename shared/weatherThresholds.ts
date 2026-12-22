// 気象の判定条件の正本（WPE M6 Phase 7 P4a、P4 設計 第2版・設計審査 12/9 M6-P4-01〜05）。
//
// 中心の決まり：**数値ではなく意味を 1 か所にする**。同じ 1 mm でも、雨の日の数え（rainDay）と、カレンダーで 1 mm 未満の数字を
// 出さないこと（calendarRainShown）は別の定義。同じ意味のときだけ同じ定義を使う。
//
// 誰が読むか：
// - 画面・文（P5 までの暫定）：`meets(TH.x, v)` で判定する。P5 以降は、集計の演算が判定した結果（公開入口の答え）を読む形へ移す。
// - 意味の台帳（shared/wpe/ledger.ts）：MEANINGS の params が、ここの値を参照する（写さない）。
// - **WPE の演算はここを読まない**（演算の指紋は動かない）。版付きの意味に適用する条件は、台帳の rev と
//   test/wpe/meaning-conditions.json で固定し、ここの値や向きを変えたら記録との比べで落ちる（M6-P4-01：解析条件の指紋）。
//
// 根拠の種類（M6-P4-02）：
// - external-definition：外部の正式な定義を一次資料で確かめたもの（出典を書く）
// - app：アプリの決まり（一次資料で確かめていないもの、画面の言い方の都合のものを含む）

export type Cmp = ">=" | ">" | "<" | "<=";

export interface Threshold {
  /** 定義の名前（意味の名前。数値の名前ではない）。 */
  id: string;
  /** 対象の変数（shared/wpe/vars.ts の id の書き方）。 */
  var: string;
  /** 対象の期間（1 日の値か、1 時間の値か）。 */
  period: "day" | "hour";
  cmp: Cmp;
  value: number;
  unit: string;
  /** fact：気象の事実の判定（数える・段に分ける）。display：表示の選別（事実の判定ではない）。 */
  kind: "fact" | "display";
  basis: "external-definition" | "app";
  /** 出典か、アプリの決まりの説明。 */
  source: string;
}

const t = (x: Threshold) => x;

export const TH = {
  rainDay: t({
    id: "rainDay",
    var: "day.rain",
    period: "day",
    cmp: ">=",
    value: 1,
    unit: "mm",
    kind: "fact",
    basis: "app",
    source: "雨の日（月・年の雨の日の数、週の雨の日、いちばん続いた雨の日）。気象庁の統計の「日降水量 1.0 mm 以上の日数」と同じ値だが、一次資料はまだ開いていない",
  }),
  // 割合の札（12/22 渡辺さん「10mm以上」で言う）：気象庁の統計の階級別日数の 1 つ。
  rain10Day: t({
    id: "rain10Day",
    var: "day.rain",
    period: "day",
    cmp: ">=",
    value: 10,
    unit: "mm",
    kind: "fact",
    basis: "external-definition",
    source: "気象庁「気象観測統計指針」4.1.7 降水量の統計の度数：日降水量 10mm 以上の日数（≧10.0mm、2026-12-22 に開いて確かめた）",
  }),
  calendarRainShown: t({
    id: "calendarRainShown",
    var: "day.rain",
    period: "day",
    cmp: ">=",
    value: 1,
    unit: "mm",
    kind: "display",
    basis: "app",
    source: "月の概要のカレンダーのマスに雨の数字を出す下限（表示の選別。雨の日の数えとは別の定義：値が同じでも意味が違う）",
  }),
  summerDay: t({ id: "summerDay", var: "day.max", period: "day", cmp: ">=", value: 25, unit: "℃", kind: "fact", basis: "external-definition", source: "気象庁「予報用語」気温：夏日は日最高気温が 25 度以上の日（2026-12-09 に開いて確かめた）" }),
  midsummerDay: t({ id: "midsummerDay", var: "day.max", period: "day", cmp: ">=", value: 30, unit: "℃", kind: "fact", basis: "external-definition", source: "気象庁「予報用語」気温：真夏日は日最高気温が 30 度以上の日（2026-12-09 に開いて確かめた）" }),
  winterDay: t({ id: "winterDay", var: "day.min", period: "day", cmp: "<", value: 0, unit: "℃", kind: "fact", basis: "external-definition", source: "気象庁「予報用語」気温：冬日は日最低気温が 0 度未満の日（2026-12-09 に開いて確かめた）" }),
  dayRainAny: t({
    id: "dayRainAny",
    var: "day.rain",
    period: "day",
    cmp: ">",
    value: 0,
    unit: "mm",
    kind: "fact",
    basis: "app",
    source: "日の画面のタイルの「雨あり」：日の雨が 0 より大きい（行の種類が観測か予報かは呼ぶ側の行による。「観測された」とは言わない）",
  }),
  hourRainLikely: t({
    id: "hourRainLikely",
    var: "hour.rain",
    period: "hour",
    cmp: ">=",
    value: 0.5,
    unit: "mm",
    kind: "fact",
    basis: "app",
    source: "1 時間の雨として言う下限（今日のこのあとの雨・まとめの文の雨の時間）。気象庁の観測の最小の単位 0.5 mm と同じ値だが、一次資料はまだ開いていない",
  }),
  hourRainAny: t({ id: "hourRainAny", var: "hour.rain", period: "hour", cmp: ">", value: 0, unit: "mm", kind: "fact", basis: "app", source: "1 時間の雨が 0 より大きい（まとめの文で「弱い雨」と言う下の端）" }),
  visPoor: t({
    id: "visPoor",
    var: "hour.visibility",
    period: "hour",
    cmp: "<",
    value: 5,
    unit: "km",
    kind: "fact",
    basis: "app",
    source: "空気の要点の「見通しが 5km 未満」（黄砂の手がかり）。内訳の視程の段（airBreakdown の visLevel：10・5・2 km）とは別の定義",
  }),
  sunnyDay: t({ id: "sunnyDay", var: "day.sun", period: "day", cmp: ">=", value: 6, unit: "時間", kind: "fact", basis: "app", source: "月の報告の「晴れの日」：日照時間 6 時間以上（文に値を書いて言う）" }),
  // 天気概況が出る前の推定の天気（shared/dayWeather.ts。表示の矛盾の審査 V15、12/18）。前は dayWeather.ts の直書きで、ここに無かった。
  // 「晴」の推定（日照が日の長さの 60% 以上）は、月の報告の「晴れの日」（sunnyDay：日照 6 時間以上）とは別の定義：日の長さで
  // 変わる割合か、決まった時間か。夏（日の長さ 14 時間）の日照 7 時間は、推定の天気は「曇時々晴」、月の数えは「晴れの日」になる。
  estimatedSunny: t({ id: "estimatedSunny", var: "day.sunShare", period: "day", cmp: ">=", value: 0.6, unit: "割合", kind: "fact", basis: "app", source: "推定の天気の晴：日照が日の長さの 60% 以上（晴れの日 sunnyDay とは別）" }),
  estimatedPartlySunny: t({ id: "estimatedPartlySunny", var: "day.sunShare", period: "day", cmp: ">=", value: 0.25, unit: "割合", kind: "fact", basis: "app", source: "推定の天気の曇時々晴：日照が日の長さの 25% 以上" }),
  estimatedRainyDay: t({ id: "estimatedRainyDay", var: "day.rain", period: "day", cmp: ">=", value: 1, unit: "mm", kind: "fact", basis: "app", source: "推定の天気を雨の側にする下限（rainDay とは別の定義）" }),
  wideRangeDay: t({ id: "wideRangeDay", var: "day.range", period: "day", cmp: ">=", value: 10, unit: "℃", kind: "fact", basis: "app", source: "月の報告の「寒暖差 10℃以上の日」：日最高と日最低の差（文に値を書いて言う）" }),
} as const;

/** 定義の向きで判定する（値が無ければ false ではなく呼ぶ側で扱う：ここは数があるときだけ）。 */
export function meets(th: Threshold, v: number): boolean {
  switch (th.cmp) {
    case ">=":
      return v >= th.value;
    case ">":
      return v > th.value;
    case "<":
      return v < th.value;
    case "<=":
      return v <= th.value;
  }
}
