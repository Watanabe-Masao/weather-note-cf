// 最高気温の続きの札の中身（12/24 渡辺さん「見本の形でつなぐ」）：Worker が持つ事実（日の行と気象庁の予報）から、
// 続きの材料（flowInputOf → flowSayOf）、根拠の行の材料、図の点を決める。続きを言えない日は null（前からの最高の札のまま）。
// 新しい線は引かない：続き・向き・18 時の切り替え・予報の古さ・予報を越えたかは、どれも前からの部品が決める。
//
// 意味の契約：
//   日の行 1 つから FlowDay 1 つ。気象庁の表の行は締めた日の値（day）、速報の行（JMA-recent）は coverage の of のとおり
//     （締めの観測があれば day、その時点の最高なら running、10 分ごとの値の極値なら sampled。書いていなければ sampled＝言わない側）。
//     速報の行だけに速報の印を付ける。資料不足の最高は値が無いのと同じ。
//   予報は気象庁の発表だけ（Open-Meteo では補わない）。値ごとに発表の時刻が付く。
//   図の点は、文が数えた日の観測の全部と、文が言う予報。朝（昨日まで数えて今日を言う）は、同じ発表の明日の予報も続けて置く。
//     文が使えない予報（古い・越えられた・発表が違う）は図にも置かない。
import { addDays } from "../dates";
import type { Clock, Day, SeenDay, StationId } from "../facts";
import type { OfficialDay } from "../jmaOfficial";
import type { PlotPoint } from "../plotted";
import type { X1Value } from "../x1/types";
import { tOf } from "../x1/types";
import { type FlowSay, flowSayOf, TODAY_SETTLED_HOUR } from "./dayFlow";
import { type FlowDay, type FlowValueOf, flowInputOf, isOldIssue } from "./flowInput";
import { heldBy } from "./todayMaxHeld";

/** 根拠の行の材料。 */
export interface MaxRunBasis {
  /** 数えた最初の日。 */
  from: string;
  through: "today" | "yesterday";
  /** 数えた値の速報：無い・今日だけ・ほかの日にもある。 */
  quick: "none" | "today" | "some";
  /** 明日の向きを、今日の何と比べたか（明日を言うときだけ）。 */
  against: "forecast" | "observed" | null;
  /** 予報を言わないわけが、新しい発表がまだ届いていないことなら、その日。 */
  late: "today" | "tomorrow" | null;
  /** 明日の予報はあるが、18 時の観測がそろうまで比べられない（今日の予報を越えた・今日と発表が違う・18 時の観測を待っている）。 */
  waits: boolean;
}
export interface MaxRunCard {
  say: FlowSay;
  basis: MaxRunBasis;
  points: PlotPoint[];
}

const HOUR = 3_600_000;
const ofOf = (row: SeenDay["row"]): FlowValueOf => {
  if (row.provider !== "JMA-recent") return "day";
  const of = (row.coverage as { max?: { of?: unknown } } | undefined)?.max?.of;
  return of === "day" || of === "running" ? of : "sampled";
};
/** 日の行の最高（観測）。upTo は、その日の何時の観測まで入っているか。 */
function observedDay(station: string, { row, observed_to }: SeenDay): FlowDay {
  const usable = typeof row.max === "number" && row.quality?.max !== "insufficient";
  return {
    station,
    item: "max",
    date: row.date,
    v: usable ? Number(row.max) : null,
    digits: 1,
    how: "observed",
    of: ofOf(row),
    ...(row.provider === "JMA-recent" ? { provisional: true as const } : {}),
    ...(observed_to == null ? {} : { upTo: Math.floor((observed_to - Date.parse(`${row.date}T00:00:00+09:00`)) / HOUR) }),
  };
}
const forecastDay = (station: string, d: OfficialDay | undefined): FlowDay | undefined =>
  d?.max ? { station, item: "max", date: d.date, v: d.max.v, digits: 0, how: "forecast", of: "day", issuedAt: d.max.from.issuedAt } : undefined;
const knowing = (d: FlowDay): Pick<X1Value, "knowing"> => ({ knowing: { v: d.v!, digits: d.digits, kind: "fixed", how: d.how } });

export function maxRunCardOf(today: Day, station: StationId, now: Clock, days: readonly SeenDay[], ahead: readonly OfficialDay[]): MaxRunCard | null {
  const hour = tOf(now);
  const seenDays = days.map((d) => observedDay(station, d));
  const seenToday = seenDays.find((d) => d.date === today);
  const [todayFc, tomorrowFc] = [today, addDays(today, 1)].map((date) => forecastDay(station, ahead.find((d) => d.date === date)));
  const made = flowInputOf({
    station,
    item: "max",
    baseDate: today,
    hour,
    observed: seenDays.filter((d) => d.date < today),
    ...(seenToday ? { today: seenToday } : {}),
    ...(todayFc ? { todayFc } : {}),
    ...(tomorrowFc ? { tomorrowFc } : {}),
    todayHeld: todayFc?.v == null ? "unknown" : seenToday?.v == null ? "held" : heldBy(knowing(todayFc), knowing(seenToday)),
  });
  if (made.status !== "ok") return null;
  const say = flowSayOf(made.input);
  if (say.status !== "ok" || !say.seen) return null;

  const { rises, to, through } = say.seen;
  const from = addDays(to, -rises);
  const counted = seenDays.filter((d) => d.date >= from && d.date <= to).sort((a, b) => (a.date < b.date ? -1 : 1));
  const quickDays = counted.filter((d) => d.provisional);
  const settled = through === "today" && (seenToday?.upTo ?? 0) >= TODAY_SETTLED_HOUR;
  const told = say.ahead?.status === "ok";
  const next = through === "today" ? tomorrowFc : todayFc;

  const late = !told && next && isOldIssue(next.issuedAt, today, hour) ? (through === "today" ? "tomorrow" : "today") : null;

  const points: PlotPoint[] = counted.map((d) => ({ date: d.date, v: d.v!, how: "observed", ...(d.date === today && d.upTo != null ? { upTo: d.upTo } : {}) }));
  const put = (d: FlowDay | undefined) => d?.v != null && points.push({ date: d.date, v: d.v, how: "forecast" });
  if (told && through === "today") {
    // 明日の向きを今日の予報と比べた間は、その予報も置く（観測より低くなった予報は、もう今日の最高ではないので置かない）
    if (!settled && todayFc?.v != null && seenToday?.v != null && todayFc.v > seenToday.v) put(todayFc);
    put(tomorrowFc);
  } else if (told) {
    put(todayFc);
    if (tomorrowFc?.issuedAt === todayFc?.issuedAt) put(tomorrowFc);
  }
  return {
    say,
    basis: {
      from,
      through,
      quick: !quickDays.length ? "none" : quickDays.every((d) => d.date === today) ? "today" : "some",
      against: told && through === "today" ? (settled ? "observed" : "forecast") : null,
      late,
      waits: !told && late === null && through === "today" && !settled && seenToday?.of !== "sampled" && tomorrowFc != null,
    },
    points,
  };
}
