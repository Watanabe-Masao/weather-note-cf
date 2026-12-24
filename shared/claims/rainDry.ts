// 1 mm 以上の雨が無い日の続き（streak.dryDays、agg.streak@1）の材料：公開の入口 aggregateOf の答えと、呼んだ引数の組。
// Finding は地点と期間を持たないので、ここで組にする（W2-02。呼ぶ側が別の期間と組にしないように）。
import { addDays } from "../dates";
import { aggregateOf, type AggDay } from "../wpe/publicPeriod";
import type { Finding } from "../wpe/types";

/** 入口（aggregateOf）を呼んだときの引数と、返ってきた Finding。 */
export interface StreakRaw {
  finding: Finding;
  meaning: string;
  where: string;
  frame: { from: string; to: string };
  /** 入口（aggregateOf）が返した facts.provisional：確定前（速報）の日。 */
  provisional: readonly string[];
}

/** 続きの形：確定（間に分からない日が無い）・範囲（始まりは確かだが、間に分からない日がある）・少なくとも（期間の頭まで続き、始まりの前の日を確かめていない）。 */
export type DryShape = "exact" | "range" | "open";
/** 言葉と画面が読む状態（主張から決める）。 */
export interface RainDryNow {
  /** 数えた決まり：1 mm に満たない日か（主張の params。文の「1 mm 以上の雨が無い日」と合うか）。 */
  line: "1mm" | "other";
  counts: "below" | "reached" | "other";
  /** 保証の印（lower・upper）から決めた形。印と中身（edge・unknownDays・most）が食い違えば null（その主張では言わない、R4-11）。 */
  shape: DryShape | null;
  /** 続きの終わりの日。 */
  end: string;
  /** 確かめた続きの日数と、上の端。some は 1 日以上か（数が無ければ null）。 */
  n: number | null;
  most: number | null;
  some: boolean | null;
  /** 最後に 1 mm 以上降った日：期間の終わり（基準日）から何日前か（下の端・上の端）と、確定のときの日付。 */
  ago: { from: number; to: number; date: string } | null;
  /** 数えた日（続きの前の 1 mm 以上の日から昨日まで。無ければ期間の頭から）に、確定前の日がある（R4-05）。 */
  provisional: boolean;
  /** 数えた日の一覧と、数えた日数。 */
  days: readonly RainDay[];
  counted: number;
}
export type StreakInput = StreakRaw & { now: RainDryNow };

/** 雨の続きの「数えた日」（12/18 渡辺さん「正しくカウントされてるか確認したい」）の 1 日。並べる日は演算の答えと入口の確定前の日だけから作り、数え直さない。
 * 1 日の箱：日付・雨の量・その日の扱い（数えた・1 mm 以上・分からない）・速報か。 */
export interface RainDay {
  date: string;
  mm: number | null;
  /** counted＝1 mm 未満で数えた日、edge＝続きの前の 1 mm 以上の日、unknown＝分からない日（数えを止めた・上限に入れた）。 */
  role: "counted" | "edge" | "unknown";
  why?: string;
  provisional: boolean;
}

/** 数えた日を、演算の答え（使った値と外した日）から並べる。続きの前の 1 mm 以上の日（edge）があればそこから、無ければ期間の頭から、昨日まで。 */
export function rainDaysOf(i: StreakRaw): RainDay[] {
  const f = i.finding;
  const edge = typeof f.claim.edge === "string" ? f.claim.edge : null;
  const used = new Map(f.evidence.map((e) => [e.t, e.v]));
  const out = new Map(f.excluded.map((e) => [e.t, e.why]));
  const days: RainDay[] = [];
  for (let d = edge ?? i.frame.from; d <= f.subject.to; d = addDays(d, 1)) {
    const mm = used.get(d) ?? null;
    days.push({
      date: d,
      mm,
      role: d === edge ? "edge" : mm == null ? "unknown" : "counted",
      ...(mm == null && out.has(d) ? { why: out.get(d)! } : {}),
      provisional: i.provisional.includes(d),
    });
  }
  return days;
}

const num = (x: unknown): number | null => (typeof x === "number" && Number.isFinite(x) ? x : null);
/** R4-11（12/18 外部レビュー R4）：印で決め、中身は印と食い違わないかを照らすだけ。印：確定＝印なし、範囲＝lower n と upper most、少なくとも＝lower n だけ。 */
function shapeOf({ claim, lower = [], upper = [] }: Finding): DryShape | null {
  const [low, high] = [lower.includes("n"), upper.includes("most")];
  const marks = low ? (high ? "range" : "open") : high ? null : "exact";
  const unknownDays = num(claim.unknownDays);
  const content = unknownDays == null ? null : typeof claim.edge !== "string" ? "open" : unknownDays === 0 ? "exact" : num(claim.most) != null ? "range" : null;
  return marks === content ? marks : null;
}
/** 主張から、言葉と画面が読む状態を決めて添える。 */
export function withRainDryNow(i: StreakRaw): StreakInput {
  const { claim, params, subject } = i.finding;
  const [n, most] = [num(claim.n), num(claim.most)];
  const from = typeof claim.edge === "string" ? claim.edge : i.frame.from;
  const days = rainDaysOf(i);
  return {
    ...i,
    now: {
      line: params.atLeast === 1 ? "1mm" : "other",
      counts: params.meets === 0 ? "below" : params.meets === 1 ? "reached" : "other",
      shape: shapeOf(i.finding),
      end: subject.to,
      n,
      most,
      some: n == null ? null : n >= 1,
      // 何日前は暦の日数（基準日 − 終わりの日 ＋ n〜most）。終わりの日は昨日なので n＋1〜most＋1。
      ago: n == null ? null : { from: n + 1, to: (most ?? n) + 1, date: addDays(i.frame.to, -(n + 1)) },
      provisional: i.provisional.some((d) => d >= from && d <= subject.to),
      days,
      counted: days.filter((d) => d.role === "counted").length,
    },
  };
}

/** 渡された日（古い順、今日を含まない）から作る。日が無い・入口が断ったら null。 */
export function rainDryOf(station: string, today: string, days: readonly AggDay[]): StreakInput | null {
  if (!days.length) return null;
  const frame = { from: days[0]!.date, to: today };
  const a = aggregateOf("streak.dryDays", station, [...days], frame);
  const finding = a.result && "finding" in a.result ? a.result.finding : undefined;
  if (!a.answer.ok || !finding || !a.facts) return null;
  return withRainDryNow({ finding, meaning: "streak.dryDays", where: station, frame, provisional: a.facts.provisional });
}
