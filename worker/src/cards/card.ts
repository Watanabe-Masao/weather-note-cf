// Worker が決めた札の形と、札が受け取る事実。札の置き場（worker/src/cards/）は、渡された事実を状態の層へ、状態を言葉の層へ渡して、札の形にするだけ。
//   文   … 言葉の層が作った文（Said）だけ
//   データ … 自分では読まない。読んだ物を引数で受け取る（test/layers の card.reads）
// 1 つのファイルに 1 枚。使える言葉は、札の台帳（TODAY_CARDS）でその札に書いた物だけ（card.ledger）。
// 端末へ返せるのは出口（worker/src/cardDoor.ts）だけ。札が図のために数を渡すときは、ここに欄を足す前に、数で判断しない渡し方を決める。
import type { SaidCard } from "../../../shared/cardWire";
import type { Day, StationId } from "../../../shared/facts";

export type { SaidCard } from "../../../shared/cardWire";
/** 札を作る元の事実。読むのは取得と保存の側で、札を足すときに、その札が要る事実をここに足す（線・真偽・状態の名前は足さない）。 */
export interface CardFacts {
  today: Day;
  station: StationId;
}
/** 札 1 枚を作る関数。言えることが無ければ null。 */
export type CardMaker = (facts: CardFacts) => SaidCard | null;
