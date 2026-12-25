// 状態：年・月の日ごとの記録の届き具合の数と、1 行（読み込み中か、欠けの日の数）。文は shared/words/dayStateNote.ts。最初の画面では使わないので、fetched.ts と分けてある。

export interface DayStateCounts {
  /** まだ読み込んでいない日。 */
  loading: number;
  /** 直近の取得に失敗した日。 */
  failed: number;
  /** 読み込んだが、提供元に記録が無い日（範囲の外も含む）。 */
  none: number;
  /** 記録のある日。 */
  ready: number;
}
/** 年・月の状態の 1 行：読み込み中（読み終わった日の数）か、欠けの日の数（無い側は null）。 */
export type DayStateNote = { kind: "loading"; done: number; total: number } | { kind: "gaps"; failed: number | null; none: number | null };
/** 読み込み中があれば読み込み中だけを言い、終わってから取れなかった日・記録の無い日を言う。何も無ければ null。 */
export function dayStateNoteOf(c: DayStateCounts, total: number): DayStateNote | null {
  if (c.loading > 0) return { kind: "loading", done: total - c.loading, total };
  return c.failed || c.none ? { kind: "gaps", failed: c.failed || null, none: c.none || null } : null;
}
