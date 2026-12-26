// 言葉：日ごとの値の出どころ（札・札の説明・ⓘ の 1 行）と、信頼度の説明。状態（shared/claims/source.ts）の名前から選ぶだけで、行は見ない。
// title（押さえて出る説明）と、リンクのあとにつなぐ文に使うので、文字で返す。
import type { ConfidenceLevel, SourceKind, SourcePart, SourceTag, ValueSource } from "../claims/source";

/** 札の細かい種類の名前と、説明（ⓘ の中）。 */
const TAG: Readonly<Record<SourceTag, readonly [name: string, text: string]>> = {
  fixed: ["確定", "気象庁 過去の気象データ（確定値）"],
  provisional: ["暫定", "気象庁 過去の気象データ（暫定値。あとで直ることがある）"],
  flash: ["速報", "気象庁 アメダスの速報（過去の気象データに載る前の直近の日）"],
  pref: ["府県", "気象庁 府県天気予報（いちばん新しい発表）"],
  weekly: ["週間", "気象庁 週間天気予報（いちばん新しい発表）。A・B・C は気象庁の信頼度"],
  filled: ["補完", "Open-Meteo（気象庁の予報が無い日：8日先から、11時の発表までの7日先）。A・B・C は Open-Meteo のアンサンブル（ECMWF IFS）から Weather Note が計算"],
};
export const sourceName = (t: SourceTag): string => TAG[t][0];
export const sourceText = (t: SourceTag): string => TAG[t][1];
export const sourceTitle = (t: SourceTag): string => `${TAG[t][0]}：${TAG[t][1]}`;
/**
 * 画面の札に書く言葉は「予報」「観測」「暫定」の 3 つだけ（12/18 初見の予行：府県・確定・週間の略語は初めての人に意味が分からず、
 * 壊れて見えた。渡辺さん 案「札は予報・観測、細かい種類は ⓘ の中へ」。まだ確定していない実績（暫定・速報）は「暫定」：
 * design-system 9 章、12/18 渡辺さん）。細かい種類の名前と説明は、札の説明と ⓘ に残す。
 */
const KIND: Readonly<Record<SourceKind, string>> = { forecast: "予報", actual: "観測", provisional: "暫定" };
export const sourceKindWord = (k: SourceKind): string => KIND[k];
export const provisionalLead = (t: SourceTag): string => `${sourceName(t)}：まだ確定していない値です`;

/** 発表の名前（「気象庁 週間天気予報 11/22 17時発表・高知」）と、観測に替えた値の出典。 */
const partText = (p: SourcePart): string =>
  "upTo" in p
    ? `気象庁 アメダスの観測（今日 ${p.at ?? `${p.upTo}時`}までの観測。予報に届いたので観測を優先）`
    : `気象庁 ${p.issue === "pref" ? "府県天気予報" : "週間天気予報"} ${p.month}/${p.day} ${p.hour}時発表・${p.place}`;
/** 気象庁の値に手を入れた所は「気象庁の値」と「Weather Note の計算」を分けて書く（FS-02：「加工して作成」、国が作ったように見せない）。 */
const MADE = { topPop6: "の6時間降水確率から、いちばん高い区切りを Weather Note が選んだ値（加工）", range: "の最高・最低から Weather Note が計算（最高−最低）" } as const;

/** 1 つの値の出どころの 1 行（ⓘ の中）。 */
export function valueSourceText(s: ValueSource): string {
  if (s.kind === "split") return `気象庁 アメダスの観測（今日 ${s.at ?? `${s.upTo}時`}まで）と、そのあとの Open-Meteo の1時間ごとの予報の合計`;
  if (s.kind === "filled") return s.jmaDay ? "Open-Meteo（気象庁の予報に無い値）" : "Open-Meteo（気象庁の予報がまだ無い日）";
  return `${s.parts.map(partText).join("／")}${s.made ? MADE[s.made] : ""}`;
}

/**
 * 気象庁の信頼度の説明は気象庁の言葉だけ（週間天気予報の信頼度：確度。12/14 保守、design-system 4.0a「気象庁の言葉とアプリの言葉を分ける」）。
 * アプリの計算の言葉で気象庁の信頼度を説明しない。
 */
const JMA_CONF: Readonly<Record<ConfidenceLevel, string>> = { A: "信頼度A（気象庁）：確度が高い予報", B: "信頼度B（気象庁）：確度がやや高い予報", C: "信頼度C（気象庁）：確度がやや低い予報" };
/** 補完の日の印（Weather Note がアンサンブルのばらつきから計算。気象庁の信頼度ではない）。 */
const OWN_CONF: Readonly<Record<ConfidenceLevel, string>> = { A: "信頼度A：予報の計算がよくそろっている", B: "信頼度B：計算に少しばらつきがある", C: "信頼度C：計算のばらつきが大きい（予報が変わりやすい）" };
export const confText = (value: ConfidenceLevel, jma: boolean): string => (jma ? JMA_CONF : OWN_CONF)[value];
/** 信頼度の出どころの 1 行。from は気象庁の発表。null は補完の日で、Open-Meteo のリンクのあとにつなぐ。 */
export const confSourceText = (value: ConfidenceLevel, from: ValueSource | null): string => (from ? `${valueSourceText(from)}（${JMA_CONF[value]}）` : `のアンサンブル（ECMWF IFS）から Weather Note が計算（${OWN_CONF[value]}）`);

/** 空気（CAMS）の値の種類。 */
export const camsWord = (kind: "forecast" | "past"): string => (kind === "forecast" ? "CAMS の予測" : "CAMS のモデル");
/** 24 時間そろわない日の平均の添え書き。 */
export const hoursMeanText = (hours: number): string => `（${hours}時間の平均）`;

/** 比べる表の下の、出どころの説明（リンクの前後）。 */
export const BOARD_SOURCE = {
  filled: "補完・点線の値：",
  jma: "。気象庁の予報：",
  range: "。寒暖差は最高−最低を Weather Note が計算。",
  bias: "補完の日の目安：",
  open: "日を押すと、値ごとにどの発表の値かが見られます（1日の画面の ⓘ）。数字のあとの「]」は気象庁の資料不足（値は表のまま。差は出しません）。",
} as const;
