// 1 日のまとめの 6 行を、試験で読む文字にする。画面は Said のまま描く（src/ui/SummaryText.tsx）。
// 肌感の言葉・明日の最低・日の出と日の入りは、画面の字の形（「なし」も）で渡せるようにする。
import { SCALE_STEPS, stepOf } from "../../shared/feel";
import { readSaid } from "../../shared/said";
import { type SummaryInput, summaryLines as linesOf } from "../../src/daySummaryLines";

export interface SummaryTextInput extends Omit<SummaryInput, "feel" | "nextMin" | "sun"> {
  /** 7 段の言葉（「肌寒い」など）。 */
  feelWord: string | null;
  nextMin: { v: number; text?: string } | null;
  sun: { rise: string; set: string };
}
const LEVELS = [0, 1, 2, 3, 4, 5, 6] as const;
const clock = (t: string) => (t === "なし" ? null : t);

export function summaryLines({ feelWord, nextMin, sun, ...x }: SummaryTextInput) {
  const level = LEVELS.find((l) => SCALE_STEPS[7][stepOf(l, 7)]!.label === feelWord);
  if (feelWord && level === undefined) throw new Error(`肌感の段に無い言葉：${feelWord}`);
  return linesOf({ ...x, feel: level === undefined ? null : { level, scale: 7 }, nextMin: nextMin && nextMin.v, sun: { rise: clock(sun.rise), set: clock(sun.set) } }).map(({ group, label, said, air }) => ({
    group,
    label,
    text: [...(said ? [readSaid(said)] : []), ...(air ? [air] : [])].join("。"),
  }));
}
