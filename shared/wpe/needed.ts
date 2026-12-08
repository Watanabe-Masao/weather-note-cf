// 要る数の正本（WPE M6 Phase 7 集計の契約 設計 第3版 2-4・2-8、設計審査 M6-P7D-01 案A・M6-P7D-14、2026-12-09 渡辺さん）。
// 何時間・何日そろえば値を出すかの数と、その純粋な関数だけを置く。WPE の演算はこのファイルを読んでよい（小さく保つ：
// engineering-principles 8章「WPE の演算が読むのは、意味に関わる小さなファイルだけ」）。数を変えると演算の指紋が動き、版の上げ忘れに気づける。
// 観測の方法（目視か）の判定は、系列を作る側（shared/availability.ts の methodOf）に残し、ここでは引数で受ける。
//
// 「要る数」の線の一覧（設計 第3版 2-8。線が違うのは用途が違うから）：
//   時間 → 日（DS-09）：最高・最低・中央値は 20 時間（目視は 7 回）、平均・合計・「1日分そろった」は 24 時間
//   気温の立ち位置（standing.stats）：2 日以上（DS-11、表示の桁に丸めてから統計）
//   時刻ごとの手前の平均（hour.mean）：窓の半分以上かつ 2 日以上（shared/wpe/reference.ts の perHour）
//   月・年・曜日の平均（agg.mean、これから）：欠けは予定の日数の 10% まで。超えたら札つき（Q7 B2）、下限 2 日

/**
 * 何時間そろえば日の値を出すか（docs/data-selection.md DS-09 の表。数は値の性質で決める、ここ1か所）。
 *   extreme：最高・最低・中央値（気圧・視程）。足りなければ出さない。24 に足りなければ「取得できた範囲」と添える。
 *   fullDay：平均・合計（湿度・日射・空気質）と「1日分そろった」の判定。
 */
export const MIN_HOURS = { extreme: 20, fullDay: 24 } as const;

/** 目視の観測（3時間ごと、1日8回）で、1日の最小・最大・中央値に要る回の数。 */
export const VISUAL_MIN_OBS = 7;

/** 時別の値から1日の最小・最大・中央値を出すのに要る時間の数（観測の方法は呼ぶ側が決めて渡す）。 */
export const neededHours = (usual: number, visual: boolean): number => (visual ? VISUAL_MIN_OBS : usual);

/**
 * 日 → 期間の平均に要る日数（集計の契約 Q7、2026-12-09 渡辺さん B2）：欠けてよいのは予定の日数の 10% まで（切り捨て）。
 * 超えたら値は出すが「資料不足（N 日中 M 日）」の札を付け、差・言葉・順位には使わない。出す下限は 2 日（立ち位置と同じ）。
 */
export const PERIOD_DAYS = { maxMissingShare: 0.1, minDays: 2 } as const;

/** 予定の日数のうち、欠けてよい日数（切り捨て）。 */
export const allowedMissing = (expected: number, share: number): number => Math.floor(expected * share + 1e-9);
