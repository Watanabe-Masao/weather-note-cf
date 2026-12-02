// 比べる基準（Reference）の登録（外部レビュー 12/1 ER-10・第2回 R2-10、段階4、2026-12-02）。
// 「基準をどう決めるか（定義）」と「その日々で実際に何になったか（結果）」を分ける。
//   定義（ReferenceDef）：id と版・出どころ・期間・重み・採用する年の条件・まとめ方・表示の桁・外す日。ここに1つだけ書き、計算はここから読む。
//   結果（ReferenceResult）：使った定義の名前（id@版）・比べた日・採用した年と重み・外した年とそのわけ・値と幅。
// 版を上げる基準（docs/engineering-principles.md）：定義の中身（重み・期間・条件・まとめ方・桁）が変われば上げる。
// 定義が同じで結果が変わる直し（計算の誤りの直し）も上げる。試験（test/wpe/reference.test.ts）が、定義と決まった材料での結果を記録と比べる。
//
// まだ登録しない物：前年・直近30日（画面で基準として使っていない。使うときに足す）。

export interface ReferenceDef {
  id: string;
  version: number;
  label: string;
  /** 誰の基準か（気象庁の公式の統計か、Weather Note の自前の計算か）。画面で区別して書く。 */
  provider: "JMA" | "WeatherNote";
  /** 期間の決め方（固定の統計期間か、見る日から数えて動くか）。 */
  period: { kind: "fixed"; from: number; to: number } | { kind: "rolling"; years: number };
  /** 年の重み（rolling だけ。[去年, 2年前, …]）。 */
  weights?: readonly number[];
  /** 採用する年がこれに満たなければ出さない。 */
  minYears?: number;
  /** 項目ごとのまとめ方と表示の桁。 */
  items: Readonly<Record<string, { agg: "mean" | "sum" | "day"; digits: number }>>;
  /** 比べる日・採用する年の条件（言葉）。結果の excluded の why はこの言葉のどれか。 */
  rules: readonly string[];
  /** どこで使うか（画面の面）。 */
  usedIn: readonly string[];
  /** 計算のコード。 */
  code: string;
}

export const referenceName = (d: Pick<ReferenceDef, "id" | "version">) => `${d.id}@${d.version}`;

/** 外したわけ（採用する年の条件）。 */
export const EXCLUDE = {
  noRow: "日の行が無い",
  forecast: "予報の日がある（実績でない）",
  insufficient: "資料不足の日がある（DS-10）",
  noValue: "値が無い日がある",
  tooFew: "採用した年が足りない",
} as const;
export type ExcludeWhy = (typeof EXCLUDE)[keyof typeof EXCLUDE];

export const REF_RECENT5: ReferenceDef = {
  id: "ref.recent5",
  version: 1,
  label: "ここ5年（過去5年の同じ日々の加重平均。Weather Note の計算）",
  provider: "WeatherNote",
  period: { kind: "rolling", years: 5 },
  // 去年 4・2年前 4・3年前 3・4年前 2・5年前 2（12/1 渡辺さん、調査 #678）。重みは詰め直さず、採用した年の重みの和で割る。
  weights: [4, 4, 3, 2, 2],
  minYears: 3,
  items: { temp: { agg: "mean", digits: 1 }, rain: { agg: "sum", digits: 0 }, sun: { agg: "sum", digits: 0 } },
  rules: [
    "比べる日は終わった日だけ（今日・先の日は入れない）",
    "2/29 は比べる日から外す（どの年にも同じ月日がある日だけ）",
    "項目ごとに、比べる日が全部そろった年だけを使う（日の行があり、実績で、値があり、資料不足でない）。0 はそろった値",
    "見ている年の側が1日でも欠ければ、その項目の差は出さない",
    "差と幅の言葉は、項目ごとの表示の桁で丸めてから。幅の端ちょうどは中",
  ],
  usedIn: ["月の概要", "年の概要", "管理者の AI のふりかえり"],
  code: "shared/recent.ts",
};

export const REF_NORMALS: ReferenceDef = {
  id: "ref.normals",
  version: 1,
  label: "平年値（気象庁、日ごとの値）",
  provider: "JMA",
  period: { kind: "fixed", from: 1991, to: 2020 },
  items: { temp: { agg: "day", digits: 1 }, max: { agg: "day", digits: 1 }, min: { agg: "day", digits: 1 }, rain: { agg: "day", digits: 1 }, sun: { agg: "day", digits: 1 } },
  rules: [
    "気象庁の「平年値（日ごとの値）」をそのまま読む（自前で計算しない）",
    "読めない物は推測しない：列の見出しが見つからない・日の数が月と合わない月は入れない",
    "使うのは統計の面（気温の立ち位置、DS-11）だけ。月・年の概要の基準には使わない（DS-12）",
  ],
  usedIn: ["気温の立ち位置（統計）"],
  code: "shared/normals.ts",
};

export const REFERENCES: readonly ReferenceDef[] = [REF_RECENT5, REF_NORMALS];

/** 比べた年1つ（採用・不採用）。 */
export interface ReferenceYear {
  /** 1＝去年。 */
  k: number;
  w: number;
  v: number | null;
  /** 採用しなかったわけ（採用した年には無い）。 */
  why?: ExcludeWhy;
}

/** 基準の結果（定義と分けて、どの定義で何になったかを持つ）。 */
export interface ReferenceResult {
  /** 使った定義（"ref.recent5@1"）。 */
  ref: string;
  key: string;
  /** 比べた日。 */
  days: readonly string[];
  /** 基準の値（採用した年の加重平均）。出せなければ null。 */
  v: number | null;
  lo: number | null;
  hi: number | null;
  /** 採用した年の重みの和（分母）。 */
  sw: number;
  years: readonly ReferenceYear[];
  /** 出せなかったわけ（v が null のとき）。 */
  why?: ExcludeWhy;
}
