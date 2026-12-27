// 今日のページの最高気温の札（12/19 渡辺さん「伝えたいことが主役」「流れの言葉を足す」）：伝えたいことは暖かさの流れ（昨日 → 今日 → 明日）。
// 一言は流れの言葉（shared/words/maxFlow.ts）。言えないとき（同じ・予報が外れた・値が無い）は明日と今日の言葉に落とす。
// 今日の観測が今日の予報を越えたあとは、明日と今日の言葉も言わない（古い予報との差になる、12/23 外部レビュー 必須 4）。
// 2 日ずつの言葉（今日 T 時までと昨日・昨日と一昨日、shared/words/maxNear.ts）は根拠の行に。どれも言葉の台帳を通った文だけで、言い換えない。
// 12/24 から：続きが言える日は、この札の代わりに Worker の続きの札（RunCard.tsx、中身は shared/claims/maxRunCard.ts）を出す。ここはそれ以外の日の札。
// 12/27 から：18 時の観測が届いたあとは、今日を予報でなく観測で比べる（shared/claims/maxEvening.ts、渡辺さん「案の形で直す」）。届くまで・言えないときは下の前からの形。
// 図の 3 点は、流れの言葉が読んだのと同じ比べの見せる値（nearView）から。
import { type MaxEvening, maxEveningOf } from "../../../shared/claims/maxEvening";
import { observedExtremes } from "../../../shared/claims/observedSoFar";
import { todayMaxHeld } from "../../../shared/claims/todayMaxHeld";
import { addDays } from "../../../shared/dates";
import type { Said } from "../../../shared/said";
import { MAX_EVENING, MAX_EVENING_AGAINST, MAX_EVENING_BY_ID, MAX_EVENING_GAP, MAX_EVENING_POINT } from "../../../shared/words/maxEvening";
import { MAX_FLOW_BY_ID, MAX_FLOW_IDS, maxSourceSaid } from "../../../shared/words/maxFlow";
import { MAX_NEAR_BY_ID } from "../../../shared/words/maxNear";
import { sayOneOf, type WordResult, type WordRule } from "../../../shared/words/rule";
import { maxPairsOf, nearView } from "../../../shared/x1/near";
import { maxFlowState, nearState } from "../../../shared/x1/state";
import type { WeatherStore } from "../../data/store";
import { x1InputOf } from "../../data/x1/input";
import type { FlowPoint } from "./nearCards";

const ids = (p: string) => ["higher", "lower", "same"].map((w) => `temp.max.${p}.${w}`);

export interface MaxCard {
  /** 一言（流れの言葉か、明日と今日の言葉）。 */
  say: string;
  /** 流れの言葉が成り立ったときだけ、昨日・今日・明日の 3 点。 */
  points: FlowPoint[] | null;
  /** 出どころの印。 */
  source: Said;
  /** 根拠の行（2 日ずつの言葉）。 */
  basis: string[];
}

const text = (r: WordResult) => (r.kind === "accepted" ? r.text : null);

/** 18 時の観測が届いたあとの札（今日の点も観測）。 */
function eveningCard(i: MaxEvening, today: string): MaxCard | null {
  const line = (rules: readonly WordRule<MaxEvening>[]) => text(sayOneOf(rules.map((r) => r.id), MAX_EVENING_BY_ID, i, { baseDate: today }));
  const [say, gap, against, name] = [MAX_EVENING, MAX_EVENING_GAP, MAX_EVENING_AGAINST, MAX_EVENING_POINT].map(line);
  if (!say || !gap || !against || !name) return null;
  const { values: v } = i;
  const points = [
    { name: "昨日", v: v.yesterday, known: true },
    { name, v: v.today, known: true },
    { name: "明日 予報", v: v.tomorrow, known: false },
  ];
  return { say, points, basis: [gap, against], source: maxSourceSaid("flow") };
}

/** 最高気温の札。言える言葉が 1 つも無ければ null。now は読み取りの時点（ms）。 */
export function maxCardOf(store: WeatherStore, station: string, today: string, now: number): MaxCard | null {
  const ctx = { baseDate: today };
  const yday = addDays(today, -1);
  const pairs = maxPairsOf(x1InputOf(store, station, today, today, now), x1InputOf(store, station, yday, today, now), today);
  const { past, soFar, ahead } = pairs;
  const evening = maxEveningOf(station, today, now, past, ahead, observedExtremes(store.getHours(station, today).rows ?? [], store.getLatest(station)));
  const late = evening && eveningCard(evening, today);
  if (late) return late;
  const flow = sayOneOf(MAX_FLOW_IDS, MAX_FLOW_BY_ID, maxFlowState(pairs), ctx);
  const aheadW = text(sayOneOf(ids("tomorrowVsToday"), MAX_NEAR_BY_ID, { ...nearState(ahead), todayHeld: todayMaxHeld(soFar, ahead) }, ctx));
  const soFarW = text(sayOneOf(ids("todayVsYesterday"), MAX_NEAR_BY_ID, nearState(soFar), ctx));
  const pastW = text(sayOneOf(ids("pastPair"), MAX_NEAR_BY_ID, nearState(past), ctx));
  const lines = [flow.kind === "accepted" ? flow.text : aheadW, soFarW, pastW].filter((t): t is string => t != null);
  const [say, ...basis] = lines;
  if (!say) return null;
  let points: FlowPoint[] | null = null;
  if (flow.kind === "accepted") {
    const p = nearView(past, -1);
    const a = nearView(ahead, 1);
    points = [
      { name: "昨日", v: p.seenValue?.v ?? null, known: true },
      { name: "今日 予報", v: a.seenValue?.v ?? null, known: false },
      { name: "明日 予報", v: a.partnerValue?.v ?? null, known: false },
    ];
  }
  return { say, points, basis, source: maxSourceSaid(points ? "flow" : "lines") };
}
