// Worker が決めた札の形。札の置き場（worker/src/cards/）は、渡された事実を状態の層へ、状態を言葉の層へ渡して、この形にするだけ。
//   文   … 言葉の層が作った文（Said）だけ
//   データ … 自分では読まない。読んだ物を引数で受け取る（test/layers の card.reads）
// 端末へ返せるのは出口（worker/src/cardDoor.ts）だけ。札が図のために数を渡すときは、ここに欄を足す前に、数で判断しない渡し方を決める。
import type { Said } from "../../../shared/said";
import type { TodayCardId } from "../../../shared/todaySelect";

export interface SaidCard {
  card: TodayCardId;
  /** 主文。 */
  main: Said;
  /** 続きの文（無ければ空）。 */
  more: readonly Said[];
}
