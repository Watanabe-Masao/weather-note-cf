// 続きの文の部品（flowSayOf）に渡す並びを、日ごとの値から作る（状態の層。再レビュー必須 4）。
// 呼ぶ側が日の並び・差・印を手で組むと、日の飛び・丸め・夕方の切り替えを呼ぶ所ごとに作り直すことになるので、ここ 1 か所にする。
//
// 意味の契約（数-1）：
//   入力：1 つの地点・1 つの項目（今は最高）の、日ごとの値。
//     observed：確定した日の観測（昨日まで。順は問わない。同じ日が 2 つあれば断る）。
//     today：今日 1〜T 時の観測（最高なら下限）。todayFc・tomorrowFc：今日・明日の予報（同じ発表どうし）。
//     値 v が null の日は、わけ（why）を持つ。
//   差の取り方（12/24 渡辺さんの札「観測は丸めない」）：両側とも持っている桁のまま引き、浮動小数のくずだけを
//     多い方の桁で丸める。昨日の観測 14.4℃ と今日の予報 15℃ は +0.6（ほぼ同じ）。観測を 14℃ に丸めて +1（上がる）とは言わない。
//     丸めて比べると向きが食い違う日が最高 15.3%、丸めないと 7.8%（research/one-degree/README.md）。
//   日の並び：昨日から FLOW_LOOKBACK＋1 日さかのぼって 1 日ずつ置く。値が無い日・観測でない日は、そこのつなぎを「分からない」
//     （d null とわけ）にする。並び全体は断らない（古い日が 1 つ欠けても、それより新しい続きは言える。数えは下限になる）。
//   夕方の切り替え（12/24 渡辺さんの札）：日本時間 TODAY_SETTLED_HOUR 時から、今日の観測を出そろった今日の値（today、印なし）
//     として渡す。それより前は今日ここまで（soFar、最高は下限 atLeast）。
//   速報・確定前の印：その日の値の provisional を、つなぎの前の側・後の側に分けて写す。
//   断る：基準日の形が違う、同じ日の観測が 2 つ、時刻が 0〜23 でない。断ったら flowSayOf にも渡さない（呼ぶ側は言わない）。
import { addDays } from "../dates";
import { roundJma } from "../numbers";
import { FLOW_LOOKBACK, type FlowEdge, type FlowItem, type FlowSayInput, TODAY_SETTLED_HOUR } from "./dayFlow";
import type { TodayMaxHeld } from "./todayMaxHeld";

/** 1 日の値（観測か予報）。v は持っている桁のまま（観測 0.1℃、予報 1℃）。 */
export interface FlowDay {
  date: string;
  v: number | null;
  digits: 0 | 1;
  how: "observed" | "forecast";
  provisional?: true;
  why?: string;
}

export interface FlowSource {
  item: FlowItem;
  baseDate: string;
  /** 日本時間の時（0〜23）。夕方の切り替えに使う。 */
  hour: number;
  observed: readonly FlowDay[];
  today?: FlowDay;
  todayFc?: FlowDay;
  tomorrowFc?: FlowDay;
  todayHeld: TodayMaxHeld;
}

export type FlowInputResult = { status: "ok"; input: FlowSayInput } | { status: "refused"; why: string };

/** 2 日の値のつなぎ。差は丸めずに引く（浮動小数のくずだけを多い方の桁で落とす）。 */
export function flowEdgeOf(a: FlowDay | undefined, b: FlowDay | undefined, from: string, to: string, basis: FlowEdge["basis"]): FlowEdge {
  const marks = { ...(a?.provisional ? { fromProvisional: true as const } : {}), ...(b?.provisional ? { toProvisional: true as const } : {}) };
  const miss = (why: string): FlowEdge => ({ from, to, d: null, basis, ...marks, why });
  if (a == null || a.v == null) return miss(a?.why ?? `${from} の値が無い`);
  if (b == null || b.v == null) return miss(b?.why ?? `${to} の値が無い`);
  return { from, to, d: roundJma(b.v - a.v, Math.max(a.digits, b.digits)), basis, ...marks };
}

export function flowInputOf(s: FlowSource): FlowInputResult {
  const b = s.baseDate;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(b) || Number.isNaN(Date.parse(b))) return { status: "refused", why: "基準日の形が違う" };
  if (!Number.isInteger(s.hour) || s.hour < 0 || s.hour > 23) return { status: "refused", why: "時刻が 0〜23 の整数でない" };
  const byDate = new Map<string, FlowDay>();
  for (const d of s.observed) {
    if (byDate.has(d.date)) return { status: "refused", why: `${d.date} の観測が 2 つある` };
    byDate.set(d.date, d);
  }
  const obs = (date: string): FlowDay | undefined => {
    const d = byDate.get(date);
    if (d == null) return undefined;
    return d.how === "observed" ? d : { ...d, v: null, why: `${date} の値が観測でない` };
  };
  const y = addDays(b, -1);
  const past: FlowEdge[] = [];
  for (let k = FLOW_LOOKBACK; k >= 1; k--) {
    const to = addDays(y, -(k - 1));
    const from = addDays(to, -1);
    past.push(flowEdgeOf(obs(from), obs(to), from, to, "observed"));
  }
  const fc = (d: FlowDay | undefined) => (d == null || d.how === "forecast" ? d : { ...d, v: null, why: "予報でない" });
  const today = s.today && s.today.how !== "observed" ? { ...s.today, v: null, why: "今日の値が観測でない" } : s.today;
  const settled = s.hour >= TODAY_SETTLED_HOUR;
  const todayEdge = today ? flowEdgeOf(obs(y), today, y, b, settled ? "observed" : "soFar") : undefined;
  const bound = s.item === "max" ? ("atLeast" as const) : ("atMost" as const);
  const input: FlowSayInput = {
    item: s.item,
    baseDate: b,
    past,
    ...(todayEdge ? (settled ? { today: todayEdge } : { soFar: { ...todayEdge, bound } }) : {}),
    ...(s.todayFc ? { todayFc: flowEdgeOf(obs(y), fc(s.todayFc), y, b, "forecast") } : {}),
    ...(s.tomorrowFc ? { tomorrowFc: flowEdgeOf(fc(s.todayFc), fc(s.tomorrowFc), b, addDays(b, 1), "forecast") } : {}),
    todayHeld: s.todayHeld,
  };
  return { status: "ok", input };
}
