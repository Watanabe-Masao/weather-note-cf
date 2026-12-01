// 登録した演算の一覧（WPE Phase 1・V15-1-01／1-03）。ここに無い演算は使わない（試験が見張る：test/wpe/ops.test.ts）。
// 段 2・3（予定の型、A06）の演算も登録はできるが、画面からは呼ばない。
import type { Op } from "./op";
import { hourMean, hourMedian } from "./ops/hour";
import { standingRank, standingStats } from "./ops/standing";

export const OPS: readonly Op<string>[] = [standingStats, standingRank, hourMean, hourMedian] as readonly Op<string>[];
