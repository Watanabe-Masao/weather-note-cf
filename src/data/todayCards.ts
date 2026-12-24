// Worker が決めた今日の札の、端末の受け口。札の道（/api/today-cards、shared/cardWire.ts）を読むのはここだけ。
// 届いた文は、ここですぐ Said に戻す。画面は、文を切ったり読んだり言い替えたりできず、描く部品（src/ui/SaidText.tsx）に渡すだけになる。
import type { CardWire, SaidCard } from "../../shared/cardWire";
import { heardPlotted } from "../../shared/plotted";
import { heard } from "../../shared/said";
import { TODAY_CARDS } from "../../shared/todaySelect";
import { fetchJson } from "./fetchJson";

// このファイルの中身は、test/layers の card.route が決めた全文と比べる。変えるときは、あちらの全文も同じ PR で直す。
/**
 * today・station は、画面がいま出している日と地点。違う日や別の地点の返事（日付をまたいだ物など）は、「今日」の意味がずれるので 1 枚も出さない。
 * 台帳に無い札（端末のアプリが古いときの新しい札）は出さない。形の違う返事は落ちる。
 */
export async function todayCards(today: string, station: string, fetcher?: typeof fetch): Promise<SaidCard[]> {
  const got = await fetchJson<CardWire>(`/api/today-cards?station=${station}`, fetcher);
  if (got.day !== today || got.station !== station) return [];
  return got.cards.flatMap((c) => {
    const known = TODAY_CARDS.find((x) => x.id === c.card);
    return known ? [{ card: known.id, main: heard(c.main), more: c.more.map((s) => heard(s)), basis: c.basis.map((s) => heard(s)), figure: c.figure === null ? null : heardPlotted(c.figure) }] : [];
  });
}
