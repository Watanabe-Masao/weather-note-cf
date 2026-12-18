// WPE の共通の型（Phase 1・V15-1-01、2026-12-01。案は Project の「claude/WPE/Phase1_型の案.md」）。
// 画面と Worker の両方から使う。JSON で往復できる形だけ（日付は文字列、関数・Map・undefined を値に入れない）。
// 文は持たない：結果は数と根拠だけで、言葉は画面の側で作る。値が無いときは投げずに「無いわけ」を返す。
import type { NoValueWhy } from "../types";
import type { Quality } from "../types";
import type { SeriesBand } from "./bands";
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
      /** 気象庁の疑問値（元の文字に #）。品質とは別の印（2026-12-03 案A）。使うかは演算ごと（Op.doubtful、WPE Phase 3 レビュー R3-05）。 */
      doubt?: true;
      /**
       * 値の保証（12/18 外部レビュー R4-01 の恒久）：本当の値に対して、この値が下限（lower：本当はこれ以上）か上限（upper：これ以下）か。
       * 無ければ確定の値。今は 0 時の締めの前の速報の最高・最低だけ（shared/closing.ts、日の系列 seriesOfDayRows が付ける）。
       * 品質（q）とは別の軸で、打ち切り（bound：計器の止め）とも別。読む演算が使い方を決める（読まない演算は値として使う）。
       */
      limit?: "lower" | "upper";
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
  /**
   * 対象の期間（第3回 R3-03）：[from, to)、ISO の時刻。時間の格子（shared/wpe/grid.ts）は、この期間にあるはずの区間を
   * 分母にカバレッジを数える（先頭・末尾の欠測も数える）。続いた時刻の演算（axis: time）は必ず持つ。
   */
  frame?: { from: string; to: string };
  /** 地点（気象台の番号など）。組み合わせは同じ地点の系列だけを合わせる（第3回 R3-10）。 */
  where?: string;
  /** t は日（"2026-11-10"）か時刻（ISO、日本時間）。古い順。時刻は値の対象区間の終わり（shared/wpe/vars.ts の stamp）。 */
  points: { t: string; val: Val }[];
  asOf?: AsOf;
  /** 時間の区切りで切った系列の印（shared/wpe/bands.ts、Phase 2・V15-2-02）。結果の subject.band になる。 */
  band?: SeriesBand;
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
  /** 値の保証（Val.limit）。根拠からも落とさない（R4-01 の恒久）。 */
  limit?: "lower" | "upper";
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
  /**
   * 主張に無い特徴量と、そのわけ（第3回 R3-07・08）：undefined＝定義されない（雨が無いので集中度が無い）、
   * insufficient＝データが足りず求められない（欠測があるので集中度を確かめられない）。
   */
  unknown?: Record<string, "undefined" | "insufficient">;
  /** 欠測があるため、本当の値はこれ以上かもしれない特徴量（下限。第3回 R3-07：確認できた分の数・時間・合計・最大）。 */
  lower?: string[];
  /** 欠測があるため、本当の値はこれ以下かもしれない特徴量（上限。第4回：以下の向きのピーク＝確かめた最小）。 */
  upper?: string[];
  /**
   * 欠測があるため、確かめた値からの推定にとどまる特徴量（第4回 R3-07 継続：平均・変動性・傾き・前後の差・時間の偏り）。
   * 欠測で向きまで変わり得るので、厳密な判定には使わない（パターンの条件は不明になる）。欠測が無ければ持たない（確定）。
   */
  estimated?: string[];
  /** 見つけた出来事（閾値を超えるまとまり）ごとの区間（第3回 R3-05・09：複合は出来事ごとに時間の関係を見る）。 */
  events?: EventSpan[];
}

/** 1つの出来事（閾値を超えるまとまり）。時刻は ISO、区間は [start, end)。 */
export interface EventSpan {
  start: string;
  end: string;
  /** 最初から最後までの幅（時間）。中の欠測・短い切れ目も含む。 */
  spanH: number;
  /** 超えたことが確かめられた時間（区間の値）か、確かめられた回数×刻み（瞬間の値）。 */
  hitH: number;
  /** 続けて超えたと確かめられるいちばん長い時間（区間の値のときだけ。瞬間の値は null）。 */
  continuousH: number | null;
  /** 続けて超えた観測のいちばん多い回数。 */
  runs: number;
  /** 中の欠測の時間。 */
  missingH: number;
}

/** 演算の答えの中身：主張だけか、主張と、無い特徴量・下限・出来事。 */
export type Computed = Finding["claim"] | { claim: Finding["claim"]; unknown?: Finding["unknown"]; lower?: string[]; upper?: string[]; estimated?: string[]; events?: EventSpan[]; __full: true };

/** 系列が足りないとき（今の src/core の engine と同じ形）。 */
export interface Shortage {
  have: number;
  need: number;
  of: string;
}

/** 演算の答え：結果か、足りないわけ。 */
export type Outcome = { finding: Finding } | { short: Shortage; excluded: Finding["excluded"] };

/**
 * 組み合わせの結果（ER-08、第2回 R2-09、第3回 R3-09）：登録した演算の Finding をいくつか合わせて言えること。根拠は parts の Finding が持つ。
 * 汎用の実行の仕組みは作らない（③）：組み合わせは shared/wpe/recipes.ts に1つずつ書き、uses に使う演算の名前を持つ。
 */
export interface Combined {
  /** "recipe.wetCool@3" */
  recipe: string;
  claim: Record<string, number | string>;
  /** 条件ごとの答え（true 成立・false 不成立・null 不明）と、比べた数。 */
  reasons: { what: string; actual: number | null; need: string; ok: boolean | null }[];
  /** 成り立った組み合わせの区間（材料ごと）。先行・遅行・包含を後で足すための物（承認の注意③）。 */
  spans: Record<string, { start: string; end: string }>;
  /** 雨の出来事ごとの区間と、気温・湿度の候補区間（第3回 R3-09）。 */
  events?: EventSpan[];
  candidates?: Record<string, { start: string; end: string }[]>;
  /** 使った演算の結果（材料の名前 → Finding）。 */
  parts: Record<string, Finding>;
  params: Record<string, number>;
}

/** 組み合わせの答え：成り立つ・成り立たない（理由つき）か、判定できない（データ不足の材料か、欠測で確かめられない条件）。 */
export type CombinedOutcome =
  | { state: "match" | "no"; combined: Combined }
  | { state: "unknown"; part: string; short: Shortage; excluded: Finding["excluded"]; combined?: Combined };
