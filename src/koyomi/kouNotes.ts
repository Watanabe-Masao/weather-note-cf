// 七十二候の「候の話」：由来 1 つと、気づき 1 つ（年間計画「どの候にも気づきを 1 つ」、12/21 渡辺さん「はい！」）。
// 決まり（docs/koyomi.md 1 章の知る楽しさ）：
//   - 由来：中国の版から今の名前（宝暦暦以降）までの移り変わり。どの候にも書ける。
//   - 気づき：その候でいちばん「へえ」となるもの 1 つ。候の名前の言葉か意味から出てくるものだけ（12/21 渡辺さん
//     「候との言葉や意味のつながりは無視しない」）。tie に、候の名前のどの字とつながるかを書く。空なら出さない。
//   - 言い伝えは「〜と伝わる」と書き、土地を添える。気温の数（℃）は書かない。資料が空なら出さない。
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
    origin: "中国の版では、ここは「蚯蚓結（みみずむすぶ）」でした。江戸の貞享暦で、日本の暦はこの候を乃東生に替えました。",
    originSources: [KOYOMI_WIKI],
    kind: "言葉",
    text: "乃東は、夏に枯れる草「夏枯草（うつぼ草）」のこと。冬至に芽を出し、半年後の夏至の候「乃東枯」で、花が黒ずみ枯れたように見えます。",
    tie: "乃東",
    sources: [KURASHI],
    checked: "2026-12-21",
  },
  麋角解: {
    origin: "中国の版から、名前も置き場所も変わらない候です。",
    originSources: [KOYOMI_WIKI],
    kind: "言葉",
    text: "麋は大鹿のこと。中国の版では夏至にも「鹿角解（しかのつのおつる）」があり、冬は麋、夏は鹿と、角が落ちる候を一年の反対側に置いていました。日本の版で、夏至のほうは乃東枯に替わっています。",
    tie: "麋角",
    sources: [KOYOMI_WIKI, KURASHI],
    checked: "2026-12-21",
  },
  雪下出麦: {
    origin: "中国の版では、ここは「水泉動（しみずあたたかをふくむ）」でした。日本の版で麦の候に替わり、水泉動は宝暦暦で小寒の次候に置かれました。",
    originSources: [KOYOMI_WIKI],
    kind: "背景",
    text: "雪の下で麦が芽を出すころ、麦畑では、浮き上がった芽を足で踏む「麦踏み」をします。",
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
