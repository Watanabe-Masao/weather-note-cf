// 流れの状態（12/23 渡辺さん「明日上がった場合、上がって更に翌日上がる場合、上がったり下がったりを繰り返している場合、この状態を
// 適切に管理する必要があります」、骨格の文書 https://claude.ai/artifact/2UVhUf9KmRBcHzt7ufbBCW の「2-2. 流れの状態」、
// 決めてほしいこと 6 つは 12/23 渡辺さん「おすすめで」）。
// 札の続きの言葉（さかのぼり・状態の一言・さらに）は、ここが決めた状態を読むだけにする。上がる・さらに上がる・上がったり下がったりの
// 区別を、文の側でその場ごとに作らない。
//
// 意味の契約（数-1）：
//   入力：1 つの項目（最高気温など）の、隣り合う日のつなぎの並び（古い → 新しい。最後が札の主文のつなぎ、最高の札なら 今日→明日）。
//     つなぎ 1 つ＝差 d（後の日 − 前の日。呼ぶ側が見せる桁にそろえてから引いた差＝X1 の shownDiff と同じ）と、差の知り方。
//       bound なし：両側とも値が決まっている（観測どうし・予報どうし・観測と予報）。
//       atLeast：d はこれ以上（今日ここまでの最高＝下限 から作った差）。atMost：d はこれ以下（今日ここまでの最低＝上限 から）。
//       d が null：分からない（値が無い・資料不足・確定前で使わない など。わけは why）。
//     basis：後の日の知り方（observed 観測・soFar 今日ここまで・forecast 予報）。言い方の「見込み」を決める。
//   つなぎの向き（flowDirOf）：差の大きさが WORD_BOUNDS.nearSame.run（続きを切る線、1℃、shared/wpe/ledger.ts の 1 か所）未満は「ほぼ同じ」（same）、
//     それ以上は up・down。atLeast は d ≥ 線 のときだけ up（このあと上がるかもしれないので down・same とは言わない）、ほかは分からない。
//     atMost は d ≤ −線 のときだけ down、ほかは分からない。
//     12/23 23:17 渡辺さん「ほぼ同じと出します。ですがN日連続の条件からは切ります。ですが、今後また上がるようなら今度は傾向を出せます」：
//     1℃ 未満の動きは連続を切る（19:50 の決まりのまま）。小さな動きの向きは捨てず、つなぎの重さ（flowWeightOf）として返し、
//     別の状態「傾向」（まだ作っていない、定義は数えてから相談）が読む。連続と傾向は同時に持ちうる（どちらを出すかは見せ方の重みで決める）。
//     day.delta（差 0 だけが同じ）とは「同じ」の線が違う：あちらは 1 日の差そのもの、こちらは言葉の「上がる・下がる」の線（決めてほしいこと 4）。
//   状態（flowStateOf）：最後のつなぎ c、1 つ前 b、2 つ前 a の向き（繰り返すはもっと前も）で、次の 6 つのちょうど 1 つ
//     （並びの表は docs/day-flow.md、試験 test/data/day-flow.test.ts が作る）。
//       unknown（分からない）：c か b が分からない。
//       flat（横ばい）：c がほぼ同じ。
//       start（動き出す）：b がほぼ同じで、c に向きがある。
//       run（続く）：b と c が同じ向き。n＝その向きが確かに続いたつなぎの数（下限、2 以上）。
//       zigzag（繰り返す）：向きのあるつなぎが ZIGZAG_MIN（4 つ＝5 日分）以上、1 つごとに逆を向いて続いた。n＝交互が続いたつなぎの数。
//         （12/23 外部レビュー 13：3 つの交互は上がっている途中でも出る＝9.5→13.2→11.5→16.7℃。差し引きの動きの線は見本で決める、まだ無い）
//       turn（変わる）：b と c が逆向きで、交互が ZIGZAG_MIN に満たない。before＝c の前に b の向きが続いた数（下限）。
//     数はさかのぼって数える（runBack と同じ芯：分からないつなぎで止め、止まった所が確かな反対でなければ exact でない＝「以上」）。
//     さかのぼるのは FLOW_LOOKBACK（7 つ）まで（決めてほしいこと 5：「1 週間続けて」まで言える。それより前は渡さない＝数えは下限）。
//   今日の値の持ち方（12/23 外部レビュー 8）：昨日→今日のつなぎは今日ここまでの値（下限・上限）でよいが、今日→明日のつなぎは
//     予報どうし（X1 の明日と今日）で作る。今日ここまでの値で今日→明日を作ると「これ以下」になり、分かることが増えたのに
//     「分からない」に落ちる。観測が今日の予報を越えたあとの今日→明日は、呼ぶ側の決まり（予報を越えたら主文を替える）に任せる。
//   数の分け方（12/23 外部レビュー 9）：さかのぼった数のうち、観測（今日ここまでを含む）で確かめたつなぎの数 seen と、予報の
//     つなぎの数 ahead を分けて返す。「2 日続けて上がり、明日も上がる見込み」のように、予報の分を「上がった」の数に入れない。
//   状態は保存しない：日が進んだとき・予報が変わったときは、そのときの並びから計算し直す（1 日ずれた並びの状態が、その日の状態）。
//   3 つの場合：そろったとき → 6 つのどれか。欠けがあるとき → 数は下限（exact: false）、最後か 1 つ前が欠けていれば unknown。
//     足りないとき（つなぎが 1 つも無い）→ unknown。
//   限界：差の知り方が違うつなぎ（観測どうしと予報どうし）も 1 本の並びにする（向きだけを使い、差の数は比べない）。
//     数を言葉にするのは、同じ知り方どうしのつなぎだけ（言葉の側の決まり）。
import { roundJma } from "../numbers";
import { addDays, isDay } from "../dates";
import { type Grounds, type GroundsId, groundsOf } from "./grounds";
import type { FlowAheadWhy, FlowEdgeWhy, FlowRefusal, TrendWhy } from "./flowWhy";
import type { TodayMaxHeld } from "./todayMaxHeld";
import { WORD_BOUNDS } from "../wpe/ledger";
import { runBack } from "../wpe/ops/runBack";

export type FlowBasis = "observed" | "soFar" | "forecast";
export type FlowDir = "up" | "down" | "same" | "unknown";

/** 隣り合う 2 日のつなぎ（from の日 → to の日）。d は後の日 − 前の日（見せる桁にそろえてから引いた差）。 */
export interface FlowEdge {
  from: string;
  to: string;
  d: number | null;
  bound?: "atLeast" | "atMost";
  basis: FlowBasis;
  /** 前の日・後の日の値が確定前（速報・予報の確定前の印）。値の質として答えに運ぶ（外部レビュー 1 必須 7）。
   *  両側を分けて持つ（再レビュー必須 2）：昨日の観測→今日の予報のつなぎで、昨日の速報と予報の確定前を取り違えない。 */
  fromProvisional?: true;
  toProvisional?: true;
  why?: FlowEdgeWhy;
}

/** つなぎが日の順に続いているか（前のつなぎの to が次の from）。 */
const oneDay = (e: FlowEdge) => /^\d{4}-\d{2}-\d{2}$/.test(e.from) && addDays(e.from, 1) === e.to;
/** つなぎが日の順に続いているか：どれもちょうど 1 日ぶんで（再レビュー必須 3）、前のつなぎの to が次の from。 */
const continuous = (es: readonly FlowEdge[]) => es.every((e, i) => oneDay(e) && (i === 0 || es[i - 1]!.to === e.from));

/** さかのぼって数えるつなぎの数の上限（12/23 渡辺さん「おすすめで」：7 日）。 */
export const FLOW_LOOKBACK = 7;

/** 「繰り返す」と言う交互のつなぎの数の下限（12/23 外部レビュー 13：4 つ＝5 日分。それより短い交互は「変わる」）。 */
export const ZIGZAG_MIN = 4;

/** 6 つの状態の名前：続く・変わる・繰り返す・動き出す・横ばい・分からない（並びの表 docs/day-flow.md の見出しは試験が付ける）。 */
export const FLOW_STATES = ["run", "turn", "zigzag", "start", "flat", "unknown"] as const satisfies readonly FlowState["state"][];

/** つなぎの後の日が、これからのこと（予報）か。 */
const IS_AHEAD: Readonly<Record<FlowBasis, boolean>> = { observed: false, soFar: false, forecast: true };

type Way = "up" | "down";
/** さかのぼった数。exact でなければ下限（「以上」）。 */
export interface FlowCount {
  n: number;
  exact: boolean;
}

export type FlowState =
  | { state: "unknown"; at: "last" | "prev" | "none" }
  | ({ state: "flat" } & FlowCount)
  | { state: "start"; dir: Way }
  | ({ state: "run"; dir: Way } & FlowCount)
  | ({ state: "zigzag"; dir: Way } & FlowCount)
  | { state: "turn"; dir: Way; before: FlowCount };

/** つなぎの向き（契約の「つなぎの向き」）。 */
export function flowDirOf(e: Pick<FlowEdge, "d" | "bound">): FlowDir {
  const line = WORD_BOUNDS.nearSame.run;
  if (e.d == null || !Number.isFinite(e.d)) return "unknown";
  if (e.bound === "atLeast") return e.d >= line ? "up" : "unknown";
  if (e.bound === "atMost") return e.d <= -line ? "down" : "unknown";
  return Math.abs(e.d) < line ? "same" : e.d > 0 ? "up" : "down";
}

/**
 * つなぎの小さな動き（12/23 23:17 渡辺さん、傾向の材料）：連続の向き（flowDirOf）が「ほぼ同じ」でも、差の符号は捨てずに返す。
 * slightUp・slightDown＝1℃ 未満の上がり・下がり、none＝差 0、clear＝1℃ 以上（向きは flowDirOf）、unknown＝決められない。
 * 下限・上限の差は、線を越えていれば clear。越えていなければ、このあと越えるかもしれないので決めない。
 */
export type FlowWeight = "slightUp" | "slightDown" | "none" | "clear" | "unknown";

export function flowWeightOf(e: Pick<FlowEdge, "d" | "bound">): FlowWeight {
  const dir = flowDirOf(e);
  if (dir === "unknown" || e.d == null) return "unknown";
  if (dir === "up" || dir === "down") return "clear";
  if (e.d === 0) return "none";
  return e.d > 0 ? "slightUp" : "slightDown";
}

/** 並びの終わりからさかのぼって、want の向きが続いた数（runBack：分からない向きで止まり、確かな別の向きなら exact）。 */
const countBack = (dirs: readonly FlowDir[], want: FlowDir): FlowCount => {
  const r = runBack(dirs.map((d, i) => ({ t: String(i), state: d === "unknown" ? null : d === want })));
  return { n: r.n, exact: r.exact };
};

/** 交互が続いた数（終わりから、向きのあるつなぎが 1 つごとに逆を向く間）。始まりか、分からない・ほぼ同じ・同じ向きで止まる。 */
const alternateBack = (dirs: readonly FlowDir[]): FlowCount => {
  let n = 1;
  for (let i = dirs.length - 2; i >= 0; i--) {
    const d = dirs[i]!;
    if ((d === "up" || d === "down") && d !== dirs[i + 1]) n++;
    else return { n, exact: d !== "unknown" };
  }
  return { n, exact: false };
};

/**
 * 向きの並び（古い → 新しい。最後が主文のつなぎ）から状態を 1 つ。並びは FLOW_LOOKBACK までの長さを読む（それより前は見ない）。
 * 64 通り（a・b・c がそれぞれ 4 つ）のどれにも、ちょうど 1 つの状態を返す（試験が表で見張る）。
 */
export function flowStateOfDirs(all: readonly FlowDir[]): FlowState {
  const dirs = all.slice(-FLOW_LOOKBACK);
  const c = dirs.at(-1);
  const b = dirs.at(-2);
  const a = dirs.at(-3);
  if (c == null) return { state: "unknown", at: "none" };
  if (c === "unknown") return { state: "unknown", at: "last" };
  if (c === "same") return { state: "flat", ...countBack(dirs, "same") };
  if (b == null || b === "unknown") return { state: "unknown", at: "prev" };
  if (b === "same") return { state: "start", dir: c };
  if (b === c) return { state: "run", dir: c, ...countBack(dirs, c) };
  if (a === c) {
    const z = alternateBack(dirs);
    if (z.n >= ZIGZAG_MIN) return { state: "zigzag", dir: c, ...z };
  }
  return { state: "turn", dir: c, before: countBack(dirs.slice(0, -1), b) };
}

/** さかのぼった数の内訳：観測（今日ここまでを含む）で確かめたつなぎ seen と、予報のつなぎ ahead。 */
export interface FlowSplit {
  seen: number;
  ahead: number;
}

/** その状態が、終わりから何本のつなぎを数えたか。 */
function spanOf(s: FlowState): number {
  switch (s.state) {
    case "run":
    case "zigzag":
    case "flat":
      return s.n;
    case "turn":
      return s.before.n + 1;
    case "start":
      return 2;
    case "unknown":
      return 0;
  }
}

/** つなぎの並びから状態（向きは flowDirOf）。forecast は状態の数えに予報の日が入るか（言葉の「見込み」）、split はその内訳。 */
export function flowStateOf(edges: readonly FlowEdge[]): { state: FlowState; dirs: FlowDir[]; forecast: boolean; split: FlowSplit } {
  const tail = edges.slice(-FLOW_LOOKBACK);
  for (let i = 1; i < tail.length; i++) if (tail[i - 1]!.to !== tail[i]!.from) throw new Error(`流れの状態：つなぎが続いていない ${tail[i - 1]!.to}→${tail[i]!.from}`);
  const dirs = tail.map(flowDirOf);
  const state = flowStateOfDirs(dirs);
  const counted = tail.slice(tail.length - spanOf(state));
  const ahead = counted.filter((e) => IS_AHEAD[e.basis]).length;
  return { state, dirs, forecast: ahead > 0, split: { seen: counted.length - ahead, ahead } };
}

/**
 * 傾向（12/23 23:17〜23:18 渡辺さん「連続と傾向を同時に持ち、優先順位を重みで決め出す」「別の状態で持つのではなく、既に持っている」）：
 * 連続と同じつなぎの並びを、別の読み方で読む。保存はしない。
 * 読み方 A（12/23 23:20 渡辺さんが選んだ。線は仮置き、根拠と確かめていないことは research/flow-trend/README.md）：最後の TREND_SPAN（5）つのつなぎがどれも値を持ち、
 * 1℃ 以上の逆向きが無く、合計が TREND_SUM（2℃）以上、その向きのつなぎ（小さな動きを含む）が TREND_MOVES（3）つ以上、最後のつなぎもその向き。
 * 下限・上限の差を含む並びは決めない（unknown）。どれにも当たらなければ none。
 */
export const TREND_SPAN = 5;
export const TREND_SUM = 2;
export const TREND_MOVES = 3;

export type FlowItem = "max" | "min";
/** 今日ここまでの値の印：最高はこれより下がらない（下限）、最低はこれより上がらない（上限）。 */
export const SOFAR_BOUND = { max: "atLeast", min: "atMost" } as const satisfies Record<FlowItem, FlowEdge["bound"]>;
export type FlowTrend =
  | { trend: "up" | "down"; sum: number; forecast: boolean; grounds: Grounds; groundsId: GroundsId }
  | { trend: "none" }
  | { trend: "unknown"; why: TrendWhy };

/**
 * 外部レビュー 1 必須 3：日が続いていない並び・全部が予報の並びは決めない（続きの判定と同じに断る）。答えに台帳の確かさを付ける。
 * 傾向はまだどの言葉にもつないでいない（線は渡辺さんの答え待ち、言うときも先のことは言わない＝PR 1254）。
 */
export function flowTrendOf(edges: readonly FlowEdge[], item: FlowItem): FlowTrend {
  if (edges.length < TREND_SPAN) return { trend: "unknown", why: "fewEdges" };
  const tail = edges.slice(edges.length - TREND_SPAN);
  if (!continuous(tail)) return { trend: "unknown", why: "daysBroken" };
  if (tail.every((e) => e.basis === "forecast")) return { trend: "unknown", why: "allForecast" };
  if (tail.some((e) => e.d == null || !Number.isFinite(e.d) || e.bound != null)) return { trend: "unknown", why: "noFixedValue" };
  const ds = tail.map((e) => e.d as number);
  const line = WORD_BOUNDS.nearSame.run;
  const sum = roundJma(ds.reduce((a, b) => a + b, 0), 1);
  const forecast = tail.some((e) => e.basis === "forecast");
  for (const [dir, s] of [["up", 1], ["down", -1]] as const) {
    if (ds.some((d) => d * s <= -line)) continue;
    if (sum * s < TREND_SUM) continue;
    if (ds.filter((d) => d * s > 0).length < TREND_MOVES) continue;
    if (ds[ds.length - 1]! * s <= 0) continue;
    const groundsId = `flow.trend.${item}.${dir}` as GroundsId;
    return { trend: dir, sum, forecast, grounds: groundsOf(groundsId), groundsId };
  }
  return { trend: "none" };
}

/**
 * 札の文の材料（12/23 23:12 渡辺さん「観測　3日間連続で最高気温が上がりました＋明日＋も（は）＋予報　上がる（下がる）見込みです」）。
 * 観測の部品（seen）と予報の部品（ahead）を分け、2 つの関係（同じ向き・逆・ほぼ同じ）もここで決める。言葉の層は比べない・数えない。
 * 並びは入口で確かめる（外部レビュー 1 必須 4）：基準日を受け取り、past は観測だけで日が続き、最後が昨日。soFar・todayFc は昨日→今日、
 *   tomorrowFc は今日→明日。どれかが合わなければ断る（refused、何も言わない）。
 * どこまで数えるか（12/24 0:09 渡辺さん「朝は昨日までで切る」、外部レビュー 1 必須 5）：
 *   今日ここまでの観測が、続きと同じ向きに 1℃ 以上動いたと分かれば、今日まで数え（through today）、予報の部品は明日（今日の予報→明日の予報）。
 *   そうでなければ昨日まで数え（through yesterday）、予報の部品は今日（昨日の観測→今日の予報）。下がりは日が締まるまで今日を確かめられないので、
 *   いつも昨日まで＋今日の見込みになる（上がりと下がりの扱いがそろう）。
 * 予報を越えた日（todayHeld が held でない）は予報の部品を言わない（ahead は unknown、外部レビュー 1 必須 4・前回の必須 4 と同じ守り）。
 * ただし今日が出そろったあと（today）の明日は、今日の観測と明日の予報のつなぎなので、この守りを当てない。
 * ahead：null＝予報が渡されていない（無い）、status unknown＝あるが読めない・使わない（わけ why）。2 つを分けて返す（勧め 5）。
 * 答えは基準日・最後の観測の日・値の質（速報を含むか）を持つ（必須 7）。日が変わったら、呼ぶ側は前の答えを出さない。
 * 確かさは観測の部品と予報の部品で別（勧め 2）。台帳の番号（GROUNDS の id）を指し、研究の場所は台帳だけが持つ（勧め 6）。
 *   seen：観測のつなぎで、1℃ 以上の同じ向きが 2 つ以上続いたとき。rises＝つなぎの数、days＝値の日数（rises＋1、決めたこと 4「上がり 3 回で 4 日間」）。
 *     exact でなければ（さかのぼって止まった）下限。
 */
export interface FlowSayInput {
  /** 最高か最低か。今日ここまでの値の印（最高＝下限 atLeast、最低＝上限 atMost）を決め、答えに運ぶ（再レビュー任意 2）。 */
  item: FlowItem;
  baseDate: string;
  /** 確定した日の観測のつなぎ（古い → 新しい、最後が 一昨日→昨日）。 */
  past: readonly FlowEdge[];
  /** 昨日 → 今日ここまでの観測（最高なら下限 atLeast）。18 時より前に渡す。 */
  soFar?: FlowEdge;
  /** 昨日 → 今日の観測で、今日の値が出そろったもの（TODAY_SETTLED_HOUR 時から。印なし、知り方は observed）。soFar とは一緒に渡さない。
   *  12/24 渡辺さん（札）「18時から今日の観測で言う」：今日の観測を今日の値として数え、明日の予報を続ける。続きが今日で切れたら続きの文は無し。 */
  today?: FlowEdge;
  /** 昨日の観測 → 今日の予報。 */
  todayFc?: FlowEdge;
  /** 今日の予報 → 明日の予報（同じ発表の予報どうし）。 */
  tomorrowFc?: FlowEdge;
  /** 今日の予報が今日ここまでの観測に越えられていないか（todayMaxHeld）。 */
  todayHeld: TodayMaxHeld;
}

export type FlowAhead = { day: "today" | "tomorrow"; status: "ok"; dir: FlowDir; to: string; provisional: boolean } | { day: "today" | "tomorrow"; status: "unknown"; why: FlowAheadWhy };

export interface FlowSay {
  status: "ok" | "refused";
  why?: FlowRefusal;
  item: FlowItem;
  baseDate: string;
  seen: { dir: Way; rises: number; days: number; exact: boolean; to: string; through: "today" | "yesterday"; provisional: boolean } | null;
  ahead: FlowAhead | null;
  relation: "same" | "opposite" | "flat" | null;
  grounds: { seen: Grounds; ahead: Grounds };
  groundsIds: { seen: GroundsId; ahead: GroundsId };
}

/** 今日の最高が出そろったと見なす時刻（日本時間の時）。並びを作る側が、これより前は soFar、これから後は today で渡す。
 *  値は根拠の台帳 flow.today.settled と同じ（試験が照らす）。 */
export const TODAY_SETTLED_HOUR = 18;

const RUN_ID: GroundsId = "flow.run.line";
const AHEAD_ID: GroundsId = "flow.ahead.line";

export function flowSayOf(i: FlowSayInput): FlowSay {
  const b = i.baseDate;
  const base = { item: i.item, baseDate: b, grounds: { seen: groundsOf(RUN_ID), ahead: groundsOf(AHEAD_ID) }, groundsIds: { seen: RUN_ID, ahead: AHEAD_ID } };
  const refused = (why: FlowRefusal): FlowSay => ({ status: "refused", why, seen: null, ahead: null, relation: null, ...base });
  if (!isDay(b)) return refused("badBaseDate");
  const y = addDays(b, -1);
  const past = i.past.slice(-FLOW_LOOKBACK);
  if (!continuous(past)) return refused("pastBroken");
  if (past.some((e) => e.basis !== "observed")) return refused("pastNotObserved");
  if (past.length > 0 && past.at(-1)!.to !== y) return refused("pastNotToYesterday");
  const at = (e: FlowEdge | undefined, from: string, to: string, basis: FlowBasis) => e == null || (e.from === from && e.to === to && e.basis === basis);
  if (!at(i.soFar, y, b, "soFar")) return refused("soFarMismatch");
  if (i.soFar && i.soFar.bound !== SOFAR_BOUND[i.item]) return refused("soFarBound");
  if (i.soFar && i.today) return refused("soFarAndToday");
  if (!at(i.today, y, b, "observed")) return refused("todayMismatch");
  if (i.today?.bound) return refused("todayBound");
  if (!at(i.todayFc, y, b, "forecast")) return refused("todayFcMismatch");
  if (!at(i.tomorrowFc, b, addDays(b, 1), "forecast")) return refused("tomorrowFcMismatch");

  const runOf = (es: readonly FlowEdge[]) => {
    if (es.length === 0) return null;
    const s = flowStateOf(es.slice(-FLOW_LOOKBACK)).state;
    return s.state === "run" ? s : null;
  };
  const todayEdge = i.today ?? i.soFar;
  const settled = i.today != null;
  const withToday = todayEdge ? runOf([...past, todayEdge]) : null;
  const through: "today" | "yesterday" = withToday ? "today" : "yesterday";
  // 今日の値が出そろったあとは、今日で切れた続きを昨日まででは言わない（12/24 渡辺さんの札）
  const run = withToday ?? (settled ? null : runOf(past));
  const counted = through === "today" ? [...past, todayEdge!] : past;
  const seen: FlowSay["seen"] = run
    ? { dir: run.dir, rises: run.n, days: run.n + 1, exact: run.exact, to: counted.at(-1)!.to, through, provisional: counted.slice(-run.n).some((e) => e.fromProvisional || e.toProvisional) }
    : null;

  const toTomorrow = through === "today" || settled;
  const fc = toTomorrow ? i.tomorrowFc : i.todayFc;
  const day = toTomorrow ? "tomorrow" : "today";
  // 予報の確定前：今日の予報のつなぎは後の側（今日の予報）だけ、明日のつなぎは両側とも予報（再レビュー必須 2）
  // 今日が出そろったあとの明日のつなぎは、前の側が今日の観測（再レビュー 3 回目 必須 1）：観測の速報の印は予報の確定前に数えない（続きの側 seen.provisional に残る）
  const fcProvisional = fc != null && (!!fc.toProvisional || (day === "tomorrow" && !settled && !!fc.fromProvisional));
  const soFarDir = i.soFar ? flowDirOf(i.soFar) : "unknown";
  let ahead: FlowAhead | null = null;
  if (fc) {
    const dir = flowDirOf(fc);
    // 出そろった今日のあとの明日は、今日の観測と比べる（flowInput.ts、12/24 渡辺さん）ので、今日の予報を越えたかは響かない
    if (i.todayHeld !== "held" && !settled) ahead = { day, status: "unknown", why: i.todayHeld === "exceeded" ? "fcExceeded" : "fcUnchecked" };
    else if (dir === "unknown") ahead = { day, status: "unknown", why: fc.why ?? "fcNoDir" };
    // 今日ここまでの観測がもう向きを示しているのに、今日の予報の向きが違う（再レビュー必須 1 の 2 行目：もう上がっているのに「今日も下がる」）
    else if (day === "today" && (soFarDir === "up" || soFarDir === "down") && dir !== soFarDir) ahead = { day, status: "unknown", why: "fcAgainstSoFar" };
    else ahead = { day, status: "ok", dir, to: fc.to, provisional: fcProvisional };
  }
  let relation: FlowSay["relation"] = null;
  if (seen && ahead?.status === "ok") relation = ahead.dir === "same" ? "flat" : ahead.dir === seen.dir ? "same" : "opposite";
  return { status: "ok", seen, ahead, relation, ...base };
}
