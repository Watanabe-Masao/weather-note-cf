// 雨の続きの「数えた日」（12/18 渡辺さん「正しくカウントされてるか確認したい」）。今日のページの前後の日との言葉（NearWords.tsx）が並べる。
// 並べる日は演算の答え（Finding.evidence の使った値・Finding.excluded の外した日とわけ）と入口の確定前の日だけから作り、ここで数え直さない。
import { addDays } from "../../../shared/dates";
import type { StreakInput } from "../../../shared/words/rainDry";

/** 1 日の箱：日付・雨の量・その日の扱い（数えた・1 mm 以上・分からない）・速報か。 */
export interface RainDay {
  date: string;
  mm: number | null;
  /** counted＝1 mm 未満で数えた日、edge＝続きの前の 1 mm 以上の日、unknown＝分からない日（数えを止めた・上限に入れた）。 */
  role: "counted" | "edge" | "unknown";
  why?: string;
  provisional: boolean;
}

/** 数えた日を、演算の答え（使った値と外した日）から並べる。続きの前の 1 mm 以上の日（edge）があればそこから、無ければ期間の頭から、昨日まで。 */
export function rainDaysOf(i: StreakInput): RainDay[] {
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

