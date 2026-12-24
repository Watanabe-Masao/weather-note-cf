// 空気質の 1 日の値（時間の数・平均・最大）の正本（WPE M6 Phase 7 P1a、集計の契約 設計 第3版 K2・K3）。
// 画面の 3 つ（shared/claims/airSummary.ts の airDay・measuredMean、airBreakdown の dayStats）と、ふだんの物差し（airUsual の dayValue）が、
// ここだけを呼ぶ。Worker の比較の空気（worker/src/airForecast.ts の airDaysOf、P1b）も同じ関数を呼ぶ（データの層なので、集計の公開入口は通さない）。
// 要る時間は用途ごとに AIR_DAY_HOURS（P1c-2、集計の契約 Q5）。最大の同点は、時刻を渡せば早い時刻（P1c-2、12/9 渡辺さん）。

/**
 * 1 日平均・1 日の最大を「その日の値」と言うのに要る時間の数（集計の契約 Q5、12/9）。
 * - measuredDone：介良局の実測（環境省の大気の測定）は、終わった日で延べ 20 時間以上（環境省の告示：1日の測定時間が延べ 20 時間以上を有効）。今日（途中）は日平均と言わない。
 * - cams：CAMS（モデルの値・予測）は 24 時間（欠けた時間を 1 時間ごとの値で埋めないので、1 日分そろったときだけ）。
 * - usual：ふだんの物差し（ここ 30 日の日の値）は 20 時間（shared/airUsual.ts の DAY_MIN_HOURS）。
 */
export const AIR_DAY_HOURS = { measuredDone: 20, cams: 24, usual: 20 } as const;

export interface AirDayStats {
  /** 値のあった時間の数（null・NaN・Infinity は数えない）。 */
  n: number;
  /** 平均（値のあった時間だけで。要る時間に足りなければ null）。 */
  mean: number | null;
  /** 最大（要る時間に足りなければ null）。 */
  max: number | null;
  /** 最大の時間の、渡した並びの中の位置（同点は、時刻を渡せば早い時刻、渡さなければ並びの先。足りなければ -1）。 */
  maxAt: number;
}

const finite = (v: number | null | undefined): v is number => typeof v === "number" && Number.isFinite(v);

/**
 * 1 日の 1 時間値から、時間の数・平均・最大。`minHours` に満たなければ平均・最大は null（数は返す）。
 * 平均は並びの順に 0 から足して数で割る（移す前の 4 つの実装と同じ順で、同じ数になる）。
 * `hours`（並びと同じ長さの時刻）を渡すと、最大の同点は早い時刻にする（並び順に左右されない）。
 */
export function airDayStats(values: readonly (number | null | undefined)[], minHours = 0, hours?: readonly number[]): AirDayStats {
  let n = 0;
  let total = 0;
  let max: number | null = null;
  let maxAt = -1;
  values.forEach((v, i) => {
    if (!finite(v)) return;
    n += 1;
    total += v;
    if (max == null || v > max || (v === max && hours != null && hours[i] < hours[maxAt])) {
      max = v;
      maxAt = i;
    }
  });
  if (n === 0 || n < minHours) return { n, mean: null, max: null, maxAt: -1 };
  return { n, mean: total / n, max, maxAt };
}
