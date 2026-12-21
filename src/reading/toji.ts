// 空の読みもの「冬至」（第 1 話）の記事データ。読者が読む文の正本はこのファイル（12/21 の 2 回目のレビューから）。
// もとの原稿：sky-reading/冬至_原稿_第6版_2026-12-21.md。2 回目のレビュー（Q01〜Q41）：sky-reading/冬至_第6版_PR1199_7つの役のレビュー結果_2026-12-21.md。
//
// 計算から出る数は、手で打たずに TOJI_FACTS から差し込む。数の試験（守り①、test/reading/toji-facts.test.ts）が見るのは次の範囲：
//   - TOJI_FACTS の値を、アプリの計算（solsticeClaimOf・solarTimes）に照らす（冬至・谷の日・表・分け・秒・丸めた昼の長さ・となりの日との差）
//   - 本文の言い切りのうち計算で言えるもの（全地点で 日の入り最早 < 冬至 < 日の出最遅、谷の間は中点が毎日遅くなる、中点と南中の差）
//   - 本文に出る数字が、TOJI_FACTS の中の数字か TOJI_FIXED_NUMBERS のどれかであること（知らない数の紛れ込み）。
//     ただし「どの数字がどの事実か」の対応までは見ない。
// 照らしていないもの：天文台の表の時刻（naoj、表を目で読んだ値）、平年値（2026-12-21 に気象庁の表 12・1 月で照らした。2031 年まで変わらない）、年・暦の数。
// 文を変えるときは、科学の確かめ（守り③）を 1 回通す。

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
  /** 谷の日の「ごろ」：となりの日のうち、差が 1 秒未満の側（もう片側は 1 秒を超える）。 */
  turnNeighbor: { set: "2026-12-04", rise: "2027-01-09" },
  /** 分に丸めた昼の長さ（冬至の前後 3 日）。丸める前は冬至の日がいちばん短い。 */
  roundedDaylight: [
    { date: "2026-12-21", daylight: "9時間55分" },
    { date: "2026-12-22", daylight: "9時間56分" },
    { date: "2026-12-23", daylight: "9時間55分" },
  ],
  /** 国立天文台「日の出入り（高知）」の表の、表の 2 日の日の入り（表を読んだ値。計算と照らさない）。 */
  naojSet: ["16:58", "17:02"],
  /**
   * 高知の日平均気温の平年値（気象庁、1991〜2020 年）。記事に固定の例として持つ（その年の値ではない）。
   * 本文の「8.1℃」「6.4℃」は字のまま書く（文の見張り test/quality/sentences の、数と単位を差し込む所に入れないため）。同じ数であることは数の試験が見る。
   */
  normals: { from: 1991, to: 2020, years: 30, solsticeTemp: 8.1, bottomTemp: 6.4, bottom: { from: "01-25", to: "01-30" } },
} as const;

/**
 * 本文に出る、計算と照らさない数（暦と歴史の年、目録の数）。ここに無い数が本文に出ると、数の試験が落ちる。
 * 24＝二十四節気、1844・1872＝天保暦の年、1873・6＝明治 6 年、11＝今のカレンダーの 11 月・「11 対 4」、
 * 2＝暦要項の発表の月・「2 つ」「2 日」、7＝読む目安の分（TOJI.minutes）、1＝「1 か月余り」「1 分」「1 月下旬」「1 秒未満」「1 日に」、
 * 3＝「3 つとも」。
 */
export const TOJI_FIXED_NUMBERS: readonly number[] = [24, 1844, 1872, 1873, 6, 11, 2, 7, 1, 3];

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
const day = (d: string) => `${+d.slice(8, 10)} 日`;
const T1 = F.table[1];
const [D21, D22, D23] = F.roundedDaylight;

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

const ARTICLE: Article = {
  id: "sky-toji",
  series: "二十四節気を巡る　冬至",
  term: "冬至",
  title: "冬至の前から、夕暮れが遅くなり始めるのはなぜ？",
  themes: "科学・こよみ・歴史・季節・文化・くらし",
  minutes: 7,
  intro: [
    { text: `冬至は、太陽が一年でいちばん南に寄る時です。日ではなく瞬間で決まり、${F.year} 年は ${md(F.solstice.date)} ${at(F.solstice.at)}（日本標準時）です。`, refs: ["N2", "N9"] },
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
        { k: "p", text: `朝の側で ${F.split.morning} 分減り、夕方の側で ${F.split.evening} 分増えたので、昼の長さは ${F.split.day} 分短くなっています。夕方だけを見ていては、昼の長さは分かりません。`, refs: ["N5"] },
        { k: "note", text: `日の出・日の入りは計算値で、観測値ではありません。時刻は 1 分に丸め、昼の長さと差は丸めた時刻から求めました。国立天文台の表とは、計算する地点の座標と、地平線での太陽の高さの決め方がわずかに違うため、時刻が 1 分違う日がよくあります（この表の 2 日も、天文台の表では日の入りが ${F.naojSet[0]}・${F.naojSet[1]} です。差は同じです）。`, refs: ["N5"] },
        { k: "h3", text: "昼には、長さと位置がある" },
        { k: "p", text: "日の出から日の入りまでを、時刻の軸の上の一本の帯で表してみます。帯の左の端（朝の端）が日の出、右の端（夕方の端）が日の入りで、帯の長さが昼の長さです。両端のちょうど真ん中を帯の中心（日の出と日の入りの中点）とし、図では縦の線で示します。" },
        { k: "band", label: "① 長さだけが短くなる", band: { before: [20, 80], after: [30, 70] }, speech: "帯の中心は同じ位置のまま、長さだけが短くなる。朝の端は遅く、夕方の端は早くなる。" },
        { k: "p", text: "帯が短くなると、両端が半分ずつ縮みます。中心が動かなければ、日の出は遅くなり、日の入りは早くなります。" },
        { k: "band", label: "② 全体が遅い方へ動く", band: { before: [12, 72], after: [24, 84] }, speech: "帯の長さは同じまま、中心が遅い方へ動く。朝の端も夕方の端も遅くなる。" },
        { k: "p", text: "反対に、長さが変わらず帯全体が遅い方へ移るなら、日の出も日の入りも遅くなります。" },
        { k: "band", label: "③ 二つの変化が重なる", band: { before: [12, 72], after: [34, 80] }, speech: "帯は短くなり、同時に中心が遅い方へ動く。朝の端は大きく遅れ、夕方の端も少し遅れる。" },
        { k: "p", text: `③は、${md(F.setTurn)}から ${day(T1.date)}の高知の動きをもとに、日の出と日の入りの遅れの比（${F.split.morning} 対 ${F.split.evening}）はそのままにして、動きだけを大きく描いたものです。帯の長さの縮み方は、実際よりずっと大きく描いています。3 つとも説明用の模式図で、実際の時刻を表したものではありません。` },
        { k: "p", text: "二つの変化が重なると、帯が短くなっても、夕方の端は遅くなることがあります。では、冬至のころ、なぜ帯の中心は遅い方へ動くのでしょう。", refs: ["N1"] },
        { k: "h3", text: "太陽が真南に来る時刻は、なぜ動く？" },
        { k: "p", text: "太陽が真南に来て、その日いちばん高くなることを南中といいます。帯の中心は、南中の時刻にほぼ重なります。", refs: ["N5"] },
        { k: "p", text: "南中の時刻は、同じ場所でも一年を通して少しずつ動きます。地球の自転軸が傾いていることと、地球の公転の通り道が少しつぶれた円（楕円）であることが関係しています。冬至のころは、この 2 つがどちらも、南中が日ごとに遅くなる向きに働きます。", refs: ["N1", "N3"] },
        { k: "p", text: `冬至が近づくと、昼の長さの変わり方は小さくなります。そのため、帯の中心が遅い方へ動く効果が、帯が短くなって夕方の端が早まる効果を上回る時期がきます。高知では、それが ${md(F.setTurn)}ごろでした。これが、昼の長さはまだ短くなっているのに、日の入りが遅くなる理由です。`, refs: ["N1", "N3", "N5"] },
        { k: "p", text: `${F.year} 年 ${md(T1.date)}から ${day(F.solstice.date)}の高知の計算例では、昼の長さはほとんど変わらず（約 ${F.seconds.day} 秒）、帯の中心だけがおよそ ${F.seconds.midAbout} 秒、遅い方へ移っています。このころは南中も、1 日におよそ ${F.seconds.midAbout} 秒ずつ遅れています。`, refs: ["N5"] },
        { k: "p", text: "ちなみに、地球が太陽にいちばん近づくのも、冬至に近いころです。", refs: ["N3"] },
        { k: "p", text: "冬が寒いのは太陽から遠いからではなく、太陽が低く、昼が短いからです。朝の側の折り返しは、冬至のあとにやってきます。" },
      ],
    },
    {
      id: "koyomi",
      theme: "こよみ",
      title: "冬至は、暦を組む目印だった",
      blocks: [
        { k: "p", text: "昼の長さがいちばん短くなるころは、昔から暦の大事な目印でした。" },
        { k: "p", text: "二十四節気は、太陽の一年の動きをもとに、一年に 24 の季節の目印を置いたものです。月の満ち欠けで月を数えていた昔の暦では、どの月をうるう月にして季節とのずれを戻すかを決める目印にもなりました。", refs: ["H1", "A4", "N9"] },
        { k: "p", text: "二十四節気には「節」と「中気」が交互に並びます。昔の暦では、その月にどの中気が入るかで、月の名前が決まりました。冬至は十一月の中気（「十一月中」）で、冬至を含む月が十一月です。ここでいう十一月は、月の満ち欠けで数えた月で、現在のカレンダーの 11 月とは異なります。", refs: ["H1", "A5"] },
        { k: "p", text: "天保暦（1844〜1872 年）では、冬至を含む月を十一月とする取り決めも置かれました。", refs: ["A4"] },
      ],
    },
    {
      id: "history",
      theme: "歴史",
      title: "数え方は変わっても、目印は残った",
      blocks: [
        { k: "p", text: "二十四節気の決め方は、時代によって変わっています。その天保暦で、一年を時間で 24 に等分する決め方から、空での太陽の通り道を角度で 24 に等分する決め方に変わりました。", refs: ["H3", "A3", "A4"] },
        { k: "p", text: "明治 6 年（1873 年）からは、暦そのものが今の太陽暦になりました。それでも二十四節気は、季節を表す言葉として残りました。今は国立天文台が、毎年 2 月に、翌年の節気の日時を「暦要項」として発表しています。", refs: ["H1", "H3", "N2", "N8"] },
      ],
    },
    {
      id: "season",
      theme: "季節",
      title: "光の底と、寒さの底はずれる",
      blocks: [
        { k: "p", text: "冬至は、昼の長さがいちばん短くなる、光の底のころです。しかし、気温がいちばん低くなる時期とは一致しません。" },
        { k: "p", text: `高知の日平均気温の平年値（${F.normals.from}〜${F.normals.to} 年の ${F.normals.years} 年分の平均）を見ると、${md(T1.date)}・${day(F.solstice.date)}は 8.1℃ ですが、${mdOf(F.normals.bottom.from)}から ${+F.normals.bottom.to.slice(3, 5)} 日には 6.4℃ まで下がります。昼が長くなり始めても、寒さの底を迎えるのは 1 か月余り先なのです。`, refs: ["M1"] },
        { k: "p", text: "平年値は、日ごとの細かな上がり下がりをならした値です。その年の実際の気温ではなく、いちばん寒い日が来る時期も年によって前後します。", refs: ["M1", "M2"] },
        { k: "p", text: "陸や海は熱をためやすく、冷めるのに時間がかかります。そのため気温は、日差しの変化より遅れて動きます。日差しがいちばん弱いころを過ぎても、しばらくは冷え込みが進むのはそのためです。", refs: ["S1"] },
        { k: "lead", text: "太陽の光が示す季節と、気温が示す季節。それぞれに、異なる時間の流れがあります。" },
      ],
    },
    {
      id: "culture",
      theme: "文化",
      title: "昼が短いころの食べものとお風呂",
      blocks: [
        { k: "p", text: "昼が短く、寒さがこれから深まっていくころ。農林水産省の「行事食について」のページには、冬至の日にかぼちゃを食べると風邪をひかないといわれている、と紹介されています。", refs: ["F1"] },
        { k: "p", text: "農林水産省北海道農政事務所の「北海道の食ごよみ」には、北海道の冬至の行事として、秋に収穫したかぼちゃで料理を作ることや、かつて銭湯で風邪の予防にゆず湯が立てられたことが紹介されています。", refs: ["F2"] },
        { k: "p", text: "こうした言い伝えは、医学的な効き目を確かめたものではありません。風習の中身は、地域や時代によって異なります。それでも、昼がいちばん短いころに、食べものやお風呂で健やかに過ごしたいという願いを込めていたのかもしれません。" },
      ],
    },
    {
      id: "life",
      theme: "くらし",
      title: "今日の空に戻る",
      blocks: [
        { k: "p", text: "日本では、日の入りがいちばん早い日は冬至より前に、日の出がいちばん遅い日は冬至より後に来ます。その日付は地点によって変わります。", refs: ["N1", "N5"] },
        { k: "p", text: `冬至を過ぎると、昼の長さは長くなり始めます。それでも、朝の日の出は年が明けてもしばらく遅くなり続けます。帯の中心が遅い方へ動く効果の方が、まだ大きいからです。`, refs: ["N1", "N5"] },
        { k: "p", text: `高知では、${md(F.setTurn)}ごろに夕方が折り返し、${md(F.solstice.date)}に冬至、${md(F.riseTurn)}ごろに朝が折り返し、寒さの底は 1 月下旬です。`, refs: ["N5", "M1"] },
        { k: "lead", text: "冬の空を見るときは、夕方と朝を別々に追ってみてください。" },
      ],
    },
  ],
  questions: [
    { q: `日の入りが ${F.split.evening} 分遅く、日の出が ${F.split.morning} 分遅くなったら、昼の長さは？`, a: `${F.split.day} 分短くなります。` },
    { q: "帯が短くなっても、夕方の端が遅くなるのはなぜ？", a: "冬至の前のこの時期は、帯の中心が遅い方へ動く効果が、帯が短くなって夕方の端が早まる効果を上回るためです。" },
    { q: "冬至を過ぎたら、日の出はすぐ早くなる？", a: "まだです。日の出は年が明けてもしばらく遅くなり続けます。" },
    { q: "昔の暦の「十一月」は、今のカレンダーの 11 月と同じ？", a: "違います。月の満ち欠けで数えた月で、冬至を含む月が十一月でした。" },
    { q: "昼がいちばん短いころが、いちばん寒いころ？", a: "違います。高知の平年値では、寒さの底は 1 か月余りあとの 1 月下旬です。" },
  ],
  notes: [
    { text: "ここでの日の出と日の入りは、水平な地平線を仮定し、太陽の上の縁が見え始める・見えなくなる時刻を計算したものです。光が大気で曲がる分（大気差）を、一定の値として含みます。山や建物による遮り、雲、日の出前と日の入り後に太陽が地平線の下にあっても空が明るい時間（薄明）のため、実際の空の明るさとは一致しないことがあります。", refs: ["N6", "N7"] },
    { text: `${F.year} 年 ${md(T1.date)} → ${day(F.solstice.date)}の高知の計算（丸める前）：日の出は約 ${F.seconds.rise} 秒遅く、日の入りは約 ${F.seconds.set} 秒遅くなります。昼の長さは約 ${F.seconds.day} 秒短く、日の出と日の入りの中点は約 ${F.seconds.mid} 秒遅くなります。この秒の数は、この 2 日の計算上の値です。冬至の前後の毎日が同じ値になるわけではなく、秒の細かさで観測できるという意味でもありません。`, refs: ["N5"] },
    { text: "日の出と日の入りの中点は、南中の時刻に近いものの、同じではありません（高知のこの季節で、数秒の違いです）。", refs: ["N5"] },
    { text: "同じ日本標準時で暮らしていても、東西の位置（経度）が違えば、南中の時刻は違います。ただし経度による違いは同じ地点では一定で、季節による動きとは別のものです。", refs: ["N4"] },
    { text: `分に丸めた表示では、昼の長さがいちばん短い日が、冬至の日からずれて見えることがあります。${F.year} 年の高知でも、分に丸めると ${day(D21.date)}と ${day(D23.date)}が ${D21.daylight}、冬至の ${day(D22.date)}が ${D22.daylight}です。丸める前は ${day(F.solstice.date)}がいちばん短い日です。` },
    { text: `日の入りがいちばん早いのは ${md(F.setTurn)}ごろ、日の出がいちばん遅いのは ${md(F.riseTurn)}ごろです（${F.year}〜${F.riseTurn.slice(0, 4)} 年の高知の計算）。どちらも、となりの日（日の入りは ${md(F.turnNeighbor.set)}、日の出は ${md(F.turnNeighbor.rise)}）との差が 1 秒未満なので「ごろ」としています。`, refs: ["N5"] },
  ],
  sources: [
    { id: "N1", name: "国立天文台「1年のうちで、日の出、日の入が一番早い日（遅い日）はいつ？」", url: "https://www.nao.ac.jp/faq/a0104.html" },
    { id: "N2", name: "国立天文台 暦計算室「令和8年（2026）暦要項 二十四節気および雑節」", url: "https://eco.mtk.nao.ac.jp/koyomi/yoko/2026/rekiyou262.html" },
    { id: "N3", name: "国立天文台 暦計算室 暦Wiki「南中時刻は変化する」", url: "https://eco.mtk.nao.ac.jp/koyomi/wiki/C6FCA4CEBDD0C6FEA4EAA4C8C6EEC3E62FC6EEC3E6BBFEB9EFA4CFCAD1B2BDA4B9A4EB.html" },
    { id: "N4", name: "国立天文台 暦計算室 暦Wiki「地方時」", url: "https://eco.mtk.nao.ac.jp/koyomi/wiki/C3CFCAFDBBFE.html" },
    { id: "N5", name: "Weather Note の計算（高知地方気象台の位置。地点による違いは、アプリの全地点で計算）", url: null },
    { id: "N6", name: "国立天文台 暦計算室 暦Wiki「日の出入りの定義」", url: "https://eco.mtk.nao.ac.jp/koyomi/wiki/C6FCA4CEBDD0C6FEA4EAA4C8C6EEC3E62FC6FCA4CEBDD0C6FEA4EAA4CEC4EAB5C1.html" },
    { id: "N7", name: "国立天文台 暦計算室 こよみ用語解説「薄明」「大気差」", url: "https://eco.mtk.nao.ac.jp/koyomi/faq/glossary.html" },
    { id: "N8", name: "国立天文台 暦計算室「暦要項 PDF版一覧」", url: "https://eco.mtk.nao.ac.jp/koyomi/yoko/archives.html" },
    { id: "N9", name: "国立天文台 暦計算室 こよみ用語解説「二十四節気」", url: "https://eco.mtk.nao.ac.jp/koyomi/faq/24sekki.html" },
    { id: "H1", name: "国立国会図書館「日本の暦」二十四節気", url: "https://www.ndl.go.jp/koyomi/chapter3/s7.html" },
    { id: "H3", name: "国立国会図書館「日本の暦」江戸から明治の改暦", url: "https://www.ndl.go.jp/koyomi/chapter1/s2.html" },
    { id: "A3", name: "国立天文台 暦計算室 暦Wiki「二十四節気の定め方」", url: "https://eco.mtk.nao.ac.jp/koyomi/wiki/B5A8C0E12FC6F3BDBDBBCDC0E1B5A4A4CEC4EAA4E1CAFD.html" },
    { id: "A4", name: "国立天文台 暦計算室 暦Wiki「定気法の影響」", url: "https://eco.mtk.nao.ac.jp/koyomi/wiki/C2C0B1A2C2C0CDDBCEF12FC4EAB5A4CBA1A4CEB1C6B6C1.html" },
    { id: "A5", name: "国立天文台 暦計算室 暦Wiki「太陰太陽暦/置閏法」", url: "https://eco.mtk.nao.ac.jp/koyomi/wiki/C2C0B1A2C2C0CDDBCEF12FC3D6B1BCCBA1.html" },
    { id: "M1", name: "気象庁「過去の気象データ検索」平年値（日ごとの値）高知（12 月の表。1 月は表の月を替える）", url: "https://www.data.jma.go.jp/stats/etrn/view/nml_sfc_d.php?prec_no=74&block_no=47893&year=&month=12&day=&view=" },
    { id: "M2", name: "気象庁「2020 年平年値 解説」", url: "https://www.data.jma.go.jp/stats/mdrr/normal/2020/doc/kaisetsu.pdf" },
    { id: "S1", name: "Inside Science（米国物理学協会）「Solstice, Shmolstice: Why the Coldest Days Are Still to Come」", url: "https://www.aip.org/inside-science/solstice-shmolstice-why-the-coldest-days-are-still-to-come" },
    { id: "F1", name: "農林水産省「行事食について」", url: "https://www.maff.go.jp/j/syokuiku/kodomo_navi/learn/event.html" },
    { id: "F2", name: "農林水産省 北海道農政事務所「冬の行事と料理」（北海道の食ごよみ）", url: "https://www.maff.go.jp/hokkaido/suishin/shokuiku/huyu_gyoji.html" },
  ],
  table: { rows: F.table, split: F.split },
};

/** 数と単位のあいだ（「5 時」「11 分」）では改行しない（Q37）。数字のあとの空白だけを、改行しない空白にする。 */
const keep = (t: string) => t.replace(/(\d) (?=\S)/g, "$1\u00a0");
const keepPara = (p: Para): Para => ({ ...p, text: keep(p.text) });

export const TOJI: Article = {
  ...ARTICLE,
  intro: ARTICLE.intro.map(keepPara),
  sections: ARTICLE.sections.map((s) => ({ ...s, blocks: s.blocks.map((b) => ("text" in b ? { ...b, text: keep(b.text) } : b)) })),
  questions: ARTICLE.questions.map((q) => ({ q: keep(q.q), a: keep(q.a) })),
  notes: ARTICLE.notes.map(keepPara),
};
