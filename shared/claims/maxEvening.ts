// 18 時からの、昨日 → 今日 → 明日の最高気温（12/27 渡辺さん「案の形で直す」）。続きが言えない日の最高気温の札が、18 時の観測が届いたあとに読む状態。
// 前は 18 時をすぎても今日を予報のまま比べ、12/27 高知（今日の予報 8℃・観測 8.8℃・明日の予報 11℃）で「明日は 3.0℃ 上がる予報」と言った。
//
// 意味の契約：
//   昨日：締めた日の最高（観測、幅なし）。今日：気象庁のその時点の最高（observedExtremes の at がある値。正時の値の極値では決めない）。
//   明日：気象庁の予報の最高（発表の時刻があり、古くないもの）。
//   比べ方・18 時の切り替え・予報の古さ・「ほぼ同じ」の線は、続きの札と同じ部品（flowInputOf・flowDirOf）が決める。ここで新しい線は引かない。
//   答えが null：観測が 18 時まで届いていない・昨日の値が下限・明日の予報が無いか古い。呼ぶ側は前からの札のまま。
import { roundJma } from "../numbers";
import type { Compared } from "../x1/question";
import { tOf, type X1Value } from "../x1/types";
import { flowDirOf } from "./dayFlow";
import { type FlowDay, flowInputOf } from "./flowInput";
import type { Observed } from "./observedSoFar";

export type EveningWay = "up" | "down" | "same";

export interface MaxEvening {
  station: string;
  baseDate: string;
  /** 昨日 → 今日、今日 → 明日の向き（1℃ 未満は same）。 */
  today: EveningWay;
  tomorrow: EveningWay;
  /** 今日と昨日の差。向きは符号のとおり（1℃ 未満でも高い・低い）、by は大きさ。 */
  gap: { way: "higher" | "lower" | "equal"; by: number };
  /** 今日の観測が何時までの分か（18〜24）。 */
  upTo: number;
  /** 図の 3 点。 */
  values: { yesterday: number; today: number; tomorrow: number };
}

/** 比べの後の側の値（比べが成り立たなくても、その側だけ有れば使う：一昨日や今日の予報が無い日も言える）。 */
const laterOf = (c: Compared): X1Value | null => (c.state === "ok" ? c.later : c.later.state === "ok" ? c.later.value : null);

/** past は昨日と一昨日、ahead は明日と今日の比べ。seen は今日ここまでの観測（observedExtremes の答え）。 */
export function maxEveningOf(station: string, today: string, now: number, past: Compared, ahead: Compared, seen: Observed): MaxEvening | null {
  const [y, t] = [laterOf(past), laterOf(ahead)];
  if (!y || !t || seen.max?.at == null || seen.upToAt == null) return null;
  if (y.knowing.kind !== "fixed") return null;
  const upTo = Number(seen.upToAt.split(":")[0]);
  const same = { station, item: "max", of: "day" } as const;
  const observed: FlowDay = { ...same, date: y.meaning.date, v: y.knowing.v, digits: y.knowing.digits, how: y.knowing.how };
  const running: FlowDay = { ...same, date: today, v: seen.max.v, digits: 1, how: "observed", of: "running", upTo };
  const next: FlowDay = { ...same, date: t.meaning.date, v: t.knowing.v, digits: t.knowing.digits, how: t.knowing.how, ...(t.basis.issuedAt ? { issuedAt: t.basis.issuedAt } : {}) };
  const made = flowInputOf({ station, item: "max", baseDate: today, hour: tOf(now), observed: [observed], today: running, tomorrowFc: next, todayHeld: "unknown" });
  if (made.status !== "ok") return null;
  // today は、観測が 18 時までそろったときだけ入る（flowInputOf の夕方の切り替え）
  const [a, b] = [made.input.today, made.input.tomorrowFc];
  if (a?.d == null || b?.d == null) return null;
  const [toToday, toTomorrow] = [flowDirOf(a), flowDirOf(b)];
  if (toToday === "unknown" || toTomorrow === "unknown") return null;
  return {
    station,
    baseDate: today,
    today: toToday,
    tomorrow: toTomorrow,
    gap: { way: a.d > 0 ? "higher" : a.d < 0 ? "lower" : "equal", by: Math.abs(a.d) },
    upTo,
    values: { yesterday: roundJma(y.knowing.v, y.knowing.digits), today: running.v!, tomorrow: roundJma(t.knowing.v, t.knowing.digits) },
  };
}
