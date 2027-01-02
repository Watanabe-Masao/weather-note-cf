// 空の読みもの「立秋」（第 6 話、下書き）の記事データ。文は原稿の第 10 版（2027-01-02）。1/2 16:47 渡辺さん「立春から順に入れる」の 5 本め。
// 公開の OK はまだ。本番に出さない守りは冬至と同じ形（./catalog.ts の頭、scripts/reading-drafts.mjs）。
// 決まりは ./toji.ts の頭と同じ：1 文ごとに kind と support、情景・説明・受け取りの文は印なし。文の番号は原稿の番号（番号の無い文は x、同じ番号の 2 つめからは b・c）。
// 歌 2 首の字は、金子元臣『古今和歌集評釈』（245・247 頁）にそろえてある。直さない。
import { RISSHU_MINUTES, RISSHU_TITLE } from "./catalog";
import { keep, type Article, type Block, type Sentence, type Support } from "./toji";

/** くらべる年の節気の日（暦要項 2027）。文の「8 月 8 日」もこの年。 */
export const RISSHU_DAYS = { rikka: "2027-05-06", geshi: "2027-06-21", risshu: "2027-08-08", shubun: "2027-09-23" } as const;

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
  id: "sky-risshu",
  series: "二十四節気を巡る　第 6 話",
  term: "立秋",
  kana: "りっしゅう",
  termId: "risshu",
  season: "autumn",
  title: RISSHU_TITLE,
  themes: "科学・季節・こよみ・文化・歴史・くらし",
  minutes: RISSHU_MINUTES,
  intro: [
    [scene("in-x1", "立秋の夕方。"), scene("in-x2", "水をまいた道に、まだ日が残っています。")],
    [say("in-x3", "昼がいちばん長かった夏至から、ひと月半。"), calc("in-1", "秋分までの日数の、半分ほどが過ぎました。", "half_days")],
    [say("in-x4", "それなのに、夕方は、まだ長いままに見えます。"), say("in-x5", "昼は、もう半分、縮んだのでしょうか。")],
  ],
  sections: [
    {
      id: "science",
      theme: "科学",
      title: "輪の、てっぺんのあたり",
      blocks: [
        p(doc("sc-1", "地球は、自転軸を傾けたまま、太陽のまわりを回っています。", "R4"), calc("sc-3", "そのため、日本では、真昼の太陽は、夏至にいちばん高く、冬至にいちばん低くなります。", "noon_top"), say("sc-x1", "一年かけて、上がって、下りてくる。その動きを、観覧車にたとえてみます。")),
        p(say("sc-x2", "観覧車は、いちばん上のあたりでは、回っていても、高さがあまり変わりません。"), say("sc-x3", "下りが急になるのは、横のほうへ回ってからです。"), say("sc-x4", "昼の長さの変わり方も、これによく似ています。")),
        { k: "fig", fig: "halfWay" },
        p(doc("sc-4", "太陽の通り道の上で、立秋は、夏至と秋分のちょうど間にあります。", "R3", "R1"), say("sc-x5", "観覧車なら、てっぺんから横までの、まん中です。"), calc("sc-5", "道のりは半分まで来ました。けれど、昼が縮んだのは、秋分までに縮むぶんの、まだ三分の一ほどです。", "third")),
        p(calc("sc-x6", "夏至から次の日まで、計算では、昼は三秒も縮みません。", "daily_cut"), calc("sc-6", "立秋のころには、その歩みが、分で数えるほどになっています。", "daily_cut"), calc("sc-7", "残りの三分の二は、ここから秋分までの、同じくらいの日数で縮みます。", "two_thirds")),
        p(calc("sc-8", "一日に縮む長さは、立秋のころ、もう秋分のころの八割ほどに届いています。", "eighty"), say("sc-x7", "その縮みは、朝と夕方に、同じだけ出るのではありません。"), calc("sc-9", "立秋のころは、日の入りの早まるほうが、日の出の遅れるほうより、少しだけ大きくなります。", "evening_more"), calc("sc-x8", "暑さのさなかに、夕暮れは、朝より少し速い足どりで、早くなっていきます。", "evening_more"), calc("sc-10", "昼の縮む歩みは、北へ行くほど速くなります。", "north_faster")),
      ],
    },
    {
      id: "season",
      theme: "季節",
      title: "暑さの、頂",
      blocks: [
        p(calc("ki-x1", "昼は、夏至から縮みつづけています。", "shrinking"), say("ki-x2", "では、暑さは、どこまで来ているのでしょう。")),
        { k: "fig", fig: "heatTop" },
        p(both("ki-1", "網走から石垣島まで、七つの町の平年の気温を見くらべました。どの町も、立秋は、夏至の日より暑く、一年でいちばん暑いころと、ほとんど変わりません。", "hot_as_top", "R8"), both("ki-2", "北海道から四国までの五つの町では、暑さの頂が、立秋のころに来ます。", "top_days", "R8"), both("ki-2b", "那覇と石垣島では、七月の後半に、頂を過ぎています。", "top_days", "R8")),
        p(doc("ki-3", "陸や海は、日差しの熱をゆっくりとたくわえ、ゆっくりと手放します。昼が短くなりはじめても、受け取る熱が手放す熱より多いあいだは、暖まりつづけます。暑さが日差しに遅れてついてくるのは、おもにそのためです。", "R5", "R6", "R7")),
        { k: "lead", s: { id: "ki-x3", text: "日は、もう下り坂を歩いています。暑さは、まだ頂のあたりにいます。", kind: "受け取り" } },
      ],
    },
    {
      id: "koyomi",
      theme: "こよみ",
      title: "秋の、始まる場所",
      blocks: [
        p(doc("ko-1", "暦の秋は、涼しくなった日からではなく、太陽の通り道の、決まった場所から始まります。", "R2")),
        { k: "fig", fig: "sunPath" },
        p(say("ko-x1", "夏の入口、立夏は、春分と夏至のちょうど間。"), doc("ko-2", "秋の入口、立秋は、夏至と秋分のちょうど間。", "R3", "R1")),
        p(say("ko-x2", "上りの道に、夏の入口。下りの道に、秋の入口。"), calc("ko-3", "二つは、夏至をはさんで向かい合い、昼の長さも同じくらいです。", "same_as_rikka")),
        p(doc("ko-5", "2027 年の立秋は、8 月 8 日の 2 時 27 分（日本時間）です。", "R1"), doc("ko-6", "小暑、大暑と、暑さの名が二つ続いたすぐあと。暦はそこに、秋の名を置いています。", "R3")),
      ],
    },
    {
      id: "culture",
      theme: "文化",
      title: "目には、見えない",
      blocks: [
        p(scene("bu-x1", "夕方、軒の風鈴が、ひとつ鳴ります。")),
        p(doc("bu-1", "千年あまり前にも、風の音に秋を聞いた歌があります。", "R9")),
        { k: "verse", s: doc("uta-1", "秋きぬと　目にはさやかに　見えねども\n風のおとにぞ　驚かれぬる", "R10", "R9") },
        p(doc("bu-2", "秋が来たとは、目にははっきり見えない。けれど、風の音に、はっと気づかされた。", "R10"), doc("bu-1b", "平安時代の歌人、藤原敏行が、立秋の日に詠んだ歌です。", "R9")),
        p(doc("bu-3", "この歌は、『古今和歌集』の、秋の巻のいちばんはじめに置かれています。", "R9"), doc("bu-x2", "すぐ前の、夏の巻の終わりの歌も、風の歌です。", "R9")),
        { k: "verse", s: doc("uta-2", "夏と秋と　ゆきかふ空の　かよひ路は\nかたへ涼しき　風や吹くらむ", "R10", "R9") },
        p(doc("bu-4", "夏と秋がすれちがう空の道では、片側にだけ、涼しい風が吹いているのだろうか。", "R9", "R10"), say("bu-x3", "歌集の夏は、風で終わり、秋は、風で始まります。")),
        p(doc("re-3", "歌の詠まれたころの暦では、立秋の日付は、年ごとに動きました。", "R11", "R3"), doc("bu-x4", "「秋立つ日」は、月日ではなく、太陽で決まる、秋の入口です。", "R2")),
        p(both("bu-x5", "いまの立秋も、昼はまだ長く、暑さは頂の近くにあります。", "hot_as_top", "R8"), say("bu-x6", "目に見える秋が、まだわずかなころ。歌は、秋を、音の中に見つけています。")),
        { k: "art", art: "risshu-fuurin", alt: "軒先につるした、透きとおったガラスの風鈴。白い短冊が風で横へなびいている。下の空は夕方の薄い金色、上はまだ青い", credit: "ChatGPT（AI 生成）" },
      ],
    },
    {
      id: "tanabata",
      theme: "歴史",
      title: "夏と秋の、行きあう夜",
      blocks: [
        p(say("ta-x1", "夏と秋が、行きあうころ。昔の暦では、そこに七夕がありました。")),
        p(doc("ta-1", "七夕は、もとは、昔の暦の七月七日の行事です。", "R12"), doc("ta-x2", "夏から秋へ移るころに、神のために機（はた）を織る祭りがあったとされます。", "R13"), doc("ta-x3", "そこへ、奈良時代に中国から、織物の上達を織女の星に願う行事が伝わり、二つが合わさりました。", "R13"), doc("ta-2", "江戸時代には、節句の一つとして、広く行われるようになります。", "R13")),
        p(doc("ta-3", "いまの七月七日は、本州などでは、まだ梅雨のなかのことが多く、星の見えにくいころです。", "R12", "R13"), doc("ta-x4", "昔の七日は、それより、ひと月ほどあと。多くの年は、梅雨の明けたあとの夜空です。", "R12", "R13"), doc("ta-4", "月は半月ほどの形で、満月の夜ほどには、天の川のじゃまをしません。", "R12")),
        p(doc("ta-x5", "2027 年は、昔の七月七日にあたる日が、立秋と同じ 8 月 8 日になります。", "R12", "R1"), doc("ta-5", "この日は、年ごとに、7 月の終わりから 8 月の終わりまで動きます。", "R12"), doc("ta-6", "俳句では、七夕は、秋の言葉です。", "R13")),
      ],
    },
    {
      id: "life",
      theme: "くらし",
      title: "暑さの、呼び名",
      blocks: [
        p(doc("ku-1", "立秋を境に、暑中見舞いは、残暑見舞いに変わります。", "R3"), doc("ku-x1", "はがきの書き出しは、「暑中お見舞い申し上げます」から、「残暑お見舞い申し上げます」へ。", "R14"), doc("ku-3", "日付に添える言葉も、「盛夏」から、「立秋」などに替わります。", "R14"), say("ku-x2", "暑さは、まだ続いています。便りの言葉だけが、もう秋の側から書かれます。")),
        p(doc("ku-x3", "立秋の期間には、月遅れのお盆も入ります。", "R15", "R1"), doc("ku-x4", "もとは、昔の暦の七月なかばに、帰ってくる先祖の霊を迎える行事です。", "R15"), doc("ku-4", "いまは、ひと月遅らせて、八月に行う土地が多くあります。", "R15"), doc("ku-5", "京都では、八月十六日の夜八時から、五山の送り火が、山々に順にともります。先祖の霊を送る火です。", "R16"), doc("ku-x5", "高知の中土佐町久礼（くれ）には、お盆のあいだ、家の玄関先で、迎え火や送り火に小さな松明（たいまつ）を焚く、「ほうかい」という習わしが伝わります。", "R17"), doc("ku-7", "子どもがその炎を飛びこえると、一年、元気でいられるといいます。", "R17"), doc("ku-6", "盆の踊りも、俳句では、秋のはじめの言葉です。", "R18")),
        p(scene("ku-x6", "立秋の、日が沈む少し前。窓の外には、まだ日が残っています。"), calc("ku-2", "秋分のころ、同じ時刻には、もう日が沈んでいます。", "sunset_before")),
        { k: "lead", s: { id: "ku-x7", text: "半分来て、まだ三分の一。ここから、昼は足を速めて、短くなっていきます。", kind: "受け取り" } },
        p(say("ku-x8", "次の節気は、処暑です。")),
      ],
    },
  ],
  questions: [
    { id: "q1", q: "半分の日数が過ぎたら、昼も半分縮む？", a: "いいえ。立秋までに縮むのは三分の一ほどで、残りの三分の二は、立秋から秋分までに縮みます。", answers: ["sc-5", "sc-7"] },
    { id: "q2", q: "昼が縮みはじめたら、暑さも下がりはじめる？", a: "七つの町の平年値では、立秋は夏至の日より暑く、一年でいちばん暑いころです。", answers: ["ki-1"] },
    { id: "q3", q: "立秋と同じくらいの長さの昼は、ほかにいつある？", a: "立夏のころです。夏至をはさんで向かい合っています。", answers: ["ko-3"] },
  ],
  notes: [
    say("no-01", "昼は、日の出から日の入りまで。アプリの 113 地点の 2025〜2027 年の計算で、山や建物、雲、空の明るい時間は入れていません。立秋までに縮む割合は、どの地点・どの年も 32〜35％でした。"),
    say("no-02", "一日に縮む長さは、夏至の翌日は 3 秒未満、立秋は 68〜159 秒、秋分は 84〜189 秒。立秋の次の日は、日の入りが 42〜88 秒早まり、日の出が 26〜72 秒遅れます。夕方が速いわけは、秋分の読みものにあります。"),
    say("no-03", "「ちょうど間」は、太陽の通り道の上の角度の話で、日数のまん中とは少しちがいます。"),
    say("no-04", "気温は七つの町の、1991〜2020 年をならした日平均の平年値です。その年の気温ではありません。"),
    doc("no-05", "歌は『古今和歌集』（延喜 5 年、905 年）の 169 番と 168 番（作者は躬恒）。字は金子元臣『古今和歌集評釈』によります。", "R9", "R10"),
    doc("no-06", "昔の暦の七夕の日は、国立天文台の「伝統的七夕」の決め方によります。", "R12"),
    doc("no-07", "久礼の「ほうかい」は、行う家が減っていると、2019 年の資料にあります。", "R17"),
    say("no-08", "観覧車は、たとえです。観覧車の高さ・真昼の太陽の高さ・昼の長さは別の量です（立秋までに 29％・30％・33％ほど）。立秋をここに置いた人の考えは、確かめられていません。"),
  ],
  sources: [
    { id: "R1", name: "国立天文台 暦計算室「令和9年（2027）暦要項 二十四節気および雑節」", url: "https://eco.mtk.nao.ac.jp/koyomi/yoko/2027/rekiyou272.html" },
    { id: "R2", name: "国立天文台 暦計算室 こよみ用語解説「二十四節気」", url: "https://eco.mtk.nao.ac.jp/koyomi/faq/24sekki.html" },
    { id: "R3", name: "国立天文台 暦計算室 暦Wiki「二十四節気とは？」", url: "https://eco.mtk.nao.ac.jp/koyomi/wiki/B5A8C0E12FC6F3BDBDBBCDC0E1B5A4A4C8A4CFA1A9.html" },
    { id: "R4", name: "国立天文台 暦計算室 暦Wiki「季節はなぜ変化するのか？」", url: "https://eco.mtk.nao.ac.jp/koyomi/wiki/B5A8C0E12FB5A8C0E1A4CFA4CAA4BCCAD1B2BDA4B9A4EBA4CEA4ABA1A9.html" },
    { id: "R5", name: "Inside Science「Solstice, Shmolstice: Why the Coldest Days Are Still to Come」（英語）", url: "https://www.aip.org/inside-science/solstice-shmolstice-why-the-coldest-days-are-still-to-come" },
    { id: "R6", name: "コロラド州立大学の講義資料「Seasons & Days」（Thomas Birner、英語）", url: "https://hogback.atmos.colostate.edu/cmmap/scienceEd/summerCourse/summerCourse14/MondayAM_Explain-Seasons_Days-ho.pdf" },
    { id: "R7", name: "weather.cod.edu「Variability of incoming solar radiation: What causes the seasons?」（英語）", url: "https://weather.cod.edu/sirvatka/seasons.html" },
    { id: "R8", name: "気象庁「過去の気象データ検索」平年値（日ごとの値）の日平均気温", url: "https://www.data.jma.go.jp/stats/etrn/index.php" },
    { id: "R9", name: "国際日本文化研究センター 和歌データベース「古今集」168 番・169 番", url: "https://lapis.nichibun.ac.jp/waka/waka_i001.html" },
    { id: "R10", name: "金子元臣『古今和歌集評釈』新版（明治書院、1927 年）245 頁・247 頁", url: "https://dl.ndl.go.jp/pid/1119997" },
    { id: "R11", name: "国立天文台 暦計算室 暦Wiki「節月」", url: "https://eco.mtk.nao.ac.jp/koyomi/wiki/C0E1B7EE.html" },
    { id: "R12", name: "国立天文台 暦計算室 暦Wiki「七夕」", url: "https://eco.mtk.nao.ac.jp/koyomi/wiki/BCB7CDBC.html" },
    { id: "R13", name: "imidas「和の心 暦と行事」七夕", url: "https://imidas.jp/rekigyoji/detail/L-55-146-08-07-G222.html" },
    { id: "R14", name: "日本郵便「暑中・残暑見舞いのマナー」", url: "https://www.post.japanpost.jp/culture/howto/summer/" },
    { id: "R15", name: "imidas「和の心 暦と行事」お盆", url: "https://imidas.jp/rekigyoji/detail/L-55-007-07-08-G222.html" },
    { id: "R16", name: "京都市公式 京都観光Navi「京都五山送り火 概要・見どころ」", url: "https://ja.kyoto.travel/event/major/okuribi/" },
    { id: "R17", name: "奥四万十時間「中土佐町久礼のお盆行事『ほうかい』」（2019 年 8 月 7 日）", url: "https://okushimanto.jp/archives/21368" },
    { id: "R18", name: "ジャパンナレッジ「季節のことば」初秋―其の一【踊り】", url: "https://japanknowledge.com/articles/kkotoba/31.html" },
    { id: "N5", name: "Weather Note の計算（このアプリの地点、2025〜2027 年）", url: null },
  ],
};

export const RISSHU: Article = {
  ...ARTICLE,
  sections: ARTICLE.sections.map((s) => ({ ...s, blocks: s.blocks.map((b) => (b.k === "p" ? { ...b, s: b.s.map((x) => ({ ...x, text: keep(x.text) })) } : b)) })),
  notes: ARTICLE.notes.map((x) => ({ ...x, text: keep(x.text) })),
};
