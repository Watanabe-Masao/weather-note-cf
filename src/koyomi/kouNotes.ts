// 七十二候の「候の話」：由来 1 つと、気づき 1 つ（年間計画「どの候にも気づきを 1 つ」、12/21 渡辺さん「はい！」）。
// 決まり（docs/koyomi.md 1 章の知る楽しさ）：
//   - どの段も、候の名前の言葉か意味から出てくるものだけ（12/21 渡辺さん「候との言葉や意味のつながりは無視しない」）。
//     tie に、候の名前のどの字とつながるかを書く。空なら出さない。
//   - 段の順番：情景 → 発見 → 科学 → 文化・歴史 → 暮らし（KOU_STAGES）。題材で自然に語れる段だけ。情景から始め、
//     由来は「文化・歴史」の段に入れる（どの候にも情景と文化・歴史は書ける）。
//   - 言い伝えは「〜と伝わる」と書き、土地を添える。気温の数（℃）は書かない。資料が空なら出さない。
//   - 書き方（12/21 23:55 渡辺さん）：幼くせず、情緒を盛りすぎず、静かで余白があり、読んだあと少しだけ世界の見え方が
//     変わる文。科学の厳密さは裏側に持ち、表の言葉は自然に柔らかく。短い文を「\n」で段に分ける（画面で 1 段ずつ）。
//   - 画面（候の名前を押すと輪の下に開く）では段を順に並べ、「文化・歴史」の前にだけ「暦の小さな話」の小見出しと線を置く。段の名前は画面に出さない。
// 由来の表は暦Wiki「七十二候」（宣明暦以前・貞享暦・宝暦暦以降の 3 列）を 12/21 に WebFetch の要約で読んだもの。
// 公開の前に人の目で原文と照らす。KOU_NOTES_PUBLISHED が false の間は、使う所（KoyomiRing）の import.meta.env.DEV で
// 本番に出さない。scripts/kou-drafts.mjs が build のあとに dist を見張る。
import { KOU } from "./kou";
import { KOU_NOTES_AKI } from "./kouNotes/aki";
import { KOU_NOTES_FUYU } from "./kouNotes/fuyu";
import { KOU_NOTES_HARU } from "./kouNotes/haru";
import { KOU_NOTES_KAN } from "./kouNotes/kan";
import { KOU_NOTES_NATSU } from "./kouNotes/natsu";
import {
  AKITA_MUGI,
  KINDAI_YAKUSOU,
  KOYOMI_WIKI,
  KURASHI,
  NARO_YUKI,
  SAPPORO_EZOSHIKA,
  TUS_UTSUBO,
  ZENNOH_MUGI,
} from "./kouNotes/sources";

/** 段の順番（12/21 23:58 渡辺さん）：情景 → 発見 → 科学 → 文化・歴史 → 暮らし。全部は要らない。無い段は飛ばし、順番は守る。 */
export const KOU_STAGES = [
  "情景",
  "発見",
  "科学",
  "文化・歴史",
  "暮らし",
] as const;
export type KouStage = (typeof KOU_STAGES)[number];

export interface KouPart {
  stage: KouStage;
  /** 節の小見出し（12/22 渡辺さん「72 本の小さな自然誌」：節ごとに見出しを立てる）。情景には付けない（見出しは head）。 */
  title?: string;
  /** 歌・句（和歌・俳句）。本文の「［歌］」の行の所に、句ごとに行を分けて出す。by は詠んだ人。 */
  verse?: { lines: readonly string[]; by: string };
  /** 本文。短い文を「\n」で段に分ける。 */
  text: string;
  sources: readonly string[];
}

export interface KouNote {
  /** 入口の見出し（12/22 渡辺さん、編集レビューの見本の向き）：短く、情景か気づきを一つ。言い切りすぎない。見出しの形で句点は付けない。題の下、一行目の上に出す。 */
  head: string;
  /** 糸（kouThreads.ts）の中で、前の候から何が少し変わったか（12/22 渡辺さん「全体を通してみたら季節が動いてる」）。画面ではページの終わりに一行。糸の始まりの候には無い。 */
  turn?: string;
  /** 段の並び（KOU_STAGES の順、同じ段は 1 つ）。 */
  parts: readonly KouPart[];
  /** 暦の小さな話：名前の由来（中国の暦・貞享暦・宝暦暦の移り変わり）。文化・歴史の段のあと、暮らしの前に囲みで出す。 */
  origin: { text: string; sources: readonly string[] };
  /** 候の名前のどの字とつながるか（その字を名前から写す。画面には出さない）。 */
  tie: string;
  /** 資料と照らした日。 */
  checked: string;
  /** 挿絵（博物画風、依頼文 koyomi-head/挿絵の依頼文_七十二候_冬至の3候.md）。credit は絵の下に「挿絵」と並べて出す。 */
  /** file は src/koyomi/art の名前（絵の読み込みは KoyomiRing。試験の側が画像を読まないため）。 */
  art?: {
    /** src/koyomi/art/{file}.webp（960×640）。 */
    file: `kou-${string}`;
    alt: string;
    credit: string;
  };
}

/** 公開の印。true にするときは KoyomiRing の import.meta.env.DEV の条件も外す（scripts/kou-drafts.mjs が見る）。 */
export const KOU_NOTES_PUBLISHED = false;

/** 候の名前（漢字）ごとの話。作る順は冬至から（年間計画）。 */
const TOJI: Readonly<Record<string, KouNote>> = {
  乃東生: {
    head: "昼がいちばん短いころ、芽吹く草",
    art: {
      file: "kou-natsukarekusa",
      alt: "冬の土の上に、茶色く乾いた夏枯草の花穂と、低く出た新しい緑の葉",
      credit: "ChatGPT（AI 生成）",
    },
    parts: [
      {
        stage: "情景",
        text: "夏枯草（うつぼぐさ）という小さな草が、芽を出すころ。\n霜の降りた土の上に、茶色く乾いた夏の花穂が残っています。\nその根もとに、低く、小さな緑の葉が出ています。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "一年で昼がいちばん短くなるころ。暦の中には、もう芽吹きの話が登場します。\n半年後の夏至には、同じ草が「乃東枯」として、もう一度暦に出てきます。冬至に芽吹き、夏至に枯れる。一年のふたつの節目を、ひとつの草がつないでいます。",
        sources: [KURASHI, KOYOMI_WIKI],
      },
      {
        stage: "科学",
        title: "夏に枯れて見える花",
        text: "うつぼぐさは、夏至を過ぎると、花穂が下のほうから枯れて茶色に変わっていきます。\n「夏枯草」という名前は、この夏の姿から付きました。\n枯れて見えるのは花穂です。冬至のころには、また新しい芽が出てきます。",
        sources: [KINDAI_YAKUSOU, TUS_UTSUBO, KURASHI],
      },
      {
        stage: "文化・歴史",
        title: "矢を入れる道具の名前",
        text: "「うつぼ」は、矢を束ねて入れ、背負って運ぶ道具「靫（うつぼ）」のこと。花穂の形が靫に似ていることから、この名前で呼ばれます。\n花穂が茶色くなりかけたころに採って日に干し、「夏枯草（かごそう）」という生薬にもされてきました。",
        sources: [TUS_UTSUBO, KINDAI_YAKUSOU],
      },
    ],
    origin: { text: "もともと中国の暦では、ここはミミズの候（蚯蚓結）でした。\n江戸時代の貞享暦で、日本の暦はこの草の姿に替えました。", sources: [KOYOMI_WIKI] },
    tie: "乃東",
    checked: "2026-12-22",
  },
  麋角解: {
    art: {
      file: "kou-sawashika",
      alt: "冬枯れの草の上に落ちている鹿の角",
      credit: "ChatGPT（AI 生成）",
    },
    head: "冬の林に、落ちた角",
    parts: [
      {
        stage: "情景",
        text: "大鹿（さわしか）の角が、落ちるころ。\n葉を落とした冬の林の、枯れ草の上に、枝分かれした角がひとつ落ちています。\n持ち主の姿は、もう見えません。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "古い角は落ちて、また生え変わります。\n落ちることは、生え変わることのはじまりでもあります。",
        sources: [KURASHI, SAPPORO_EZOSHIKA],
      },
      {
        stage: "科学",
        title: "角は、毎年つくり直される",
        text: "鹿の角は、毎年根元から外れて落ち、また一から伸びてきます。\n北海道のエゾシカでは、角が落ちるのは春、四月から五月ごろです。冬至に角を落とす大鹿は、中国の暦から受け継いだ言葉。日本の野山の鹿とは、角の季節が違います。",
        sources: [SAPPORO_EZOSHIKA, KOYOMI_WIKI],
      },
    ],
    origin: { text: "中国の古い暦には、夏至にも「鹿の角が落ちる」候がありました。冬は大鹿、夏は鹿。一年の反対側に、ふたつの角が置かれていました。\nこの冬の候は、今も中国の暦と同じ名前のままです。夏至のほうは、日本の暦で夏枯草の候（乃東枯）に替わりました。", sources: [KOYOMI_WIKI] },
    tie: "麋角",
    checked: "2026-12-22",
  },
  雪下出麦: {
    head: "雪の下の、麦の芽",
    art: {
      file: "kou-mugi",
      alt: "薄い雪をかぶった畑からのぞく、麦の小さな芽",
      credit: "ChatGPT（AI 生成）",
    },
    parts: [
      {
        stage: "情景",
        text: "雪の下で、麦が芽を出すころ。\n薄く雪をかぶった畑に、まっすぐな畝の筋が続いています。\n雪の切れ目から、細い緑の芽がのぞいています。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "雪の下には、秋にまかれた麦があります。\n暦は、その見えないところを書き留めました。",
        sources: [KURASHI, AKITA_MUGI],
      },
      {
        stage: "科学",
        title: "雪は、冷たい布団",
        text: "雪は冷たいものですが、厚く積もった雪は熱を伝えにくく、外の冷たい空気と土とのあいだを隔てます。\nそのため雪の下では、麦の葉が、冷え込む夜の空気から守られます。根や、土の中の小さな生きもののすみかも、雪のない畑とは違ってきます。\n雪の多い土地の麦は、その下で休みながら、春を待ちます。",
        sources: [NARO_YUKI, AKITA_MUGI],
      },
      {
        stage: "暮らし",
        title: "麦を踏む冬",
        text: "冬の麦畑では、芽を足で踏む「麦踏み」が行われます。\n霜柱で浮いた根を土に落ち着かせ、寒さに強く、倒れにくい麦に育てるためです。",
        sources: [KURASHI, ZENNOH_MUGI],
      },
    ],
    origin: { text: "中国の暦では、ここは「水泉動（しみずあたたかをふくむ）」の候でした。\n日本の暦で麦の候に替わり、水泉動は小寒の候へ移っています。", sources: [KOYOMI_WIKI] },
    tie: "麦",
    checked: "2026-12-22",
  },
};

/** 話を 1 つの表に（季節ごとのファイルを合わせる）。本番では使う所が import.meta.env.DEV で捨てるので、合わせる呼び出しは
 *  「副作用なし」の印（@__PURE__）を付けて、下書きの文が本番の build に残らないようにする（scripts/kou-drafts.mjs が見張る）。 */
const join = (
  ...xs: readonly Readonly<Record<string, KouNote>>[]
): Readonly<Record<string, KouNote>> => Object.assign({}, ...xs);
export const KOU_NOTES: Readonly<Record<string, KouNote>> =
  /* @__PURE__ */ join(
    TOJI,
    KOU_NOTES_KAN,
    KOU_NOTES_HARU,
    KOU_NOTES_NATSU,
    KOU_NOTES_AKI,
    KOU_NOTES_FUYU,
  );

const KOU_NAMES = new Set(
  Object.values(KOU).flatMap((t) => t.map(([name]) => name)),
);

/** 出してよい話か：候の名前があり、つながりの字が名前の中にあり、情景から始まり段の順番を守り、どの段にも資料があり、
 *  気温の数が無く、言い伝え（「言い伝え」の語を含む段）は「伝わる」と書く。 */
export function kouNoteOk(name: string, n: KouNote): boolean {
  if (!KOU_NAMES.has(name)) return false;
  if (!n.tie || [...n.tie].some((c) => !name.includes(c))) return false;
  if (n.parts.length < 1 || n.parts[0].stage !== "情景" || n.parts[0].title) return false;
  if (!n.origin.text || n.origin.sources.length === 0 || /℃/.test(n.origin.text)) return false;
  // 見出しは見出しの形（句点で結ばない、文を重ねない）。℃ は書かない。
  if (!n.head || /[。℃]/.test(n.head)) return false;
  const order = n.parts.map((p) => KOU_STAGES.indexOf(p.stage));
  if (order.slice(1).some((o, i) => o <= order[i])) return false; // 1 つ前より後ろの段だけ
  for (const p of n.parts) {
    if (!p.text || p.sources.length === 0) return false;
    if (/℃/.test(p.text)) return false;
    if (/言い伝え|伝説/.test(p.text) && !/伝わ/.test(p.text)) return false;
  }
  return true;
}

/** その候の話。無いか、決まりに合わなければ null。notes は使う所で import.meta.env.DEV を通して渡す（下書きを本番の塊に入れない）。 */
export function kouNoteOf(
  name: string,
  notes: Readonly<Record<string, KouNote>>,
): KouNote | null {
  const n = notes[name];
  return n && kouNoteOk(name, n) ? n : null;
}
