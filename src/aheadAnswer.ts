// この先 3 日の答え（段3 の 2 つ目）。4 つの問いの対応表（shared/claims/questions.ts）の「この先」を、今日の答えと同じ枠に 1 行で言う。
// 決まったこと（J8）：明日から 3 日、前年の同じ日付と比べた最高気温。向きは表に出す桁どうしの差（N9、diffSentence と同じ丸め）で、
// 高い・同じ・低いの日の数を言う。比べられない日（前年の記録が無い・取れない・予報が無い・資料不足・閏日）は数えず、比べられた日の数を添える（L2）。
// 言い方は結論だけ（rd-25「最初は結論だけ」）：どの日が高いかは表と比較の画面にある。読み込み中は何も言わない（途中で数を言い切らない）。
import { closingPending } from "../shared/claims/day";
import { addDays } from "../shared/dates";
import { roundJma } from "../shared/numbers";
import { sameDateBack } from "../shared/prevYear";
import type { WeatherRow } from "../shared/types";
import { seriesInsufficient } from "./compareBoardRead";
import { digitsOf, num, UNIT } from "./design/format";
import type { DayState } from "./todayAnswer";

/** この先の日の数（明日から）。 */
export const AHEAD_DAYS = 3;

/**
 * この先の日（明日から 3 日）と、それぞれの相手。相手は比べ方の画面と同じ（12/18 渡辺さん「比べ方に合わせてください」：App の partner を渡す）。
 * 渡さないときは前年の同じ日付（閏日は null）。
 */
export const aheadPairs = (today: string, partnerOf: (day: string) => string | null = sameDateBack): { day: string; partner: string | null }[] =>
  Array.from({ length: AHEAD_DAYS }, (_, i) => addDays(today, i + 1)).map((day) => ({ day, partner: partnerOf(day) }));

type Side = { row: WeatherRow | null; state: DayState };

export interface AheadAnswer {
  /** 1 行の答え（読み込み中は null）。 */
  line: string | null;
  loading?: true;
  /** 日ごとの向き（aheadPairs の順。1 高い・0 同じ・−1 低い・null 比べられない）。見た目で示す所が文と同じ判定を使うため。 */
  dirs?: (1 | 0 | -1 | null)[];
}

/** 1 日の向き：1 高い・0 同じ・−1 低い。比べられない日は null。 */
function direction(a: Side, b: Side | null): 1 | 0 | -1 | null {
  if (!b || !a.row || !b.row) return null;
  if (seriesInsufficient(a.row, "max") || seriesInsufficient(b.row, "max")) return null; // 資料不足（「]」）からは向きを作らない（DS-10）
  if (closingPending(a.row, "max") || closingPending(b.row, "max")) return null; // 0 時の締めの前の速報（下限）からは作らない（S2）
  const va = num(a.row.max);
  const vb = num(b.row.max);
  if (va == null || vb == null) return null;
  const digits = digitsOf(UNIT.temp);
  const d = roundJma(roundJma(va, digits) - roundJma(vb, digits), digits);
  return d > 0 ? 1 : d < 0 ? -1 : 0;
}

/**
 * この先 3 日の答え。days は aheadPairs の順に、その日（予報）と相手（前年の同じ日付、閏日は null）の行（store.getDay の row と state）。
 * どれかがまだ読み込み中（empty）なら loading。
 */
/** name は相手の呼び方（「前年の同じ日」「1週前の同じ曜日」など、src/todayAnswer.ts aheadVsName）。 */
export function aheadAnswer(days: { a: Side; b: Side | null }[], name = "前年の同じ日"): AheadAnswer {
  if (days.some(({ a, b }) => (a.state === "empty" && !a.row) || (b != null && b.state === "empty" && !b.row))) return { line: null, loading: true };
  const each = days.map(({ a, b }) => direction(a, b));
  const dirs = each.filter((d): d is 1 | 0 | -1 => d != null);
  const n = days.length;
  if (!dirs.length) return { line: `明日から${n}日は、${name}と比べられる日がありません`, dirs: each };
  const count = (d: 1 | 0 | -1) => dirs.filter((x) => x === d).length;
  const parts = ([[1, "高い"], [0, "同じ"], [-1, "低い"]] as const).filter(([d]) => count(d) > 0);
  const k = dirs.length;
  // 全部が同じ向きなら「3日とも」。そうでなければ、高い・同じ・低いの日の数を並べる（0 日の向きは言わない）。
  // 「同じ」を含むときは「より」で言えないので「と比べ、」にする。比べられない日があれば、比べられた日の数を添える。
  const body =
    parts.length === 1
      ? `${k > 1 ? `${k}日とも` : ""}${name}${parts[0][0] === 0 ? "と同じ" : `より${parts[0][1]}`}見込み`
      : `${name}${count(0) ? "と比べ、" : "より"}${parts.map(([d, w]) => `${w}日が${count(d)}日`).join("・")}の見込み`;
  return { line: `明日から${n}日${k < n ? `のうち比べられた${k}日` : ""}の最高は、${body}`, dirs: each };
}
