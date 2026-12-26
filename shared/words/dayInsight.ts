// 言葉：1 日の気づきの文・見出し・短い形。状態（shared/claims/dayInsight.ts）の名前から選ぶだけで、数えない・比べない・線を引かない。
// 文字のまま返す：Worker が AI の言い回しに渡し、端末がその答えを文と照らすため（src/data/summaryAi.ts）。
// 決まり：
//   - 予報の日の値を言う文は「見込み」を付ける（12/13 渡辺さん a。予報を事実の形で言わない）。今日ここまでの観測には付けず、主語で範囲を言う（12/15 決定 ①）。
//   - 数は表と同じ小数 1 桁（C16）。1 つの文に判断は 1 つ。見出しは言い切り、条件は note に（R-08）。
//   - 「高いの見込み」にならないように（12/1 の実機）：形容詞で終わる文は「高い見込み」、名詞で終わる文は「気温の見込み」。
import type { DayFound, Mark, NearFound, NearGap, NearSide, Rank } from "../claims/dayInsight";
import { formatNumber } from "../numbers";
import { apartText, levelText, nearGapText } from "./nearGap";

/** 短い形の 1 行（何の話か・どうか・添える一言）。形は shared/insights/types.ts の Brief と同じ。 */
interface Line {
  k: string;
  v: string;
  d?: string;
  fc?: boolean;
  own?: boolean;
}
export interface FoundText {
  text: string;
  head?: string;
  note?: string;
  rows?: Line[];
}

/** 表と同じ小数 1 桁（C16・Y10）。予報の整数も「24.0℃」と書く（探り P2：前は文だけ「24℃」で、表と違った）。 */
const f1 = (v: number): string => formatNumber(v, 1);
/** 短い形の差の符号（「流れより +4.0℃」）。 */
const SIGN = { high: "+", low: "−" } as const;
const HIGH = { high: "高い", low: "低い" } as const;
const STORM = { strong: "強風", storm: "暴風" } as const;
const hereName = (fromToday: boolean): string => (fromToday ? "今日" : "この日");
const rankText = (r: Rank): string => (r.first ? "いちばん" : `${r.k}番目に`);
const MARK = { outlook: "見込み", crosses: "（まだ上がりそう）", open: "（このあと変わることがある）" } as const;
const markText = (mark: Mark): string => (mark === null ? "" : MARK[mark]);
const may = (outlook: boolean): string => (outlook ? "見込み" : "");
const mayBe = (outlook: boolean): string => (outlook ? "の見込み" : "");

const WEEKDAY = ["日", "月", "火", "水", "木", "金", "土"];
const md = (date: string): string => `${+date.slice(5, 7)}/${+date.slice(8, 10)}`;
/** 相手の呼び方。昨日のほかは日付を添える（date が null なら添えない）。 */
function partner({ who, fromToday, weekday, date }: NearSide): { name: string; date: string | null } {
  switch (who) {
    case "prev":
      return { name: fromToday ? "昨日" : "1日前", date: null };
    case "next":
      return { name: fromToday ? "明日" : "1日後", date: md(date) };
    case "prevWeek":
      return { name: `${fromToday ? "先週" : "1週前"}の${WEEKDAY[weekday]!}曜`, date: md(date) };
    case "nextWeek":
      return { name: `${fromToday ? "来週" : "1週後"}の${WEEKDAY[weekday]!}曜`, date: md(date) };
  }
}
/** 文の中の相手：「先週の日曜（12/6）」。 */
function partnerName(s: NearSide): string {
  const p = partner(s);
  return p.date === null ? p.name : `${p.name}（${p.date}）`;
}
/** 短い形の相手。何時までの値かを添える（表の値と違う数になるわけ）。括弧は二重にしない：「先週の日曜（12/6・15時まで）」。 */
function partnerLabel(s: NearSide): string {
  const p = partner(s);
  const parts = [p.date, s.T === null ? null : `${s.T}時まで`].filter((x) => x !== null);
  return parts.length === 0 ? p.name : `${p.name}（${parts.join("・")}）`;
}
/** 差の基準：先との比べは予報どうしなので「今日の予報」。 */
const baseName = (side: NearFound["side"], s: NearSide): string => `${hereName(s.fromToday)}${side === "ahead" && s.outlook ? "の予報" : ""}`;
/** 「〜より1.9℃高い見込み（ほぼ同じ）。」「〜と同じか高い見込み。」 */
const than = (base: string, g: NearGap, outlook: boolean): string =>
  g.kind === "level" ? `${base}と${levelText(g)}${may(outlook)}。` : `${base}より${apartText(g)}${may(outlook)}${g.near ? "（ほぼ同じ）" : ""}。`;
/** 主語：1〜T 時どうしなら「15時までの最高気温は」。日の最高どうしなら、文は「最高気温は」、見出しは「今日の最高気温は、」。 */
const subject = (s: NearSide, head: boolean): string =>
  s.T !== null ? `${s.T}時までの最高気温は${head ? "、" : ""}` : head ? `${hereName(s.fromToday)}の最高気温は、` : "最高気温は";
/** 相手 1 つの文。向きの言えない相手（gap が null）は、相手の値を言う。前との比べは主語を最初の文だけに置く（opens）。 */
function sideText(side: NearFound["side"], s: NearSide, opens: boolean, head: boolean): string {
  if (s.gap === null) return s.value === null ? "" : `${partnerName(s)}の${s.T === null ? "" : `${s.T}時までの`}最高気温は${f1(s.value)}℃${mayBe(s.outlook)}。`;
  if (side === "ahead") return `${partnerName(s)}の最高気温は、${than(baseName(side, s), s.gap.partner, s.outlook)}`;
  return `${opens ? subject(s, head) : ""}${than(partnerName(s), s.gap.seen, s.outlook)}`;
}
/** 短い形：「昨日（15時まで） 今日より 1.9℃低い」「明日（12/14） 今日の予報より 4.0℃高い」（主語はその日）。 */
function sideRow(side: NearFound["side"], s: NearSide): Line {
  const base = baseName(side, s);
  const v = s.gap === null ? (s.value === null ? "" : `${f1(s.value)}℃`) : s.gap.partner.kind === "level" ? `${base}と${levelText(s.gap.partner)}` : `${base}より ${nearGapText(s.gap.partner)}`;
  return { k: partnerLabel(s), v, fc: s.outlook };
}

const ITEM = { max: "最高気温", min: "最低気温" } as const;
const STEP = { up: "上がり幅", down: "下がり幅" } as const;
type Of<K extends DayFound["is"]> = Extract<DayFound, { is: K }>;

function rankWords(s: Of<"monthRank">): FoundText {
  const who = `${s.soFar ? "今日ここまでの" : ""}${ITEM[s.item]}`;
  const span = `前後1か月（${s.days}日分${s.outlook ? "、先は7日先の予報まで" : ""}）`;
  const place = `${rankText(s.rank)}${HIGH[s.way]}`;
  return {
    text: `${who}${f1(s.v)}℃は、${span}で${place}${may(s.outlook)}。`,
    head: `${who}${f1(s.v)}℃は、前後1か月で${place}${may(s.outlook)}。`,
    // 見出しの形では、括弧を文の真ん中に置かず、下の小さい行に（R-08）。
    note: `前後1か月：${s.days}日分${s.outlook ? "。先は7日先の予報まで" : ""}`,
    rows: [{ k: `${who} ${f1(s.v)}℃`, v: place, d: span, fc: s.outlook }],
  };
}
function stepWords(s: Of<"monthStep">): FoundText {
  const place = `この1か月で${rankText(s.rank)}大きい`;
  return {
    text: `${s.soFar ? "今日ここまでの最高の、" : ""}1日前からの${STEP[s.way]}（${f1(s.by)}℃）は、${place}${markText(s.mark)}。`,
    rows: [{ k: `${s.soFar ? "今日ここまでの" : ""}1日前からの${STEP[s.way]}`, v: `${f1(s.by)}℃`, d: place, fc: s.mark === "outlook" }],
  };
}
function trendWords(s: Of<"trend">): FoundText {
  const who = s.soFar ? "今日ここまでの最高" : hereName(s.fromToday);
  const pace = `1週間に約${f1(s.perWeek)}℃ずつ${s.way === "down" ? "下がって" : "上がって"}きた`;
  const flow = `この1か月、最高気温は${pace}。${who}はその流れ`;
  const fc = s.mark === "outlook";
  const paceRow = { k: "最高気温の流れ", v: pace };
  if (s.off === null) return { text: `${flow}に沿った気温${fc ? mayBe(fc) : markText(s.mark)}。`, rows: [paceRow, { k: `${who}は`, v: "その流れどおり", fc }] };
  const off = `より${f1(s.off.by)}℃${HIGH[s.off.way]}${markText(s.mark)}。`;
  return {
    text: `${flow}${off}`,
    // 見出しは判断1つ：この日が流れからどれだけ外れているか（流れそのものは気温の面の「この1か月」に）。
    head: `${s.soFar ? "今日ここまでの最高気温" : `${hereName(s.fromToday)}の最高気温`}は、この1か月の流れ${off}`,
    rows: [paceRow, { k: `${who}は`, v: `流れより ${SIGN[s.off.way]}${f1(s.off.by)}℃`, fc }],
  };
}
function trendAheadWords(s: Of<"trendAhead">): FoundText {
  const near = s.gap !== null && s.gap.near;
  return {
    // 1文に判断は1つ：平均の値そのもの（20.8℃）は短い形（気温の面）に。文は、直前の7日との差だけを言う。
    text: `この先${s.days}日の最高気温は、直前の7日${s.gap === null ? "と平均で同じ" : `より平均で${f1(s.gap.by)}℃${HIGH[s.gap.way]}`}見込み${near ? "（ほぼ同じ）" : ""}。`,
    rows: [{ k: `この先${s.days}日の平均`, v: `${f1(s.mean)}℃`, d: `直前の7日${s.gap === null ? "と同じ" : `より ${SIGN[s.gap.way]}${f1(s.gap.by)}℃${near ? "・ほぼ同じ" : ""}`}`, fc: true }],
  };
}
function nextMorningWords(s: Of<"nextMorning">): FoundText {
  const who = s.fromToday ? "明日" : "1日後";
  const v = `${f1(s.v)}℃`;
  return s.falls
    ? { text: `${who}の朝は${v}まで下がる${may(s.outlook)}。`, rows: [{ k: `${who}の朝`, v: `${v}まで下がる`, own: true, fc: s.outlook }] }
    : { text: `${who}の最低気温は${v}${mayBe(s.outlook)}。`, rows: [{ k: `${who}の最低気温`, v, own: true, fc: s.outlook }] };
}

/** 今日の雨：降った分と、このあとの分。このあとの予報が 0.0mm なら、降った分だけを言う。 */
function rainSoFarText(size: Of<"rain">["size"], sunBreak: boolean, { upTo, at, seen, rest }: NonNullable<Of<"rain">["soFar"]>): string {
  const past = `${at ?? `${upTo}時`}までに${size === "heavy" ? "" : "雨"} ${f1(seen)}mm`;
  const text = rest === null ? past : `${past}、このあと ${f1(rest)}mm の見込み`;
  return size === "heavy" ? `まとまった雨。${text}。` : `${text}${sunBreak ? "、晴れ間もあり" : ""}。`;
}

/** 気づき 1 つの文・見出し・短い形。 */
export function foundText(s: DayFound): FoundText {
  switch (s.is) {
    case "typhoon":
      return { text: s.text };
    case "rain":
      if (s.soFar) return { text: rainSoFarText(s.size, s.sunBreak, s.soFar) };
      return { text: s.size === "heavy" ? `まとまった雨（${f1(s.amount)}mm）${mayBe(s.outlook)}。` : `雨が${f1(s.amount)}mm${mayBe(s.outlook)}${s.sunBreak ? "、晴れ間もあり" : ""}。` };
    case "sunshine":
      return { text: s.size === "much" ? `日差しがたっぷり${mayBe(s.outlook)}（日照${f1(s.hours)}時間）。` : s.outlook ? "日差しはほとんど無い見込み。" : "日差しはほとんどなし。" };
    case "wind":
      return { text: `${STORM[s.level]}${s.gust === null ? "" : `（最大瞬間${f1(s.gust)}m/s）`}${mayBe(s.outlook)}。` };
    case "diurnal":
      return { text: `寒暖差が${f1(s.range)}℃と大きめ${mayBe(s.outlook)}。`, rows: [{ k: "寒暖差", v: `${f1(s.range)}℃`, d: "大きめ", own: true, fc: s.outlook }] };
    case "nextMorning":
      return nextMorningWords(s);
    case "near":
      return {
        text: s.items.map((i) => sideText(s.side, i.side, i.opens, false)).join(""),
        head: sideText(s.side, s.top, true, true),
        rows: s.items.map((i) => sideRow(s.side, i.side)),
      };
    case "monthRank":
      return rankWords(s);
    case "monthStep":
      return stepWords(s);
    case "trend":
      return trendWords(s);
    case "noTrend":
      return { text: `この1か月、最高気温にはっきりした上がり下がりの流れはない。平均は${f1(s.mean)}℃。`, rows: [{ k: "最高気温の流れ", v: "はっきりしない", d: `平均${f1(s.mean)}℃` }] };
    case "trendAhead":
      return trendAheadWords(s);
  }
}
