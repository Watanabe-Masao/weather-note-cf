// 流れの状態の材料（dayFlow.ts・flowInput.ts）が、断ったわけ・分からないわけの名前。状態の側は文を持たないので、名前だけを返す。
// 画面にも知らせにも出さない（調べるときに読む物）。人に見せることになったら、この名前から言葉の層で文にする。
// どの日の値かは、わけを持つ物（つなぎの from・to、部品の day）を見る。

/** 並びごと断るわけ（何も言わない）。 */
export type FlowRefusal =
  /** 基準日の形が違うか、暦に無い日。 */
  | "badBaseDate"
  /** 時刻が 0〜23 の整数でない。 */
  | "badHour"
  /** 値が別の地点か別の項目。 */
  | "otherSeries"
  /** 値が桁の印と合わない。 */
  | "digitsMismatch"
  /** 今日の観測・今日の予報の日付が基準日でない、明日の予報の日付が基準日の次の日でない。 */
  | "todayDate"
  | "todayFcDate"
  | "tomorrowFcDate"
  /** 今日の観測の時刻が 0〜24 の整数でない・今より先。 */
  | "badUpTo"
  | "upToAhead"
  /** 予報が日の値でない。 */
  | "fcNotDay"
  /** 同じ日の観測が 2 つある。 */
  | "twiceObserved"
  /** 観測のつなぎが 1 日ずつ続いていない・観測でないつなぎがある・最後が昨日でない。 */
  | "pastBroken"
  | "pastNotObserved"
  | "pastNotToYesterday"
  /** 今日ここまでのつなぎの日か知り方が違う・値の印（最高は下限・最低は上限）が無いか違う・出そろった今日の値と両方ある。 */
  | "soFarMismatch"
  | "soFarBound"
  | "soFarAndToday"
  /** 出そろった今日のつなぎの日か知り方が違う・下限か上限の印がある。 */
  | "todayMismatch"
  | "todayBound"
  /** 今日・明日の予報のつなぎの日か知り方が違う。 */
  | "todayFcMismatch"
  | "tomorrowFcMismatch";

/** 1 つの日の値・つなぎを使わないわけ。 */
export type FlowEdgeWhy =
  /** 前の日・後の日の値が無い。 */
  | "noFrom"
  | "noTo"
  /** 値が数でない。 */
  | "notNumber"
  /** 観測の欄の値が観測でない・締めた日の値でない（本当の最高はこれ以上）。 */
  | "notObserved"
  | "notClosed"
  /** 予報の欄の値が予報でない・発表の時刻が無い（古さを確かめられない）・発表が、もう出ているはずの定時の発表より古い。 */
  | "notForecast"
  | "noIssuedAt"
  | "oldIssue"
  /** 今日の最高が 10 分ごと・毎正時の値の極値で、出そろったと言えない（本当の最高はこれ以上）。 */
  | "todaySampled"
  /** 出そろったと見なす時刻を過ぎたが、今日の観測がその時刻までそろっていない。 */
  | "todayLate"
  /** 今日か明日の予報の発表の時刻が無い（同じ発表か確かめられない）・今日と明日で発表が違う。 */
  | "issueUnknown"
  | "issueDiffers";

/** 予報の部品を言わないわけ。 */
export type FlowAheadWhy =
  | FlowEdgeWhy
  /** 今日の観測が今日の予報を越えた・今日の予報と観測を照らせない。 */
  | "fcExceeded"
  | "fcUnchecked"
  /** 予報の向きが決まらない。 */
  | "fcNoDir"
  /** 今日ここまでの観測と今日の予報の向きが違う。 */
  | "fcAgainstSoFar";

/** 傾向を言えないわけ：つなぎが足りない・日が続いていない・全部が予報・値が無いか下限か上限。 */
export type TrendWhy = "fewEdges" | "daysBroken" | "allForecast" | "noFixedValue";
