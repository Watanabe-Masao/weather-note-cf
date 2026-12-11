// 季節の各年の日ごとの値（/api/season-history、12/11 道B の年の並び）。サーバーの日ごとの記録の表（worker/src/dailyHistory.ts）から、
// ある季節（気象庁の区切り）の月だけを、季節の始まりの年ごとにまとめて返す。表が埋まっていない年は、入っている日だけ。
export type SeasonStart = 12 | 3 | 6 | 9;

/** 1 日の値：[月日, 最高, 最低, 平均, 資料不足の印]。印は 1=最高・2=最低・4=平均 の足し算（0 は無し）。値の無い日は null。 */
export type HistoryDay = [md: string, max: number | null, min: number | null, temp: number | null, ins: number];

export interface SeasonHistoryResponse {
  v: 1;
  station: string;
  start: SeasonStart;
  supported: boolean;
  /** 季節の始まりの年ごと（古い順）。 */
  years?: { year: number; days: HistoryDay[] }[];
}

export const INS_BIT = { max: 1, min: 2, temp: 4 } as const;

export const isSeasonStart = (v: unknown): v is SeasonStart => v === 12 || v === 3 || v === 6 || v === 9;

/** 季節の月（冬は 12・1・2）。 */
export const seasonMonths = (start: SeasonStart): number[] => (start === 12 ? [12, 1, 2] : [start, start + 1, start + 2]);
