// 今日の答え（src/todayAnswer.ts）を、試験で読む文字にする。画面は Said と図の点のまま描く（src/ui/todayAnswer/PairCards.tsx）。
import type { CompareMode, FetchedDay } from "../../shared/facts";
import { type Plotted, readPlotted } from "../../shared/plotted";
import { readSaid, type Said } from "../../shared/said";
import type { WeatherRow } from "../../shared/types";
import { todayAnswer, todayPartner } from "../../src/todayAnswer";

const text = (s: Said | null) => s && readSaid(s);
const valueOn = (f: Plotted | null, today: boolean) => (f ? (readPlotted(f).points.find((p) => (p.date === readPlotted(f).day) === today)?.v ?? null) : null);

/** hours・now は、今日ここまでの添え書きを見る試験だけが渡す。 */
export function todayText(today: string, a: FetchedDay, b: FetchedDay | null, opt: { mode?: CompareMode; partner?: string | null; hours?: readonly WeatherRow[]; now?: number } = {}) {
  const { vs, answer } = todayAnswer(today, a, b, opt.hours ?? null, opt.now ?? Date.parse(`${today}T03:00:00Z`), opt.mode, opt.partner === undefined ? todayPartner(today) : opt.partner);
  const cards = (answer?.said.cards ?? []).map((c) => ({
    item: c.item,
    say: readSaid(c.full),
    label: readSaid(c.label),
    value: readSaid(c.value),
    unit: text(c.unit),
    delta: text(c.delta),
    partner: text(c.partner),
    note: readSaid(c.note),
    /** 図の点の値（今日・相手）。 */
    dots: [valueOn(answer!.figures[c.item], true), valueOn(answer!.figures[c.item], false)],
  }));
  return { head: readSaid(vs.head), name: readSaid(vs.name), loading: !answer, none: answer && !answer.said.cards ? text(answer.said.top) : null, headline: answer?.said.cards ? text(answer.said.top) : null, cards, lines: cards.map((c) => c.say) };
}
