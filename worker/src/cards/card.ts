// Worker が決めた札の形と、札が受け取る事実。札の置き場（worker/src/cards/）は、渡された事実を状態の層へ、状態を言葉の層へ渡して、札の形にするだけ。
//   文   … 言葉の層が作った文（Said）だけ
//   データ … 自分では読まない。読んだ物を引数で受け取る（test/layers の card.reads）
// 1 つのファイルに 1 枚。使える言葉は、札の台帳（TODAY_CARDS）でその札に書いた物だけ（card.ledger）。
// 端末へ返せるのは出口（worker/src/cardDoor.ts）だけ。図のための数は、状態の層が決めた点（shared/plotted.ts の Plotted）で渡し、ここでも画面でも中を見て判断しない。
import type { SaidCard } from "../../../shared/cardWire";
import type { Clock, Day, PastDay, SeenDay, StationId, TenDay } from "../../../shared/facts";
import type { OfficialDay } from "../../../shared/jmaOfficial";
import type { WeatherRow } from "../../../shared/types";

export type { SaidCard } from "../../../shared/cardWire";
/** 札を作る元の事実。読むのは取得と保存の側で、札を足すときに、その札が要る事実をここに足す（線・真偽・状態の名前は足さない）。 */
export interface CardFacts {
  today: Day;
  station: StationId;
  /** 今の時刻。 */
  now: Clock;
  /** 今日ここまでと、前の日の観測（1 日 1 行。Worker に残していない地点は空）。 */
  recent: readonly SeenDay[];
  /** おとといから今日ここまでの、1 時間ごとの観測（同じく空のことがある）。 */
  hours: readonly WeatherRow[];
  /** 31 日前から今朝までの、夕方から朝（17〜24 時と 1〜9 時）の 1 時間ごとの気温（気温のほかの項目は入っていない。同じく空のことがある）。 */
  nights: readonly WeatherRow[];
  /** 昨日の 10 分ごとの気温（同じく空のことがある）。 */
  ten: readonly TenDay[];
  /** 今日から先の、気象庁の予報（同じく空のことがある）。 */
  ahead: readonly OfficialDay[];
  /** 1978 年から昨日までの日ごとの値（古い順。表がまだ無い地点は空）。 */
  past: readonly PastDay[];
}
/** 札 1 枚を作る関数。言えることが無い・札に出す線を越えないときは null（ほかの札との並びや枚数は、ここでなく札選びが決める）。 */
export type CardMaker = (facts: CardFacts) => SaidCard | null;
