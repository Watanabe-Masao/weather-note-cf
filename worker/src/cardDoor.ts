// Worker の札の出口。札を端末へ返すのはここだけで、受け取るのは言葉の層が作った文（Said）でできた札だけ。
// ただの文字は型が合わず、型を偽っても返す前に落ちる。決めた欄だけを写すので、札に足した余分な物も端末へ出ない。
// このファイルは文もデータの読み出しも持たない（test/layers の exit.keys・card.reads）。
import { readSaid } from "../../shared/said";
import { TODAY_CARDS } from "../../shared/todaySelect";
import type { SaidCard } from "./cards/card";

const IDS: ReadonlySet<string> = new Set(TODAY_CARDS.map((c) => c.id));

export const cardReply = (cards: readonly SaidCard[]): Response =>
  Response.json({
    cards: cards.map((c) => {
      if (!IDS.has(c.card)) throw new TypeError("札の台帳に無い札");
      return { card: c.card, main: readSaid(c.main), more: c.more.map((s) => readSaid(s)) };
    }),
  });
