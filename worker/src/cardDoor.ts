// Worker の札の出口。札を端末へ返すのはここだけで、返すのは札の置き場（cards/today.ts）が事実から作った札だけ。
// 呼ぶ側（index.ts）が渡すのは事実で、札や文は渡せない。中の文は言葉の層が作った物（Said）で、ただの文字は型が合わず、型を偽っても返す前に落ちる。
// 決めた欄だけを写すので、札に足した余分な物も端末へ出ない。このファイルは文もデータの読み出しも持たない（test/layers の exit.keys・card.reads）。
// 札は 1 枚ずつ作る：1 枚が落ちたら、その札だけを出さず、わけを呼ぶ側に渡して残す（ほかの札は出す）。
// どの札を出すかは札選び（shared/todaySelect.ts の selectToday）が決める。選ぶのは送る形にできた札だけなので、落ちた札が枠や項目を取らない。
import type { CardWire } from "../../shared/cardWire";
import { readPlotted } from "../../shared/plotted";
import { readSaid } from "../../shared/said";
import { selectToday, TODAY_CARDS } from "../../shared/todaySelect";
import type { CardFacts, CardMaker, SaidCard } from "./cards/card";
import { todayCards } from "./cards/today";

// このファイルの中身は、test/layers の card.route が決めた全文と比べる。変えるときは、あちらの全文も同じ PR で直す。
const IDS: ReadonlySet<string> = new Set(TODAY_CARDS.map((c) => c.id));

/** 札 1 枚を、送る形にする（外から読むのは試験だけ）。 */
export const wireOf = (c: SaidCard): CardWire["cards"][number] => {
  if (!IDS.has(c.card)) throw new TypeError("札の台帳に無い札");
  return { card: c.card, main: readSaid(c.main), more: c.more.map((s) => readSaid(s)), basis: c.basis.map((s) => readSaid(s)), figure: c.figure === null ? null : readPlotted(c.figure) };
};
/** 並んだ札を 1 枚ずつ作り、作れた札から今日出す札を選ぶ（外から読むのは試験だけ）。 */
export const wiresOf = (facts: CardFacts, makers: readonly CardMaker[], failed: (why: string) => void): CardWire["cards"] => {
  const made = makers.flatMap((make) => {
    try {
      const c = make(facts);
      return c === null ? [] : [wireOf(c)];
    } catch (e) {
      failed(String(e));
      return [];
    }
  });
  return [...selectToday(made).picked];
};
/** 途中に取り置かせない（日付や観測が変わった後に、前の札を出さない）。取り置くと決めたら、秒数をここに書く。 */
export const cardReply = (facts: CardFacts, failed: (why: string) => void): Response => Response.json({ day: facts.today, station: facts.station, cards: wiresOf(facts, todayCards, failed) } satisfies CardWire, { headers: { "cache-control": "no-store" } });
