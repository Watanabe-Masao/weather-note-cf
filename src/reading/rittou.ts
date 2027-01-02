// 空の読みもの「立冬」（第 8 話）の記事データ。文は原稿の第 6 版（2027-01-02）。1/2 16:47 渡辺さん「立春から順に入れる」の 7 本め。
// 2027-01-03 に公開（渡辺さん「一度公開した後みます」）。
// 決まりは ./toji.ts の頭と同じ：1 文ごとに kind と support、情景・説明・受け取りの文は印なし。文の番号は原稿の番号（番号の無い文は x、同じ番号の 2 つめは b）。
// 年が替わると合わなくなる文：ko-2（立冬の日時）。
// bu-3・bu-5 の辞書の引用は、2027-01-03 にコトバンクの頁（R6・R7）を読む道具で引いて合うと確かめた（人の目ではまだ）：「江戸時代には炬燵を開く日とされた」「亥の子の日に新穀で作る餅」。
import { RITTOU_MINUTES, RITTOU_TITLE } from "./catalog";
import { keep, type Article, type Block, type Sentence, type Support } from "./toji";

/** くらべる節気の日。2027 年は暦要項。2028 年は計算（暦要項が出たら確かめる）。 */
export const RITTOU_DAYS = { shubun: "2027-09-23", rittou: "2027-11-08", toji: "2027-12-22", risshun: "2028-02-04", shunbun: "2028-03-20" } as const;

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
  id: "sky-rittou",
  series: "二十四節気を巡る　第 8 話",
  term: "立冬",
  kana: "りっとう",
  termId: "rittou",
  season: "winter",
  title: RITTOU_TITLE,
  themes: "科学・季節・こよみ・歴史・文化・くらし",
  minutes: RITTOU_MINUTES,
  intro: [
    [scene("in-x1", "立冬のころの夕方。"), scene("in-x2", "昼には上着を腕にかけて歩いたのに、部屋はもう薄暗く、灯りに手がのびます。")],
    [calc("in-1", "秋分のころから、日の入りは、日の出よりも大きく動いてきました。", "set_moves_more"), say("in-x3", "冬は、なぜ夕方から先に来るのでしょう。"), say("in-x4", "そして、この夕方は、いつ戻ってくるのでしょう。")],
  ],
  sections: [
    {
      id: "science",
      theme: "科学",
      title: "早い方へ寄った、昼",
      blocks: [
        p(say("sc-x1", "日の出から日の入りまでを、一本の帯にしてみます。"), say("sc-x2", "左の端が朝、右の端が夕方。帯の長さが、昼の長さです。")),
        p(calc("sc-x3", "秋分のころから、帯は縮んできました。", "shrink_and_shift"), say("sc-x4", "縮むだけなら、朝は遅く、夕方は早く、同じだけ動くはずです。")),
        p(calc("sc-1", "けれど帯は、縮みながら、時計の早い方へ寄ってきました。", "shrink_and_shift"), say("sc-x5", "朝の端では、縮む動きと寄る動きが打ち消し合います。夕方の端では、二つが重なります。")),
        p(calc("sc-2", "立冬のころ、帯は、一年でいちばん早い方に寄っています。", "mid_earliest"), calc("sc-3", "夕方は、いちばん早い日の入りまでの道のりを、もう八割ほど来ました。朝は、いちばん遅い日の出まで、まだ四割から半分ほどです。", "eighty_and_half")),
        p(say("sc-x6", "では、ここから先、二つの端はどう動くのでしょう。")),
        { k: "fig", fig: "twoEnds" },
        p(calc("sc-4", "立冬を過ぎると、帯は冬至へ向かって縮みながら、今度は遅い方へ戻っていきます。", "mid_later"), calc("sc-5", "夕方の端は、早まる歩みがゆるみ、冬至を待たずに折り返します。", "set_turn_first"), calc("sc-8", "朝の端は、二つの動きが重なって遅れ、冬至を過ぎても、しばらく遅れつづけます。", "rise_turn_late"), calc("sc-6", "立冬のあと、朝が遅れる幅は、夕方が早まる幅の倍を超えます。", "over_double")),
        p(doc("sc-7", "帯が寄ったり戻ったりするのは、太陽が真南に来る時刻が、一年のうちに前後へ動くためです。", "R2"), calc("sc-9", "その時刻がいちばん早くなるのが、立冬の四、五日前です。", "noon_turn"), calc("sc-10", "ここで折り返し、立春を少し過ぎるまでに、三十分ほど遅くなります。", "thirty_later")),
        { k: "lead", s: { id: "sc-x7", text: "冬は、夕方から来て、朝に残ります。", kind: "受け取り" } },
      ],
    },
    {
      id: "season",
      theme: "季節",
      title: "戻ってくる、順番",
      blocks: [
        p(say("ki-x1", "立冬のころの夕方、昼、朝、暖かさ。"), say("ki-x2", "冬を越えて、同じ所へ戻ってくる日は、そろいません。")),
        { k: "fig", fig: "returnOrder" },
        p(say("ki-x3", "いちばん先は、夕方です。"), calc("ki-1", "日の入りは、南の島では冬至のころ、北の町でも一月の半ばには、立冬のころの時刻へ戻ります。", "set_back")),
        p(calc("ki-2", "次が、昼の長さ。立春のころです。", "length_back"), calc("ki-3", "ただ、帯は三十分ほど遅い方へ移っています。夕方はもう立冬より遅く、朝はまだ立冬より遅いままです。", "both_thirty")),
        p(say("ki-x4", "朝は、そのあと。"), calc("ki-4", "日の出が立冬のころの時刻へ戻るのは、二月の終わりから三月の半ばです。", "rise_back")),
        p(say("ki-x5", "暖かさは、さらにあとから来ます。"), both("ki-5", "七つの町の平年の気温をたどると、立冬のころの暖かさに戻るのは、四月の半ばから五月の初めです。", "warm_back", "R14")),
        p(both("ki-6", "その七つの町で、立冬のころの平年の気温は、夏のいちばん暑いころから、冬のいちばん寒いころへ下る道を、まだ半分ほど来たところです。", "half_down", "R14"), doc("ki-7", "陸や海は、熱をゆっくりと手放していきます。", "R13")),
        p(say("ki-x6", "夕方、昼、朝、暖かさ。冬の入口で見送ったものは、この順に帰ってきます。")),
      ],
    },
    {
      id: "koyomi",
      theme: "こよみ",
      title: "冬の、始まる場所",
      blocks: [
        p(doc("ko-1", "暦の冬は、寒くなった日からではなく、太陽の通り道の、決まった場所から始まります。", "R3", "R1"), doc("ko-1b", "立冬は、太陽の通り道で、秋分と冬至のちょうど間にあります。", "R3", "R1")),
        { k: "fig", fig: "sunPath" },
        p(doc("ko-2", "2027 年の立冬は、11 月 8 日の 0 時 39 分（日本時間）です。", "R1")),
        p(calc("ko-3", "一年でいちばん昼の短い九十日は、立冬のころに始まり、立春のころに終わります。", "short_ninety"), calc("ko-4", "暦の冬は、昼のいちばん短い三か月と、ほとんど重なっています。", "short_ninety")),
      ],
    },
    {
      id: "history",
      theme: "歴史",
      title: "「閉」と呼ばれた、日",
      blocks: [
        p(doc("re-1", "立冬という名は、二千二百年あまり前、秦の時代の書物に、もう見えます。", "R4")),
        p(doc("re-2", "それより古い時代を記した書物には、「分至啓閉（ぶんしけいへい）」という言葉があります。", "R4"), doc("re-x1", "分は春分と秋分、至は夏至と冬至。啓は立春と立夏、閉は立秋と立冬にあたるとされます。", "R4")),
        p(say("re-x2", "「啓」はひらく、「閉」はとじる、と読む字です。"), calc("ko-4b", "立冬の「閉」から、立春の「啓」まで。昼のいちばん短い九十日と、ほとんど重なる日々です。", "short_ninety")),
      ],
    },
    {
      id: "culture",
      theme: "文化",
      title: "亥の日の、火",
      blocks: [
        p(scene("bu-x1", "早く暮れた部屋に、炬燵（こたつ）を出します。")),
        p(doc("bu-3", "江戸時代には、昔の暦の十月の亥の日が、炬燵を開く日とされていました。", "R6", "R11"), doc("bu-4", "茶の湯の炉も、そのころに開きます。", "R12"), doc("bu-8", "陰陽五行の考え方では、亥は、火をおさえる水にあたります。その日から火を使いはじめれば火事にならない、とされました。", "R10")),
        p(say("bu-x2", "その日は、餅をつく日でもありました。"), doc("bu-5", "その年の穀物でつく、亥の子餅（いのこもち）です。", "R7"), doc("bu-6", "亥の日に餅を食べると病にかからない、という中国の言い伝えが、平安時代の宮廷に入ったものといいます。", "R6", "R7"), doc("bu-7", "西日本の村では、稲の刈り入れを終えた祝いと重なりました。子どもたちは歌いながら家々を回り、地面をついて、餅をもらって歩きました。", "R6", "R7", "R9", "R11"), doc("bu-9", "関東や甲信越の村では、同じ月の十日の夜の「十日夜（とおかんや）」が、これにあたります。", "R8", "R9"), doc("bu-x3", "子どもたちは、わらを束ねた「わら鉄砲」で、地面をたたいて回りました。", "R8", "R9"), doc("bu-9b", "稲刈りを終え、田の神が山へ帰るのを送る日、ともいいます。", "R8", "R9"), doc("bu-11", "田の神は二月十日に来て、十月十日に帰る、と伝える土地もあります。", "R9")),
        p(both("bu-10", "今の平年では、東京や大阪、高知で、一日のいちばん低い気温が、十一月の半ばに十度を下回りはじめます。", "cold_mornings", "R14"), say("bu-x4", "刈り入れが済み、日は早く暮れ、朝晩が冷えてくるころです。")),
        p(doc("bu-1", "昔の暦の十月は、今のおよそ十一月から、十二月の初め。", "R5"), doc("bu-2", "「小春」とも呼ばれた月です。", "R5")),
        p(say("bu-x5", "春の名のつく月に、火を入れていました。")),
        { k: "art", art: "rittou-kotatsu", alt: "日の暮れた部屋。窓の外は、空の低い所だけに夕焼けが残る。窓辺で、火をともしたランプが畳を照らし、そばに布団をかけた炬燵がある", credit: "ChatGPT（AI 生成）" },
      ],
    },
    {
      id: "life",
      theme: "くらし",
      title: "灯りの、時刻",
      blocks: [
        p(scene("ku-x1", "立冬のころ、灯りをともした時刻。"), calc("ku-1", "覚えておくと、大寒のころ、同じ時刻の窓に、外の明るさが少し長く残っています。", "daikan_evening")),
        { k: "lead", s: calc("ku-2", "そのとき、朝の窓は、まだ暗いままです。", "daikan_morning") },
        p(say("ku-x2", "次の節気は、小雪です。")),
      ],
    },
  ],
  questions: [
    { id: "q1", q: "立冬と同じくらいの日の入り時刻に戻るのは、いつ？", a: "南の島では冬至のころ、北の町でも一月の半ばです。", answers: ["ki-1"] },
    { id: "q2", q: "日の出も、同じころに戻る？", a: "いいえ。二月の終わりから三月の半ばです。", answers: ["ki-4"] },
    { id: "q3", q: "なぜ、夕方が先に戻る？", a: "立冬のころ、昼の帯は一年でいちばん早い方に寄っていて、そこから遅い方へ戻っていくからです。", answers: ["sc-2", "sc-4"] },
    { id: "q4", q: "立冬と立春は昼の長さが同じくらい。日の出と日の入りも同じ時刻？", a: "いいえ。立春のころは、どちらも三十分ほど遅くなります。", answers: ["ki-2", "ki-3"] },
  ],
  notes: [
    say("no-01", "日の出と日の入りは、アプリの 113 地点の 2025〜2027 年の立冬から先の計算です。薄明や、地形・雲による見え方のちがいは入っていません。"),
    say("no-02", "「戻るころ」は、秒まで計算した時刻が、折り返しのあと、立冬の日の時刻に初めて届く日です。分に丸めた表では、1〜2 日早く同じ時刻が並ぶことがあります。"),
    say("no-03", "「道のり」は日数ではなく、秋分のころからの時刻の動いた幅です。"),
    say("no-04", "帯のまん中がいちばん早いのは 11 月 3 日ごろ、いちばん遅いのは 2 月 11 日ごろで、差は 31 分ほど。わけは、秋分と冬至の読みものにあります。"),
    say("no-05", "立冬のあと、日の入りが早まる幅は 5〜23 分、日の出が遅れる幅は 35〜53 分です。"),
    say("no-06", "「昼の短い九十日」は、続いた 90 日の昼の長さの合計が、いちばん小さくなる期間です。"),
    doc("no-07", "平年の気温は 7 つの町の、1991〜2020 年をならした日平均気温で、その年の気温ではありません。立冬の値は、年によらず 11 月 8 日の平年値です。最低気温の平年値が 10℃ を下回りはじめる日は、東京 11 月 10 日、高知 15 日、大阪 17 日。", "R14"),
    doc("no-08", "「小春」は文化庁の解説、炬燵・亥の子餅・十日夜は辞書と事典、亥と火の話は四日市市立博物館の調査報告によります。", "R5", "R6", "R7", "R8", "R10"),
  ],
  sources: [
    { id: "R1", name: "国立天文台 暦計算室「令和9年（2027）暦要項 二十四節気および雑節」", url: "https://eco.mtk.nao.ac.jp/koyomi/yoko/2027/rekiyou272.html" },
    { id: "R2", name: "国立天文台 暦計算室 暦Wiki「南中時刻は変化する」", url: "https://eco.mtk.nao.ac.jp/koyomi/wiki/C6FCA4CEBDD0C6FEA4EAA4C8C6EEC3E62FC6EEC3E6BBFEB9EFA4CFCAD1B2BDA4B9A4EB.html" },
    { id: "R3", name: "国立天文台 暦計算室 こよみ用語解説「二十四節気」", url: "https://eco.mtk.nao.ac.jp/koyomi/faq/24sekki.html" },
    { id: "R4", name: "国立天文台 暦計算室 暦Wiki「二十四節気の成立と変遷」", url: "https://eco.mtk.nao.ac.jp/koyomi/wiki/C6F3BDBDBBCDC0E1B5A42FCEF2BBCB.html" },
    { id: "R5", name: "文化庁「言葉のＱ＆Ａ　小春日和」", url: "https://www.bunka.go.jp/prmagazine/rensai/kotoba/kotoba_013.html" },
    { id: "R6", name: "コトバンク「亥の子」", url: "https://kotobank.jp/word/%E4%BA%A5%E3%81%AE%E5%AD%90-31948" },
    { id: "R7", name: "コトバンク「亥の子餅」", url: "https://kotobank.jp/word/%E4%BA%A5%E3%81%AE%E5%AD%90%E9%A4%85-31950" },
    { id: "R8", name: "コトバンク「十日夜」", url: "https://kotobank.jp/word/%E5%8D%81%E6%97%A5%E5%A4%9C-104509" },
    { id: "R9", name: "文化庁月報「民俗歳時記シリーズ 十月　亥の子・十日夜」", url: "https://www.bunka.go.jp/tokei_hakusho_shuppan/hakusho_nenjihokokusho/archive/pdf/93985501_08.pdf" },
    { id: "R10", name: "四日市市立博物館「令和 4 年度 お月見どろぼう調査報告書」", url: "https://www.city.yokkaichi.mie.jp/museum/_src/79468/obj20231013144219429510.pdf" },
    { id: "R11", name: "鳥取県立博物館「亥の子さんの夜さ（歳時歌）」", url: "https://www.pref.tottori.lg.jp/266734.htm" },
    { id: "R12", name: "ジャパンナレッジ「季節のことば　炬燵」", url: "https://japanknowledge.com/articles/kkotoba/15.html" },
    { id: "R13", name: "Inside Science（米国物理学協会）「Solstice, Shmolstice: Why the Coldest Days Are Still to Come」", url: "https://www.aip.org/inside-science/solstice-shmolstice-why-the-coldest-days-are-still-to-come" },
    { id: "R14", name: "気象庁「過去の気象データ検索」平年値（日ごとの値）の日平均気温・日最低気温", url: "https://www.data.jma.go.jp/stats/etrn/index.php" },
    { id: "N5", name: "Weather Note の計算（このアプリの地点、2025〜2027 年）", url: null },
  ],
};

export const RITTOU: Article = {
  ...ARTICLE,
  sections: ARTICLE.sections.map((s) => ({ ...s, blocks: s.blocks.map((b) => (b.k === "p" ? { ...b, s: b.s.map((x) => ({ ...x, text: keep(x.text) })) } : b)) })),
  notes: ARTICLE.notes.map((x) => ({ ...x, text: keep(x.text) })),
};
