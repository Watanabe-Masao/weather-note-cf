// 事実の型：気象庁の、その時点の今日の最高・最低。作るのは Worker（worker/src/amedas.ts）、使うのは「ここまで」の値（shared/claims/observedSoFar.ts）と図の線（src/nowPoint.ts）。
/**
 * 気象庁のその時点の今日の最高・最低（最新の 10 分の観測に入っている。worker/src/amedas.ts が latest.soFar に置く）。
 * 正時の間の山と谷も拾うので、正時の値の極値より外側になる（12/26 高知：正時 9.1℃、気象庁 9.7℃（0:30））。
 */
export type LiveExtremes = Partial<Record<"max" | "min", { v: number; at: string }>>;
