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
//   夕方の切り替え（12/24 渡辺さんの札）：今日の観測が TODAY_SETTLED_HOUR 時までそろっていれば（today.upTo、時計ではなく観測の時刻で
//     決める＝再レビュー 2 回目 必須 3）、出そろった今日の値（today、印なし）として渡す。そろう前は今日ここまで（soFar、最高は下限 atLeast）。
//     時計が TODAY_SETTLED_HOUR 時を過ぎたのに観測がそろっていない・無いときは、今日のつなぎを「分からない」にする（言わない、必須 2）。
//     朝の形（昨日まで…今日も…見込み）に戻すと、夜に「今日も上がる見込み」と言ってしまう。
//     出そろったあとの明日の向き（再レビュー 2 回目 必須 1、12/24 6:47 渡辺さん 👍＝勧めの「今日の観測と比べる」）：今日の観測（丸めない）→ 明日の予報で決める。
//     今日の予報 → 明日の予報で決めると、今日の観測 16.0℃・今日の予報 19℃・明日の予報 18℃ の日に、観測では +2 なのに「明日は下がる見込み」と言ってしまう。
//     夕方に観測がそろっていないときは、明日のつなぎも分からない（予報どうしに戻さない）。
//     最高だけの決まり：最低は 18 時より後に出る日が 19.0%（再レビュー 2 回目、高知 16 年）なので、同じ線で出そろったとはしない
//     （最低は切り替えず今日ここまでのまま。最低の札を作る段で決める）。
//   何の最高か（再レビュー 3 回目 必須 2、12/24 渡辺さんの札「気象庁のその時点の最高を使う」）：of で持つ。
//     day＝締めた日の値・予報の日の値／running＝気象庁のその時点の最高（10 分ごとの記録の maxTemp。記録と記録の間の山も拾う）／
//     sampled＝10 分ごと・毎正時の値から取った極値（本当の日の最高より低い。高知 1 年で最大 1.1℃・1.8℃ 低い）。
//     18 時で出そろったとするのは running（と day）だけ。sampled は夕方も下限のままなので、今日と明日のつなぎを分からないにする
//     （高知 1 年で、毎正時の値を出そろったとすると誤りが 10 日、うち「下がりました」が 8 日。running なら 0 日）。
//     昨日までの観測は day だけを数える（0 時の締めの前の昨日の値は下限なので、そこのつなぎは分からない）。予報は day でなければ断る。
//   予報の古さ（再レビュー 3 回目の勧め、12/24）：予報は、いまの時刻までに出ているはずのいちばん新しい定時の発表（府県天気予報の
//     5・11・17 時、猶予 1 時間。発表が届かない見張りと同じ線 shared/forecastSchedule.ts）か、それより新しいものだけを使う。
//     古い・発表の時刻が無い予報は、その日の値が無いのと同じ（今日・明日のつなぎは分からない）。10 日前の予報で「明日も上がる見込み」と言わない。
//     時刻は時（hour）までしか持たないので、猶予は時の切りの良い所で数える（17 時の発表を求めるのは 18 時から）。
//   速報・確定前の印：その日の値の provisional を、つなぎの前の側・後の側に分けて写す。
//   日付の確かめ（必須 3）：今日の観測・今日の予報は基準日、明日の予報は基準日の次の日でなければ断る。
//   今日と明日の予報の発表が違えば（issuedAt、17 時の発表には今日が無い）、今日→明日のつなぎは分からない。どちらかの発表の時刻が無いときも分からない。
//   地点と項目：日ごとの値は FlowSource と同じ地点・項目でなければ断る。予報の最高（9〜18 時）と観測の最高（0〜24 時）の時間帯の違いは、印で分けず、比べ方の決まり（観測は丸めない・夕方の切り替え）で扱う。
//   値が数でない（NaN・無限大）は、その日の値が無いのと同じ。桁の印と値が合わない（14.4 に 1℃ 単位）は断る。
//   断る：基準日の形が違う・暦に無い日（2 月 30 日など）、同じ日の観測が 2 つ、時刻が 0〜23 でない、観測の時刻が今より先、上の日付と桁。断ったら flowSayOf にも渡さない（呼ぶ側は言わない）。
import { addDays, isDay } from "../dates";
import { FORECAST_GRACE_MS, FORECAST_SCHEDULE } from "../forecastSchedule";
import { roundJma } from "../numbers";
import { FLOW_LOOKBACK, type FlowEdge, type FlowItem, type FlowSayInput, flowDirOf, TODAY_SETTLED_HOUR } from "./dayFlow";
import type { TodayMaxHeld } from "./todayMaxHeld";

/** 1 日の値（観測か予報）。v は持っている桁のまま（観測 0.1℃、予報 1℃）。 */
export interface FlowDay {
  /** 地点の番号と項目。並びの全部が FlowSource と同じでなければ断る（別の地点・別の項目を混ぜない）。 */
  station: string;
  item: FlowItem;
  date: string;
  v: number | null;
  digits: 0 | 1;
  how: "observed" | "forecast";
  /** 何の値か：day（締めた日の値・予報の日の値）／running（気象庁のその時点の最高）／sampled（10 分ごと・毎正時の値の極値）。 */
  of: FlowValueOf;
  provisional?: true;
  why?: string;
  /** 今日の観測が何時までの分か（日本時間の時、1〜24）。夕方の切り替えはこれで決める。 */
  upTo?: number;
  /** 予報の発表の時刻（ISO）。今日と明日で違えば、今日→明日のつなぎは作らない。 */
  issuedAt?: string;
}

export type FlowValueOf = "day" | "running" | "sampled";

export interface FlowSource {
  station: string;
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
  if (!Number.isFinite(a.v) || !Number.isFinite(b.v)) return miss("値が数でない");
  return { from, to, d: roundJma(b.v - a.v, Math.max(a.digits, b.digits)), basis, ...marks };
}

export function flowInputOf(s: FlowSource): FlowInputResult {
  const b = s.baseDate;
  if (!isDay(b)) return { status: "refused", why: "基準日の形が違うか、暦に無い日" };
  if (!Number.isInteger(s.hour) || s.hour < 0 || s.hour > 23) return { status: "refused", why: "時刻が 0〜23 の整数でない" };
  const all = [...s.observed, s.today, s.todayFc, s.tomorrowFc].filter((d): d is FlowDay => d != null);
  const other = all.find((d) => d.station !== s.station || d.item !== s.item);
  if (other) return { status: "refused", why: `${other.date} の値が別の地点か別の項目（${other.station}・${other.item}）` };
  const badDigits = all.find((d) => d.v != null && Number.isFinite(d.v) && roundJma(d.v, d.digits) !== d.v);
  if (badDigits) return { status: "refused", why: `${badDigits.date} の値 ${badDigits.v} が桁の印（${badDigits.digits}）と合わない` };
  const t1 = addDays(b, 1);
  if (s.today && s.today.date !== b) return { status: "refused", why: "今日の観測の日付が基準日でない" };
  if (s.todayFc && s.todayFc.date !== b) return { status: "refused", why: "今日の予報の日付が基準日でない" };
  if (s.tomorrowFc && s.tomorrowFc.date !== t1) return { status: "refused", why: "明日の予報の日付が基準日の次の日でない" };
  if (s.today?.upTo != null && (!Number.isInteger(s.today.upTo) || s.today.upTo < 0 || s.today.upTo > 24)) return { status: "refused", why: "今日の観測の時刻が 0〜24 の整数でない" };
  if (s.today?.upTo != null && s.today.upTo > s.hour) return { status: "refused", why: "今日の観測の時刻が今より先" };
  const fcNotDay = [s.todayFc, s.tomorrowFc].find((d) => d != null && d.of !== "day");
  if (fcNotDay) return { status: "refused", why: `${fcNotDay.date} の予報が日の値でない（${fcNotDay.of}）` };
  const byDate = new Map<string, FlowDay>();
  for (const d of s.observed) {
    if (byDate.has(d.date)) return { status: "refused", why: `${d.date} の観測が 2 つある` };
    byDate.set(d.date, d);
  }
  const obs = (date: string): FlowDay | undefined => {
    const d = byDate.get(date);
    if (d == null) return undefined;
    if (d.how !== "observed") return { ...d, v: null, why: `${date} の値が観測でない` };
    return d.of === "day" ? d : { ...d, v: null, why: `${date} の値が締めた日の値でない（${d.of}、本当の最高はこれ以上）` };
  };
  const y = addDays(b, -1);
  const past: FlowEdge[] = [];
  for (let k = FLOW_LOOKBACK; k >= 1; k--) {
    const to = addDays(y, -(k - 1));
    const from = addDays(to, -1);
    past.push(flowEdgeOf(obs(from), obs(to), from, to, "observed"));
  }
  const due = dueIssueMs(b, s.hour);
  const fc = (d: FlowDay | undefined): FlowDay | undefined => {
    if (d == null) return d;
    if (d.how !== "forecast") return { ...d, v: null, why: "予報でない" };
    const t = d.issuedAt == null ? NaN : Date.parse(d.issuedAt);
    if (!Number.isFinite(t)) return { ...d, v: null, why: "予報の発表の時刻が無い（古さを確かめられない）" };
    if (isOldIssue(d.issuedAt, b, s.hour)) return { ...d, v: null, why: `予報の発表が古い（${new Date(due + 9 * 3600_000).toISOString().slice(0, 13).replace("T", " ")} 時の定時の発表より前）` };
    return d;
  };
  const today = s.today && s.today.how !== "observed" ? { ...s.today, v: null, why: "今日の値が観測でない" } : s.today;
  // 出そろったかは観測の時刻で決める（最高だけ）。時計が過ぎたのに観測がそろわない夕方は、今日のつなぎを分からないにする
  // 出そろったとするのは、気象庁のその時点の最高（running）か日の値だけ。10 分ごと・毎正時の値の極値（sampled）は夕方も下限（必須 2）
  const upToLate = today?.upTo != null && today.upTo >= TODAY_SETTLED_HOUR;
  const settled = s.item === "max" && upToLate && today?.of !== "sampled";
  const lateWithout = s.item === "max" && !settled && s.hour >= TODAY_SETTLED_HOUR;
  // 18 時の観測を待つ間も、もう確かめた上がりは残す（12/24 外部レビュー）：その時点の最高は下限なので、このあと高くなっても上がりは変わらない。
  // 昨日までが上がりで続くときだけ。下がり・切れたかは待つ間は決まらないので、今までどおり言わない。明日もまだ比べない（下の lateTomorrow）。
  const soFarEdge = today?.upTo != null && today.of !== "sampled" ? flowEdgeOf(obs(y), today, y, b, "soFar") : undefined;
  const keepsRise = lateWithout && !upToLate && soFarEdge != null && flowDirOf({ ...soFarEdge, bound: "atLeast" }) === "up" && flowDirOf(past.at(-1)!) === "up";
  const lateWhy = upToLate
    ? `今日の最高が 10 分ごと・毎正時の値の極値で、本当の最高はこれ以上で、出そろったと言えない`
    : `${TODAY_SETTLED_HOUR} 時を過ぎたが、今日の観測が ${TODAY_SETTLED_HOUR} 時までそろっていない`;
  const todayEdge = keepsRise
    ? soFarEdge
    : lateWithout
    ? ({ ...flowEdgeOf(obs(y), undefined, y, b, "observed"), d: null, why: lateWhy } satisfies FlowEdge)
    : today
      ? flowEdgeOf(obs(y), today, y, b, settled ? "observed" : "soFar")
      : undefined;
  const bound = s.item === "max" ? ("atLeast" as const) : ("atMost" as const);
  const input: FlowSayInput = {
    item: s.item,
    baseDate: b,
    past,
    ...(todayEdge ? (settled || (lateWithout && !keepsRise) ? { today: todayEdge } : { soFar: { ...todayEdge, bound } }) : {}),
    ...(s.todayFc ? { todayFc: flowEdgeOf(obs(y), fc(s.todayFc), y, b, "forecast") } : {}),
    ...(s.tomorrowFc ? { tomorrowFc: settled ? flowEdgeOf(today, fc(s.tomorrowFc), b, t1, "forecast") : lateWithout ? lateTomorrow(b, t1, lateWhy) : tomorrowEdge(fc(s.todayFc), fc(s.tomorrowFc), b, t1) } : {}),
    todayHeld: s.todayHeld,
  };
  return { status: "ok", input };
}

/** いまの時刻（基準日の hour 時）までに出ているはずの、いちばん新しい府県天気予報の定時の発表の時刻（ミリ秒）。猶予を過ぎた回だけ数える。 */
export function dueIssueMs(baseDate: string, hour: number): number {
  const midnight = Date.parse(`${baseDate}T00:00:00+09:00`);
  const now = midnight + hour * 3600_000;
  const times = [-1, 0].flatMap((k) => FORECAST_SCHEDULE.VPFD51.map((h) => midnight + (k * 24 + h) * 3600_000));
  return Math.max(...times.filter((t) => t + FORECAST_GRACE_MS <= now));
}

/** その予報の発表が、いまの時刻までに出ているはずの定時の発表より前か。発表の時刻が無い・読めないときは false（古いとは言えない）。 */
export const isOldIssue = (issuedAt: string | undefined, baseDate: string, hour: number): boolean => issuedAt != null && Date.parse(issuedAt) < dueIssueMs(baseDate, hour);

/** 夕方に今日の観測がそろっていないときの今日→明日：今日の観測と比べられないので分からない（予報どうしに戻さない）。 */
const lateTomorrow = (from: string, to: string, why: string): FlowEdge => ({ from, to, d: null, basis: "forecast", why: `${why}。明日の予報と比べられない` });

/** 今日の予報 → 明日の予報（同じ発表どうし）。発表が違う・どちらかの発表の時刻が無ければ分からない。 */
function tomorrowEdge(a: FlowDay | undefined, c: FlowDay | undefined, from: string, to: string): FlowEdge {
  const e = flowEdgeOf(a, c, from, to, "forecast");
  if (e.d == null) return e;
  if (a?.issuedAt == null || c?.issuedAt == null) return { ...e, d: null, why: "今日か明日の予報の発表の時刻が無い（同じ発表か確かめられない）" };
  if (a.issuedAt !== c.issuedAt) return { ...e, d: null, why: "今日と明日の予報の発表が違う" };
  return e;
}
