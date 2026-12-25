// X1（Project『X1_引き渡し_01_構想書第4.1版』）の値の形。端末（src/data/x1）と Worker（shared/x1/wire.ts で受けて作り直す）が同じ形を使う。
// 12/17 PR 4 で src/data/x1/values.ts から移した（移すだけ。中身は変えていない）。

/** 値を作った人：観測の正本の取得元（src/data/authority.ts の Origin と同じ名前）か、気象庁の予報の発表の種類。 */
export type X1Maker = "jma-fixed" | "jma" | "amedas" | "jma-forecast" | "forecast" | "VPFD51" | "VPFW50";

const HOUR = 3_600_000;

/**
 * 量（構想書 1 章、D5）：時間の範囲と極値の取り方。作った人は量に入れない。
 * - upToT：その日の 1〜T 時の毎正時の値の最大（アメダス・気象庁の時別の表）
 * - day：その日の 0〜24 時の連続した値の極値（気象庁の日の表、アメダスの締めの観測）
 * - daytime：その日の 9〜18 時の連続した値の極値の予報（府県天気予報 VPFD51）
 * - dayForecast：その日の 0〜24 時の連続した値の極値の予報（週間天気予報 VPFW50）
 * - dayOpenMeteo：Open-Meteo の 1 日の最高（モデルの格子の、毎正時の瞬時の値 24 個の最大）。週間天気予報（連続の極値）とは別の量
 *   （U6、12/17 research/x1-remaining：高知の観測で、連続の極値は毎正時の最大より中央値 0.5℃・90% 点 1.1℃ 高い）
 */
export type Quantity = "upToT" | "day" | "daytime" | "dayForecast" | "dayOpenMeteo";

export interface X1Value {
  meaning: { station: string; item: "max"; quantity: Quantity; date: string; T?: number };
  /** 知り方：数・細かさ（小数の桁）・分かっている程度・観測か予報か・確定前か。 */
  knowing: { v: number; digits: 0 | 1; kind: "fixed" | "lower"; how: "observed" | "forecast"; provisional?: true };
  /** 根拠：作った人・発表・取得時刻・使った時刻・読み取りの時点。 */
  basis: { maker: X1Maker; issuedAt?: string; fetchedAt?: number; hours?: number[]; readAt: number };
}

/** 値が無いわけ。まだ（このあと届く）・無い（届かないと分かった）・断る（頼んでいない、など比べの側の誤り）。 */
export type Miss = { state: "wait" | "none" | "refused"; why: string; hours?: MissHours };
/** 1〜T 時がそろわないときの時刻：観測が無い・資料不足・まだ。 */
export interface MissHours {
  absent?: readonly number[];
  thin?: readonly number[];
  late?: readonly number[];
}
export type Got = { state: "ok"; value: X1Value } | Miss;

/** T（D9）：時計の h 時 0 分 0 秒は T = h。日本時間。0 時台は T が無い（0）。 */
export const tOf = (now: number): number => new Date(now + 9 * HOUR).getUTCHours();
