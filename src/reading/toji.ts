// 空の読みもの「冬至」（第 1 話）の記事データ。原稿：sky-reading/冬至_原稿_第6版_2026-12-21.md（7 つの役のレビューを入れた版）。
//
// 本文の数は、手で打たずに TOJI_FACTS から差し込む。TOJI_FACTS はアプリの計算（solsticeClaimOf・solarTimes）と照らす
// （守り①「数の試験」test/reading/toji-facts.test.ts）。本文に出る数は、どれも TOJI_FACTS か TOJI_FIXED_NUMBERS のどちらかにある
// （同じ試験が本文を全部読んで確かめる）。記事は 2026 年の高知の計算例として書く（毎年・どこでも同じ値ではない）。
// 文を変えるときは原稿の文書を先に直し、科学の確かめ（守り③）を 1 回通す。

import { TOJI_STATION } from "./catalog";

/** 本文に差し込む数（計算から照らすもの）。 */
export const TOJI_FACTS = {
  station: TOJI_STATION,
  base: "2026-12-21",
  year: 2026,
  /** 冬至（暦要項）。 */
  solstice: { date: "2026-12-22", at: "05:50" },
  /** 日の入りがいちばん早い日（計算、丸める前の谷）。 */
  setTurn: "2026-12-05",
  /** 日の出がいちばん遅い日（同）。 */
  riseTurn: "2027-01-08",
  /** 表の 2 日（分に丸めた時刻、昼の長さは丸めた時刻の差）。 */
  table: [
    { date: "2026-12-05", rise: "6:55", set: "16:57", daylight: "10時間02分" },
    { date: "2026-12-21", rise: "7:06", set: "17:01", daylight: "9時間55分" },
  ],
  /** 12/5 → 12/21 の分け（分）。morning＝日の出が遅くなった分、evening＝日の入りが遅くなった分、day＝昼が短くなった分。 */
  split: { morning: 11, evening: 4, day: 7 },
  /** 12/21 → 22 の差（秒、丸める前）。mid は日の出と日の入りの中点。midAbout は本文の「およそ」の数。 */
  seconds: { rise: 30.4, set: 29.7, day: 0.7, mid: 30.1, midAbout: 30 },
  /**
   * 高知の日平均気温の平年値（気象庁、1991〜2020 年）。記事に固定の例として持つ（その年の値ではない）。
   * 本文の「8.1℃」「6.4℃」は字のまま書く（文の見張り test/quality/sentences の、数と単位を差し込む所に入れないため）。同じ数であることは数の試験が見る。
   */
  normals: { from: 1991, to: 2020, years: 30, solsticeTemp: 8.1, bottomTemp: 6.4, bottom: { from: "01-25", to: "01-30" } },
} as const;

/**
 * 本文に出る、計算と照らさない数（暦と歴史の年、目録の数）。ここに無い数が本文に出ると、数の試験が落ちる。
 * 24＝二十四節気、1844・15＝天保 15 年、1873・6＝明治 6 年、11＝今のカレンダーの 11 月、2＝暦要項の発表の月・「2 つ」「2 日」、
 * 7＝読む目安の分（TOJI.minutes）、1＝「1 か月余り」「1 分」「1 月下旬」「1 秒未満」、3＝「3 つとも」。
 */
export const TOJI_FIXED_NUMBERS: readonly number[] = [24, 1844, 15, 1873, 6, 11, 2, 7, 1, 3];

/** 帯の模式図（共通の相対時刻軸 0–100、左ほど早い時刻）。読み上げ用の文と一緒に持つ。 */
export interface Band {
  before: readonly [number, number];
  after: readonly [number, number];
}

export type Block =
  | { k: "p"; text: string; refs?: readonly string[] }
  | { k: "h3"; text: string }
  | { k: "table"; caption: string }
  | { k: "delta" }
  | { k: "note"; text: string; refs?: readonly string[] }
  | { k: "band"; label: string; band: Band; speech: string }
  | { k: "lead"; text: string };

export interface Para {
  text: string;
  refs?: readonly string[];
}

export interface Section {
  id: string;
  theme: "科学" | "こよみ" | "歴史" | "季節" | "文化" | "くらし";
  title: string;
  blocks: readonly Block[];
}

const F = TOJI_FACTS;
/** "01-25" → "1 月 25 日"。 */
const mdOf = (m: string) => `${+m.slice(0, 2)} 月 ${+m.slice(3, 5)} 日`;
const md = (d: string) => mdOf(d.slice(5));
const at = (s: string) => `${+s.slice(0, 2)} 時 ${+s.slice(3, 5)} 分`;
const T1 = F.table[1];

export interface Article {
  id: string;
  series: string;
  term: string;
  title: string;
  themes: string;
  minutes: number;
  intro: readonly Para[];
  sections: readonly Section[];
  questions: readonly { q: string; a: string }[];
  /** 計算の補足（たたむ）。 */
  notes: readonly Para[];
  sources: readonly { id: string; name: string; url: string | null }[];
  /** 表の 2 日と、分けの行（table・delta のブロックで描く）。 */
  table: { rows: typeof TOJI_FACTS.table; split: typeof TOJI_FACTS.split };
}

export const TOJI: Article = {
  id: "sky-toji",
  series: "空の読みもの　二十四節気を巡る",
  term: "冬至",
  title: "冬至の前から、夕暮れが遅くなり始めるのはなぜ？",
  themes: "科学・こよみ・歴史・季節・文化・くらし",
  minutes: 7,
  intro: [
    { text: `冬至は、太陽が一年でいちばん南に寄る時です。日ではなく瞬間で決まり、${F.year} 年は ${md(F.solstice.date)} ${at(F.solstice.at)}（日本標準時）です。`, refs: ["N2"] },
    { text: "冬至が近づくころ、日の入り（夕暮れ）の時刻には不思議な変化が起こります。昼の長さ（日の出から日の入りまで）はまだ短くなっているのに、日の入りはすでに遅くなり始めるのです。なぜ、こんなことが起こるのでしょうか。" },
  ],
  sections: [
    {
      id: "science",
      theme: "科学",
      title: "朝と夕方の折り返し",
      blocks: [
        { k: "h3", text: "まずは、朝と夕方を比べてみる" },
        { k: "p", text: `日の入りがいちばん早いのは冬至の日だと思われがちです。でも、${F.year} 年の高知の計算では、日の入りがいちばん早いのは ${md(F.setTurn)}ごろでした。日の入りはそこで折り返し、遅くなり始めます。その日と、冬至の前の日を比べてみましょう。` },
        { k: "table", caption: `${F.year} 年・高知の計算例（毎年共通の値ではありません）` },
        { k: "delta" },
        { k: "note", text: "日の出・日の入りは計算値で、観測値ではありません。時刻は 1 分に丸め、昼の長さと差は丸めた時刻から求めました。国立天文台の表とは、計算する地点の座標と、地平線での太陽の高さの決め方がわずかに違うため、1 分違う日があります（差は同じです）。", refs: ["N5"] },
        { k: "p", text: `日の出は ${F.split.morning} 分遅くなりました。日の入りは ${F.split.evening} 分遅くなりました。朝の側で ${F.split.morning} 分減り、夕方の側で ${F.split.evening} 分増えたので、昼の長さは ${F.split.day} 分短くなっています。夕方だけを見ていては、昼の長さは分かりません。`, refs: ["N5"] },
        { k: "h3", text: "昼には、長さと位置がある" },
        { k: "p", text: "日の出から日の入りまでを、時刻の軸の上の一本の帯で表してみます。帯の長さが昼の長さです。両端のちょうど真ん中を、帯の中心（日の出と日の入りの中点）とします。" },
        { k: "band", label: "① 長さだけが短くなる", band: { before: [20, 80], after: [30, 70] }, speech: "帯の中心は同じ位置のまま、長さだけが短くなる。朝の端は遅く、夕方の端は早くなる。" },
        { k: "p", text: "帯が短くなると、両端が半分ずつ縮みます。中心が動かなければ、日の出は遅くなり、日の入りは早くなります。" },
        { k: "band", label: "② 全体が遅い方へ動く", band: { before: [12, 72], after: [24, 84] }, speech: "帯の長さは同じまま、中心が遅い方へ動く。朝の端も夕方の端も遅くなる。" },
        { k: "p", text: "反対に、長さが変わらず帯全体が遅い方へ移るなら、日の出も日の入りも遅くなります。" },
        { k: "band", label: "③ 二つの変化が重なる", band: { before: [12, 72], after: [34, 80] }, speech: "帯は短くなり、同時に中心が遅い方へ動く。朝の端は大きく遅れ、夕方の端も少し遅れる。" },
        { k: "p", text: `③は、${md(F.setTurn)}から ${+T1.date.slice(8, 10)} 日の高知の動き（日の出 ${F.split.morning} 分・日の入り ${F.split.evening} 分遅く）を、割合を変えずに大きくして描いたものです。3 つとも説明用の模式図で、実際の時刻を表したものではありません。` },
        { k: "p", text: "二つの変化が重なると、帯が短くなっても、夕方の端は遅くなることがあります。では、冬至のころ、なぜ帯の中心は遅い方へ動くのでしょう。", refs: ["N1"] },
        { k: "h3", text: "太陽が真南に来る時刻は、なぜ動く？" },
        { k: "p", text: "太陽が真南に来て、その日いちばん高くなることを南中といいます。帯の中心は、南中の時刻にほぼ重なります。南中の時刻は、同じ場所でも一年を通して少しずつ動きます。地球の自転軸が傾いていることと、地球の公転の通り道が少しつぶれた円（楕円）であることが関係しています。", refs: ["N1", "N3"] },
        { k: "p", text: "冬至のころは、この 2 つがどちらも南中を遅らせる向きに働き、南中の時刻は日を追うごとに遅い方へ移ります。", refs: ["N3"] },
        { k: "p", text: "ちなみに、地球が太陽にいちばん近づくのも、冬至に近いころです。冬が寒いのは太陽から遠いからではなく、太陽が低く、昼が短いからです。", refs: ["N3"] },
        { k: "p", text: `冬至が近づくと、昼の長さの変わり方は小さくなります。そのため、中心が遅くなる効果が、帯が短くなって日の入りを早める効果を上回る時期がきます。高知では、それが ${md(F.setTurn)}ごろでした。これが、昼の長さはまだ短くなっているのに、日の入りが遅くなる理由です。`, refs: ["N1", "N3", "N5"] },
        { k: "p", text: `${F.year} 年 ${md(T1.date)}から ${+F.solstice.date.slice(8, 10)} 日の高知の計算例では、昼の長さはほとんど変わらず（約 ${F.seconds.day} 秒）、帯の中心だけがおよそ ${F.seconds.midAbout} 秒、遅い方へ移っています。`, refs: ["N5"] },
      ],
    },
    {
      id: "koyomi",
      theme: "こよみ",
      title: "冬至は、暦を組む目印だった",
      blocks: [
        { k: "p", text: "昼の長さがいちばん短くなるころは、昔から暦の大事な目印でした。" },
        { k: "p", text: "二十四節気は、太陽の一年の動きをもとに、一年に 24 の季節の目印を置いたものです。月の満ち欠けで月を数えていた昔の暦では、どの月をうるう月にして季節とのずれを戻すかを決める目印にもなりました。", refs: ["H1", "A4", "N2"] },
        { k: "p", text: "二十四節気には「節」と「中気」が交互に並びます。冬至は十一月の中気とされ、「十一月中」と呼ばれました。江戸時代の終わりから明治のはじめまで使われた天保暦では、冬至を含む月を十一月とする取り決めもありました。ここでいう十一月は、月の満ち欠けで数えた月で、現在のカレンダーの 11 月とは異なります。", refs: ["H1", "A4"] },
      ],
    },
    {
      id: "history",
      theme: "歴史",
      title: "数え方は変わっても、目印は残った",
      blocks: [
        { k: "p", text: "二十四節気の決め方は、時代によって変わっています。天保 15 年（1844 年）から使われた天保暦で、一年を時間で 24 に等分する決め方から、空での太陽の通り道を角度で 24 に等分する決め方に変わりました。", refs: ["H3", "A3", "A4"] },
        { k: "p", text: "明治 6 年（1873 年）からは、暦そのものが今の太陽暦になりました。それでも二十四節気は、季節を表す言葉として残りました。今は国立天文台が、毎年 2 月に、翌年の節気の日時を「暦要項」として発表しています。", refs: ["H1", "H3", "N2"] },
      ],
    },
    {
      id: "season",
      theme: "季節",
      title: "光の底と、寒さの底はずれる",
      blocks: [
        { k: "p", text: "冬至は、昼の長さがいちばん短くなる、光の底のころです。しかし、気温がいちばん低くなる時期とは一致しません。" },
        { k: "p", text: `高知の日平均気温の平年値（${F.normals.from}〜${F.normals.to} 年）を見ると、${md(T1.date)}・${+F.solstice.date.slice(8, 10)} 日は 8.1℃ ですが、${mdOf(F.normals.bottom.from)}から ${+F.normals.bottom.to.slice(3, 5)} 日には 6.4℃ まで下がります。高知の平年値で見ると、昼が長くなり始めても、寒さの底を迎えるのは 1 か月余り先なのです。`, refs: ["M1"] },
        { k: "p", text: "陸や海は、夏から秋に受けた太陽の熱をため、ゆっくりと手放していきます。そのため、日差しがいちばん弱いころを過ぎても、しばらくは冷え込みが進みます。", refs: ["S1"] },
        { k: "p", text: `平年値は、${F.normals.from}〜${F.normals.to} 年の ${F.normals.years} 年分を平均し、日ごとの細かな上がり下がりをならした値です。その年の実際の気温ではなく、いちばん寒い日が来る時期も年によって前後します。`, refs: ["M1", "M2"] },
        { k: "lead", text: "太陽の光が示す季節と、気温が示す季節。それぞれに、異なる時間の流れがあります。" },
      ],
    },
    {
      id: "culture",
      theme: "文化",
      title: "昼が短いころの願い",
      blocks: [
        { k: "p", text: "昼が短く、寒さがこれから深まっていくころ。農林水産省の「行事食」のページには、冬至の日にかぼちゃを食べると風邪をひかないといわれている、と紹介されています。", refs: ["F1"] },
        { k: "p", text: "同じ農林水産省の、北海道の食ごよみのページには、秋に収穫したかぼちゃで冬至の料理を作ることや、銭湯で風邪の予防にゆず湯が立てられたことが載っています。", refs: ["F2"] },
        { k: "p", text: "こうした言い伝えは、医学的な効き目を示すものではありません。風習の中身は、地域や時代によって異なります。それでも、昼がいちばん短いころに、食べものやお風呂に健やかに過ごしたいという願いを込めていたのかもしれません。冬至は、暦の目印であると同時に、暮らしの中で季節を感じる日でもあったのでしょう。" },
      ],
    },
    {
      id: "life",
      theme: "くらし",
      title: "今日の空に戻る",
      blocks: [
        { k: "p", text: "日本では、日の入りがいちばん早い日は冬至より前に、日の出がいちばん遅い日は冬至より後に来ます。その日付は地点によって変わります。", refs: ["N1"] },
        { k: "p", text: `冬至を過ぎると、昼の長さは長くなり始めます。それでも、朝の日の出は年が明けてもしばらく遅くなり続けます（高知の計算では ${md(F.riseTurn)}ごろまで）。帯の中心が遅れる効果の方が、まだ大きいからです。そして寒さの底は、そのあとにやってきます。`, refs: ["N1", "N5"] },
        { k: "lead", text: "冬の空を見るときは、夕方と朝を別々に追ってみてください。" },
      ],
    },
  ],
  questions: [
    { q: `日の入りが ${F.split.evening} 分遅く、日の出が ${F.split.morning} 分遅くなったら、昼の長さは？`, a: `${F.split.day} 分短くなります。` },
    { q: "帯が短くなっても、夕方の端が遅くなるのはなぜ？", a: "帯の中心が遅く移る効果が、両端が半分ずつ縮む効果を上回るためです。" },
    { q: "冬至を過ぎたら、朝はすぐ明るくなる？", a: "まだです。日の出は年が明けてもしばらく遅くなり続けます。" },
    { q: "昔の暦の「十一月」は、今のカレンダーの 11 月と同じ？", a: "違います。月の満ち欠けで数えた月で、冬至はその十一月の中気でした。" },
    { q: "昼がいちばん短いころが、いちばん寒いころ？", a: "違います。高知の平年値では、寒さの底は 1 か月余りあとの 1 月下旬です。" },
  ],
  notes: [
    { text: "ここでの日の出と日の入りは、水平な地平線を仮定し、太陽の上の縁が見え始める・見えなくなる時刻を計算したものです。光が大気で曲がる分（大気差）を、一定の値として含みます。山や建物による遮り、雲、空が明るい時間帯（薄明）のため、実際の空の明るさとは一致しないことがあります。", refs: ["N6", "N7"] },
    { text: `${F.year} 年 ${md(T1.date)} → ${+F.solstice.date.slice(8, 10)} 日の高知の計算（丸める前）：日の出は約 ${F.seconds.rise} 秒遅く、日の入りは約 ${F.seconds.set} 秒遅くなります。昼の長さは約 ${F.seconds.day} 秒短く、日の出と日の入りの中点は約 ${F.seconds.mid} 秒遅くなります。この秒の数は、この 2 日の計算上の値です。冬至の前後の毎日が同じ値になるわけではなく、秒の細かさで観測できるという意味でもありません。`, refs: ["N5"] },
    { text: "日の出と日の入りの中点は、南中の時刻に近いものの、同じではありません。" },
    { text: "同じ日本標準時で暮らしていても、東西の位置（経度）が違えば、南中の時刻は違います。ただし経度による違いは同じ地点では一定で、季節による動きとは別のものです。", refs: ["N4"] },
    { text: "分に丸めた表示では、昼の長さがいちばん短い日が、冬至の日からずれて見えることがあります。" },
    { text: `日の入りがいちばん早いのは ${md(F.setTurn)}ごろ、日の出がいちばん遅いのは ${md(F.riseTurn)}ごろ（${F.year}〜${F.riseTurn.slice(0, 4)} 年の高知の計算。どちらも前後の日と 1 秒未満の差なので「ごろ」としています）。` },
  ],
  sources: [
    { id: "N1", name: "国立天文台「1年のうちで、日の出、日の入が一番早い日（遅い日）はいつ？」", url: "https://www.nao.ac.jp/faq/a0104.html" },
    { id: "N2", name: "国立天文台 暦計算室「令和8年（2026）暦要項 二十四節気および雑節」", url: "https://eco.mtk.nao.ac.jp/koyomi/yoko/2026/rekiyou262.html" },
    { id: "N3", name: "国立天文台 暦計算室 暦Wiki「南中時刻は変化する」", url: "https://eco.mtk.nao.ac.jp/koyomi/wiki/C6FCA4CEBDD0C6FEA4EAA4C8C6EEC3E62FC6EEC3E6BBFEB9EFA4CFCAD1B2BDA4B9A4EB.html" },
    { id: "N4", name: "国立天文台 暦計算室 暦Wiki「地方時」", url: "https://eco.mtk.nao.ac.jp/koyomi/wiki/C3CFCAFDBBFE.html" },
    { id: "N5", name: "Weather Note の計算（高知地方気象台の位置）", url: null },
    { id: "N6", name: "国立天文台 暦計算室 暦Wiki「日の出入りの定義」", url: "https://eco.mtk.nao.ac.jp/koyomi/wiki/C6FCA4CEBDD0C6FEA4EAA4C8C6EEC3E62FC6FCA4CEBDD0C6FEA4EAA4CEC4EAB5C1.html" },
    { id: "N7", name: "国立天文台 暦計算室 こよみ用語解説「薄明」「大気差」", url: "https://eco.mtk.nao.ac.jp/koyomi/faq/glossary.html" },
    { id: "H1", name: "国立国会図書館「日本の暦」二十四節気", url: "https://www.ndl.go.jp/koyomi/chapter3/s7.html" },
    { id: "H3", name: "国立国会図書館「日本の暦」江戸から明治の改暦", url: "https://www.ndl.go.jp/koyomi/chapter1/s2.html" },
    { id: "A3", name: "国立天文台 暦計算室 暦Wiki「二十四節気の定め方」", url: "https://eco.mtk.nao.ac.jp/koyomi/wiki/B5A8C0E12FC6F3BDBDBBCDC0E1B5A4A4CEC4EAA4E1CAFD.html" },
    { id: "A4", name: "国立天文台 暦計算室 暦Wiki「定気法の影響」", url: "https://eco.mtk.nao.ac.jp/koyomi/wiki/C2C0B1A2C2C0CDDBCEF12FC4EAB5A4CBA1A4CEB1C6B6C1.html" },
    { id: "M1", name: "気象庁「過去の気象データ検索」平年値（日ごとの値）高知", url: "https://www.data.jma.go.jp/stats/etrn/view/nml_sfc_d.php?prec_no=74&block_no=47893&year=&month=1&day=&view=" },
    { id: "M2", name: "気象庁「平年値の解説」", url: null },
    { id: "S1", name: "Inside Science（米国物理学協会）「Solstice, Shmolstice: Why the Coldest Days Are Still to Come」", url: "https://www.aip.org/inside-science/solstice-shmolstice-why-the-coldest-days-are-still-to-come" },
    { id: "F1", name: "農林水産省「行事食について」", url: "https://www.maff.go.jp/j/syokuiku/kodomo_navi/learn/event.html" },
    { id: "F2", name: "農林水産省 北海道農政事務所「冬の行事と料理」（北海道の食ごよみ）", url: "https://www.maff.go.jp/hokkaido/suishin/shokuiku/huyu_gyoji.html" },
  ],
  table: { rows: F.table, split: F.split },
};
