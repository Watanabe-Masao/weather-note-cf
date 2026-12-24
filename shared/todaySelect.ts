// 今日の札の決まり（主張の選択）。12/22 渡辺さん「おすすめで」、設計 https://claude.ai/artifact/FXxzpGHJ8PGVhV7acSKcF8 。
// 今日のページの「今日の目立つこと」に、どの札を何枚出すかを決める 1 か所。画面は選ばれた札を描くだけにする。
// - 候補は言葉の層で成り立った言葉（sayOneOf の答え）と、その言葉が持つ「札に出す線」（rainDryCardShown など）の答え。
//   選ぶ側で線を引き直さない（目立つかは各言葉の線が決める）。
// - 点数は使わない。話の種類の決まった順（STORY_ORDER）→ 台帳の順で並べる。同じ材料ならいつも同じ札が選ばれる。
// - 同じ項目の札は先の 1 枚だけ（12/19 21:51 の「いったん両方出す」を 12/22 に変えた）。
// - 急ぎは上限に数えず先頭に出す。上限は 2 枚。0 枚の日は quiet（何もない日の一言は気温の「ふつう」だけで言う。言葉は別に作る）。
// - 「このあと」は最初の版に入れない（言葉がまだ無い）。
import type { WordResult } from "./words/rule";

/** 話の種類。並びがそのまま選ぶ順（急ぎ・出来事・記録に近い・ふつうから外れる/季節の位置・比べ・暦）。 */
export const STORY_ORDER = ["urgent", "event", "nearRecord", "offUsual", "compare", "almanac"] as const;
export type StoryKind = (typeof STORY_ORDER)[number];

/** 札が話す項目。同じ項目の札は 1 枚だけ出す。 */
export type CardItem = "max" | "min" | "rain" | "sun" | "wind";

export interface CardEntry {
  id: string;
  kind: StoryKind;
  item: CardItem;
  /** 言葉の正本（リポジトリの根からの道）。今日のページの札が読む言葉は、ここに無ければ見張りで落ちる。 */
  words: readonly string[];
}

/** 今日のページの札の台帳。同じ種類の中はこの順。 */
export const TODAY_CARDS = [
  { id: "rainDry", kind: "event", item: "rain", words: ["shared/words/rainDry.ts"] },
  { id: "minLow", kind: "nearRecord", item: "min", words: ["shared/words/minLow.ts"] },
  { id: "lastYearMax", kind: "nearRecord", item: "max", words: ["shared/words/lastYearMax.ts"] },
  { id: "seasonTemp", kind: "offUsual", item: "max", words: ["shared/words/seasonTemp.ts"] },
  // 「この時季としては高め・低め」（usualOf）。季節名で言える日は季節の札を先にする（同じ最高の話なので 1 枚だけ残る）。
  { id: "usualMax", kind: "offUsual", item: "max", words: ["shared/words/usualTemp.ts"] },
  { id: "usualMin", kind: "offUsual", item: "min", words: ["shared/words/usualTemp.ts"] },
  { id: "monthRainDays", kind: "compare", item: "rain", words: ["shared/words/monthRainDays.ts"] },
  // 続きが言える日は、同じ札の文が続きの文（maxRun）に替わる（12/24 渡辺さん「見本の形でつなぐ」。作るのは worker/src/cards/maxFlow.ts）。
  { id: "maxFlow", kind: "compare", item: "max", words: ["shared/words/maxFlow.ts", "shared/words/maxNear.ts", "shared/words/maxRun.ts"] },
  { id: "solstice", kind: "almanac", item: "sun", words: ["shared/words/solstice.ts"] },
] as const satisfies readonly CardEntry[];
export type TodayCardId = (typeof TODAY_CARDS)[number]["id"];

/** 「今日の目立つこと」の上限（急ぎは数えない）。 */
export const TODAY_MAX_CARDS = 2;

export interface Candidate<Id extends string = TodayCardId> {
  card: Id;
  /** 言葉の層の答え。accepted でなければ札にしない。 */
  result: WordResult;
  /** その言葉が持つ「札に出す線」の答え（rainDryCardShown など）。線を持たない言葉は true。 */
  shown: boolean;
}

export type DropReason = "not-said" | "below-line" | "same-item" | "over-limit";

export interface Selection<Id extends string = TodayCardId> {
  /** 出す札（急ぎ → 選ばれた順）。 */
  picked: readonly Candidate<Id>[];
  /** 出さない札と、そのわけ（試験と画面の確かめ用）。 */
  dropped: readonly { card: Id; why: DropReason }[];
  /** 出す札が 1 枚も無い日（何もない日の一言を言う）。 */
  quiet: boolean;
}

export function selectToday<Id extends string = TodayCardId>(
  candidates: readonly Candidate<Id>[],
  ledger: readonly CardEntry[] = TODAY_CARDS,
  limit = TODAY_MAX_CARDS,
): Selection<Id> {
  const rank = new Map(ledger.map((e, i) => [e.id, i]));
  const entryOf = (id: string): CardEntry => {
    const e = ledger.find((x) => x.id === id);
    if (!e) throw new Error(`todaySelect: 台帳に無い札 ${id}`);
    return e;
  };
  const seen = new Set<string>();
  for (const c of candidates) {
    entryOf(c.card);
    if (seen.has(c.card)) throw new Error(`todaySelect: 同じ札が 2 回 ${c.card}`);
    seen.add(c.card);
  }
  const dropped: { card: Id; why: DropReason }[] = [];
  const live = candidates.filter((c) => {
    if (c.result.kind !== "accepted") return dropped.push({ card: c.card, why: "not-said" }), false;
    if (!c.shown) return dropped.push({ card: c.card, why: "below-line" }), false;
    return true;
  });
  const order = (c: Candidate<Id>) => STORY_ORDER.indexOf(entryOf(c.card).kind) * ledger.length + rank.get(c.card)!;
  const sorted = [...live].sort((a, b) => order(a) - order(b));
  const urgent: Candidate<Id>[] = [];
  const rest: Candidate<Id>[] = [];
  const items = new Set<CardItem>();
  for (const c of sorted) {
    const e = entryOf(c.card);
    if (e.kind === "urgent") {
      urgent.push(c);
      items.add(e.item);
      continue;
    }
    if (items.has(e.item)) {
      dropped.push({ card: c.card, why: "same-item" });
      continue;
    }
    if (rest.length >= limit) {
      dropped.push({ card: c.card, why: "over-limit" });
      continue;
    }
    rest.push(c);
    items.add(e.item);
  }
  const picked = [...urgent, ...rest];
  return { picked, dropped, quiet: picked.length === 0 };
}
