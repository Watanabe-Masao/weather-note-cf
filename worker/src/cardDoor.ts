// Worker の札の出口。札を端末へ返すのはここだけで、返すのは札の置き場（cards/today.ts）が事実から作った札だけ。
// 呼ぶ側（index.ts）が渡すのは事実で、札や文は渡せない。中の文は言葉の層が作った物（Said）で、ただの文字は型が合わず、型を偽っても返す前に落ちる。
// 決めた欄だけを写すので、札に足した余分な物も端末へ出ない。このファイルは文もデータの読み出しも持たない（test/layers の exit.keys・card.reads）。
import type { CardWire } from "../../shared/cardWire";
import { readSaid } from "../../shared/said";
import { TODAY_CARDS } from "../../shared/todaySelect";
import type { CardFacts, SaidCard } from "./cards/card";
import { todayCards } from "./cards/today";

const IDS: ReadonlySet<string> = new Set(TODAY_CARDS.map((c) => c.id));

/** 札を、送る形にする（外から読むのは試験だけ）。 */
export const wireOf = (facts: CardFacts, cards: readonly SaidCard[]): CardWire => ({
  day: facts.today,
  station: facts.station,
  cards: cards.map((c) => {
    if (!IDS.has(c.card)) throw new TypeError("札の台帳に無い札");
    return { card: c.card, main: readSaid(c.main), more: c.more.map((s) => readSaid(s)) };
  }),
});
/** 途中に取り置かせない（日付や観測が変わった後に、前の札を出さない）。取り置くと決めたら、秒数をここに書く。 */
export const cardReply = (facts: CardFacts): Response => Response.json(wireOf(facts, todayCards(facts)), { headers: { "cache-control": "no-store" } });
