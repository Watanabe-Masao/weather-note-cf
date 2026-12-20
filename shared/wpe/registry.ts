// 登録した演算の一覧（WPE Phase 1・V15-1-01／1-03／1-04）。ここに無い演算は使わない（試験が見張る：test/wpe/ops.test.ts）。
// 段 2・3（予定の型、A06）の演算も登録はできるが、画面からは呼ばない。
// 登録の台帳（名前・版・段・名札・既定の値）は opCards.ts。ここは実行の中身の読み込み（R4-10）。入口の確かめ（gate）はここを読まない。
import { type Op, opName, run } from "./op";
import { hourMean, hourMedian } from "./ops/hour";
import { radiationMidday } from "./ops/radiation";
import { seriesFeatures } from "./ops/features";
import { tempChange } from "./ops/tempChange";
import { standingRank, standingStats } from "./ops/standing";
import { aggCount, aggMean, aggSum } from "./ops/agg";
import { aggStreak } from "./ops/streak";
import { aggExtreme } from "./ops/extreme";
import { dayDelta } from "./ops/dayDelta";
import { dayRun } from "./ops/dayRun";
import { checkUse, type UseAnswer, type UseRequest } from "./gate";
import type { Outcome, Series } from "./types";

export const OPS: readonly Op<string>[] = [standingStats, standingRank, hourMean, hourMedian, seriesFeatures, tempChange, radiationMidday, aggMean, aggSum, aggCount, aggStreak, aggExtreme, dayDelta, dayRun] as readonly Op<string>[];

/**
 * 名前で走らせる（V15-1-04）：画面・Worker・将来の MCP が、JSON で受け取った系列と名前（"standing.stats@1"）から同じ演算を呼ぶ入口。
 * 登録に無い名前は投げずに null（呼ぶ側が「その演算は無い」と返す）。
 * 内部の入口：型の合った系列だけを渡す。外（Worker の API・MCP）から来た JSON は、必ず shared/wpe/wire.ts の runRequest を通す（ER-09）。
 */
export function runNamed(name: string, s: Series, over: Record<string, number> = {}, band?: string): Outcome | null {
  const op = OPS.find((o) => opName(o) === name);
  return op ? run(op, s, over, band) : null;
}

/** 名前で演算を実行する公開の入口（gate.ts から移した：入口の確かめが実行の中身を読まないように、R4-10）：用途（入力から）・公開・段・依存を確かめてから走らせる。断ったら結果を返さない（気象の答えにしない）。 */
export function runPublic(
  name: string,
  s: Series,
  req: Pick<UseRequest, "dataUse" | "claimUse" | "fetchedAt" | "now">,
  over: Record<string, number> = {},
): { answer: UseAnswer; result?: Outcome } {
  const op = OPS.find((o) => opName(o) === name);
  if (!op) throw new Error(`登録に無い演算：${name}`);
  const answer = checkUse(name, { ...req, channel: "public", inputs: [s], params: { ...Object.fromEntries(Object.entries(op.params).map(([k, p]) => [k, p.value])), ...over } });
  if (!answer.ok) return { answer };
  return { answer, result: run(op, s, over) };
}
