// WPE の共通の型（Phase 1・V15-1-01、2026-12-01。案は Project の「claude/WPE/Phase1_型の案.md」）。
// 画面と Worker の両方から使う。JSON で往復できる形だけ（日付は文字列、関数・Map・undefined を値に入れない）。
// 文は持たない：結果は数と根拠だけで、言葉は画面の側で作る。値が無いときは投げずに「無いわけ」を返す。
import type { NoValueWhy } from "../availability";
import type { Quality } from "../types";
import type { Bound, Grain } from "./vars";

/** 1つの値：数（単位・品質・出どころ、打ち切りなら bound）か、無いわけ。 */
export type Val =
  | {
      v: number;
      unit: string;
      q: Quality;
      /** 出どころの名前（src/sourceTag.ts と同じ言葉）。 */
      src: string;
      /** 打ち切り（D-06・R2-03）：atLeast 以上（視程の約20km止め）・above より上・atMost 以下・below 未満。 */
      bound?: Bound;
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
  /** 変数の登録の id（shared/wpe/vars.ts：day.max・hour.visibility …）。単位・値の性質・時間の意味は登録が持つ（ER-02）。 */
  var: string;
  /** WeatherRow の欄（max・min・temp・rain …）。 */
  key: string;
  unit: string;
  grain: Grain;
  /** 取得の仕様の id（shared/wpe/vars.ts の SOURCES：jma.hourly …）。打ち切りの仕様と版はそこから（R2-01）。混ざる系列は書かない。 */
  source?: string;
  /** 観測・予報・推定（R2-01：変数ではなく系列の性質）。混ざるときは書かない。 */
  origin?: "obs" | "fc" | "est";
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
  /** 打ち切りの値なら、その向き（ER-03：根拠からも打ち切りを落とさない）。 */
  bound?: Bound;
}

/** 演算の結果：何が言えるか（claim の数）と、どの値からか。 */
export interface Finding {
  /** "standing.stats@1" */
  op: string;
  subject: { key: string; from: string; to: string; band?: string };
  /** 文に出してよい数（今の insights の facts に当たる）。 */
  claim: Record<string, number | string>;
  evidence: Evidence[];
  /** 計算から外した点（資料不足・無い・打ち切り・品質）。 */
  excluded: { t: string; why: string }[];
  /** 実際に使ったパラメータ（登録の値に呼ぶ側の上書きを重ねたもの。ER-07：同じ演算でも 7日と 30日では意味が違う）。 */
  params: Record<string, number>;
  /** 使った変数と、系列の取得の仕様とその版（ER-05・ER-07・R2-01）。取得元の混ざる系列は source を持たない。 */
  var: { id: string; source?: { id: string; spec: number }; origin?: Series["origin"] };
  /** 使った値の品質ごとの数（ER-12：準正常をいくつ使ったか）。 */
  quality: Partial<Record<Quality, number>>;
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

/**
 * 組み合わせの結果（ER-08、第2回 R2-09）：登録した演算の Finding をいくつか合わせて言えること。根拠は parts の Finding が持つ。
 * 汎用の実行の仕組みは作らない（③）：組み合わせは shared/wpe/recipes.ts に1つずつ書き、uses に使う演算の名前を持つ。
 */
export interface Combined {
  /** "recipe.wetCool@2" */
  recipe: string;
  claim: Record<string, number | string>;
  /** 条件ごとの、成り立った・成り立たなかった理由。actual は比べた数（時間の重なりのように数でない条件は null）。 */
  reasons: { what: string; actual: number | null; need: string; ok: boolean }[];
  /** 材料ごとの現象の区間（始まり・終わり、ISO の時刻）。先行・遅行・包含を後で足すための物（承認の注意③）。 */
  spans: Record<string, { start: string; end: string }>;
  /** 使った演算の結果（材料の名前 → Finding）。 */
  parts: Record<string, Finding>;
  params: Record<string, number>;
}

/** 組み合わせの答え：成り立つ・成り立たない（理由つき）か、判定できない（どの材料のデータが足りないか）。 */
export type CombinedOutcome =
  | { state: "match" | "no"; combined: Combined }
  | { state: "unknown"; part: string; short: Shortage; excluded: Finding["excluded"] };
