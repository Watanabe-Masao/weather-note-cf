// 空の読みもの「春分」（第 3 話、下書き）の記事データ。文は原稿の第 11 版（2027-01-02）。1/2 16:47 渡辺さん「立春から順に入れる」の 2 本め。
// 公開の OK はまだ。本番に出さない守りは冬至と同じ形（./catalog.ts の頭、scripts/reading-drafts.mjs）。
// 決まりは ./toji.ts の頭と同じ：1 文ごとに kind と support、情景・説明・受け取りの文は印なし。文の番号は原稿の番号（原稿に番号の無い文は x）。
import { SHUNBUN_MINUTES, SHUNBUN_TITLE } from "./catalog";
import { keep, type Article, type Block, type Sentence, type Support } from "./toji";

/** 図の印の日（暦要項）。2027 年の彼岸の入りと春分。 */
export const SHUNBUN_DAYS = { higan: "2027-03-18", shunbun: "2027-03-21" } as const;

const say = (id: string, text: string): Sentence => ({ id, text, kind: "説明" });
const scene = (id: string, text: string): Sentence => ({ id, text, kind: "情景" });
const by = (id: string): Support => ({ type: "計算", id, role: "値" });
const from = (text: string, ids: string[]) => ids.map((x): Support => ({ type: "資料", id: x, role: "考え方", gist: text }));
const calc = (id: string, text: string, fact: string): Sentence => ({ id, text, kind: "計算", support: [by(fact)] });
const doc = (id: string, text: string, ...ids: string[]): Sentence => ({ id, text, kind: "資料", voice: "事実", support: from(text, ids) });
/** 資料が推し量る言い方・説として書いている文。 */
const view = (id: string, text: string, ...ids: string[]): Sentence => ({ ...doc(id, text, ...ids), voice: "考え方" });
const both = (id: string, text: string, fact: string, ...ids: string[]): Sentence => ({ id, text, kind: "資料＋計算", voice: "事実", support: [...from(text, ids), by(fact)] });
const p = (...s: Sentence[]): Block => ({ k: "p", s });

const ARTICLE: Article = {
  id: "sky-shunbun",
  series: "二十四節気を巡る　第 3 話",
  term: "春分",
  kana: "しゅんぶん",
  termId: "shunbun",
  season: "spring",
  title: SHUNBUN_TITLE,
  themes: "科学・季節・こよみ・歴史・文化",
  minutes: SHUNBUN_MINUTES,
  intro: [
    [scene("in-1", "春分のころの夕方。道の先へ、日が沈んでいきます。"), scene("in-2", "丸い形が下から欠けて、細い弧になり、最後に、ひとかけらの光が残ります。")],
    [say("in-x1", "春分は、昼と夜が同じ長さになる日。そう聞いてきました。"), calc("in-3", "けれど、日の出から日の入りまでを時計で計ると、春分の昼は、夜より少し長いのです。", "day_longer")],
    [say("in-x2", "半分ずつのはずの一日で、昼はどこで長くなったのでしょう。")],
  ],
  sections: [
    {
      id: "science",
      theme: "科学",
      title: "太陽の、どこで数えるか",
      blocks: [
        p(doc("sc-0", "こよみでは、日の出から日の入りまでを昼として数えます。山や建物は、無いものとして。", "R1", "R6")),
        p(say("sc-x1", "昼を長くしているものは、二つあります。")),
        p(say("sc-x2", "一つは、数える場所です。"), doc("sc-1", "日の出は、太陽の上の縁が地平線に見えはじめる時刻。日の入りは、上の縁が見えなくなる時刻です。", "R1"), calc("sc-2", "太陽のまん中が地平線を通る時刻より、朝は少し早く、夕方は少し遅くなります。", "edge_first")),
        p(say("sc-x3", "もう一つは、空気です。"), doc("sc-3", "地平線の近くから届く光は、空気の中を通るあいだに曲がります。そのため太陽は、ほんとうの場所より少し浮き上がって見えます。", "R4")),
        { k: "fig", fig: "lastSliver" },
        { k: "caption", text: "太陽は、沈むときでも、直接見つめないでください。" },
        p(doc("sc-4", "浮き上がる幅は、地平線のあたりでは、太陽ひとつぶんより少し大きいほどです。", "R1", "R2"), both("sc-5", "最後のひとかけらが見えているとき、空気が無ければ、太陽はもう丸ごと地平線の下にあります。", "below_horizon", "R1")),
        { k: "lead", s: { id: "sc-x4", text: "空気は、朝の日を少し早く届け、夕方の日を少し引きとめています。", kind: "受け取り" } },
      ],
    },
    {
      id: "season",
      theme: "季節",
      title: "数日ぶんの、先回り",
      blocks: [
        p(both("ki-1", "二つを合わせて、朝に数分、夕方に数分。", "few_minutes", "R2"), say("ki-x1", "昼は、そのぶんだけ長くなります。")),
        p(both("ki-2", "北へ行くほど、太陽は地平線をゆるやかな角度で通ります。だから、最後のひとかけらが消えるまでにも、少し長くかかります。", "north_longer", "R2")),
        p(say("ki-x2", "数分は、小さく見えます。"), calc("ki-3", "けれど春分のころは、一年のうちで、昼がいちばん速く延びていく季節です。", "fastest_growth"), calc("ki-4", "一日に延びるのは、一分半から三分ほど。", "growth_rate"), say("ki-x3", "数分の差は、数日ぶんにあたります。")),
        { k: "fig", fig: "twelveHours" },
        p(calc("ki-5", "昼が十二時間にいちばん近くなるのは、春分の二日から五日ほど前。彼岸の入りのころです。", "nearest_before"), calc("ki-6", "春分の日には、昼はもう、夜を追い越しています。", "day_longer")),
      ],
    },
    {
      id: "koyomi",
      theme: "こよみ",
      title: "春分の、決まる場所",
      blocks: [
        p(say("ko-x1", "では、春分は何で決まるのでしょう。"), say("ko-x2", "昼と夜の長さを計って、決めているのではありません。")),
        p(doc("ko-0", "地球の赤道を、そのまま空まで広げてみます。春、太陽は、その線を南から北へ越えていきます。そこが、太陽の一年の通り道の 0 度です。", "R5", "R15"), doc("ko-1", "太陽がそこを通る瞬間が、春分です。", "R7"), doc("ko-2", "2027 年は、3 月 21 日の 5 時 25 分（日本時間）。", "R7")),
        { k: "fig", fig: "sunPath" },
        p(calc("ko-3", "太陽のまん中で数え、空気も無いとすれば、昼と夜が半分ずつにいちばん近づくのは、春分のごく近くです。", "centre_equal"), say("ko-x3", "「昼と夜が同じ長さ」は、太陽のまん中で数え、空気も無いとしたときの、春分の姿でした。")),
      ],
    },
    {
      id: "history",
      theme: "歴史",
      title: "日があるうちは、昼",
      blocks: [
        p(doc("hi-1", "江戸時代の暦は、日の出と日の入りを、太陽のまん中で数えていました。空気が光を曲げることも、数に入れていません。", "R1"), doc("hi-2", "その数え方の暦には、昼と夜が半分ずつの日が載っていました。", "R3")),
        p(doc("hi-3", "今のように、上の縁で数える決まりになったのは、明治 36 年（1903 年）の暦からです。", "R1"), doc("hi-4", "まん中で決めると、日の光がまだあるのに、夜になってしまう。変えた理由は、そう記録に残っています。", "R1")),
        // \u200b は折ってよい所の印（src/ui/phrase/cuts.ts）。自動の切れ目では後ろが 1 つの長い塊になり、幅 320 で外へ出る
        { k: "lead", s: { id: "hi-x1", text: "太陽の姿が残っているうちは、昼と数える。春分の昼が少し長いのは、そう数えることに\u200bしたからでも\u200bあります。", kind: "受け取り" } },
      ],
    },
    {
      id: "culture",
      theme: "文化",
      title: "彼岸の、まん中",
      blocks: [
        p(doc("bu-01", "春分の日は、国民の祝日です。けれど法律に、何月何日とは書かれていません。あるのは「春分日」という言葉だけです。", "R8"), doc("bu-02", "春分の瞬間をふくむ日が、春分日。日付は、国立天文台が、前の年の二月に官報で発表します。", "R8", "R9"), say("bu-x1", "太陽の動きを計算して決まる祝日です。")),
        { k: "link", link: "equinoxDays" },
        p(doc("bu-03", "祝日になったのは、昭和 23 年（1948 年）です。その前は、皇室の祭り「春季皇霊祭（しゅんきこうれいさい）」の日として、休日でした。", "R16", "R17"), doc("bu-04", "新しく祝日を選ぶとき、この日は異議なく選ばれました。昼と夜の長さが等しく、「自然のあらゆる生命が若々しく盛り上がる時」だから。そう記録にあります。", "R16"), doc("bu-05", "法律は、この日を「自然をたたえ、生物をいつくしむ」日としています。", "R8", "R16"), doc("bu-06", "半年あとの秋分の日も、対になる祝日として、同じときに決まりました。こちらは「祖先をうやまい、なくなった人々をしのぶ」日です。", "R16")),
        p(doc("bu-1", "春分の日をまん中に、前に三日、後ろに三日。この七日間が、春の彼岸です。", "R3"), view("bu-2", "昼と夜が半分ずつになる日。彼岸は、その日に結びついているようです。", "R3")),
        p(doc("bu-4", "江戸時代の宝暦暦（ほうりゃくれき）は、彼岸のまん中を、春分の二日前に置きました。", "R3"), doc("bu-7", "そのころは、一年を同じ長さずつに分けて春分を決めていたので、春分は、昼と夜が半分ずつの日から二日ほど離れていました。", "R3"), doc("bu-5", "彼岸のまん中に選ばれたのは、半分ずつの日のほうでした。", "R3"), doc("bu-6", "春分の日がまん中になるのは、そのあとの天保暦（てんぽうれき）からです。", "R3")),
        p({ ...both("bu-8", "彼岸の中日、日は真西のあたりへ沈みます。西にあるという浄土への願いが、この時季の行事になった、ともいわれます。", "set_west", "R10", "R11"), voice: "考え方" }, view("bu-9", "暑さと寒さのあいだで、仏の行事をひらくのによい気候だから、と書く本もあります。", "R12")),
        p(doc("bu-3", "彼岸の中日には、墓に参り、ぼたもちを供える習わしがあります。", "R13"), view("bu-10", "春は牡丹（ぼたん）の花に見立てて「ぼたもち」、秋は萩（はぎ）に見立てて「おはぎ」。そう呼び分けた、という説があります。", "R13"), scene("bu-x2", "皿のぼたもちに、西の窓から、低い日が差しています。")),
        { k: "art", art: "shunbun-botamochi", alt: "西の窓から低い日が差す、木の台の上。皿にぼたもちが二つ。影が、窓と反対の側へ長くのびている", credit: "ChatGPT（AI 生成）" },
        p(doc("bu-11", "春分のまわりには、もう一つ、日があります。春分にいちばん近い戊（つちのえ）の日、社日（しゃにち）です。", "R3"), doc("bu-12", "土地の神に、春は豊作を祈り、秋は収穫の礼を言います。", "R3"), doc("bu-13", "東京や大阪では、平年の気温が十度に届くころ。寒さがゆるんでいく時季です。", "R14")),
        p(scene("ku-1", "半年あと、秋分のころにも、同じ道の先へ日が沈みます。"), calc("ku-2", "昼はやはり、半分より少し長い。", "autumn_longer")),
        p(say("bu-x3", "沈む日の、最後のひとかけら。"), say("bu-x4", "ほんとうの太陽は、もう地平線の下です。空気が曲げて届けた、その日の終わりの光です。")),
        { k: "lead", s: { id: "bu-x5", text: "そこまでが、昼です。", kind: "受け取り" } },
        p(say("bu-x6", "次の節気は、清明です。")),
      ],
    },
  ],
  questions: [
    { id: "q1", q: "春分の日、昼と夜は同じ長さ？", a: "いいえ。朝に数分、夕方に数分ずつ延びて、日の出から日の入りまでは、十二時間より長くなります。", answers: ["ki-6", "ki-1"] },
    { id: "q2", q: "では、昼が十二時間にいちばん近いのは？", a: "春分の二日から五日ほど前、彼岸の入りのころです。", answers: ["ki-5"] },
    { id: "q3", q: "沈む日の、最後のひとかけらが見えているとき、ほんとうの太陽はどこにある？", a: "空気が無ければ、もう丸ごと地平線の下です。空気が光を曲げて、浮き上がって見えています。", answers: ["sc-5", "sc-3"] },
    { id: "q4", q: "春分は、昼と夜の長さで決まる？", a: "いいえ。太陽が、通り道の上の 0 度の場所を通る瞬間で決まります。", answers: ["ko-1"] },
  ],
  notes: [
    say("no-01", "昼の長さは、アプリの日本の 113 地点、2025〜2027 年の計算です。春分の日の昼は、十二時間より 6 分半から 10 分ほど長くなります。夜とくらべると、差はその倍ほどです。"),
    say("no-02", "まん中で数え、空気も無いときとくらべた延びは、三分の一ほどが上の縁、三分の二ほどが空気のぶんです。"),
    say("no-03", "アプリは、太陽のまん中が地平線の 0.833 度下に来る時刻を計算しています。国立天文台は、空気のぶんを 35 分 8 秒角とし、その日の太陽の大きさで計算するため、時刻が 1 分ちがうことがあります。"),
    say("no-04", "空気が光を曲げる大きさは、実際は気温や気圧で変わります。日の出の前と日の入りのあとの、空の明るい時間は、昼に入れていません。"),
    say("no-05", "上の縁と空気のために、春分の日の出と日の入りの向きも、真東と真西ちょうどではありません。"),
    say("no-06", "平年の気温が十度に届くのは、札幌では 4 月の終わりです。"),
    say("no-07", "秋は反対で、昼が十二時間にいちばん近いのは、秋分の三日から五日ほどあとです。"),
    say("no-08", "江戸時代の二日の離れは、一年を時間で 24 等分して春分を決めていたためで、今の数日の先回りとは、わけが別です。"),
    say("no-09", "明治 12 年の暦も、一度だけ上の縁で数えています。"),
    say("no-10", "太陽は、沈むときでも、直接見つめないでください。"),
  ],
  sources: [
    { id: "R1", name: "国立天文台 暦計算室 暦Wiki「日の出入りの定義」", url: "https://eco.mtk.nao.ac.jp/koyomi/wiki/C6FCA4CEBDD0C6FEA4EAA4C8C6EEC3E62FC6FCA4CEBDD0C6FEA4EAA4CEC4EAB5C1.html" },
    { id: "R2", name: "国立天文台 暦計算室 暦Wiki「昼と夜の等しい日」", url: "https://eco.mtk.nao.ac.jp/koyomi/wiki/C6FCA4CEBDD0C6FEA4EAA4C8C6EEC3E62FC3EBA4C8CCEBA4CEC5F9A4B7A4A4C6FC.html" },
    { id: "R3", name: "国立天文台 暦計算室 暦Wiki「雑節とは？」", url: "https://eco.mtk.nao.ac.jp/koyomi/wiki/B5A8C0E12FBBA8C0E1A4C8A4CFA1A9.html" },
    { id: "R4", name: "国立天文台 暦計算室 こよみ用語解説「太陽や月などの運動」", url: "https://eco.mtk.nao.ac.jp/koyomi/faq/glossary.html" },
    { id: "R5", name: "国立天文台「春の初めは暦の要―春分と天文学」", url: "https://www.nao.ac.jp/news/blog/2025/20250319-equinox.html" },
    { id: "R6", name: "国立天文台 暦計算室 暦Wiki「昼や夜」", url: "https://eco.mtk.nao.ac.jp/koyomi/wiki/C6FCA4CEBDD0C6FEA4EAA4C8C6EEC3E62FC3EBA4E4CCEB.html" },
    { id: "R7", name: "国立天文台 暦計算室「令和9年（2027）暦要項 二十四節気および雑節」", url: "https://eco.mtk.nao.ac.jp/koyomi/yoko/2027/rekiyou272.html" },
    { id: "R8", name: "内閣府「国民の祝日について」", url: "https://www8.cao.go.jp/chosei/shukujitsu/gaiyou.html" },
    { id: "R9", name: "国立天文台「よくある質問」3-1", url: "https://www.nao.ac.jp/faq/a0301.html" },
    { id: "R10", name: "農林水産省 北陸農政局 食育の資料（年中行事と行事食）", url: "https://www.maff.go.jp/hokuriku/safe/shokuiku/attach/pdf/poster_4-26.pdf" },
    { id: "R11", name: "平凡社「百科事典マイペディア」彼岸会（コトバンク）", url: "https://kotobank.jp/word/%E5%BD%BC%E5%B2%B8%E4%BC%9A-119267" },
    { id: "R12", name: "山川出版社「山川 日本史小辞典 改訂新版」彼岸会（コトバンク）", url: "https://kotobank.jp/word/%E5%BD%BC%E5%B2%B8%E4%BC%9A-119267" },
    { id: "R13", name: "農林水産省「ぼたもち」", url: "https://www.maff.go.jp/j/keikaku/syokubunka/culture/wagohan/articles/2302/spe14_04.html" },
    { id: "R14", name: "気象庁「過去の気象データ検索」平年値（日ごとの値）の日平均気温（札幌・東京・大阪）", url: "https://www.data.jma.go.jp/stats/etrn/index.php" },
    { id: "R15", name: "国立天文台 暦計算室 暦Wiki「季節はなぜ変化するのか？」", url: "https://eco.mtk.nao.ac.jp/koyomi/wiki/B5A8C0E12FB5A8C0E1A4CFA4CAA4BCCAD1B2BDA4B9A4EBA4CEA4ABA1A9.html" },
    { id: "R16", name: "内閣府「各「国民の祝日」について」", url: "https://www8.cao.go.jp/chosei/shukujitsu/gaiyou/kaku.html" },
    { id: "R17", name: "内閣府「各「国民の祝日」について」制定の経緯", url: "https://www8.cao.go.jp/chosei/shukujitsu/gaiyou/kaku/keii.html" },
    { id: "N5", name: "Weather Note の計算（このアプリの地点、2025〜2027 年）", url: null },
  ],
};

export const SHUNBUN: Article = {
  ...ARTICLE,
  sections: ARTICLE.sections.map((s) => ({ ...s, blocks: s.blocks.map((b) => (b.k === "p" ? { ...b, s: b.s.map((x) => ({ ...x, text: keep(x.text) })) } : b)) })),
  notes: ARTICLE.notes.map((x) => ({ ...x, text: keep(x.text) })),
};
