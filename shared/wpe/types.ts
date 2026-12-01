// WPE の共通の型（Phase 1・V15-1-01、2026-12-01。案は Project の「claude/WPE/Phase1_型の案.md」）。
// 画面と Worker の両方から使う。JSON で往復できる形だけ（日付は文字列、関数・Map・undefined を値に入れない）。
// 文は持たない：結果は数と根拠だけで、言葉は画面の側で作る。値が無いときは投げずに「無いわけ」を返す。
import type { NoValueWhy } from "../availability";
import type { Quality } from "../types";

/** 1つの値：数（単位・品質・出どころ、打ち切りなら bound）か、無いわけ。 */
export type Val =
  | {
      v: number;
      unit: string;
      q: Quality;
      /** 出どころの名前（src/sourceTag.ts と同じ言葉）。 */
      src: string;
      /** 打ち切り（D-06）：atLeast＝この数以上（視程の約20km止め）、below＝この数より小さい。 */
      bound?: "atLeast" | "below";
    }
  | { none: NoValueWhy | "insufficient" };

export const hasV = (x: Val): x is Extract<Val, { v: number }> => "v" in x;

/** いつまでに受け取った値か（予報・暫定のとき）。 */
export interface AsOf {
  cutoff: string;
  receipts?: string[];
}

/** 時刻つきの値の並び。区切り（午前・午後、直近 N 日）は持たせず、演算の引数で渡す。 */
export interface Series {
  /** WeatherRow の欄（max・min・temp・rain …）。 */
  key: string;
  unit: string;
  grain: "10m" | "1h" | "1d";
  /** t は日（"2026-11-10"）か時刻（ISO、日本時間）。古い順。 */
  points: { t: string; val: Val }[];
  asOf?: AsOf;
}

/** 演算に使った1つの値。 */
export interface Evidence {
  key: string;
  t: string;
  v: number;
  src: string;
  q: Quality;
}

/** 演算の結果：何が言えるか（claim の数）と、どの値からか。 */
export interface Finding {
  /** "standing.stats@1" */
  op: string;
  subject: { key: string; from: string; to: string; band?: string };
  /** 文に出してよい数（今の insights の facts に当たる）。 */
  claim: Record<string, number | string>;
  evidence: Evidence[];
  /** 計算から外した点（資料不足・無い・打ち切り）。 */
  excluded: { t: string; why: string }[];
  asOf?: AsOf;
}

/** 系列が足りないとき（今の src/core の engine と同じ形）。 */
export interface Shortage {
  have: number;
  need: number;
  of: string;
}

/** 演算の答え：結果か、足りないわけ。 */
export type Outcome = { finding: Finding } | { short: Shortage; excluded: Finding["excluded"] };
