// 並べるのページ（1/1 渡辺さん）：比べると同じ配置で、下の表を、毎日の並びでなく、選んだ比べ方の並び（毎年の同じ日付・毎年の同じ曜日・毎週・毎日・選んだ日）で出すための日の並べ方。
// 画面も通信も持たない純粋な関数。試験は test/data/lineup.test.ts。
import { addDays } from "../shared/dates";
import { yearsBack } from "../shared/prevYear";
import type { CompareMode } from "./compare";

/** 並びのいちばん古い日。1977 年は移転で日付が 2 つあるので、年の並びと同じく 1978 年から（worker/src/dailyHistory.ts）。 */
export const LINE_FIRST_DAY = "1978-01-01";
/** 並べる数の上限（日と週）。年は記録のある 1978 年まで全部。 */
const MAX_BACK: Record<Exclude<CompareMode, "custom">, number> = { yesterday: 120, lastWeek: 104, nextWeek: 104, sameDate: Infinity, sameWeekday: Infinity };
/** 1 年の長さの平均（グレゴリオ暦）。 */
const YEAR_DAYS = 365.2425;

/** 並べるのページの状態。対象日だけを比べると共にし、比べ方・真ん中の日・連動は別に持つ（並べるを触っても、比べる・今日の相手は動かない）。 */
export interface LineState {
  on: boolean;
  mode: CompareMode;
  /** 真ん中の日は、並びのもとの日から何個離れているか（1＝毎日の並びの比較日と同じ日）。 */
  k: number;
  /** 「日付を選ぶ」で並べる日。 */
  days: string[];
  /** 「日付を選ぶ」で真ん中に置く日。 */
  pick: string | null;
  /** 連動：対象日を動かすと並べ直す。個別：並びは base のまま。 */
  linked: boolean;
  /** 個別のときの、並びのもとの日。 */
  base: string;
  /** もとの日から何個さかのぼって並べるか（0 は全部。src/lineupRead.ts の LINE_SIZES）。「日付を選ぶ」では使わない。 */
  size: number;
}
export const LINE_OFF: LineState = { on: false, mode: "sameDate", k: 1, days: [], pick: null, linked: true, base: "", size: 10 };

/** 並びの 1 列。date が null の列は、その年に同じ日付が無い（2 月 29 日）。 */
export interface Slot {
  /** 列の名前（日付。無い日は none-年）。 */
  id: string;
  date: string | null;
  year: number;
}
const slotOf = (date: string): Slot => ({ id: date, date, year: +date.slice(0, 4) });

/**
 * もとの日から k 個離れた日。1 個目は matchDate（毎日の並びの比較日）と同じ。
 * 毎年の同じ曜日は、k 年（365.2425 日 × k）にいちばん近い 7 の倍数だけさかのぼる（1 年前は 364 日前。同じ日付から 4 日より離れない）。
 */
export function lineDate(base: string, mode: Exclude<CompareMode, "custom">, k: number): string | null {
  switch (mode) {
    case "yesterday":
      return addDays(base, -k);
    case "lastWeek":
      return addDays(base, -7 * k);
    case "nextWeek":
      return addDays(base, 7 * k);
    case "sameWeekday":
      return addDays(base, -7 * Math.round((YEAR_DAYS * k) / 7));
    case "sameDate": {
      const d = yearsBack(base, k);
      return d.endsWith("-02-29") && addDays(`${d.slice(0, 4)}-02-28`, 1) !== d ? null : d;
    }
  }
}

/** もとの日を含む並び（古い日が左）。last より先の日は並べない。 */
function slotsOf(base: string, mode: CompareMode, days: readonly string[], last: string, size: number): Slot[] {
  if (mode === "custom") return [...new Set([...days, base])].sort().map(slotOf);
  const out: Slot[] = [slotOf(base)];
  for (let k = 1; k <= Math.min(MAX_BACK[mode], size || Infinity); k++) {
    const date = lineDate(base, mode, k);
    const year = date ? +date.slice(0, 4) : +base.slice(0, 4) - k;
    if (date ? date < LINE_FIRST_DAY || date > last : year < +LINE_FIRST_DAY.slice(0, 4)) break;
    out.push(date ? slotOf(date) : { id: `none-${year}`, date, year });
  }
  return mode === "nextWeek" ? out : out.reverse();
}

export interface Lineup {
  slots: Slot[];
  /** 真ん中の日。並ぶ相手が無いときは null（わけは compareGap）。 */
  look: string | null;
  /** 並びのもとの日から真ん中の日まで、何個離れているか。 */
  k: number;
  base: string;
}

/** 並びの i 列目の、対象日を n 日動かしたときの日（ドラムを滑らせている間の、下の列の中身）。「日付を選ぶ」と個別の並びは動かない。 */
export function rolledDate(l: Lineup, line: LineState, i: number, n: number): string | null {
  const date = l.slots[i].date;
  if (!n || !line.linked || line.mode === "custom") return date;
  const k = Math.abs(i - l.slots.findIndex((s) => s.date === l.base));
  return lineDate(addDays(l.base, n), line.mode, k);
}

interface LineView {
  target: string;
  line: LineState;
}

/** 下の表の並びと、真ん中の日。 */
export function lineupOf(v: LineView, last: string): Lineup {
  const base = v.line.linked ? v.target : v.line.base;
  const slots = slotsOf(base, v.line.mode, v.line.days, last, v.line.size);
  const home = slots.findIndex((s) => s.date === base);
  const at = (i: number): Lineup => ({ slots, base, look: slots[i].date, k: Math.abs(i - home) });
  if (v.line.mode === "custom") {
    const i = slots.findIndex((s) => s.date === v.line.pick);
    return at(i >= 0 ? i : home > 0 ? home - 1 : Math.min(1, slots.length - 1));
  }
  if (slots.length < 2) return { slots, base, look: null, k: 1 };
  const dir = v.line.mode === "nextWeek" ? 1 : -1;
  const start = Math.min(Math.max(home + dir * v.line.k, 0), slots.length - 1);
  // 真ん中の日が無い年（2/29）なら、先へ（並びの端まで無ければ手前へ）いちばん近い、ある日に置く。
  let i = start;
  while (slots[i] && !slots[i].date) i += dir;
  if (!slots[i]) for (i = start; !slots[i].date; ) i -= dir;
  return i === home && start !== home ? { slots, base, look: null, k: 1 } : at(i);
}

/** ‹ › で移る先：日のある、隣の列。無ければ null。 */
export function stepLine(l: Lineup, n: number): string | null {
  const dir = Math.sign(n);
  let i = l.slots.findIndex((s) => s.date === l.look);
  if (i < 0) return null;
  for (let left = Math.abs(n); left > 0; left--) {
    let j = i + dir;
    while (l.slots[j] && !l.slots[j].date) j += dir;
    if (!l.slots[j]) break;
    i = j;
  }
  const d = l.slots[i].date;
  return d === l.look ? null : d;
}

/** 真ん中の列が、並びの何番目か。 */
export const lineAtOf = (l: Lineup): number => l.slots.findIndex((s) => s.date === (l.look ?? l.base));

/** 真ん中から前後 radius 列の、日のある日（取得を頼む範囲）。 */
export function nearSlots(l: Lineup, radius: number): string[] {
  const i = lineAtOf(l);
  return l.slots.slice(Math.max(0, i - radius), i + radius + 1).flatMap((s) => (s.date ? [s.date] : []));
}

/** 並びの中の日を真ん中に置く。並べる数の外にある日なら、並べる数を全部に広げる。どの並びにも無い日は「日付を選ぶ」に足す。 */
export function lookAt<V extends LineView>(v: V, date: string, last: string): V {
  const { slots, base } = lineupOf(v, last);
  const i = slots.findIndex((s) => s.date === date);
  if (i < 0 && v.line.mode !== "custom" && v.line.size) {
    const all = { ...v, line: { ...v.line, size: 0 } };
    if (lineupOf(all, last).slots.some((s) => s.date === date)) return lookAt(all, date, last);
  }
  if (v.line.mode !== "custom" && i >= 0) return { ...v, line: { ...v.line, k: Math.abs(i - slots.findIndex((s) => s.date === base)) } };
  const days = i >= 0 ? v.line.days : [...v.line.days, date].sort();
  return { ...v, line: { ...v.line, mode: "custom", days, pick: date } };
}

/** 比べ方を替える：真ん中の日は 1 個目に戻す。「日付を選ぶ」へは、いま見えている日から始める。 */
export function withLineMode<V extends LineView>(v: V, mode: CompareMode, last: string): V {
  if (mode !== "custom") return { ...v, line: { ...v.line, mode, k: 1, days: [], pick: null } };
  const look = lineupOf(v, last).look ?? addDays(v.target, -1);
  return { ...v, line: { ...v.line, mode, days: [look], pick: look } };
}

/** 「日付を選ぶ」の並びから、真ん中の日を外す。もとの日と、最後の 1 日は外さない。 */
export function dropLook<V extends LineView>(v: V, last: string): V {
  const l = lineupOf(v, last);
  return canDrop(v.line.mode, l) ? { ...v, line: { ...v.line, days: v.line.days.filter((d) => d !== l.look), pick: null } } : v;
}
export const canDrop = (mode: CompareMode, l: Lineup): boolean => mode === "custom" && l.look !== l.base && l.slots.length > 2;
