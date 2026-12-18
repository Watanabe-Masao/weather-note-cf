// 登録した演算の一覧（WPE Phase 1・V15-1-01／1-03／1-04）。ここに無い演算は使わない（試験が見張る：test/wpe/ops.test.ts）。
// 段 2・3（予定の型、A06）の演算も登録はできるが、画面からは呼ばない。
import { type Op, opName, run } from "./op";
import { hourMean, hourMedian } from "./ops/hour";
import { radiationMidday } from "./ops/radiation";
import { seriesFeatures } from "./ops/features";
import { tempChange } from "./ops/tempChange";
import { standingRank, standingStats } from "./ops/standing";
import { aggCount, aggMean, aggSum } from "./ops/agg";
import { aggStreak } from "./ops/streak";
import { aggExtreme } from "./ops/extreme";
import type { Outcome, Series } from "./types";

export const OPS: readonly Op<string>[] = [standingStats, standingRank, hourMean, hourMedian, seriesFeatures, tempChange, radiationMidday, aggMean, aggSum, aggCount, aggStreak, aggExtreme] as readonly Op<string>[];

/**
 * 名前で走らせる（V15-1-04）：画面・Worker・将来の MCP が、JSON で受け取った系列と名前（"standing.stats@1"）から同じ演算を呼ぶ入口。
 * 登録に無い名前は投げずに null（呼ぶ側が「その演算は無い」と返す）。
 * 内部の入口：型の合った系列だけを渡す。外（Worker の API・MCP）から来た JSON は、必ず shared/wpe/wire.ts の runRequest を通す（ER-09）。
 */
export function runNamed(name: string, s: Series, over: Record<string, number> = {}, band?: string): Outcome | null {
  const op = OPS.find((o) => opName(o) === name);
  return op ? run(op, s, over, band) : null;
}
