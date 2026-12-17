// 今日の答え（段3 の 1 つ目、12/17 渡辺さん「よろしくお願いします」：案 A）。4 つの問いの対応表（shared/claims/questions.ts）の「今日」を、
// 最初の画面の上に 1 か所で言う。相手は前年の同じ日付（閏日は相手なし：shared/prevYear.ts sameDateBack）、項目は最高・最低・雨の全部（12/14 渡辺さん、8a）。
// 文は日のグラフ・比べのまとめと同じ関数から作る（todayLead で今日ここまでかを読み、diffSentence で差の 1 文）。同じ主張に同じ言葉（食い違い 0）。
// 差を作らない場合：資料不足（「]」、DS-10）・0 時の締めの前の速報（closingPending：最高は下限・最低は上限、S2）。
// 比べられないときは、わけを 1 つに言い分ける（対応表の noneWhy）：前年に同じ日付が無い／前年の記録が無い／今日の予報をまだ取れていない。
import { LEAP_DAY_TEXT } from "../shared/calendar";
import { closingPending } from "../shared/claims/day";
import { sameDateBack } from "../shared/prevYear";
import { type RestTemp, restAhead } from "../shared/restTemp";
import type { WeatherRow } from "../shared/types";
import { diffSentence, todayLead } from "./ui/chartDiff";
import { seriesInsufficient } from "./compareBoardRead";
import { compareNoun, diffDays, type CompareMode } from "./compare";
import { digitsOf, num, shortDay, UNIT } from "./design/format";

/** 片側の日の読み込みの状態（store.getDay の state と同じ言葉）。 */
export type DayState = "ready" | "empty" | "error" | "outside";

export interface TodayAnswer {
  /** 何と比べたか（段 0 に相手を置く）。 */
  head: string;
  /** 項目ごとの 1 文（最高・最低・降水の順）。比べられないときは空。 */
  lines: string[];
  /** 比べられないわけ（lines が空のとき）。 */
  none?: string;
  /** 読み込み中（まだ何も言わない。画面は 3 行分の場所を取っておく：あとから出て表が下に動かないように）。 */
  loading?: true;
}

const ITEMS = [
  { key: "max", label: "最高", unit: UNIT.temp },
  { key: "min", label: "最低", unit: UNIT.temp },
  { key: "rain", label: "降水", unit: UNIT.rain },
] as const;

/** 今日の答えの相手のはじめ（比べ方を渡さないとき）：前年の同じ日付（閏日は null）。 */
export const todayPartner = (today: string): string | null => sameDateBack(today);

/**
 * 今日の答えの相手（12/18 渡辺さん「比べ方に合わせてください」）：比べ方の画面と同じ相手（App の partner）と、その呼び方。
 * name は見出し・比べられないわけの呼び方（前年の同じ日・前年の同じ曜日・昨日・先週の同じ曜日・来週の同じ曜日、日付を選んだときは日付）、
 * noun は差の 1 文の「〜より」（グラフの読み取りと同じ compareNoun、日付を選んだときは日付）。
 */
export interface TodayVs {
  partner: string | null;
  name: string;
  noun: string;
  /** 相手が無いとき（前年に同じ日付が無い）のわけ。 */
  noPartner: string;
}

const VS_NAME: Partial<Record<CompareMode, string>> = { sameDate: "前年の同じ日", sameWeekday: "前年の同じ曜日", yesterday: "昨日", lastWeek: "先週の同じ曜日", nextWeek: "来週の同じ曜日" };

/** 比べ方（mode、表と連動していないときは "custom"）と、その比べ方での今日の相手から、今日の答えの相手を作る。 */
export function todayVs(today: string, mode: CompareMode, partner: string | null): TodayVs {
  const date = partner ? shortDay(partner, today) : "";
  const name = VS_NAME[mode] ?? date;
  return { partner, name, noun: compareNoun(mode, today, today) ?? date, noPartner: `前年に同じ日付（${LEAP_DAY_TEXT}）が無く、比べられません` };
}

/** はじめの相手（前年の同じ日付）。 */
export const defaultVs = (today: string): TodayVs => todayVs(today, "sameDate", todayPartner(today));

/** この先 3 日の相手の呼び方（「明日から3日の最高は、〜より」）。日付を選んだ比べ方は、何日前・何日後の日。 */
export function aheadVsName(today: string, mode: CompareMode, partnerOfToday: string | null): string {
  const named: Partial<Record<CompareMode, string>> = { sameDate: "前年の同じ日", sameWeekday: "前年の同じ曜日", yesterday: "前の日", lastWeek: "1週前の同じ曜日", nextWeek: "1週後の同じ曜日" };
  if (named[mode]) return named[mode]!;
  const n = partnerOfToday ? diffDays(today, partnerOfToday) : 0;
  return n < 0 ? `${-n}日前の日` : `${n}日後の日`;
}

/**
 * 今日の答えがもう言っている比べか（見ている日が今日、相手が前年の同じ日付、項目が最高・最低・降水のどれか）。
 * 比較の画面のシートの差の 1 文は、これが真のとき出さない（同じ差を 2 か所で言わない：結論は上の今日の答え、数は奥の表。12/17 段3）。
 */
export const todayAnswerSays = (today: string, day: string, partner: string | null | undefined, key: string, answerPartner: string | null = todayPartner(today)): boolean =>
  day === today && partner != null && partner === answerPartner && ITEMS.some((x) => x.key === key);


/**
 * 今日の答え。a は今日の行、b は前年の同じ日付の行（store.getDay の row と state）。rest は今日のこのあとの予報（restTempFor）。
 * 読み込み中（どちらかが empty で、まだ取りに行っている）は loading（文は出さない。読めてから出す）。
 */
export function todayAnswer(
  today: string,
  station: string,
  a: { row: WeatherRow | null; state: DayState },
  b: { row: WeatherRow | null; state: DayState } | null,
  rest: RestTemp | null,
  vs: TodayVs = defaultVs(today),
): TodayAnswer {
  const prev = vs.partner;
  if (prev == null) return { head: `${vs.name === "前年の同じ日" ? "前年の同じ日付" : vs.name}と比べて`, lines: [], none: vs.noPartner };
  const head = vs.name === shortDay(prev, today) ? `${vs.name}と比べて` : `${vs.name}（${shortDay(prev, today)}）と比べて`;
  const future = prev > today;
  if (!b || (b.state === "empty" && !b.row) || (a.state === "empty" && !a.row)) return { head, lines: [], loading: true };
  // 取れなかった（error）と、読めたが記録が無い（ready で行なし）を言い分ける（Q4「無い」と「確かめられなかった」）。
  if (!b.row) return { head, lines: [], none: b.state === "error" ? `${vs.name}の${future ? "予報" : "記録"}を取れず、比べられません` : `${vs.name}の${future ? "予報" : "記録"}が無く、比べられません` };
  if (!a.row) return { head, lines: [], none: "今日の予報をまだ取れておらず、比べられません" };
  const ra = a.row;
  const rb = b.row;
  const lines = ITEMS.map(({ key, label, unit }) => {
    const va = num(ra[key]);
    const vb = num(rb[key]);
    const digits = digitsOf(unit);
    const lead = todayLead(ra, station, { key, label }, va, vb, digits, today, today, rest);
    // 締めの前の速報（最高は下限・最低は上限）からは差を作らない（比べの表・ひと目と同じ空欄、12/16 S2）。
    if (closingPending(ra, key) || closingPending(rb, key)) return `${lead.label}は、0 時の締めの前の値なので、差はまだ出せません`;
    const insufficient = seriesInsufficient(ra, key) || seriesInsufficient(rb, key);
    // 今日ここまでの観測の差は、最初の画面では結論と、向きがまだ決まらないときの短い言葉だけ（1 日の画面の気づきと同じ短い形、12/17 渡辺さん
    // 「おすすめで」）。このあと（◯〜24時）の予報の値は奥（日のグラフ・比べの表の 1 文）に任せる（rd-25、12/18 渡辺さん「勧めで」：
    // 括弧の二重をやめ、結論を先に）。
    if (lead.soFar) {
      const short = key === "rain" ? lead.note : (restAhead(key, va, rest, digits) ?? undefined);
      return diffSentence(lead.label, unit, va, vb, digits, vs.noun, false, undefined, false, insufficient, short);
    }
    return diffSentence(lead.label, unit, va, vb, digits, vs.noun, lead.future, undefined, false, insufficient, lead.note);
  }).filter((x): x is string => x != null);
  return { head, lines };
}
