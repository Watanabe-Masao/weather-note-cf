// 空の読みもの「夏至」（第 5 話、下書き）の記事データ。文は原稿の第 10 版（2027-01-02）。1/2 16:47 渡辺さん「立春から順に入れる」の 4 本め。
// 公開の OK はまだ。本番に出さない守りは冬至と同じ形（./catalog.ts の頭、scripts/reading-drafts.mjs）。
// 決まりは ./toji.ts の頭と同じ：1 文ごとに kind と support、情景・説明・受け取りの文は印なし。文の番号は原稿の番号（番号の無い文は x、同じ番号の 2 つめからは b・c）。
// 終わりの行き先（季節の空「空が、高くなるころ」）は、行き先が公開されるまで本番に出さない（シートごと下書き）。
import { GESHI_MINUTES, GESHI_TITLE } from "./catalog";
import { keep, type Article, type Block, type Sentence, type Support } from "./toji";

/** くらべる年の節気の日（暦要項 2027）。文の「6 月 21 日」「夜のうちに」もこの年。 */
export const GESHI_DAYS = { shunbun: "2027-03-21", geshi: "2027-06-21", shubun: "2027-09-23", toji: "2027-12-22" } as const;

const say = (id: string, text: string): Sentence => ({ id, text, kind: "説明" });
const by = (id: string): Support => ({ type: "計算", id, role: "値" });
const from = (text: string, ids: string[]) => ids.map((x): Support => ({ type: "資料", id: x, role: "考え方", gist: text }));
const calc = (id: string, text: string, ...facts: string[]): Sentence => ({ id, text, kind: "計算", support: facts.map(by) });
const doc = (id: string, text: string, ...ids: string[]): Sentence => ({ id, text, kind: "資料", voice: "事実", support: from(text, ids) });
/** 平年値（資料）から数えた文。 */
const both = (id: string, text: string, fact: string, ...ids: string[]): Sentence => ({ id, text, kind: "資料＋計算", voice: "事実", support: [...from(text, ids), by(fact)] });
const p = (...s: Sentence[]): Block => ({ k: "p", s });

const ARTICLE: Article = {
  id: "sky-geshi",
  series: "二十四節気を巡る　第 5 話",
  term: "夏至",
  kana: "げし",
  termId: "geshi",
  season: "summer",
  title: GESHI_TITLE,
  themes: "くらし・科学・季節・こよみ・歴史・文化",
  minutes: GESHI_MINUTES,
  intro: [
    [say("in-x1", "夏至のころの、朝四時前。"), calc("in-1", "札幌では、もう日が昇ってきます。", "sapporo_dawn"), calc("in-2", "同じ時刻、那覇はまだ夜のなかです。", "naha_night")],
    [calc("in-3", "那覇に日が昇るのは、それから 100 分ほどあと。", "rise_gap"), say("in-x2", "同じ国の、同じ日の朝が、どうしてこれほどちがうのでしょう。")],
  ],
  sections: [
    {
      id: "bands",
      theme: "くらし",
      title: "二本の帯",
      blocks: [
        p(say("kb-x1", "昼を、一本の帯にしてみます。"), say("kb-x2", "左の端が日の出、右の端が日の入りです。"), doc("sc-6", "ここでいう昼は、こよみの数え方で、日の出から日の入りまで。空が白んでいる時間は、入れていません。", "R4")),
        { k: "fig", fig: "twoBands" },
        p(calc("sc-4", "夏至の帯を二本並べると、札幌の帯は、那覇より 95 分ほど長い。", "summer_gap"), calc("kb-x3", "けれど、夕方の端は、ほとんどそろっています。", "set_gap"), calc("ku-1", "日の入りは、那覇のほうがわずかに遅いくらいです。", "set_gap"), calc("ku-2", "離れているのは、朝の端。札幌の長い昼は、朝のほうへ延びています。", "rise_gap")),
      ],
    },
    {
      id: "science",
      theme: "科学",
      title: "北にある分、東にある分",
      blocks: [
        p(calc("ku-3", "札幌は、那覇より北にあり、東にもあります。", "north_east")),
        p(say("sc-x1", "まず、北にある分。"), doc("sc-1", "地球は、自転軸を傾けたまま、太陽のまわりを回っています。", "R2"), both("sc-2", "夏至のころ、北半球は、太陽のほうへいちばん深く傾きます。", "noon_highest", "R2"), both("sc-3", "地球がひと回りするあいだ、北の町ほど、日の当たる側を長く通ります。", "north_longer", "R3", "R4")),
        { k: "fig", fig: "tiltedEarth" },
        p(calc("ku-6", "帯のまん中をそろえてくらべると、札幌の帯は、朝と夕方の両方へ、48 分ほどずつ長くなっています。", "north_half"), both("sc-5", "さらに北へたどると、昼はもっと長くなり、北極のまわりでは、夏至のころ、日が沈まなくなります。", "polar_day", "R3")),
        p(say("sc-x2", "次に、東にある分。"), calc("sc-x3", "東の町には、朝も、真昼も、夕方も、早く来ます。", "east_shift"), calc("ku-4", "帯の長さが同じなら、まるごと 55 分ほど早い時刻へ寄ります。", "east_shift")),
        p(calc("ku-7", "朝の端では、二つが重なります。夕方の端では、ほとんど打ち消し合います。", "ends_add"), calc("sc-x4", "札幌の朝が 100 分ほど早く、夕方がほとんど変わらないのは、このためです。", "rise_gap", "set_gap")),
        { k: "fig", fig: "bandsApart" },
      ],
    },
    {
      id: "season",
      theme: "季節",
      title: "冬に、入れかわる",
      blocks: [
        p(say("se-x1", "帯を、半年先まで送ってみます。")),
        p(calc("se-1", "春分と秋分のころ、二本の帯は、同じくらいの長さになります。", "equal_days"), calc("se-2", "冬至には、入れかわります。今度は、那覇の昼が 90 分ほど長い。", "winter_gap"), calc("se-5", "北にある分が、冬は帯を縮めるほうへ働くからです。東にある分は、冬も変わりません。", "winter_ends"), calc("se-3", "朝の端がほとんどそろい、夕方の端が離れます。札幌が暮れてから那覇に日が沈むまで、100 分ほどあります。", "winter_ends")),
        p(calc("se-4", "一年をならすと、どちらの町の昼も、一日に 12 時間あまり。ほとんど変わりません。", "year_mean")),
        { k: "lead", s: { id: "se-x2", text: "北の町の長い昼は、冬の短い昼と、ひと組です。", kind: "受け取り" } },
      ],
    },
    {
      id: "koyomi",
      theme: "こよみ",
      title: "太陽が、いちばん北へ来る",
      blocks: [
        p(doc("ko-1", "夏至は、太陽が一年の通り道の、いちばん北へ来るときです。", "R1"), calc("ko-2", "真昼の太陽は、一年でいちばん高く昇ります。", "noon_highest"), calc("ko-3", "日本では、南の町ほど高く昇ります。", "noon_order")),
        { k: "fig", fig: "sunPath" },
        p(calc("ko-4", "冬至のころ、和室の奥まで届いていた日は、夏至の真昼、南の窓のすぐ下に落ちるだけです。", "window_foot")),
        { k: "art", art: "geshi-madogiwa", alt: "和室の、夏至のころの真昼。窓の外に青葉とあじさい。窓から入る日は、窓ぎわの畳に細く落ちている", credit: "ChatGPT（AI 生成）" },
        p(doc("ko-5", "2027 年の夏至は、6 月 21 日の 23 時 11 分（日本時間）。", "R1"), calc("ko-x1", "この年の夏至は、夜のうちに訪れます。", "night_moment"), calc("ko-x2", "昼は、このころを境に、少しずつ短くなっていきます。", "longest_day")),
      ],
    },
    {
      id: "history",
      theme: "歴史",
      title: "一本の棒の、影",
      blocks: [
        p(doc("hi-x1", "暦をつくる人たちは、夏至の日を、棒の影で探しました。", "R5"), doc("hi-4", "まっすぐ立てた棒の、真昼の影を毎日測る。影がいちばん短くなるころが夏至、いちばん長くなるころが冬至です。", "R5"), doc("hi-5", "ただ、夏至のころの影は、日ごとにほとんど変わりません。短い影のわずかなちがいを読む、むずかしい測り方でした。", "R5"), doc("hi-6", "江戸時代に貞享暦（じょうきょうれき）をつくった渋川春海（しぶかわ はるみ）も、この影を測っています。", "R5")),
        p(say("hi-x2", "同じ棒の影を、別のことに使った人もいます。"), doc("hi-1", "二千二百年あまり前、アレクサンドリアの図書館にいた学者、エラトステネスです。", "R6")),
        p(doc("hi-x3", "南の町シエネでは、夏至の真昼、日が井戸の底まで届く。", "R6"), doc("hi-2", "北の町アレクサンドリアでは、同じ真昼、まっすぐ立てた棒に短い影ができる。", "R6")),
        { k: "fig", fig: "stickShadow" },
        p(doc("hi-x4", "日差しは、まっすぐ立てた棒から、円の五十分の一ほど傾いていました。", "R6"), doc("hi-x5", "二つの町は南北に並び、日差しはどちらの町にも平行に届く。", "R6"), doc("hi-x6", "そう考えると、町から町への道のりの五十倍ほどが、地球のひとまわりになります。", "R6"), doc("hi-3", "こうして、地球の大きさを求めたと伝えられています。", "R6", "R7")),
        p(say("hi-x7", "町がちがえば、同じ日の太陽がちがって見える。"), say("hi-x8", "朝の早さも、足もとの影も、丸い地球のどこに立っているかを映しています。")),
      ],
    },
    {
      id: "culture",
      theme: "文化",
      title: "田植えのあとの、食卓",
      blocks: [
        p(doc("bu-3", "夏至から十日あまりで、暦は半夏生（はんげしょう）。田植えの季節の終わりを告げる目印です。", "R8", "R1")),
        p(doc("bu-x1", "関西には、この日にタコを食べる習わしがあります。", "R9", "R10", "R11"), doc("bu-4", "植えた稲が、タコの足のようにしっかり根を張り、よく実るように。そんな願いからだといいます。", "R9", "R10", "R11"), doc("bu-x2", "奈良には、田植えを終えたころにつく、小麦の餅もあります。きな粉をまぶした、半夏生の餅です。", "R12"), doc("bu-5", "田んぼのあぜ道で食べる習わしも、ありました。", "R12"), doc("bu-12", "高知の大豊町（おおとよちょう）では、どんなに忙しくても、半夏の日だけは仕事を休みました。みょうがの葉で包んだ小麦のだんごをつくり、田の神にも供えたといいます。", "R13")),
        p(say("bu-x3", "同じ暦の日の食卓に、土地の食べ物がのります。")),
      ],
    },
    {
      id: "nagoshi",
      theme: "文化",
      title: "茅の輪と、氷の形",
      blocks: [
        p(doc("bn-x1", "六月の終わりの日、神社に、茅（かや）で編んだ大きな輪が立ちます。", "R14", "R15"), doc("bu-6", "夏越の祓（なごしのはらえ）。輪をくぐって、半年ぶんの穢れ（けがれ）を祓う行事です。", "R14", "R15"), doc("bu-7", "もとは、六月と十二月の終わりに、ひと組で行われていました。", "R14")),
        p(doc("bn-x2", "京都では、この日の菓子が、水無月（みなづき）です。", "R15"), doc("bu-8", "三角に切った白いういろうに、小豆をのせます。三角は、暑さを払う氷の形だといいます。", "R15"), doc("bu-9", "昔、夏の氷は、宮中の人が口にするものでした。", "R15")),
        p(both("bu-10", "大阪の平年では、このころ、暑さの盛りは、まだひと月あまり先です。", "heat_ahead", "R18"), say("bn-x3", "これから来る暑さの手前に、氷の形の菓子があります。")),
      ],
    },
    {
      id: "life",
      theme: "くらし",
      title: "梅雨の空の下で",
      blocks: [
        p(doc("bu-2", "平年なら、夏至のころ、九州から東北は梅雨のさなかです。沖縄では、梅雨が明けるころ。北海道は、梅雨がないと言われます。", "R16", "R17")),
        p(both("bu-11", "大阪や高知では、平年の数で見ると、夏至からの十日ほどが、一年でいちばん雨が多く、日の照る時間がいちばん少ないころです。", "rain_most", "R18"), say("kl-x1", "昼がいちばん長いころに、日の照る時間は、いちばん短い。")),
        p(say("kl-x2", "同じ長い昼も、町によって、ちがう空の下にあります。"), say("kl-x3", "いちばん長い昼が、雲の上を過ぎていく年もあります。")),
        p(calc("in-1b", "夏至のころ、札幌の日は、朝の四時前に昇ります。", "sapporo_dawn"), calc("ku-5", "冬至のころには、夕方の四時すぎに沈みます。", "sapporo_dusk")),
        { k: "lead", s: { id: "kl-x4", text: "長い昼は、そのころ、南の町にあります。", kind: "受け取り" } },
        p(say("kl-x5", "次の節気は、小暑です。")),
        { k: "link", link: "sora" },
      ],
    },
  ],
  questions: [
    { id: "q1", q: "夏至の昼は、なぜ北の町ほど長い？", a: "北半球が太陽のほうへ傾き、北の町ほど、日の当たる側を長く通るからです。", answers: ["sc-2", "sc-3"] },
    { id: "q2", q: "札幌の長い分は、朝と夕方のどちらにある？", a: "朝です。北にある分は朝と夕方へ半分ずつ延びますが、東にある分で、帯がまるごと早い時刻へ寄るからです。", answers: ["ku-2", "ku-7"] },
    { id: "q3", q: "冬至には、どうなる？", a: "入れかわって、那覇の昼が 90 分ほど長くなります。今度は、夕方の端が離れます。", answers: ["se-2", "se-3"] },
    { id: "q4", q: "一年を通すと、昼が多いのはどちらの町？", a: "札幌が、一日の平均で 4 分ほど長くなります。夏至や冬至の差にくらべると、わずかです。", answers: ["se-4"] },
  ],
  notes: [
    say("no-01", "日の出・日の入り・昼の長さ・真昼の高さは、日本の 113 地点の 2025〜2027 年の計算です。山や雲は入れていません。"),
    say("no-02", "夏至の昼は、113 地点のどの二つをくらべても北の町が長く、冬至はその逆です。"),
    say("no-03", "アプリの計算は、太陽の中心が地平線の下 0.833 度に来る時刻を日の出・日の入りとしています（上の縁が地平線に重なり、大気で光が曲がる分を入れた近似）。夏至の差（95 分）と冬至の差（90 分）が同じでないのは、このためです。中心が地平線に来る時刻で数えると、どちらも 93 分ほどになります。昼の一年の平均（2026 年の計算）が 12 時間より少し長いのも、この数え方が、おもな理由です。"),
    say("no-04", "北にある分は昼の差の半分、東にある分は帯のまん中の時刻の差です。"),
    doc("no-05", "梅雨は、気象庁の平年の日（1991〜2020 年）です。北海道は、7 月中旬ごろに曇りや雨の日が多くなりますが、梅雨と呼ぶにははっきりしない、とされています。", "R16", "R17"),
    doc("no-06", "エラトステネスが測り方を記した書は残らず、のちの書き手の記述で伝わります。", "R6"),
    doc("no-07", "2027 年の半夏生は 7 月 2 日です。年によって動きます。大豊町の資料は、7 月 2 日を半夏の日としています。", "R1", "R13"),
  ],
  sources: [
    { id: "R1", name: "国立天文台 暦計算室「令和9年（2027）暦要項 二十四節気および雑節」", url: "https://eco.mtk.nao.ac.jp/koyomi/yoko/2027/rekiyou272.html" },
    { id: "R2", name: "国立天文台 暦計算室 暦Wiki「季節はなぜ変化するのか？」", url: "https://eco.mtk.nao.ac.jp/koyomi/wiki/B5A8C0E12FB5A8C0E1A4CFA4CAA4BCCAD1B2BDA4B9A4EBA4CEA4ABA1A9.html" },
    { id: "R3", name: "国立天文台 暦計算室 暦Wiki「季節／ところ変われば」", url: "https://eco.mtk.nao.ac.jp/koyomi/wiki/B5A8C0E12FA4C8A4B3A4EDCAD1A4EFA4ECA4D0.html" },
    { id: "R4", name: "国立天文台 暦計算室 暦Wiki「昼や夜の長さの季節変化」", url: "https://eco.mtk.nao.ac.jp/koyomi/wiki/C6FCA4CEBDD0C6FEA4EAA4C8C6EEC3E62FC3EBA4E4CCEBA4CEC4B9A4B5A4CEB5A8C0E1CAD1B2BD.html" },
    { id: "R5", name: "国立天文台 暦計算室 暦Wiki「圭表儀」", url: "https://eco.mtk.nao.ac.jp/koyomi/wiki/B7BDC9BDB5B7.html" },
    { id: "R6", name: "American Physical Society「This Month in Physics History: Eratosthenes Measures the Earth」（英語）", url: "https://aps.org/publications/apsnews/200606/history.cfm" },
    { id: "R7", name: "岩手県立総合教育センター 地学基礎の教材「地球の大きさ」", url: "https://www1.iwate-ed.jp/07tantou/kagaku/h26_chigakukiso/02_wakusei/005chikyu_okisa.pdf" },
    { id: "R8", name: "国立天文台 暦計算室 暦Wiki「雑節とは？」", url: "https://eco.mtk.nao.ac.jp/koyomi/wiki/B5A8C0E12FBBA8C0E1A4C8A4CFA1A9.html" },
    { id: "R9", name: "兵庫県の広報紙 2025 年 7 月号「タコを食べてコメの豊作祈る」", url: "http://web.pref.hyogo.lg.jp/kk03/dayori2507/pickup5.html" },
    { id: "R10", name: "船橋市の資料（2026 年 7 月、半夏生とタコの酢の物）", url: "https://www.city.funabashi.lg.jp/kenkou/iryou/012/p075774_d/fil/R8-7.pdf" },
    { id: "R11", name: "宝塚市の資料（夏の食と行事）", url: "https://www.city.takarazuka.hyogo.jp/_res/projects/default_project/_page_/001/044/369/202304122.pdf" },
    { id: "R12", name: "農林水産省「にっぽん伝統食図鑑」半夏生餅、さなぶり餅（奈良県）", url: "https://www.maff.go.jp/j/keikaku/syokubunka/traditional-foods/menu/hagessyo_moti.html" },
    { id: "R13", name: "農林水産省「うちの郷土料理」半夏だんご（高知県）", url: "https://www.maff.go.jp/j/keikaku/syokubunka/k_ryouri/search_menu/menu/hangedango_kochi.html" },
    { id: "R14", name: "imidas 暦・歳時記「夏越の祓」", url: "https://imidas.jp/rekigyoji/detail/L-55-145-08-06-G222.html" },
    { id: "R15", name: "農林水産省「うちの郷土料理」水無月（京都府）", url: "https://www.maff.go.jp/j/keikaku/syokubunka/k_ryouri/search_menu/menu/minazuki_kyoto.html" },
    { id: "R16", name: "気象庁「昭和26年（1951年）以降の梅雨入りと梅雨明け（確定値）」12 の地方の平年", url: "https://www.data.jma.go.jp/gmd/cpd/baiu/kako_baiu01.html" },
    { id: "R17", name: "気象庁 日本の気候「盛夏期前の曇・雨天」（北海道）", url: "https://www.data.jma.go.jp/cpd/j_climate/hokkaido/column_tsuyu.html" },
    { id: "R18", name: "気象庁「過去の気象データ検索」平年値（日ごとの値）の日平均気温・降水量・日照時間", url: "https://www.data.jma.go.jp/stats/etrn/index.php" },
    { id: "N5", name: "Weather Note の計算（このアプリの地点、2025〜2027 年）", url: null },
  ],
};

export const GESHI: Article = {
  ...ARTICLE,
  sections: ARTICLE.sections.map((s) => ({ ...s, blocks: s.blocks.map((b) => (b.k === "p" ? { ...b, s: b.s.map((x) => ({ ...x, text: keep(x.text) })) } : b)) })),
  notes: ARTICLE.notes.map((x) => ({ ...x, text: keep(x.text) })),
};
