// 演算の登録の台帳（12/18 外部レビュー R4-10・渡辺さん「演算の登録と読み込みを分ける。台帳は一つ」）。
// 登録（名前・版・段・名札・使う演算・既定のパラメータ）はここ 1 か所。入口の確かめ（gate・assets）と由来（provenance）は、ここだけを読む。
// 実行の中身（enough・compute）の読み込みは別：registry.ts の OPS が全部の演算を持ち、集計の入口・Worker・試験が読む。
//   load "first"：最初の画面（雨と冷え込み・気温の立ち位置など）が呼ぶ演算。中身ごとここで読む（どうせ最初の JS に入る）。
//   load "later"：後から読む画面（月・年のふり返りなど）だけが呼ぶ演算。ここには登録だけを書き、中身は読まない。
//     そのため、演算を足しても、最初の画面が呼ばない限り最初の JS は増えない。
// 書いた登録と実行の中身がずれないことは、試験（test/wpe/opCards.test.ts）が 1 つずつ照らす（名前の並び・版・段・名札・使う演算・既定の値）。
import { PERIOD_DAYS } from "./needed";
import type { Op } from "./op";
import { seriesFeatures } from "./ops/features";
import { hourMean, hourMedian } from "./ops/hour";
import { radiationMidday } from "./ops/radiation";
import { standingRank, standingStats } from "./ops/standing";
import { tempChange } from "./ops/tempChange";

/** 1 つの演算の登録（実行の中身は持たない）。 */
export interface OpCard extends Pick<Op<string>, "id" | "version" | "stage" | "label" | "uses"> {
  /** 既定のパラメータの値（登録の値。上書きの確かめと、由来の「実効のパラメータ」が読む）。 */
  params: Readonly<Record<string, { value: number }>>;
  load: "first" | "later";
}

/** 実行の中身から登録を作る（最初の画面の演算と、試験の照らしが使う）。 */
export const cardOf = (o: Op<string>, load: OpCard["load"]): OpCard => ({
  id: o.id,
  version: o.version,
  stage: o.stage,
  label: o.label,
  ...(o.uses ? { uses: o.uses } : {}),
  params: Object.fromEntries(Object.entries(o.params).map(([k, p]) => [k, { value: p.value }])),
  load,
});

const FIRST: readonly Op<string>[] = [standingStats, standingRank, hourMean, hourMedian, seriesFeatures, tempChange, radiationMidday] as readonly Op<string>[];

const DAYS = { maxMissingShare: { value: PERIOD_DAYS.maxMissingShare }, minDays: { value: PERIOD_DAYS.minDays } };

/** 登録したすべての演算（並びは registry.ts の OPS と同じ）。 */
export const OP_CARDS: readonly OpCard[] = [
  ...FIRST.map((o) => cardOf(o, "first")),
  { id: "agg.mean", version: 1, stage: 1, label: "期間の平均", params: DAYS, load: "later" },
  { id: "agg.sum", version: 1, stage: 1, label: "期間の合計", params: {}, load: "later" },
  { id: "agg.count", version: 2, stage: 1, label: "線を満たす日の数", params: { value: { value: 1 }, below: { value: 0 } }, load: "later" },
  { id: "agg.streak", version: 1, stage: 1, label: "続いた日の数", params: { atLeast: { value: 1 }, meets: { value: 0 } }, load: "later" },
  { id: "agg.extreme", version: 2, stage: 1, label: "いちばん低い・高い値", params: { lowest: { value: 1 } }, load: "later" },
  { id: "day.delta", version: 1, stage: 1, label: "前の日との差", params: {}, load: "later" },
  { id: "day.run", version: 1, stage: 1, label: "前の日より下がった（上がった）日の続き", uses: ["day.delta@1"], params: { up: { value: 0 } }, load: "later" },
];
