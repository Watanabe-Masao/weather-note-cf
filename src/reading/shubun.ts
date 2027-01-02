// 空の読みもの「秋分」（第 7 話、下書き）の記事データ。文は原稿の第 16 版（2027-01-02）。1/2 16:47 渡辺さん「立春から順に入れる」の 6 本め。
// 公開の OK はまだ。本番に出さない守りは冬至と同じ形（./catalog.ts の頭、scripts/reading-drafts.mjs）。
// 決まりは ./toji.ts の頭と同じ：1 文ごとに kind と support、情景・説明・受け取りの文は印なし。文の番号は原稿の番号（番号の無い文は x、同じ番号の 2 つめは b）。
// 年が替わると合わなくなる文：ko-3（秋分の日時）、ju-4（十五夜の日）、ju-10（その時季の暑さ）、補足の no-07（満月の日）。
// 終わりの行き先（季節の空「空が、高くなるころ」）は、行き先が公開されるまで本番に出さない（シートごと下書き）。
import { SHUBUN_MINUTES, SHUBUN_TITLE } from "./catalog";
import { keep, type Article, type Block, type Sentence, type Support } from "./toji";

/** くらべる年の節気の日（暦要項 2027）。 */
export const SHUBUN_DAYS = { shunbun: "2027-03-21", geshi: "2027-06-21", shubun: "2027-09-23", toji: "2027-12-22" } as const;

const scene = (id: string, text: string): Sentence => ({ id, text, kind: "情景" });
const say = (id: string, text: string): Sentence => ({ id, text, kind: "説明" });
const by = (id: string): Support => ({ type: "計算", id, role: "値" });
const from = (text: string, ids: string[]) => ids.map((x): Support => ({ type: "資料", id: x, role: "考え方", gist: text }));
const calc = (id: string, text: string, ...facts: string[]): Sentence => ({ id, text, kind: "計算", support: facts.map(by) });
const doc = (id: string, text: string, ...ids: string[]): Sentence => ({ id, text, kind: "資料", voice: "事実", support: from(text, ids) });
/** 平年値（資料）から数えた文。 */
const both = (id: string, text: string, fact: string, ...ids: string[]): Sentence => ({ id, text, kind: "資料＋計算", voice: "事実", support: [...from(text, ids), by(fact)] });
const p = (...s: Sentence[]): Block => ({ k: "p", s });

const ARTICLE: Article = {
  id: "sky-shubun",
  series: "二十四節気を巡る　第 7 話",
  term: "秋分",
  kana: "しゅうぶん",
  termId: "shubun",
  season: "autumn",
  title: SHUBUN_TITLE,
  themes: "科学・こよみ・歴史・文化・季節・くらし",
  minutes: SHUBUN_MINUTES,
  intro: [
    [scene("in-x1", "秋分のころの夕方。"), calc("in-1", "西へのびる道の、ちょうど先に、日が沈んでいきます。", "due_west")],
    [calc("in-2", "春分のころにも、日は同じ道の先に沈みました。", "due_west"), calc("in-3", "昼の長さも、同じくらいです。", "same_length")],
    [calc("in-4", "ところが時計を見ると、秋分の日の入りは、春分より十五分ほど早いのです。", "set_fifteen"), say("in-x2", "同じ道の先、同じくらいの長さの昼。なぜ、時刻だけがちがうのでしょう。")],
  ],
  sections: [
    {
      id: "science",
      theme: "科学",
      title: "帯ごと、早い方へ",
      blocks: [
        p(say("sc-x1", "日の出から日の入りまでを、一本の帯にしてみます。"), say("sc-x2", "左の端が日の出、右の端が日の入り。帯の長さが、昼の長さです。")),
        { k: "fig", fig: "bandShift" },
        { k: "caption", text: "太陽は、沈むときでも、直接見つめないでください。" },
        p(calc("sc-x3", "春分から夏至へ、帯は長くなり、秋分へ向かって、また短くなります。", "longer_shorter"), calc("sc-1", "戻ってきた帯は、春分と同じくらいの長さ。けれど、帯ごと十五分ほど、早い方へ寄っています。", "same_length", "band_fifteen")),
        p(calc("sc-2", "夕方が早いぶん、朝も早い。", "rise_fifteen"), calc("sc-3", "太陽が真南に来る真昼も、十五分ほど早くなっています。", "noon_fifteen")),
        { k: "lead", s: { id: "sc-x4", text: "昼の長さは、ほとんど変わっていません。帯ごと、早い方へ寄っていました。", kind: "受け取り" } },
      ],
    },
    {
      id: "clock",
      theme: "科学",
      title: "空の太陽、時計の太陽",
      blocks: [
        p(say("sk-x1", "では、なぜ真昼が動くのでしょう。")),
        p(say("sk-x2", "私たちの時計は、一年じゅう、同じ速さで進みます。"), doc("sc-4", "いわば、同じ歩幅で歩きつづける「時計の太陽」に合わせてあります。", "R2"), say("sk-x3", "空の太陽の歩みは、そうではありません。")),
        { k: "fig", fig: "noonYear" },
        p(doc("sk-x4", "地球の通り道には、太陽に少し近い所と、少し遠い所があります。", "R3"), doc("sc-5", "地球は、近い冬に速く、遠い夏にゆっくり進みます。", "R3")),
        p(doc("sc-10", "地球は、太陽のまわりを進んだぶんだけ、毎日少し余分に回って、次の真昼を迎えます。", "R4"), both("sk-x5", "速く進むころは、その余分がふえて、真昼を遅らせるほうへ。", "speed_push", "R4"), both("sc-6", "ゆっくり進むころは、早めるほうへ働きます。", "speed_push", "R4")),
        p(calc("sk-x6", "遅らせる働きは、冬をはさむ半年のあいだ積もって、春分のころ、時計の太陽より七分あまりの遅れに。", "seven_late_early"), calc("sk-x7", "夏をはさむ半年は、早めるほうへ。", "seven_late_early"), calc("sc-7", "秋分のころには、反対に、七分あまりの早まりになっています。", "seven_late_early")),
        p(doc("sc-8", "真昼を動かすものは、もう一つあります。地球の自転軸の傾きです。", "R4"), both("sc-11", "一年の真昼は、この二つが重なって動きます。", "two_parts", "R4"), calc("sc-9", "けれど春分と秋分のころには、傾きによるずれは、ほとんどなくなります。", "tilt_gone"), calc("sc-12", "残るのは、七分あまりの遅れと、七分あまりの早まり。そのひらきが、十五分ほどです。", "split_fifteen")),
        { k: "lead", s: { id: "sk-x8", text: "十五分は、地球が冬を急ぎ、夏をゆっくり進んだ跡でした。", kind: "受け取り" } },
      ],
    },
    {
      id: "season", // 札は「こよみ」。シートの地の空の色は science・season・culture・life の位置で移る（ReadingSheet の SKY_AT）
      theme: "こよみ",
      title: "半分ではない、半年",
      blocks: [
        p(doc("ko-1", "秋分は、太陽の一年の通り道の上で、春分のちょうど反対側にあります。", "R1"), say("ko-x1", "一年の輪を、ちょうど半周。かかる日数は、半分ではありません。")),
        { k: "fig", fig: "sunPath" },
        p(both("ko-x2", "春分から秋分までは、およそ百八十六日。", "days_between", "R3", "R1"), both("ko-2", "秋分から次の春分までは、およそ百七十九日。", "days_between", "R3", "R1"), calc("ko-x3", "空の太陽は、夏の側の半周を、七日あまり長くかけて歩きます。", "days_between")),
        p(doc("ko-3", "2027 年の秋分は、9 月 23 日の 15 時 2 分（日本時間）です。", "R1")),
      ],
    },
    {
      id: "history",
      theme: "歴史",
      title: "影が、道を横切るとき",
      blocks: [
        p(scene("bu-x1", "西へのびるあの道で、垣根の杭の影が、道をまっすぐ横切るとき。"), say("bu-1", "それが、空の真昼です。")),
        p(doc("bu-2", "江戸のころ、昼の九つは、太陽が真南に来るときでした。", "R5"), doc("bu-3", "時刻は、土地ごとに、空の太陽が決めていました。", "R6")),
        p(doc("bu-4", "明治になって、一日を二十四時間に分けて数えるように改まります。", "R5", "R6"), doc("re-1", "そのころの暦は、秋分の時刻を、東京の時刻で記していました。", "R6"), doc("re-2", "暦には、土地ごとの時差の表が付いています。京都は十六分、長崎は四十分ほど引く。函館は四分ほど足す。", "R6"), doc("re-3", "節気の時刻を、自分の土地の時刻に直して読むための表でした。", "R6")),
        p(doc("bu-5", "明治二十一年からは、東経百三十五度の時刻が、日本の標準時になりました。", "R7"), doc("bu-x2", "時計の正午は、国じゅうでそろうようになりました。", "R7"), doc("re-4", "暦の時差の表も、姿を消します。", "R6"), say("bu-x3", "秋分の来る瞬間は、一つ。それを国じゅうが、同じ時刻で読むようになりました。")),
        p(say("bu-x4", "真昼は、今も、土地ごとの太陽が決めています。"), say("bu-x5", "影は変わらず、道を横切ります。"), calc("sc-3b", "秋分のころには、春分のころより十五分ほど早い時刻に。", "noon_fifteen")),
        { k: "art", art: "shubun-kage", alt: "瓦屋根の家にはさまれて、西へまっすぐのびる土の道。左に並ぶ垣根の杭の短い影が、道のほうへ、道と直角に落ちている。空は明るい真昼の青", credit: "ChatGPT（AI 生成）" },
      ],
    },
    {
      id: "culture",
      theme: "文化",
      title: "二つの、秋のまん中",
      blocks: [
        p(say("ju-x1", "昔の暦は、月の満ち欠けで、ひと月を数えました。"), doc("ju-5", "秋は、七月、八月、九月。そのまん中の八月十五日の夜が、十五夜です。", "R8")),
        p(doc("ju-6", "月を見る習わしは、九世紀ごろ、中国から伝わりました。", "R8"), doc("ju-7", "宴をひらき、歌を詠み、池に映る月も眺めました。", "R8"), doc("ju-2", "江戸のころには、月に見立てた団子を供えるようになったといいます。", "R10", "R8"), doc("ju-8", "米のとれる時季と重なり、月見は、収穫に感謝する夜にもなりました。", "R10", "R8"), doc("ju-9", "里芋を供える土地もあって、芋名月とも呼びます。", "R10", "R8")),
        p(say("ju-x2", "どの月を八月とするかは、秋分で決めました。"), doc("ju-1", "秋分のある月が、八月。それが暦の原則でした。", "R8"), doc("ju-3", "だから十五夜は、秋分の前後、半月ほどのうちに来ます。", "R8"), doc("ju-4", "二〇二七年は九月十五日。秋分の八日前です。", "R8", "R1"), doc("ju-10", "今の平年では、高知や大阪で、昼の暑さが三十度を下回りはじめるころです。", "R16")),
        p(say("ju-x3", "月で数えた秋のまん中と、太陽で決まる秋のまん中。"), say("ju-11", "二つのまん中は、近くに並びます。")),
      ],
    },
    {
      id: "higan",
      theme: "季節",
      title: "彼岸の、暖かさ",
      blocks: [
        p(doc("hi-x1", "秋分の日は、国民の祝日です。けれど法律に、何月何日とは書かれていません。あるのは「秋分日」という言葉だけです。", "R11", "R12"), doc("sh-5", "日付は、国立天文台が、前の年の二月に官報で発表します。", "R11", "R12")),
        { k: "link", link: "equinoxDays" },
        p(doc("sh-1", "祝日になったのは、昭和二十三年（一九四八年）です。", "R12"), doc("sh-2", "その前は、皇室の祭りの日として、休日でした。", "R13"), doc("hi-x2", "新しく祝日を選ぶとき、この日は、春分の日と対になる日として選ばれました。", "R12"), doc("sh-3", "どちらも昼と夜の長さが等しく、季節の区切りになる日だから。そう説明されています。", "R12"), doc("sh-4", "法律は、この日を「祖先をうやまい、なくなった人々をしのぶ」日としています。", "R12")),
        p(doc("hi-1", "秋分の日をまん中にした七日間が、秋の彼岸です。", "R14"), doc("hi-x3", "高知の山の町、大豊では、彼岸の中日に「なべもち」を供えます。", "R15"), doc("hi-5", "銀ぶろうという黒い豆で作る、おはぎに似た供え物です。", "R15"), doc("hi-6", "その豆がとれはじめるのは、九月です。", "R15"), say("hi-7", "春と秋、どちらの彼岸の習わしかは、確かめられていません。")),
        p(both("hi-x4", "春の彼岸も、春分の日をまん中にした七日間。昼の長さは、同じくらいです。", "same_length", "R14")),
        p(say("hi-x5", "けれど、空気はちがいます。"), both("hi-2", "平年の気温でくらべると、秋分の日は春分の日より、七つの町で六度から十六度ほど高いのです。", "warmer_autumn", "R16"), both("hi-3", "秋分の日の暖かさは、六月と同じくらい。春分の日は、十一月の末から十二月の初めと同じくらいです。", "warm_like", "R16")),
        p(say("hi-4", "同じくらいの長さの昼が、秋は夏の名残の中に、春は冬の名残の中にあります。")),
        { k: "link", link: "sora" },
      ],
    },
    {
      id: "life",
      theme: "くらし",
      title: "つるべ落とし",
      blocks: [
        p(doc("ku-x1", "秋の日はつるべ落とし、と言います。", "R17"), doc("ku-1", "日暮れの早さを、井戸へ落ちていく釣瓶にたとえた言葉です。", "R17")),
        p(calc("ku-2", "時計の上でも、秋分のころ、日の入りは、一日に一分から二分ほどずつ早まっていきます。", "set_step"), calc("ku-3", "一年でいちばん速く早まるのは、秋分の少し前です。", "fastest_before"), calc("ku-4", "昼が縮むうえに、真昼も、早い方へ動いているからです。", "shrink_and_early"), calc("ku-5", "春分のころ、夕方が延びていく歩みは、これよりゆっくりです。", "spring_slower"), calc("ku-6", "真昼は、このあと十一月の初めまで、早い方へ動きつづけます。", "until_november")),
        p(scene("ku-x2", "秋分のころ、日が道の先に沈む時刻。"), calc("in-4b", "春分のころ、日は同じ道の先へ、十五分ほど遅れて沈みます。", "set_fifteen")),
        { k: "lead", s: { id: "ku-x3", text: "同じ道の先へ、日は、ちがう時刻に帰ってきます。", kind: "受け取り" } },
        p(say("ku-x4", "次の節気は、寒露です。")),
      ],
    },
  ],
  questions: [
    { id: "q1", q: "秋分の日の入りが春分より早いのは、昼が短いから？", a: "いいえ。昼の長さは同じくらいです。昼の帯ごと、十五分ほど早い方へ寄っています。", answers: ["in-3", "sc-1"] },
    { id: "q2", q: "夕方が早いなら、朝は？", a: "朝も、十五分ほど早くなります。真昼もです。", answers: ["sc-2", "sc-3"] },
    { id: "q3", q: "春分から秋分までと、秋分から春分まで。長いのはどちら？", a: "春分から秋分までです。およそ百八十六日と、およそ百七十九日です。", answers: ["ko-2"] },
    { id: "q4", q: "春分と秋分、暖かいのはどちら？", a: "秋分です。平年の気温は、七つの町で六度から十六度ほど高くなります。", answers: ["hi-2"] },
    { id: "q5", q: "十五分のもとは、何？", a: "地球が、太陽に近い冬に速く、遠い夏にゆっくり進むことです。その分が、春分のころは七分あまりの遅れ、秋分のころは七分あまりの早まりになっています。自転軸の傾きによるずれは、春分と秋分のころ、ほとんどなくなります。", answers: ["sc-5", "sc-7", "sc-9"] },
  ],
  notes: [
    say("no-01", "日の出・日の入り・真昼（南中）は、アプリの日本の 113 地点の 2025〜2027 年の計算です。日の出と日の入りは、山や建物が無いとして、太陽の上の縁が地平線に重なる時刻です。日の出前と日の入り後の、空が明るい時間は含めていません。春分と秋分の差は、日の入りと日の出が 15〜16 分、真昼が約 15 分、昼の長さが 1 分半以内です。"),
    doc("no-02", "時計のもとになる、同じ速さで動く太陽を「平均太陽」、空の太陽の真昼とその差を「均時差」といいます。真昼は一年のうちに、平均より約 14 分遅い 2 月 11 日ごろから、約 16 分半早い 11 月 3 日ごろまで動きます。図 2 は、遅いほうが上です（均時差の正負とは逆）。", "R2"),
    say("no-03", "沈む向きは春分も秋分もほぼ真西で、同じ町での差は 0.4 度以内です。"),
    say("no-04", "秋分の日の入りは、翌日までに 63〜116 秒早まり、いちばん速い日は秋分の 3〜5 日前です。"),
    say("no-05", "「つるべ落とし」で数えたのは、日の入りの時刻です。"),
    doc("no-06", "気温は、気象庁の平年値（1991〜2020 年、日平均）の 3 月 21 日と 9 月 23 日です。", "R16"),
    doc("no-07", "十五夜は、満月と同じ日とは限りません。2027 年の満月は 9 月 16 日の朝です。", "R9"),
    say("no-08", "太陽は、沈むときでも、直接見つめないでください。"),
  ],
  sources: [
    { id: "R1", name: "国立天文台 暦計算室「令和9年（2027）暦要項 二十四節気および雑節」", url: "https://eco.mtk.nao.ac.jp/koyomi/yoko/2027/rekiyou272.html" },
    { id: "R2", name: "国立天文台 暦計算室 暦Wiki「太陽時」", url: "https://eco.mtk.nao.ac.jp/koyomi/wiki/C2C0CDDBBBFE.html" },
    { id: "R3", name: "国立天文台 暦計算室 暦Wiki「二十四節気の定め方」", url: "https://eco.mtk.nao.ac.jp/koyomi/wiki/B5A8C0E12FC6F3BDBDBBCDC0E1B5A4A4CEC4EAA4E1CAFD.html" },
    { id: "R4", name: "国立天文台 暦計算室 暦Wiki「南中時刻は変化する」", url: "https://eco.mtk.nao.ac.jp/koyomi/wiki/C6FCA4CEBDD0C6FEA4EAA4C8C6EEC3E62FC6EEC3E6BBFEB9EFA4CFCAD1B2BDA4B9A4EB.html" },
    { id: "R5", name: "国立天文台 暦計算室 暦Wiki「定時法と不定時法」", url: "https://eco.mtk.nao.ac.jp/koyomi/wiki/BBFEB9EF2FC4EABBFECBA1A4C8C9D4C4EABBFECBA1.html" },
    { id: "R6", name: "国立天文台 暦計算室 暦Wiki「日本の本初子午線」", url: "https://eco.mtk.nao.ac.jp/koyomi/wiki/BBFEB9EF2FC6FCCBDCA4CECBDCBDE9BBD2B8E1C0FE.html" },
    { id: "R7", name: "国立天文台 暦計算室 暦Wiki「標準時」", url: "https://eco.mtk.nao.ac.jp/koyomi/wiki/C9B8BDE0BBFE.html" },
    { id: "R8", name: "国立天文台 暦計算室 暦Wiki「中秋の名月とは」", url: "https://eco.mtk.nao.ac.jp/koyomi/wiki/C3E6BDA9A4CECCBEB7EEA4C8A4CF.html" },
    { id: "R9", name: "国立天文台 暦計算室 暦Wiki「名月必ずしも満月ならず」", url: "https://eco.mtk.nao.ac.jp/koyomi/wiki/C3E6BDA9A4CECCBEB7EEA4C8A4CF2FCCBEB7EEC9ACA4BAA4B7A4E2CBFEB7EEA4CAA4E9A4BA.html" },
    { id: "R10", name: "農林水産省 広報誌 aff 2025 年 10 月号「十五夜とお月見団子」", url: "https://www.maff.go.jp/j/pr/aff/2510/event03.html" },
    { id: "R11", name: "内閣府「国民の祝日について」", url: "https://www8.cao.go.jp/chosei/shukujitsu/gaiyou.html" },
    { id: "R12", name: "内閣府「各「国民の祝日」について」", url: "https://www8.cao.go.jp/chosei/shukujitsu/gaiyou/kaku.html" },
    { id: "R13", name: "内閣府「各「国民の祝日」について」制定の経緯", url: "https://www8.cao.go.jp/chosei/shukujitsu/gaiyou/kaku/keii.html" },
    { id: "R14", name: "国立天文台 暦計算室 暦Wiki「雑節とは？」", url: "https://eco.mtk.nao.ac.jp/koyomi/wiki/B5A8C0E12FBBA8C0E1A4C8A4CFA1A9.html" },
    { id: "R15", name: "農林水産省「うちの郷土料理　銀ぶろうずし　高知県」", url: "https://www.maff.go.jp/j/keikaku/syokubunka/k_ryouri/search_menu/menu/gimburozushi_kochi.html" },
    { id: "R16", name: "気象庁「過去の気象データ検索」平年値（日ごとの値）の日平均気温・日最高気温", url: "https://www.data.jma.go.jp/stats/etrn/index.php" },
    { id: "R17", name: "『故事俗信ことわざ大辞典 第二版』「秋の日は釣瓶落とし」（ジャパンナレッジの紹介）", url: "https://japanknowledge.com/introduction/keyword.html?i=1353" },
    { id: "N5", name: "Weather Note の計算（このアプリの地点、2025〜2027 年）", url: null },
  ],
};

export const SHUBUN: Article = {
  ...ARTICLE,
  sections: ARTICLE.sections.map((s) => ({ ...s, blocks: s.blocks.map((b) => (b.k === "p" ? { ...b, s: b.s.map((x) => ({ ...x, text: keep(x.text) })) } : b)) })),
  notes: ARTICLE.notes.map((x) => ({ ...x, text: keep(x.text) })),
};
