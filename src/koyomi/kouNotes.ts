// 七十二候の「候の話」：由来 1 つと、気づき 1 つ（年間計画「どの候にも気づきを 1 つ」、12/21 渡辺さん「はい！」）。
// 決まり（docs/koyomi.md 1 章の知る楽しさ）：
//   - 由来：中国の版から今の名前（宝暦暦以降）までの移り変わり。どの候にも書ける。
//   - 気づき：その候でいちばん「へえ」となるもの 1 つ。候の名前の言葉か意味から出てくるものだけ（12/21 渡辺さん
//     「候との言葉や意味のつながりは無視しない」）。tie に、候の名前のどの字とつながるかを書く。空なら出さない。
//   - 言い伝えは「〜と伝わる」と書き、土地を添える。気温の数（℃）は書かない。資料が空なら出さない。
//   - 書き方（12/21 23:55 渡辺さん）：幼くせず、情緒を盛りすぎず、静かで余白があり、読んだあと少しだけ世界の見え方が
//     変わる文。科学の厳密さは裏側に持ち、表の言葉は自然に柔らかく。短い文を「\n」で段に分ける（画面で 1 段ずつ）。
//   - 画面では気づき（text）が先、由来（origin）は「暦の小さな話」としてそのあと。種類（kind）は作る側の印で、画面に出さない。
// 由来の表は暦Wiki「七十二候」（宣明暦以前・貞享暦・宝暦暦以降の 3 列）を 12/21 に WebFetch の要約で読んだもの。
// 公開の前に人の目で原文と照らす。KOU_NOTES_PUBLISHED が false の間は、使う所（KoyomiRing）の import.meta.env.DEV で
// 本番に出さない。scripts/kou-drafts.mjs が build のあとに dist を見張る。
import { KOU } from "./kou";

export type KouNoteKind = "言い伝え" | "背景" | "生き物のふしぎ" | "天気とつなぐ" | "昔の観測" | "暦の行事" | "言葉" | "句";

export interface KouNote {
  /** 由来：中国の版から今の名前まで。 */
  origin: string;
  originSources: readonly string[];
  kind: KouNoteKind;
  /** 気づきの本文。 */
  text: string;
  /** 候の名前のどの字とつながるか（その字を名前から写す。画面には出さない）。 */
  tie: string;
  sources: readonly string[];
  /** 資料と照らした日。 */
  checked: string;
}

/** 公開の印。true にするときは KoyomiRing の import.meta.env.DEV の条件も外す（scripts/kou-drafts.mjs が見る）。 */
export const KOU_NOTES_PUBLISHED = false;

const KOYOMI_WIKI = "国立天文台 暦Wiki「七十二候」";
const KURASHI = "暮らし歳時記「七十二候」";

/** 候の名前（漢字）ごとの話。作る順は冬至から（年間計画）。 */
export const KOU_NOTES: Readonly<Record<string, KouNote>> = {
  乃東生: {
    origin: "もともと中国の暦では、ここはミミズの候（蚯蚓結）でした。\n江戸時代の貞享暦で、日本の暦はこの草の姿に替えました。",
    originSources: [KOYOMI_WIKI],
    kind: "言葉",
    text: "夏枯草（うつぼぐさ）という小さな草が、芽を出すころ。\n半年後の夏至には、花が黒ずみ、枯れたような姿になります。\n冬至に芽吹き、夏至に枯れる。一年のふたつの節目を、同じ草がつないでいます。\n一年で昼がいちばん短くなるころ。暦の中には、もう芽吹きの話が登場します。",
    tie: "乃東",
    sources: [KURASHI],
    checked: "2026-12-21",
  },
  麋角解: {
    origin: "この候は、中国の暦から名前も置き場所も変わっていません。\n夏至のほうの鹿の候は、日本の暦で夏枯草の候（乃東枯）に替わりました。",
    originSources: [KOYOMI_WIKI],
    kind: "言葉",
    text: "大鹿（さわしか）の角が、落ちるころ。古い角は落ちて、また生え変わります。\n中国の古い暦には、夏至にも「鹿の角が落ちる」候がありました。冬は大鹿、夏は鹿。一年の反対側に、ふたつの角が置かれていました。\n落ちることは、生え変わることのはじまりでもあります。",
    tie: "麋角",
    sources: [KOYOMI_WIKI, KURASHI],
    checked: "2026-12-21",
  },
  雪下出麦: {
    origin: "中国の暦では、ここは「水泉動（しみずあたたかをふくむ）」の候でした。\n日本の暦で麦の候に替わり、水泉動は小寒の候へ移っています。",
    originSources: [KOYOMI_WIKI],
    kind: "背景",
    text: "雪の下で、麦が芽を出すころ。\n畑では、浮き上がった芽を足で踏む「麦踏み」が行われます。\n雪に覆われた畑の下で、麦はもう伸び始めている。暦は、その見えないところを書き留めました。",
    tie: "麦",
    sources: [KURASHI],
    checked: "2026-12-21",
  },
};

const KOU_NAMES = new Set(Object.values(KOU).flatMap((t) => t.map(([name]) => name)));

/** 出してよい話か：候の名前があり、つながりの字が名前の中にあり、資料があり、気温の数が無く、言い伝えは「伝わる」。 */
export function kouNoteOk(name: string, n: KouNote): boolean {
  if (!KOU_NAMES.has(name)) return false;
  if (!n.tie || [...n.tie].some((c) => !name.includes(c))) return false;
  if (n.sources.length === 0 || n.originSources.length === 0) return false;
  if (/℃/.test(n.origin + n.text)) return false;
  if (n.kind === "言い伝え" && !/と伝わ/.test(n.text)) return false;
  return true;
}

/** その候の話。無いか、決まりに合わなければ null。notes は使う所で import.meta.env.DEV を通して渡す（下書きを本番の塊に入れない）。 */
export function kouNoteOf(name: string, notes: Readonly<Record<string, KouNote>>): KouNote | null {
  const n = notes[name];
  return n && kouNoteOk(name, n) ? n : null;
}
