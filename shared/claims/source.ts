// 状態：日ごとの値の出どころ（どの発表・観測の値か）。文は shared/words/source.ts、行から決めるのは src/sourceTag.ts。

/**
 * 日の札の細かい種類：fixed＝確定、provisional＝暫定、flash＝速報（過去の気象データに載る前）、
 * pref・weekly＝気象庁の府県・週間天気予報、filled＝補完（Open-Meteo、気象庁の予報が無い日）。
 */
export type SourceTag = "fixed" | "provisional" | "flash" | "pref" | "weekly" | "filled";
export const SOURCE_TAGS: readonly SourceTag[] = ["fixed", "provisional", "flash", "pref", "weekly", "filled"];

/** 札に書く 3 つの分け方：予報・観測・暫定（まだ確定していない実績）。 */
export type SourceKind = "forecast" | "actual" | "provisional";
export const sourceKindOf = (t: SourceTag): SourceKind => (t === "fixed" ? "actual" : t === "provisional" || t === "flash" ? "provisional" : "forecast");

/** 信頼度の段（shared/confidence.ts の Confidence と同じ 3 つ）。 */
export type ConfidenceLevel = "A" | "B" | "C";

/** 気象庁の 1 つの発表（日本時間の月日と時）。 */
export interface IssueOf {
  issue: "pref" | "weekly";
  month: number;
  day: number;
  hour: number;
  place: string;
}
/** 今日、予報に届いたので優先した観測。upTo は気温を観測した最後の正時、at は気象庁のその時点の値を取った観測の時刻（"14:20"）。 */
export interface SeenOf {
  upTo: number;
  at?: string;
}
export type SourcePart = IssueOf | SeenOf;

/** 1 つの値の出どころ：観測と予報の合計・気象庁の値（made は Weather Note が手を入れた物）・Open-Meteo（jmaDay はほかの項目に気象庁の予報がある日）。 */
export type ValueSource = { kind: "split"; upTo: number; at?: string } | { kind: "jma"; parts: readonly SourcePart[]; made: "topPop6" | "range" | null } | { kind: "filled"; jmaDay: boolean };

export function issueOf(kind: string, issuedAt: string, place: string): IssueOf {
  return { issue: kind === "VPFD51" ? "pref" : "weekly", month: +issuedAt.slice(5, 7), day: +issuedAt.slice(8, 10), hour: +issuedAt.slice(11, 13), place };
}
/** 同じ発表・同じ観測は 1 回だけ言う。 */
export const partsOf = (parts: readonly SourcePart[]): SourcePart[] => [...new Map(parts.map((p) => [JSON.stringify(p), p])).values()];
