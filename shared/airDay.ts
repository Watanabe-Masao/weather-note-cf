// 空気質の 1 日の値（時間の数・平均・最大）の正本（WPE M6 Phase 7 P1a、集計の契約 設計 第3版 K2・K3）。
// 画面の 3 つ（airSummary の airDay・measuredMean、airBreakdown の dayStats）と、ふだんの物差し（airUsual の dayValue）が、
// ここだけを呼ぶ。Worker の比較の空気（worker/src/airForecast.ts の airDaysOf、P1b）も同じ関数を呼ぶ（データの層なので、集計の公開入口は通さない）。
// P1a は移すだけ：結果は今のまま（要る時間の数は呼ぶ側が渡す。今は 0 か 20）。要る時間を用途ごとに決め直すのは P1c。

export interface AirDayStats {
  /** 値のあった時間の数（null・NaN・Infinity は数えない）。 */
  n: number;
  /** 平均（値のあった時間だけで。要る時間に足りなければ null）。 */
  mean: number | null;
  /** 最大（要る時間に足りなければ null）。 */
  max: number | null;
  /** 最大の時間の、渡した並びの中の位置（同点は並びの先。足りなければ -1）。 */
  maxAt: number;
}

const finite = (v: number | null | undefined): v is number => typeof v === "number" && Number.isFinite(v);

/**
 * 1 日の 1 時間値から、時間の数・平均・最大。`minHours` に満たなければ平均・最大は null（数は返す）。
 * 平均は並びの順に 0 から足して数で割る（今の 4 つの実装と同じ順で、同じ数になる）。
 */
export function airDayStats(values: readonly (number | null | undefined)[], minHours = 0): AirDayStats {
  let n = 0;
  let total = 0;
  let max: number | null = null;
  let maxAt = -1;
  values.forEach((v, i) => {
    if (!finite(v)) return;
    n += 1;
    total += v;
    if (max == null || v > max) {
      max = v;
      maxAt = i;
    }
  });
  if (n === 0 || n < minHours) return { n, mean: null, max: null, maxAt: -1 };
  return { n, mean: total / n, max, maxAt };
}
