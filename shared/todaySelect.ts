// 今日の札の決まり（主張の選択）。12/22 渡辺さん「おすすめで」、設計 https://claude.ai/artifact/FXxzpGHJ8PGVhV7acSKcF8 。
// 今日のページの「今日の目立つこと」に、どの札を何枚出すかを決める 1 か所。画面は選ばれた札を描くだけにする。
// - 候補は、Worker の札の置き場（worker/src/cards/）が作れた札。言葉が成り立たない・「札に出す線」（重さの層など）を越えない札は、
//   札のファイルが null を返して候補に入らない。選ぶ側で線を引き直さない。
// - 呼ぶのは札の出口（worker/src/cardDoor.ts）だけ。ここが読むのは札の名前だけで、文・根拠・図は見ない（型にも出さない）。
// - 落ちない：1 枚のまちがいで、返事全体を消さない（台帳に無い札・2 度目の同じ札は、その札だけ外す）。
// - 点数は使わない。話の種類の決まった順（STORY_ORDER）→ 台帳の順で並べる。同じ材料ならいつも同じ札が選ばれる。
// - 同じ項目の札は先の 1 枚だけ（12/19 21:51 の「いったん両方出す」を 12/22 に変えた）。
// - 急ぎは上限に数えず先頭に出す。上限は 2 枚。0 枚の日は、何もない日の一言を気温の「ふつう」だけで言う（言葉は別に作る）。
//   ここの答えが空でも「何もない日」とは決めない：札が作れなかった日（読めない・落ちた）や、まだ端末が決めている札がある間も空になる。
// - ほかの札に添える行（aside）は札ではないので、上限にも項目にも数えず、いつも最後に置く。画面は、添える先の札が出ている日だけ、その中に描く（12/28）。
// - 「このあと」は最初の版に入れない（言葉がまだ無い）。

/** 話の種類。並びがそのまま選ぶ順（急ぎ・出来事・記録に近い・ふつうから外れる/季節の位置・比べ・暦・ほかの札に添える行）。 */
export const STORY_ORDER = ["urgent", "event", "nearRecord", "offUsual", "compare", "almanac", "aside"] as const;
export type StoryKind = (typeof STORY_ORDER)[number];

/** 札が話す項目。同じ項目の札は 1 枚だけ出す。 */
// season（季節の始まり）と since（1978 年からの順位）は、気温の札（昨日・今日・明日の流れ）とは別の問いなので、別の項目にする（12/28 渡辺さんに見せた見本：最高気温の札と並ぶ）。
// rainShape（昨日の雨がいつ強まったか）も、雨の続き・今月の雨（どちらも rain）とは別の問いなので、別の項目にする（12/29）。
// edgeTime（昨日の最高・最低が、いつもと違う時間に出たか）は、値の流れや順位でなく時刻の話なので、別の項目にする（12/29）。
// nightFall（昨日の夕方から今朝までに何℃下がったか）は、最低気温の値でなく下がり方の話なので、別の項目にする（12/29）。
// spread（昨日の寒暖差・日照・湿りが、最近 5 年のこの時季の端か）は、気温の値や日照の札とは別の問いなので、別の項目にする。3 つのうち 1 枚だけ出る（12/29）。
export type CardItem = "max" | "min" | "rain" | "sun" | "wind" | "season" | "since" | "rainShape" | "edgeTime" | "nightFall" | "spread";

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
  // 季節の始まり（昨日がはじめての冬日・夏日など）。寒い側と暖かい側で札を分ける（色が札で決まる）。同じ項目なので 1 枚だけ出る。
  { id: "firstCold", kind: "event", item: "season", words: ["shared/words/seasonFirst.ts"] },
  { id: "firstWarm", kind: "event", item: "season", words: ["shared/words/seasonFirst.ts"] },
  // いつもと違う時間に出た日（昨日の最高が日中の外・最低が朝の外で、2℃ 以上違う）。同じ項目なので 1 枚だけ出る（最高が先。めずらしい方）。
  { id: "edgeMax", kind: "event", item: "edgeTime", words: ["shared/words/edgeTimeCard.ts"] },
  { id: "edgeMin", kind: "event", item: "edgeTime", words: ["shared/words/edgeTimeCard.ts"] },
  // 夜の冷え方（昨日の夕方から今朝までの下がりが、前の 30 夜のどれよりも大きい朝）。
  { id: "nightFall", kind: "event", item: "nightFall", words: ["shared/words/nightFallCard.ts"] },
  // 寒暖差・日照・湿りの端の日（最近 5 年のこの時季のどの日よりも上か下）。同じ項目なので 1 枚だけ出る（この順）。
  { id: "spreadRange", kind: "event", item: "spread", words: ["shared/words/spreadCard.ts"] },
  { id: "spreadSun", kind: "event", item: "spread", words: ["shared/words/spreadCard.ts"] },
  { id: "spreadDew", kind: "event", item: "spread", words: ["shared/words/spreadCard.ts"] },
  // 昨日の雨の降り方（10mm 以上で、強まった時間を言える日）。
  { id: "rainShape", kind: "event", item: "rainShape", words: ["shared/words/rainShapeCard.ts", "shared/words/rainShape.ts"] },
  // 1978 年からの順位（昨日の最高・最低・雨の量が 3 番目まで）。3 つのうち 1 枚だけ出る（この順）。
  { id: "sinceMax", kind: "nearRecord", item: "since", words: ["shared/words/sinceRank.ts"] },
  { id: "sinceMin", kind: "nearRecord", item: "since", words: ["shared/words/sinceRank.ts"] },
  { id: "sinceRain", kind: "nearRecord", item: "since", words: ["shared/words/sinceRank.ts"] },
  { id: "minLow", kind: "nearRecord", item: "min", words: ["shared/words/minLow.ts"] },
  { id: "lastYearMax", kind: "nearRecord", item: "max", words: ["shared/words/lastYearMax.ts"] },
  { id: "seasonTemp", kind: "offUsual", item: "max", words: ["shared/words/seasonTemp.ts"] },
  // 「この時季としては高め・低め」（usualOf）。季節名で言える日は季節の札を先にする（同じ最高の話なので 1 枚だけ残る）。
  { id: "usualMax", kind: "offUsual", item: "max", words: ["shared/words/usualTemp.ts"] },
  { id: "usualMin", kind: "offUsual", item: "min", words: ["shared/words/usualTemp.ts"] },
  { id: "monthRainDays", kind: "compare", item: "rain", words: ["shared/words/monthRainDays.ts"] },
  // 続きが言える日は、同じ札の文が続きの文（maxRun）に替わる（12/24 渡辺さん「見本の形でつなぐ」。作るのは worker/src/cards/maxFlow.ts）。
  // 18 時の観測が届いたあとの、続きが言えない日の文は maxEvening（12/27 渡辺さん「案の形で直す」。まだ端末が作る）。
  { id: "maxFlow", kind: "compare", item: "max", words: ["shared/words/maxFlow.ts", "shared/words/maxEvening.ts", "shared/words/maxNear.ts", "shared/words/maxRun.ts", "shared/words/plotDay.ts"] },
  { id: "solstice", kind: "almanac", item: "sun", words: ["shared/words/solstice.ts"] },
  // 「今月の雨」の札に添える 1 行：雨の日の数の、1978 年からの順位。
  { id: "monthRainRank", kind: "aside", item: "rain", words: ["shared/words/monthRainRank.ts"] },
] as const satisfies readonly CardEntry[];
export type TodayCardId = (typeof TODAY_CARDS)[number]["id"];

/** 「今日の目立つこと」の上限（急ぎと、ほかの札に添える行は数えない）。 */
export const TODAY_MAX_CARDS = 2;

/** 出さないわけ：台帳に無い・同じ札が 2 度・同じ項目の先の札がある・上限を越えた。 */
export type DropReason = "not-listed" | "twice" | "same-item" | "over-limit";

export interface Selection<C> {
  /** 出す札（急ぎ → 選ばれた順）。 */
  picked: readonly C[];
  /** 出さない札と、そのわけ（試験と確かめ用。端末へは送らない）。 */
  dropped: readonly { card: string; why: DropReason }[];
}

/** 作れた札（順は問わない）から、出す札を選ぶ。 */
export function selectToday<C extends { card: string }>(made: readonly C[], ledger: readonly CardEntry[] = TODAY_CARDS, limit = TODAY_MAX_CARDS): Selection<C> {
  const picked: C[] = [];
  const dropped: { card: string; why: DropReason }[] = [];
  const items = new Set<CardItem>();
  let counted = 0;
  for (const kind of STORY_ORDER)
    for (const e of ledger.filter((x) => x.kind === kind)) {
      const [first, ...again] = made.filter((c) => c.card === e.id);
      if (!first) continue;
      const free = kind === "urgent" || kind === "aside";
      const why = free ? null : items.has(e.item) ? "same-item" : counted >= limit ? "over-limit" : null;
      if (why) dropped.push({ card: e.id, why });
      else {
        picked.push(first);
        items.add(e.item);
        if (!free) counted += 1;
      }
      for (const c of again) dropped.push({ card: c.card, why: "twice" });
    }
  for (const c of made) if (!ledger.some((e) => e.id === c.card)) dropped.push({ card: c.card, why: "not-listed" });
  return { picked, dropped };
}
