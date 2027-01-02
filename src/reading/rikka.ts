// 空の読みもの「立夏」（第 4 話、下書き）の記事データ。文は原稿の第 12 版（2027-01-02）。1/2 16:47 渡辺さん「立春から順に入れる」の 3 本め。
// 公開の OK はまだ。本番に出さない守りは冬至と同じ形（./catalog.ts の頭、scripts/reading-drafts.mjs）。
// 決まりは ./toji.ts の頭と同じ：1 文ごとに kind と support、情景・説明・受け取りの文は印なし。文の番号は原稿の番号（番号の無い文は x、同じ番号の 2 つめからは b・c）。
import { RIKKA_MINUTES, RIKKA_TITLE } from "./catalog";
import { keep, type Article, type Block, type Sentence, type Support } from "./toji";

/** くらべる年の節気の日（暦要項 2027）。文の「5 月 6 日」「四日前」もこの年。 */
export const RIKKA_DAYS = { rikka: "2027-05-06", geshi: "2027-06-21", risshu: "2027-08-08" } as const;

const say = (id: string, text: string): Sentence => ({ id, text, kind: "説明" });
const scene = (id: string, text: string): Sentence => ({ id, text, kind: "情景" });
const by = (id: string): Support => ({ type: "計算", id, role: "値" });
const from = (text: string, ids: string[]) => ids.map((x): Support => ({ type: "資料", id: x, role: "考え方", gist: text }));
const calc = (id: string, text: string, ...facts: string[]): Sentence => ({ id, text, kind: "計算", support: facts.map(by) });
const doc = (id: string, text: string, ...ids: string[]): Sentence => ({ id, text, kind: "資料", voice: "事実", support: from(text, ids) });
/** 平年値（資料）から数えた文。 */
const both = (id: string, text: string, fact: string, ...ids: string[]): Sentence => ({ id, text, kind: "資料＋計算", voice: "事実", support: [...from(text, ids), by(fact)] });
const p = (...s: Sentence[]): Block => ({ k: "p", s });

const ARTICLE: Article = {
  id: "sky-rikka",
  series: "二十四節気を巡る　第 4 話",
  term: "立夏",
  kana: "りっか",
  termId: "rikka",
  season: "summer",
  title: RIKKA_TITLE,
  themes: "科学・季節・こよみ・歴史・くらし",
  minutes: RIKKA_MINUTES,
  intro: [
    [scene("in-x1", "立夏の昼さがり。若葉の木の下です。"), scene("in-x2", "葉を透かした日が、足もとでゆれています。")],
    [scene("in-x3", "上着は、朝のうちに脱ぎました。"), doc("in-1", "暦は、このころから夏だと言います。", "R2")],
    [scene("in-x4", "では、ここから始まるのは、何の夏なのでしょう。")],
  ],
  sections: [
    {
      id: "science",
      theme: "科学",
      title: "夏至を、まん中に",
      blocks: [
        p(calc("sc-1", "昼は、冬至から夏至へ向かって長くなり、夏至を過ぎると、短くなっていきます。", "solstice_turn"), calc("sc-2", "立夏のころ、昼はまだ延びています。ただ、春分から夏至までに延びるぶんの、三分の二ほどは、もう延び終えています。", "two_thirds")),
        p(say("sc-x1", "一年のなかから、ひと続きの九十日を選ぶとします。"), say("sc-x2", "昼の長さを足していちばん大きくなるのは、どの九十日でしょう。")),
        { k: "fig", fig: "ninetyWindow" },
        p(calc("sc-3", "始まりは、立夏の二、三日あと。終わりは、立秋の二、三日前です。", "ninety_span"), calc("sc-4", "まん中には、夏至があります。", "ninety_middle")),
        p(doc("sc-5", "今の暦では、太陽の一年の通り道の上で、夏至から同じ角度だけ手前に立夏が、同じ角度だけ先に立秋があります。", "R1"), calc("sc-6", "昼は、立夏から夏至まで延び、夏至から立秋まで縮んで、同じくらいの長さへ戻ってきます。", "same_length")),
        p(say("sc-x3", "昼の長さだけではありません。"), calc("sc-7", "真昼の太陽は、立夏と立秋で、同じくらいの高さまで上がります。夏至の真昼より、七度ほど低い所です。", "noon_same"), calc("sc-8", "木が真昼に落とす影も、同じくらいの長さになります。", "shadow_same")),
      ],
    },
    {
      id: "season",
      theme: "季節",
      title: "暑さの、九十日",
      blocks: [
        p(say("ki-x1", "同じことを、気温でもしてみます。"), say("ki-x2", "平年の気温がいちばん高い九十日は、どこにあるのでしょう。")),
        { k: "fig", fig: "twoNineties" },
        p(both("ki-1", "網走から石垣島まで、七つの町で数えました。どの町も、始まりは六月の半ばすぎから下旬、終わりは九月の半ばから下旬です。", "hot_ninety", "R6"), both("ki-2", "昼の長い九十日より、ひと月半ほどあとになります。", "hot_later", "R6")),
        p(calc("sc-6b", "立夏と立秋は、昼の長さも、真昼の太陽の高さも、同じくらいでした。", "same_length", "noon_same"), both("ki-3", "平年の気温は、ちがいます。七つの町のどこでも立秋のほうが高く、東京や大阪では、十度ほどの開きがあります。", "warmer_risshu", "R6")),
        p(doc("ki-4", "陸や海は、受けた熱をたくわえ、時間をかけて手放します。暑さの頂が、昼の頂よりあとに来る理由の一つです。", "R7")),
        { k: "lead", s: both("ki-5", "七つの町では、昼の長い九十日がまん中まで来たころ、暑さの九十日が始まります。", "hot_from_solstice", "R6") },
      ],
    },
    {
      id: "koyomi",
      theme: "こよみ",
      title: "夏の、始まる場所",
      blocks: [
        p(doc("ko-1", "暦の夏は、暑くなった日からではなく、太陽の通り道の、決まった場所から始まります。", "R2"), doc("ko-1b", "立夏は、太陽の通り道で、春分と夏至のちょうど間にあります。", "R2", "R1"), doc("ko-2", "2027 年の立夏は、5 月 6 日の 2 時 25 分（日本時間）です。", "R1")),
        { k: "fig", fig: "sunPath" },
        p(doc("ko-3", "暦の夏は、立夏から、立秋の前の日まで。", "R2"), calc("ko-4", "昼のいちばん長い九十日を、まるごと包んでいます。", "summer_holds"), calc("ko-5", "暦の四つの季節のうち、昼がいちばん長いのは、この夏です。", "summer_longest")),
        { k: "lead", s: { id: "ko-x1", text: "立夏から始まるのは、光の夏でした。", kind: "受け取り" } },
        p(doc("ko-6", "天気の言葉では、夏は、六月から八月までを指します。", "R5"), say("ko-x2", "区切る物差しがちがう、二つの夏です。")),
      ],
    },
    {
      id: "culture", // 原稿の札は「歴史・文化」。シートの地の空の色は science・season・culture・life の位置で移る（ReadingSheet の SKY_AT）
      theme: "歴史",
      title: "夏も、近づく",
      blocks: [
        p(doc("bu-1", "「夏も近づく八十八夜」。茶摘みの歌は、こう始まります。", "R8")),
        p(doc("bu-2", "八十八夜は、立春から数えて八十八日目。", "R3"), doc("bu-3", "2027 年は 5 月 2 日で、立夏の四日前です。", "R1"), calc("bu-4", "暦の夏の入口は、その数日先にあります。", "before_rikka")),
        p(doc("bu-5", "八十八夜は、霜の季節の終わりと、遅い霜への用心を知らせる目印でもあります。", "R3"), say("bu-x1", "霜に気をつける日と、夏の始まる日が、数日のうちに並んでいます。")),
        p(doc("bu-x2", "二十四節気は、古代の中国から伝わった、太陽の目印です。", "R2"), doc("bu-6", "八十八夜は、そこへ日本で足された目印でした。", "R3"), doc("bu-7", "江戸時代に暦が改められたとき、いちどは外されます。伊勢の船長の訴えがあって、また暦に戻りました。", "R3")),
        p(say("bu-x3", "太陽の場所で決まる日と、そこから数えて、くらしが足した日。"), say("bu-x4", "暦には、その両方がのっています。")),
        p(scene("bu-x5", "木の下の本のわきに、湯のみがひとつ。"), scene("bu-x6", "茶の面に、若葉が映っています。")),
        { k: "art", art: "rikka-yunomi", alt: "若葉の枝の下の、木の台。ひらいた白い本に葉の影が落ち、わきの湯のみの茶の面に、若葉が映っている", credit: "ChatGPT（AI 生成）" },
      ],
    },
    {
      id: "life",
      theme: "くらし",
      title: "衣を、かえる日",
      blocks: [
        p(doc("ku-1", "平安時代の宮廷では、旧暦の四月一日に、冬の衣を夏の衣にかえました。", "R9"), doc("ku-2", "昔の暦で、四月は、夏の最初の月です。", "R4")),
        p(doc("ku-4", "立夏は、その四月の目印でした。暦の言葉で「四月節（しがつせつ）」といいます。", "R4"), doc("ku-5", "ただ、昔の暦の月は、月の満ち欠けで進みます。立夏の日付は、年ごとに大きく動きました。", "R2"), say("ku-x1", "月で数える夏の始まりと、太陽の場所で決まる夏の始まり。"), say("ku-x2", "昔の暦にも、夏の入口は二つありました。")),
        p(doc("ku-3", "いま、制服が夏服にかわる目安は、六月一日。", "R9"), doc("ko-6b", "天気の言葉の夏が、始まる日です。", "R5")),
        p(say("ku-x3", "昔の衣がえは、暦の夏のはじめのころに。"), say("ku-x4", "いまの衣がえは、天気の言葉でいう夏のはじめに。")),
        p(doc("ku-6", "端午の節句は、日付を動かしませんでした。昔も今も、五月五日です。", "R10"), doc("ku-7", "ただ、昔の暦の五月五日は、今の暦より、ひと月ほどあとの季節にありました。2027 年なら、6 月 9 日にあたります。", "R10", "R11")),
        p(doc("ku-x5", "蒸し暑く、病のはやりやすい時季でした。", "R12"), doc("ku-8", "薬草の菖蒲（しょうぶ）を摘んで、つるし、葉を束ねて湯に入れました。", "R12"), both("ku-9", "今の平年でも、東京や大阪、高知では、六月九日をはさむ十日ほどは、五月の初めの十日より気温が四度ほど高く、日の照る時間は、一日に一時間から一時間半ほど短くなります。", "tango_warmer", "R6")),
        p(doc("ku-11", "のちに、菖蒲の音が「尚武（しょうぶ）」に通じることから武家で祝われ、江戸時代には、男の子の節句として定着しました。", "R13")),
        p(doc("ku-12", "高知には、この節句に、こいのぼりと並べて立てる大きな旗があります。フラフといいます。", "R15"), doc("ku-13", "染める仕事は、冬が向くといいます。夏は糊がいたみ、湿り気が多いと、かびが出るためです。", "R15"), say("ku-x6", "五月の空の旗に、冬の仕事が入っています。")),
        p(doc("ku-10", "菖蒲の湯には、いまは、立夏のころに入ります。2027 年の五月五日は、立夏の前の日です。", "R1"), doc("ku-14", "節句を、ひと月遅れでする土地もあります。", "R10")),
        p(say("ku-x7", "衣がえは、日付のほうが動きました。"), say("ku-x8", "端午は、日付が残り、まわりの季節が入れかわりました。")),
        p(scene("ku-x9", "立夏のころ、木の下の影は、うすい緑です。"), calc("sc-6c", "八月、昼が同じくらいの長さへ戻るころ、同じ木の下に、また影が落ちます。", "same_length")),
        { k: "lead", s: both("ki-6", "そこで、\u200b光の夏は終わります。\u200b暑さの九十日は、\u200bまだ半ばです。", "hot_half", "R6") },
        p(say("ku-x10", "次の節気は、小満です。")),
      ],
    },
  ],
  questions: [
    { id: "q1", q: "昼のいちばん長い九十日の、まん中はいつ？", a: "夏至です。立夏の二、三日あとに始まり、立秋の二、三日前に終わります。", answers: ["sc-4", "sc-3"] },
    { id: "q2", q: "いちばん暑い九十日は、いつ始まる？", a: "七つの町の平年値では、六月の半ばすぎから下旬。昼の長い九十日が、まん中まで来たころです。", answers: ["ki-1", "ki-5"] },
    { id: "q3", q: "立夏と立秋、昼の長さが同じくらいなら、気温も同じくらい？", a: "いいえ。平年の気温は、七つの町のどこでも立秋のほうが高くなります。", answers: ["ki-3"] },
  ],
  notes: [
    say("no-01", "昼は、山や建物に隠れないとしたときの、日の出から日の入りまでです。空が明るい時間（薄明）は入りません。アプリの 113 地点の 2025〜2027 年の計算で、日の出入りは太陽のまん中が地平線の下 0.833 度に来る時刻です。真昼の太陽の高さは、太陽のまん中の高さで、空気で浮き上がって見えるぶんは入れていません。"),
    say("no-02", "九十日は、ひと続きの 90 日のうち、合計がいちばん大きいものです。昼の長さも平年の気温も、同じ数え方です。立夏と立秋の昼の差は、2 分ほどまでです。"),
    say("no-03", "「ちょうど間」は、太陽の通り道の角度での話で、日数のまん中ではありません。"),
    say("no-04", "夏は三つ出てきます。暦の夏（立夏から立秋の前の日。2027 年は 94 日）、天気の言葉の夏（6〜8 月）、平年の気温がいちばん高い九十日。どれも別の期間です。"),
    say("no-05", "気温の話は、七つの町の平年値（1991〜2020 年の日平均気温をならして丸めた値）で、その年の気温ではありません。網走と高知は、合計の同じ九十日が二つあり、早いほうを表にのせました。"),
    say("no-06", "「茶摘（ちゃつみ）」は 1912 年の文部省唱歌です。八十八夜が日本で足された目印であることと、江戸時代（貞享）の改暦の話は、国立天文台の暦Wiki によります。"),
    doc("no-07", "菖蒲の話は、国立国会図書館の解説によります。解説の「この時期」を、昔の暦の五月と読みました。2027 年は、昔の暦の四月一日が 5 月 6 日（立夏と同じ日）、五月五日が 6 月 9 日です。気温と日照は、今の平年値（5 月 1〜10 日と 6 月 5〜14 日の平均）で、昔の気候ではありません。菖蒲湯の菖蒲は、花を見る花菖蒲とは別の草です。", "R14"),
    say("no-08", "二十四節気は古代の中国の北の方で生まれました。立夏をここに置いた人の考えは、確かめられていません。"),
  ],
  sources: [
    { id: "R1", name: "国立天文台 暦計算室「令和9年（2027）暦要項 二十四節気および雑節」", url: "https://eco.mtk.nao.ac.jp/koyomi/yoko/2027/rekiyou272.html" },
    { id: "R2", name: "国立天文台 暦計算室 暦Wiki「二十四節気とは？」", url: "https://eco.mtk.nao.ac.jp/koyomi/wiki/B5A8C0E12FC6F3BDBDBBCDC0E1B5A4A4C8A4CFA1A9.html" },
    { id: "R3", name: "国立天文台 暦計算室 暦Wiki「雑節とは？」", url: "https://eco.mtk.nao.ac.jp/koyomi/wiki/B5A8C0E12FBBA8C0E1A4C8A4CFA1A9.html" },
    { id: "R4", name: "国立国会図書館「日本の暦」二十四節気", url: "https://www.ndl.go.jp/koyomi/chapter3/s7.html" },
    { id: "R5", name: "気象庁「時に関する用語」", url: "https://www.jma.go.jp/jma/kishou/know/yougo_hp/toki.html" },
    { id: "R6", name: "気象庁「過去の気象データ検索」平年値（日ごとの値）の日平均気温と日照時間（網走・札幌・東京・大阪・高知・那覇・石垣島）", url: "https://www.data.jma.go.jp/stats/etrn/index.php" },
    { id: "R7", name: "Inside Science（米国物理学協会）「Solstice, Shmolstice: Why the Coldest Days Are Still to Come」", url: "https://www.aip.org/inside-science/solstice-shmolstice-why-the-coldest-days-are-still-to-come" },
    { id: "R8", name: "imidas 暦・歳時記「八十八夜」", url: "https://imidas.jp/rekigyoji/detail/L-55-119-08-05-G222.html" },
    { id: "R9", name: "imidas 暦・歳時記「更衣」", url: "https://imidas.jp/rekigyoji/detail/L-55-133-08-05-G222.html" },
    { id: "R10", name: "国立天文台 暦計算室 暦Wiki「節句」", url: "https://eco.mtk.nao.ac.jp/koyomi/wiki/C0E1B6E7.html" },
    { id: "R11", name: "国立天文台 暦計算室「令和9年（2027）暦要項 朔弦望」", url: "https://eco.mtk.nao.ac.jp/koyomi/yoko/2027/rekiyou273.html" },
    { id: "R12", name: "国立国会図書館 NDLイメージバンク「皐月」", url: "https://www.ndl.go.jp/imagebank/column/satsuki" },
    { id: "R13", name: "国立国会図書館「本の万華鏡」第 25 回 第 2 章「端午」", url: "https://www.ndl.go.jp/kaleido/entry/25/2.html" },
    { id: "R14", name: "imidas 暦・歳時記「菖蒲／杜若」", url: "https://imidas.jp/rekigyoji/detail/L-55-241-09-05-G222.html" },
    { id: "R15", name: "高知市「フラフ（土佐の手づくり工芸品）」", url: "https://www.city.kochi.kochi.jp/site/tosa-kogei/tosanotezukuri-furafu.html" },
    { id: "N5", name: "Weather Note の計算（このアプリの地点、2025〜2027 年）", url: null },
  ],
};

export const RIKKA: Article = {
  ...ARTICLE,
  sections: ARTICLE.sections.map((s) => ({ ...s, blocks: s.blocks.map((b) => (b.k === "p" ? { ...b, s: b.s.map((x) => ({ ...x, text: keep(x.text) })) } : b)) })),
  notes: ARTICLE.notes.map((x) => ({ ...x, text: keep(x.text) })),
};
