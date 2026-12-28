// 言葉：今日を、比べ方の相手の日と比べた答え（12/17 案 A、12/18 案 B の矢印の札）。状態（shared/claims/todayPair.ts）の名前から選ぶだけで、数えない・比べない。
// 1 つの項目を、読み上げの 1 文（full）と、札の部品（項目名・大きく出す数・矢印と差・数の下の言葉）の両方で言う。どちらも同じ状態から作る。
// 今日ここまでの観測は「今日ここまでの」を主語にし、「見込み」は付けない（12/15 渡辺さんの決定 ①）。このあと変わりうるときは、短い言葉を添える（12/17「おすすめで」）。
import type { PairItem, PairLater, PairOf, PairOverall, PairVersus, PairWay, TodayPairState } from "../claims/todayPair";
import { type Said, say, sayNumber } from "../said";
import { type OnDay, readState, type Stated } from "../stated";

/** 1 つの項目の札の言葉。unit が無いのは、差を出せないとき。 */
export interface PairCardSaid {
  item: PairItem;
  full: Said;
  label: Said;
  value: Said;
  unit: Said | null;
  delta: Said | null;
  /** 相手の日の値。 */
  partner: Said | null;
  note: Said;
}
/** 相手の呼び方と、見出し。 */
export interface PairVersusSaid {
  name: Said;
  head: Said;
}
export interface TodayPairSaid {
  /** 比べられないわけか、最高と最低をまとめた一言。どちらも言えなければ null。 */
  top: Said | null;
  /** 項目ごとの札。比べられないときは null。 */
  cards: PairCardSaid[] | null;
}

/** 月/日。今日と違う年なら「’25/11/10」。 */
function dateSaid(date: string, year: PairVersus["year"]): Said {
  const md = say`${+date.slice(5, 7)}/${+date.slice(8, 10)}`;
  return year === "same" ? md : say`’${+date.slice(2, 3)}${+date.slice(3, 4)}/${md}`;
}
/** 相手の日の呼び方。日付を選んだときは日付。 */
function nameSaid({ mode, date, year }: PairVersus): Said {
  switch (mode) {
    case "sameDate":
      return say`前年の同じ日`;
    case "sameWeekday":
      return say`前年の同じ曜日`;
    case "yesterday":
      return say`昨日`;
    case "lastWeek":
      return say`先週の同じ曜日`;
    case "nextWeek":
      return say`来週の同じ曜日`;
    case "custom":
      return date == null ? say`` : dateSaid(date, year);
  }
}
/** 差の文の「〜より」の呼び方。 */
function shortSaid({ mode, date, year }: PairVersus): Said {
  switch (mode) {
    case "sameDate":
    case "sameWeekday":
      return say`前年`;
    case "yesterday":
      return say`昨日`;
    case "lastWeek":
      return say`先週`;
    case "nextWeek":
      return say`来週`;
    case "custom":
      return date == null ? say`` : dateSaid(date, year);
  }
}

const LABEL: Record<PairItem, Said> = { max: say`最高`, min: say`最低`, rain: say`降水` };
const UNIT: Record<PairItem, Said> = { max: say`℃`, min: say`℃`, rain: say`mm` };
const wayWord = (item: PairItem, way: "more" | "less"): Said => (item === "rain" ? (way === "more" ? say`多い` : say`少ない`) : way === "more" ? say`高い` : say`低い`);
function laterWord(item: PairItem, later: Exclude<PairLater, null>): Said {
  switch (later) {
    case "open":
      return say`このあと変わることがある`;
    case "crosses":
      return item === "min" ? say`まだ下がりそう` : say`まだ上がりそう`;
  }
}

/** 札に出す値。資料不足なら、表と同じ「]」を添える（DS-10、12/25 渡辺さん）。 */
const shownSaid = (v: number, short: boolean): Said => (short ? say`${sayNumber(v, 1)}]` : sayNumber(v, 1));

function cardSaid({ item, scope, partner, partnerShort, result: r }: PairOf, who: Said): PairCardSaid {
  const label = LABEL[item];
  const unit = UNIT[item];
  const subject = scope === "soFar" ? say`今日ここまでの${label}` : label;
  const base = { item, label, partner: partner == null ? null : say`${shownSaid(partner, partnerShort)}${unit}` };
  const without = (full: Said, note: Said): PairCardSaid => ({ ...base, full, value: say`―`, unit: null, delta: null, note });
  switch (r.kind) {
    case "closing":
      return without(say`${subject}は、0 時の締めの前の値なので、差はまだ出せません`, say`0 時の締めの前の値で、差はまだ出せません`);
    case "insufficient":
      return { ...without(say`${subject}は資料不足の値があるため、差は出せません`, say`資料不足のため差は出せません`), value: shownSaid(r.shownToday, r.short), unit };
    case "missing":
      return r.side === "partner" ? without(say`${who}の${subject}を確認できず、差は出せません`, say`${who}の値を確認できず、差は出せません`) : without(say`この日の${subject}を確認できず、差は出せません`, say`今日の値を確認できず、差は出せません`);
    case "same": {
      const full = say`${subject}はどちらも ${sayNumber(r.today, 1)}${unit}${r.later ? say`（${laterWord(item, r.later)}）` : say``}`;
      return { ...base, full, value: sayNumber(r.today, 1), unit, delta: say`＝`, note: full };
    }
    case "differs": {
      const word = wayWord(item, r.way);
      const by = sayNumber(r.by, 1);
      const later = r.later && laterWord(item, r.later);
      return {
        ...base,
        full: say`${subject}は${who}より ${by}${unit} ${word}${scope === "forecast" ? say`見込み` : later ? say`（${later}）` : say``}`,
        value: sayNumber(r.today, 1),
        unit,
        delta: r.way === "more" ? say`↑${by}` : say`↓${by}`,
        note: say`${scope === "soFar" ? say`ここまで` : say``}${word}${scope === "forecast" ? say`見込み` : say``}${later ? say`、${later}` : say``}`,
      };
    }
  }
}

/** 最高と最低の向きを 1 文に（降水は札で）。言葉は札と同じ「高い・低い」で、暖かい・寒いとは言わない。 */
function overallSaid(o: PairOverall, who: Said): Said {
  const wayOf = (p: PairWay): Said => say`${p.scope === "soFar" ? say`ここまで` : say``}${wayWord("max", p.way)}${p.scope === "forecast" ? say`見込み` : say``}`;
  if (o.kind === "together") return say`最高も最低も、${who}より${wayOf(o.max)}`;
  return say`最高は${who}より${wayOf(o.max)}、最低${o.kind === "also" ? say`も` : say`は`}${wayOf(o.min)}`;
}

export function pairVersusSaid(s: Stated<OnDay<PairVersus>>): PairVersusSaid {
  const { of: v } = readState(s);
  const name = nameSaid(v);
  if (v.date == null) return { name, head: v.mode === "sameDate" ? say`前年の同じ日付と比べて` : say`${name}と比べて` };
  return { name, head: v.mode === "custom" ? say`${name}と比べて` : say`${name}（${dateSaid(v.date, v.year)}）と比べて` };
}

export function todayPairSaid(s: Stated<OnDay<TodayPairState>>): TodayPairSaid {
  const { of } = readState(s);
  const p = of.pair;
  switch (p.kind) {
    case "noPartner":
      return { top: say`前年に同じ日付（2/29）が無く、比べられません`, cards: null };
    case "partnerAbsent": {
      const what = say`${nameSaid(of.versus)}の${p.from === "future" ? say`予報` : say`記録`}`;
      return { top: p.why === "failed" ? say`${what}を取れず、比べられません` : say`${what}が無く、比べられません`, cards: null };
    }
    case "todayAbsent":
      return { top: say`今日の予報をまだ取れておらず、比べられません`, cards: null };
    case "compared": {
      const who = shortSaid(of.versus);
      return { top: p.overall && overallSaid(p.overall, who), cards: p.items.map((x) => cardSaid(x, who)) };
    }
  }
}
