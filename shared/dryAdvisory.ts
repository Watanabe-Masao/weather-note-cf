// 仮説「乾燥注意報は予想で出るので、実際の値から計算した線（shared/dryAir.ts）と合わない日がある」の確かめ（2026-12-29 渡辺さん
// 「当時の予報のデータが存在しないのであくまで仮説として、これからの注意報をマークしておきましょう」）。
// 高知市に乾燥注意報が出ていた日ごとに、気象庁が予想した湿度と実際の湿度を並べて残す（worker/src/dryAdvisoryWatch.ts）。
// 合格の線は、1 日も溜まらないうちに決めた。あとから変えない（変えるなら別の仮説にして、決めた日を書く）。
import { DRY_LINES } from "./dryAir";

export const DRY_ADVISORY_FROM = "2026-12-29";
/** 支持：実際は届かなかった日が minDays 以上たまり、そのうち予想が線に届いていた割合が minShare 以上。届かなければ「支持されない」。 */
export const DRY_ADVISORY_PASS = { minDays: 20, minShare: 0.8 } as const;

export interface DryAdvisoryDay {
  date: string;
  /** 予想の実効湿度・最小湿度（%）と、その発表の時刻。電文に値が無ければ null。 */
  expected: { effective: number; minimum: number; issuedAt: string } | null;
  /** 実際の実効湿度・最小湿度（%）。まだ出ていなければ null。 */
  actual: { effective: number; minimum: number } | null;
}
export interface DryAdvisorySummary {
  from: string;
  pass: typeof DRY_ADVISORY_PASS;
  /** 線（管理者ページは、式の側を読まずにこれを出す）。 */
  lines: { effective: number; minimum: number };
  status: "waiting" | "checking" | "supported" | "unsupported";
  /** 注意報の出ていた日・実際も線に届いた日・届かなかった日。まだ実際の値の無い日は days だけに入る。 */
  days: number;
  reached: number;
  missed: number;
  /** 届かなかった日のうち、予想は線に届いていた日と、予想の値が電文に無かった日。 */
  expectedOnly: number;
  unknown: number;
  latest: DryAdvisoryDay | null;
}

const within = (v: { effective: number; minimum: number }) => v.minimum <= DRY_LINES.minimum && v.effective <= DRY_LINES.effective;

/** days は日付の順。予想の値が無い日は、割合の分母に入れない。 */
export function dryAdvisorySummary(days: readonly DryAdvisoryDay[]): DryAdvisorySummary {
  const seen = days.filter((d) => d.actual !== null);
  const missed = seen.filter((d) => !within(d.actual!));
  const known = missed.filter((d) => d.expected !== null);
  const expectedOnly = known.filter((d) => within(d.expected!)).length;
  const P = DRY_ADVISORY_PASS;
  const status = days.length === 0 ? "waiting" : known.length < P.minDays ? "checking" : expectedOnly / known.length >= P.minShare ? "supported" : "unsupported";
  return { from: DRY_ADVISORY_FROM, pass: P, lines: { effective: DRY_LINES.effective, minimum: DRY_LINES.minimum }, status, days: days.length, reached: seen.length - missed.length, missed: missed.length, expectedOnly, unknown: missed.length - known.length, latest: days.at(-1) ?? null };
}
