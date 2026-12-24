// Worker が決めた札が、端末へ届くまでの 1 本の道（2026-12-24 外部レビュー 必須 4「札の返事の道を 1 本にする」）。
// 道の名前は /api/today-cards。
//   Worker … worker/src/index.ts が、この道に来た頼みへ、札の出口（cardDoor.ts の cardReply）の答えをそのまま返す
//   端末   … src/data/todayCards.ts だけがこの道を読み、届いた文をすぐ Said に戻す。文字にできるのは描く部品 src/ui/SaidText.tsx だけ
// ほかの所がこの道の名前を書いたり読んだりしないことは、test/layers の card.route が見る。
import type { Plot, Plotted } from "./plotted";
import type { Said } from "./said";
import type { TodayCardId } from "./todaySelect";

/** 札 1 枚。文は言葉の層が作った物（Said）だけ。 */
export interface SaidCard {
  card: TodayCardId;
  /** 主文。 */
  main: Said;
  /** 続きの文（無ければ空）。 */
  more: readonly Said[];
  /** 根拠の行（無ければ空）。 */
  basis: readonly Said[];
  /** 図の点（図の無い札は null）。文と同じく、中を読めるのは出口と描く部品だけ（plotted.ts）。 */
  figure: Plotted | null;
}
/** 送っている間の形（Said は、送った所でただの文字になる）。 */
export interface CardWire {
  /** 札の文の「今日」の日と、札の地点。違う日や別の地点の返事を、端末が描かないために付ける。 */
  day: string;
  station: string;
  cards: { card: string; main: string; more: string[]; basis: string[]; figure: Plot | null }[];
}
