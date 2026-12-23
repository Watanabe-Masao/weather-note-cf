// Worker が決めた今日の札の、端末の受け口。札の道（/api/today-cards、shared/cardWire.ts）を読むのはここだけ。
// 届いた文は、ここですぐ Said に戻す。画面は、文を切ったり読んだり言い替えたりできず、描く部品（src/ui/SaidText.tsx）に渡すだけになる。
import type { CardWire, SaidCard } from "../../shared/cardWire";
import { heard } from "../../shared/said";
import { TODAY_CARDS } from "../../shared/todaySelect";
import { fetchJson } from "./fetchJson";

/** 台帳に無い札（端末のアプリが古いときの新しい札）は出さない。形の違う返事は落ちる。 */
export async function todayCards(fetcher?: typeof fetch): Promise<SaidCard[]> {
  const got = await fetchJson<CardWire>("/api/today-cards", fetcher);
  return got.cards.flatMap((c) => {
    const known = TODAY_CARDS.find((x) => x.id === c.card);
    return known ? [{ card: known.id, main: heard(c.main), more: c.more.map((s) => heard(s)) }] : [];
  });
}
