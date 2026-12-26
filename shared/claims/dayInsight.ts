// 1 日の気づき（shared/insights の day.ts・month.ts）が見つけたことの状態。何が言えるか（向き・大きさ・順位・予報を含むか）を名前と数で持ち、
// 文は持たない（文は shared/words/dayInsight.ts、2 つをつなぐのは shared/insightText.ts だけ）。
// 大きさ（by）はいつも 0 以上で、向きは名前で持つ。「ほぼ同じ」と添えるか（near）も、線で決めた側がここへ入れる。

/**
 * 文の終わりに添えること。outlook は予報なので「見込み」。crosses・open は今日ここまでの値で、このあと越えそう／変わることがある
 * （shared/restTemp.ts restOutlook）。null は何も添えない。
 */
export type Mark = "outlook" | "crosses" | "open" | null;

/** 前後の日との差。相手の日が、見ている日より高いか低いか。 */
export type NearGap =
  /** 差 0。幅があるときは「同じか高い」（orMore）「同じか低い」（orLess）までしか言えない。 */
  | { kind: "level"; bound: "exact" | "orMore" | "orLess" }
  /** atLeast は、少なくとも by（締めの前の値がからむ差）。 */
  | { kind: "apart"; way: "more" | "less"; by: number; atLeast: boolean; near: boolean };

/** 前後の日 1 つとの比べ。gap が null なら差は言えず、相手の値だけを言う。 */
export interface NearSide {
  who: "prev" | "next" | "prevWeek" | "nextWeek";
  date: string;
  weekday: number;
  /** 見ている日が今日か（呼び方「昨日」と「1日前」を分ける）。 */
  fromToday: boolean;
  /** 何時までの最高どうしか（時刻で切らないときは null）。 */
  T: number | null;
  outlook: boolean;
  value: number | null;
  /** 相手の日を主語にした差（短い形・先との比べの文）と、見ている日を主語にした差（前との比べの文）。 */
  gap: { partner: NearGap; seen: NearGap } | null;
}
export interface NearFound {
  is: "near";
  /** 前の日との比べか、先の日との比べ（予報どうし）か。 */
  side: "back" | "ahead";
  /** opens は、この文から主語を言い直すか（前の文が相手の値の文なら、主語が続かない）。 */
  items: readonly { side: NearSide; opens: boolean }[];
  /** 見出しに出す 1 つ。 */
  top: NearSide;
}

export type DayFound =
  /** 台風の文は、呼ぶ側が作った文をそのまま出す。 */
  | { is: "typhoon"; text: string }
  /** soFar は今日だけ：upTo 時までに降った量と、このあとの予報の量（予報が 0.0 なら null）。まだ降っていなければ soFar が null。 */
  | { is: "rain"; size: "heavy" | "some"; amount: number; sunBreak: boolean; outlook: boolean; soFar: { upTo: number; at?: string; seen: number; rest: number | null } | null }
  | { is: "sunshine"; size: "much" | "little"; hours: number; outlook: boolean }
  | { is: "wind"; level: "strong" | "storm"; gust: number | null; outlook: boolean }
  | { is: "diurnal"; range: number; outlook: boolean }
  /** 次の日の朝。falls は「まで下がる」と向きで言えるか（shared/nextMorning.ts）。 */
  | { is: "nextMorning"; fromToday: boolean; falls: boolean; v: number; outlook: boolean }
  | NearFound
  /** 前後 1 か月の中の順位。days は集まりの日数、outlook は集まりに予報の日が入るか。 */
  | { is: "monthRank"; item: "max" | "min"; soFar: boolean; v: number; way: "low" | "high"; rank: Rank; days: number; outlook: boolean }
  | { is: "monthStep"; way: "up" | "down"; by: number; rank: Rank; soFar: boolean; mark: Mark }
  /** 前の 30 日の流れと、その日の線からのずれ（off が null なら、流れに沿っている）。 */
  | { is: "trend"; way: "up" | "down"; perWeek: number; fromToday: boolean; soFar: boolean; off: { way: "high" | "low"; by: number } | null; mark: Mark }
  | { is: "noTrend"; mean: number }
  /** この先 7 日の平均と、直前の 7 日の平均の差（gap が null なら同じ）。 */
  | { is: "trendAhead"; days: number; mean: number; gap: { way: "high" | "low"; by: number; near: boolean } | null };
/** 何番目か。first は 1 番目（「いちばん」と言う）。 */
export interface Rank {
  k: number;
  first: boolean;
}
