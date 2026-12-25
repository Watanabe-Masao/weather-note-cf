// 状態：日数の割合（12/20 型×要素の表の「数え・割合・最多」の 2 つ目、12/21 外部レビュー：割合は演算にせず、数えの答えから決める）。
// 言葉は shared/words/share.ts で、ここが決めた名前だけを読む。
// 材料は agg.count の答え（n・unknownDays・expected・used）だけ。新しい集計はしない（数えと割合が別の日を数えないため）。
// 分母は 2 つあり、混ぜない：
// - 確かめられた日の中の割合 = n ÷ used（判定できた日だけ）
// - 期間全体の割合 = n ÷ expected 〜 (n + unknownDays) ÷ expected（記録の無い日が全部その日だったときまでの幅）
import { roundJma } from "../numbers";

/** 「N日に1日」と言ってよい線（ここだけで変える。12/22 渡辺さんが文の例を見て OK）。期間が minDays 日以上、日数が minN 日以上、割合が maxShare 以下。 */
export const SHARE_LINE = { minDays: 30, minN: 3, maxShare: 0.25 } as const;

/** 数えの答え（aggregateOf の agg.count の claim と同じ形）。 */
export interface CountClaim {
  n: number;
  unknownDays: number;
  expected: number;
  used: number;
}

export interface ShareInput {
  /** 数えの意味（例 period.rain10Days）。文の主語は言葉の側が引く。 */
  meaning: string;
  where: string;
  /** 期間（予定の日の初めと終わり）。 */
  from: string;
  to: string;
  count: CountClaim;
  /** 使った日のうち確定前（速報）の日。 */
  provisional: readonly string[];
}

export interface ShareNow {
  /** 数えの答えが整っているか（used + unknownDays = expected、0 ≤ n ≤ used）。 */
  sane: boolean;
  /** 記録の無い日：無い・一部・確かめられた日が 1 日も無い。 */
  gaps: "none" | "some" | "all";
  /** 数えた日があるか。 */
  hits: "some" | "none";
  /** 期間が SHARE_LINE.minDays 日以上か。 */
  span: "long" | "short";
  /** 「N日に1日」と言ってよいほど、日数があって割合が小さいか。 */
  rate: "rare" | "often";
  /** 「k日に1日」の k。even は、期間の日数が割り切れるか（割り切れなければ、いちばん近い整数）。0 日なら null。 */
  every: { k: number; even: boolean } | null;
}
export type ShareState = ShareInput & { readonly now: ShareNow };

/** 2 つの分母の割合。確かめられた日が 0 なら among は null。 */
export function shareOf(c: CountClaim): { among: number | null; whole: { lo: number; hi: number } } {
  return { among: c.used ? c.n / c.used : null, whole: { lo: c.n / c.expected, hi: (c.n + c.unknownDays) / c.expected } };
}

/** 数えの答えに、言い分けに要る名前を添える。 */
export function shareStateOf(i: ShareInput): ShareState {
  const { n, unknownDays, expected, used } = i.count;
  return {
    ...i,
    now: {
      sane: expected >= 1 && unknownDays >= 0 && used + unknownDays === expected && n >= 0 && n <= used,
      gaps: unknownDays === 0 ? "none" : used >= 1 ? "some" : "all",
      hits: n >= 1 ? "some" : "none",
      span: expected >= SHARE_LINE.minDays ? "long" : "short",
      rate: n >= SHARE_LINE.minN && n / expected <= SHARE_LINE.maxShare ? "rare" : "often",
      every: n >= 1 ? { k: roundJma(expected / n, 0), even: expected % n === 0 } : null,
    },
  };
}
