// 比べる基準（Reference）の登録（外部レビュー 12/1 ER-10・第2回 R2-10、段階4、2026-12-02）。
// 「基準をどう決めるか（定義）」と「その日々で実際に何になったか（結果）」を分ける。
//   定義（ReferenceDef）：id と版・出どころ・期間・重み・採用する年の条件・まとめ方・表示の桁・外す日。ここに1つだけ書き、計算はここから読む。
//   結果（ReferenceResult）：使った定義の名前（id@版）・比べた日・採用した年と重み・外した年とそのわけ・値と幅。
// 第5回 R5-03：採用の条件も、言葉（rules）だけでなく機械で読める形（selection）で持ち、計算はそこから読む。
//   汎用の実行の仕組みは作らない：計算は固定の関数（shared/recent.ts）のまま、定義と動きが合うことを試験で確かめる。
//   validateReference が、期間の年の数と重みの数・最低の年の数・まとめ方の対応を確かめ、合わなければ計算の前に断る。
// 第5回 R5-04：「予報でない」ではなく「観測実績である」値だけを採る（種別・出どころ・欄ごとの出どころを見る）。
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
  period: { kind: "fixed"; from: number; to: number } | { kind: "rolling"; years: number } | { kind: "daysBefore"; windows: readonly number[] };
  /** 年の重み（rolling だけ。[去年, 2年前, …]）。 */
  weights?: readonly number[];
  /** 採用する年がこれに満たなければ出さない。 */
  minYears?: number;
  /** 採用の条件（機械で読む形。rolling の基準だけ）。言葉の rules と同じことを書く。 */
  selection?: ReferenceSelection;
  /** 項目ごとのまとめ方と表示の桁。 */
  /**
   * perDay（合計だけ）：日数の違う年が混ざる期間で、言葉と差を「見ている年の日数に直した値」で決める（暦の決まり 段 3c、設計審査 L-05）。
   * "feb-and-early-year"：2 月の中の日々、または 1/1 から 3/31 までの日々（高知で、1 日ぶんが前年差のふだんの揺れの 1 割を超えた期間。research/calendar）。
   */
  items: Readonly<Record<string, { agg: "mean" | "sum" | "median" | "day"; digits: number; perDay?: "feb-and-early-year" }>>;
  /** 時刻ごとの値を作る条件（daysBefore の基準だけ）：その時刻に値のある日が、窓の日数の minShare 以上かつ minCount 以上。 */
  perHour?: { minShare: number; minCount: number };
  /** 比べる日・採用する年の条件（言葉）。結果の excluded の why はこの言葉のどれか。 */
  rules: readonly string[];
  /** どこで使うか（画面の面）。 */
  usedIn: readonly string[];
  /** 計算のコード。 */
  code: string;
}

/** 採用の条件（第5回 R5-03・R5-04）。 */
export interface ReferenceSelection {
  /** 終わった日だけ（今日・先の日は入れない）。 */
  completedDaysOnly: boolean;
  /**
   * 2/29 の扱い（暦の決まり、shared/calendar.ts の RecentLeap）。"calendar"：とびの無い日々は暦の箱どうし（各年の同じ期間の暦の日すべて。
   * 2/29 も入る）、とびのある日々は 1 日ずつで 2/29 を外す。"exclude"：2/29 を比べる日から外す（@2 まで）。
   */
  leapDay: "calendar" | "exclude";
  /** 観測実績として採る値。 */
  accept: {
    /** 行の種別（"actual" だけ。予報・種別の無い行は採らない）。 */
    types: readonly string[];
    /** 行の出どころ（観測の出どころだけ。推定・モデル・補間・出どころの分からない物は採らない）。 */
    providers: readonly string[];
    /** 出どころの書かれていない実績の行の扱い（互換の決まり）。"actual-compat"：種別が実績なら採る。 */
    noProvider: "actual-compat" | "exclude";
    /** 欄ごとの出どころ（row.origin）がある値は、これだけ採る（予報で補った欄を採らない）。 */
    fieldOrigins: readonly string[];
  };
  /** 資料不足（DS-10）の値。 */
  insufficient: "exclude" | "include";
  /** 年を採る条件：比べる日が全部そろった年だけ（今はこれだけ）。 */
  completeness: "all-days";
  /** 欠けた年の重み：詰め直さず、採用した年の重みの和で割る（今はこれだけ）。 */
  missingYearWeights: "preserve";
}

/** 定義どうしの整合（第5回 R5-03）。合わない所の言葉の並び（空ならよい）。計算の前に呼ぶ。 */
export function referenceProblems(d: ReferenceDef): string[] {
  const bad: string[] = [];
  if (d.period.kind === "rolling") {
    if (d.weights?.length !== d.period.years) bad.push(`${d.id}：重みの数 ${d.weights?.length ?? 0} が期間の年の数 ${d.period.years} と違う`);
    if (!(d.minYears && d.minYears >= 1 && d.minYears <= d.period.years)) bad.push(`${d.id}：最低の年の数 ${d.minYears} が 1〜${d.period.years} に無い`);
    if (!d.selection) bad.push(`${d.id}：採用の条件（selection）が無い`);
    for (const [k, it] of Object.entries(d.items)) if (it.agg !== "mean" && it.agg !== "sum") bad.push(`${d.id}：${k} のまとめ方 ${it.agg} は、年ごとの値に使えない（mean か sum）`);
    if (d.weights?.some((w) => !(Number.isFinite(w) && w > 0))) bad.push(`${d.id}：重みは正の数`);
  } else if (d.period.kind === "daysBefore") {
    const w = d.period.windows;
    if (!w.length || w.some((x, i) => !(Number.isInteger(x) && x >= 1) || (i > 0 && x <= w[i - 1]))) bad.push(`${d.id}：窓の日数は 1 以上の整数を小さい順に`);
    if (!d.perHour || !(d.perHour.minShare > 0 && d.perHour.minShare <= 1) || !(Number.isInteger(d.perHour.minCount) && d.perHour.minCount >= 1)) bad.push(`${d.id}：時刻ごとの条件（perHour）が無いか、範囲の外`);
    if (!d.items["*"]) bad.push(`${d.id}：既定のまとめ方（items の "*"）が無い`);
    for (const [k, it] of Object.entries(d.items)) if (it.agg !== "mean" && it.agg !== "median") bad.push(`${d.id}：${k} のまとめ方 ${it.agg} は、時刻ごとの値に使えない（mean か median）`);
    if (d.weights) bad.push(`${d.id}：日の窓の基準に重みは書かない`);
  } else if (d.weights) bad.push(`${d.id}：固定の期間の基準に重みは書かない`);
  return bad;
}

export function assertReference(d: ReferenceDef): void {
  const bad = referenceProblems(d);
  if (bad.length) throw new Error(`基準の定義が合わない：${bad.join("／")}`);
}

export const referenceName = (d: Pick<ReferenceDef, "id" | "version">) => `${d.id}@${d.version}`;

/** 外したわけ（採用する年の条件）。 */
export const EXCLUDE = {
  noRow: "日の行が無い",
  forecast: "予報の日がある（実績でない）",
  insufficient: "資料不足の日がある（DS-10）",
  noValue: "値が無い日がある",
  unknownType: "種別の分からない日がある",
  notObserved: "観測実績でない値の日がある（推定・モデル・補間・出どころの分からない物）",
  lent: "予報で補った値の日がある",
  tooFew: "採用した年が足りない",
} as const;
export type ExcludeWhy = (typeof EXCLUDE)[keyof typeof EXCLUDE];

export const REF_RECENT5: ReferenceDef = {
  id: "ref.recent5",
  // 版 2（第5回 R5-03・R5-04）：採用の条件を機械で読む形にし、観測実績の値だけを採る（種別・出どころ・欄ごとの出どころ）。
  // 版 3（12/10 渡辺さん「記録は暦で、季節は連続で」、暦の決まり 段 3・設計審査 L-02・L-07）：月・年まるごと（とびの無い日々）は、
  // 各年の同じ期間の暦の日すべてで比べる（2/29 を外さない。366 日の年と 365 日の年が混ざってよい）。
  // 版 4（暦の決まり 段 3c、設計審査 L-05）：日照は、2 月と 1〜3 月の途中までの期間で、日数の違う年の合計を見ている年の日数に直してから比べる
  // （言葉を決める数を 1 つに：合計 × 見ている年の日数 ÷ その年の日数）。
  version: 4,
  label: "ここ5年（過去5年の同じ日々の加重平均。Weather Note の計算）",
  provider: "WeatherNote",
  period: { kind: "rolling", years: 5 },
  // 去年 4・2年前 4・3年前 3・4年前 2・5年前 2（12/1 渡辺さん、調査 #678）。重みは詰め直さず、採用した年の重みの和で割る。
  weights: [4, 4, 3, 2, 2],
  minYears: 3,
  selection: {
    completedDaysOnly: true,
    leapDay: "calendar",
    accept: {
      types: ["actual"],
      // 気象庁の日別値（確定・暫定）・アメダス。ほかの出どころ（Open-Meteo・推定 …）は採らない
      providers: ["JMA", "JMA-amedas", "JMA-recent"],
      // 実績の行を作る所はどれも provider を書く（worker/src/jma-tables.ts・amedas.ts）。書いていない古い行は、種別が実績なら採る
      noProvider: "actual-compat",
      // 欄ごとに予報から補った値（src/data/authority.ts の origin）は採らない
      fieldOrigins: ["jma-fixed", "jma", "amedas"],
    },
    insufficient: "exclude",
    completeness: "all-days",
    missingYearWeights: "preserve",
  },
  items: { temp: { agg: "mean", digits: 1 }, rain: { agg: "sum", digits: 0 }, sun: { agg: "sum", digits: 0, perDay: "feb-and-early-year" } },
  rules: [
    "比べる日は終わった日だけ（今日・先の日は入れない）",
    "期間（とびの無い日々）は、各年の同じ期間の暦の日すべてで比べる（2/29 のある年は入る。日数が違ってよい）。選んだ日々（とびのある日々）は 1 日ずつ同じ月日で、2/29 は相手の無い年があるので外す",
    "日照は、2 月の中の日々と 1/1〜3/31 までの日々で日数の違う年があれば、その年の合計を見ている年の日数に直してから比べる（合計 × 見ている年の日数 ÷ その年の日数。ⓘ の表も直した値）",
    "観測実績の値だけを使う：種別が実績で、出どころが気象庁の観測（日別値・アメダス）。予報・推定・モデル・補間・予報で補った欄・種別の分からない行は使わない",
    "項目ごとに、比べる日が全部そろった年だけを使う（日の行があり、観測実績で、値があり、資料不足でない）。0 はそろった値",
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

/** 「手前の平均」の窓（1週・2週・1か月）。画面の切り替え（src/hourAverage.ts）もここを読む。 */
export const SAME_HOUR_WINDOWS = [7, 14, 30] as const;

/**
 * 同じ時刻の、手前の日々（Phase 2・V15-2-03、12/2）：その日を含まない、前の N 日の同じ時刻の値をまとめる。
 * 時刻ごとの12時の比べ（src/ui/HourCompare.tsx の「手前の平均」）が使う。視程は 20km で止まる値なので中央値（11/22 渡辺さん）。
 */
export const REF_SAME_HOUR: ReferenceDef = {
  id: "ref.sameHourBefore",
  version: 1,
  label: "同じ時刻の手前の日々（その日を含まない、前の 7・14・30 日。Weather Note の計算）",
  provider: "WeatherNote",
  period: { kind: "daysBefore", windows: SAME_HOUR_WINDOWS },
  perHour: { minShare: 0.5, minCount: 2 },
  items: { "*": { agg: "mean", digits: 1 }, visibility: { agg: "median", digits: 1 } },
  rules: [
    "その日を含まない、前の N 日（1週・2週・1か月）",
    "今日から先の日は入れない（測った値だけ）。だから予報の日を見るときは日数が減り、何日分かを言う",
    "その時刻に値のある日が、窓の日数の半分以上かつ2日以上のときだけ値を出す（数日で全体を代表させない）",
    "視程は中央値（20km で止まる値。20 は「20km 以上」のまま）。ほかは平均",
  ],
  usedIn: ["時刻ごとの比べ（手前の平均）"],
  code: "src/hourAverage.ts",
};

export const REFERENCES: readonly ReferenceDef[] = [REF_RECENT5, REF_NORMALS, REF_SAME_HOUR];
// WPE の演算だけが使う基準（ref.tempRiseNormal）は、表と同じ shared/wpe/tempNormals.ts に置く（画面から届く reference.ts に置かない：画面は使わず、公開もしていないため）。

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
