// 空の読みもの「立春」（第 2 話、下書き）の記事データ。文は原稿の第 11 版（2027-01-02）：第 6 版に、3 つの段（積もった、三十分／立春から、数える／残った豆の、行き先）を足し、「いま広く残っているのは」の 1 語・問い 2 の答え・補足を直したもの。1/2 16:47 渡辺さん「立春から順に入れる」。
// 公開の OK はまだ。本番に出さない守りは冬至と同じ形（./catalog.ts の頭、scripts/reading-drafts.mjs）。
// 決まりは ./toji.ts の頭と同じ：1 文ごとに kind と support、情景・説明・受け取りの文は印なし。
import { RISSHUN_MINUTES, RISSHUN_TITLE } from "./catalog";
import { keep, type Article, type Block, type Sentence, type Support } from "./toji";

/** くらべる日（暦要項）。2026 年の立冬 → 2027 年の立春。 */
export const RISSHUN_DAYS = { ritto: "2026-11-07", toji: "2026-12-22", risshun: "2027-02-04" } as const;

const say = (id: string, text: string): Sentence => ({ id, text, kind: "説明" });
const scene = (id: string, text: string): Sentence => ({ id, text, kind: "情景" });
const calc = (id: string, text: string, by: string): Sentence => ({ id, text, kind: "計算", support: [{ type: "計算", id: by, role: "値" }] });
const doc = (id: string, text: string, ...ids: string[]): Sentence => ({
  id,
  text,
  kind: "資料",
  voice: "事実",
  support: ids.map((x): Support => ({ type: "資料", id: x, role: "考え方", gist: text })),
});
const p = (...s: Sentence[]): Block => ({ k: "p", s });

const ARTICLE: Article = {
  id: "sky-risshun",
  series: "二十四節気を巡る　第 2 話",
  term: "立春",
  kana: "りっしゅん",
  termId: "risshun",
  season: "spring",
  title: RISSHUN_TITLE,
  themes: "科学・季節・こよみ・歴史・文化・くらし",
  minutes: RISSHUN_MINUTES,
  intro: [
    [scene("in-01", "立春の真昼。寒い部屋です。"), scene("in-02", "南の窓から入った日が、畳の途中まで届いています。")],
    [
      calc("in-03", "同じくらい奥まで日が差したころが、前にもありました。立冬のころです。", "noon_altitude_same"),
      scene("in-04", "朝に着て出た上着を、昼には腕にかけていた。そんな日もある季節でした。"),
    ],
    [calc("in-05", "昼の長さも、ほとんど同じ。", "daylight_same"), say("in-06", "同じ昼なのに、なぜ、片方は冬の入口で、片方は春の入口なのでしょう。")],
  ],
  sections: [
    {
      id: "science",
      theme: "科学",
      title: "行きの道、帰りの道",
      blocks: [
        p(
          doc("sc-01", "地球は、自転軸を傾けたまま、太陽のまわりを回っています。", "R1"),
          calc("sc-02", "そのため、日本では、真昼の太陽は冬至へ向かって低くなり、冬至を過ぎると、また高くなっていきます。昼の長さも、冬至へ向かって短くなり、冬至を過ぎると、来た道を戻るように長くなっていきます。", "turns_at_solstice"),
        ),
        p(
          doc("sc-03", "今の暦では、太陽の一年の通り道の上で、冬至から同じ角度だけ手前に立冬が、同じ角度だけ先に立春があります。", "R2", "R3"),
          calc("sc-04", "真昼の太陽も、同じくらいの高さまで昇ります。", "noon_altitude_same"),
        ),
        p(say("sc-05", "立冬は、行きの道。立春は、帰りの道。"), say("sc-06", "昼は、同じくらいの長さを、反対の向きに通っていきます。")),
        { k: "fig", fig: "sunReturn" },
        p(say("sc-07", "ちがうのは、次の日です。"), calc("sc-08", "立冬の翌日、昼は少し短くなります。立春の翌日、昼は少し長くなります。", "next_day")),
      ],
    },
    {
      id: "noon",
      theme: "科学",
      title: "積もった、三十分",
      blocks: [
        p(
          say("ma-01", "同じ長さの昼も、時計の上では、同じ場所にありません。"),
          calc("ma-02", "立春の昼は、立冬の昼より、まるごと三十分ほど遅い方へ寄っています。日の出も、日の入りも、三十分ほどあとです。", "half_hour_later"),
        ),
        p(
          calc("ma-03", "立冬から立春までの三か月、真昼、太陽が真南に来る時刻は、毎日少しずつ遅れつづけました。冬至のころには、一日に三十秒ほど。", "noon_drifts_later"),
          say("ma-04", "その遅れが積もった先が、立春のころです。"),
        ),
        p(calc("ma-05", "同じ時刻でくらべると、夕方は立冬のころより日が残り、朝は立冬のころより日の出を待ちます。", "half_hour_later")),
        p(
          calc("ma-06", "真昼の遅れが止まるのは、立春の一週間ほどあと。そこから昼は、時計の早い方へ戻りはじめます。", "noon_turns_after"),
          calc("ma-07", "日の出は、もう早まりはじめています。それでも、立冬のころの時刻まで戻るのは、二月の末から三月の半ばです。", "sunrise_returns"),
        ),
      ],
    },
    {
      id: "season",
      theme: "季節",
      title: "上着のころの、暖かさ",
      blocks: [
        p(say("ki-01", "昼の長さは、三か月ほど前まで戻りました。"), say("ki-02", "では、暖かさは、どこまで戻っているのでしょう。")),
        { k: "fig", fig: "warmReturn" },
        p(doc("ki-03", "網走から石垣島まで、七つの町の平年の気温を見くらべました。どの町も、立春は、冬至の日よりさらに寒く、一年でいちばん寒いころと、ほとんど変わりません。", "R4")),
        p(
          scene("ki-04", "上着を腕にかけて歩いた、あのころの暖かさ。"),
          doc("ki-05", "そこまで戻るのは、早い町でも四月の半ば、遅い町では五月に入ってからです。", "R4"),
          doc("ki-06", "東京や大阪、高知では、桜が満開になるころも、まだ届いていません。", "R4", "R5"),
        ),
        p(doc("ki-07", "陸や海は、太陽の熱をゆっくりとたくわえ、ゆっくりと手放します。昼が長くなりはじめても、手放す熱が受け取る熱より多いあいだは、冷えつづけます。気温が日差しに遅れてついてくるのは、おもにそのためです。", "R6", "R10")),
        { k: "lead", s: { id: "ki-08", text: "日は、帰り道を歩いています。暖かさは、これから歩き出すところです。", kind: "受け取り" } },
      ],
    },
    {
      id: "koyomi",
      theme: "こよみ",
      title: "春の、始まる場所",
      blocks: [
        p(doc("ko-01", "暦の春は、暖かくなった日からではなく、太陽の通り道の、決まった場所から始まります。", "R3", "R7")),
        p(doc("ko-02", "冬の入口、立冬は、太陽の通り道で、秋分と冬至のちょうど間。春の入口、立春は、冬至と春分のちょうど間。", "R7")),
        { k: "fig", fig: "sunPath" },
        p(say("ko-03", "行きの道に、冬の入口。帰りの道に、春の入口。"), say("ko-04", "同じ長さの昼は、冬至をはさんで向かい合う、二つの入口でした。")),
        p(
          doc("ko-05", "2027 年の立春は、2 月 4 日の 10 時 46 分（日本時間）。太陽が、その場所を通る時刻です。", "R2"),
          doc("ko-06", "小寒、大寒と、寒さの名が二つ続いたすぐあと。暦はそこに、春の名を置いています。", "R8"),
        ),
      ],
    },
    {
      id: "count",
      theme: "歴史",
      title: "立春から、数える",
      blocks: [
        p(doc("re-01", "八十八夜、二百十日。どちらも、立春から数えた日の名前です。", "R9")),
        p(
          doc("re-02", "八十八日目は、五月の初め。霜の季節の終わりを告げます。", "R9"),
          doc("re-03", "二百十日目は、九月の初め。稲の花のころで、台風に気をつける目印でした。", "R9"),
          doc("re-04", "二十四節気を順に並べるときも、はじめに置かれるのは立春です。昔の暦では「正月節（しょうがつせつ）」と呼ばれる、正月の目印でした。", "R7", "R3"),
        ),
        p(say("re-05", "帰りの道の入口は、季節の目印を数えはじめる日でもありました。")),
      ],
    },
    {
      id: "culture",
      theme: "文化",
      title: "入口の、前の晩",
      blocks: [
        p(scene("bu-01", "立春の前の晩、戸を開けて、豆をまく声がします。")),
        p(
          say("bu-02", "節分は、季節を分ける日です。"),
          doc("bu-03", "立冬の前にも、節分はありました。立夏の前にも、立秋の前にも。", "R9"),
          doc("bu-04", "平安時代の貴族の日記にも、ほかの季節の節分が出てきます。", "R9"),
        ),
        p(doc("bu-05", "いま広く残っているのは、帰りの道の入口の、ひとつだけです。", "R9")),
        p(doc("bu-06", "昔の暦では、立春は正月に近い日でした。季節といっしょに、年も改まる。その思いが、この晩を残したのかもしれません。", "R9")),
        p(scene("bu-07", "一夜明けた畳の日の中に、豆がひと粒残っています。")),
        { k: "art", art: "risshun-mame", alt: "古い和室の畳に、窓の形の日が落ちている。その日の中に、豆がひと粒", credit: "ChatGPT（AI 生成）" },
      ],
    },
    {
      id: "beans",
      theme: "文化",
      title: "残った豆の、行き先",
      blocks: [
        p(doc("sh-01", "節分の豆の残りには、行き先のある土地があります。", "R11")),
        p(
          doc("sh-02", "栃木などに伝わる料理、しもつかれ。節分に煎った豆の残りと、正月の塩引き鮭の頭を、おろした大根と煮ます。", "R11"),
          doc("sh-03", "もとは、昔の暦の二月の初午（はつうま）に、稲荷神社へ供える料理でした。初午は、その月の最初の午（うま）の日です。", "R11"),
          doc("sh-07", "この時季のほかには作らない、という決まりもありました。", "R11"),
        ),
        p(
          doc("sh-04", "そのころは、野菜の端境期（はざかいき）で、食材を集めにくい時期でした。", "R11"),
          doc("sh-05", "正月の残りと、節分の残り。冬を越した台所にある物で、春の供え物を作りました。", "R11"),
        ),
        p(doc("sh-06", "暦は春。畑の物は、まだ少ないころです。", "R11")),
      ],
    },
    {
      id: "life",
      theme: "くらし",
      title: "寒さの、呼び名",
      blocks: [
        p(doc("ku-01", "立春を境に、寒中見舞いは、余寒見舞いに変わります。", "R7"), say("ku-02", "寒さは、まだ続いています。呼び名だけが先に、春の側へ移ります。")),
        p(
          say("ku-03", "立春のころ、真昼の日が、部屋のどこまで届いているか。"),
          calc("ku-04", "覚えておくと、十一月、同じ所まで来た日に、また会えます。", "noon_altitude_same"),
        ),
        { k: "lead", s: { id: "ku-05", text: "そのとき、日は反対の向きへ歩いています。", kind: "受け取り" } },
        p(say("ku-06", "次の節気は、雨水です。")),
      ],
    },
  ],
  questions: [
    { id: "q1", q: "同じ長さの昼なのに、何がちがう？", a: "向きです。立冬の昼は短くなる途中、立春の昼は長くなる途中です。", answers: ["sc-06", "sc-08"] },
    { id: "q2", q: "昼の長さが同じなら、日の入りも同じ時刻？", a: "いいえ。立春のほうが、立冬より三十分ほどあとになります。冬のあいだ、真昼が毎日少しずつ遅れたからです。", answers: ["ma-02", "ma-03"] },
    { id: "q3", q: "暖かさも、いっしょに戻っている？", a: "七つの町の平年値では、立冬のころの暖かさに戻るのは、四月の半ばから五月の初めです。", answers: ["ki-05"] },
  ],
  notes: [
    say("no-01", "昼の長さと太陽の高さは、アプリの 113 地点の 2025〜2027 年の計算です。立春と前の年の立冬の昼の差は 1 分以内、翌日までの変化は 1〜3 分ほどです。"),
    say("no-02", "日の出、日の入り、真昼は、どれも立春のほうが 30〜31 分遅くなります。真昼の遅れは冬至の日で一日に約 30 秒、真昼がいちばん遅い日は 2 月 11 日ごろです。日の出が立冬の時刻へ戻るのは、立春の 21〜39 日あとです。真昼が動くわけは、冬至の読みもの「中心がずれるわけ」にあります。地形や雲、日の出前や日の入り後の空の明るさは、入れていません。"),
    say("no-03", "平年の気温は 1991〜2020 年をならした日平均気温で、その年の実際の気温ではありません。立冬の値は 2026 年の立冬（11 月 7 日）の平年値で、戻る日は、そこへ届き、次の立冬のころまで下回らない最初の日です。日ごとの寒さには、天気や地形も関わります。"),
    say("no-04", "桜の満開の平年日は、東京 3 月 31 日、大阪 4 月 4 日、高知 3 月 30 日です。"),
    say("no-05", "貴族の日記は『中右記（ちゅうゆうき）』で、国立天文台の暦Wiki によります。江戸時代の暦に載る節分も、立春の前の日だけです。豆まきは、鬼を追う儀式「追儺（ついな）」から派生したと考えられています。八十八夜と二百十日は国立天文台の暦Wiki「雑節とは？」により、2027 年は 5 月 2 日と 9 月 1 日です。"),
    say("no-07", "しもつかれは、農林水産省「うちの郷土料理」によります。昔の暦の二月の初午は、今の暦では二月の終わりから四月の初めごろに当たります。今の暦の二月の最初の午の日は、2027 年は 2 月 8 日です。初午の日の決め方と日付は、暦の決まりからの計算です。"),
    say("no-06", "二十四節気は、古代の中国の北の方で生まれました。立春をここに置いた人の考えは、確かめられていません。暦を正す基点は、冬至でした。"),
  ],
  sources: [
    { id: "R1", name: "国立天文台 暦計算室 暦Wiki「季節はなぜ変化するのか？」", url: "https://eco.mtk.nao.ac.jp/koyomi/wiki/B5A8C0E12FB5A8C0E1A4CFA4CAA4BCCAD1B2BDA4B9A4EBA4CEA4ABA1A9.html" },
    { id: "R2", name: "国立天文台 暦計算室「令和9年（2027）暦要項 二十四節気および雑節」", url: "https://eco.mtk.nao.ac.jp/koyomi/yoko/2027/rekiyou272.html" },
    { id: "R3", name: "国立天文台 暦計算室 こよみ用語解説「二十四節気」", url: "https://eco.mtk.nao.ac.jp/koyomi/faq/24sekki.html" },
    { id: "R4", name: "気象庁「過去の気象データ検索」平年値（日ごとの値）の日平均気温（網走・札幌・東京・大阪・高知・那覇・石垣島）", url: "https://www.data.jma.go.jp/stats/etrn/index.php" },
    { id: "R5", name: "気象庁「さくらの満開日」平年値", url: "https://www.data.jma.go.jp/sakura/data/sakura004_07.html" },
    { id: "R6", name: "Inside Science（米国物理学協会）「Solstice, Shmolstice: Why the Coldest Days Are Still to Come」", url: "https://www.aip.org/inside-science/solstice-shmolstice-why-the-coldest-days-are-still-to-come" },
    { id: "R7", name: "国立天文台 暦計算室 暦Wiki「二十四節気とは？」", url: "https://eco.mtk.nao.ac.jp/koyomi/wiki/B5A8C0E12FC6F3BDBDBBCDC0E1B5A4A4C8A4CFA1A9.html" },
    { id: "R8", name: "国立国会図書館「日本の暦」二十四節気", url: "https://www.ndl.go.jp/koyomi/chapter3/s7.html" },
    { id: "R9", name: "国立天文台 暦計算室 暦Wiki「雑節とは？」", url: "https://eco.mtk.nao.ac.jp/koyomi/wiki/B5A8C0E12FBBA8C0E1A4C8A4CFA1A9.html" },
    { id: "R10", name: "College of DuPage 気象の学習ページ「Variability of incoming solar radiation: What causes the seasons?」", url: "https://weather.cod.edu/sirvatka/seasons.html" },
    { id: "R11", name: "農林水産省「うちの郷土料理」しもつかれ（栃木県）", url: "https://www.maff.go.jp/j/keikaku/syokubunka/k_ryouri/search_menu/menu/31_1_tochigi.html" },
    { id: "N5", name: "Weather Note の計算（このアプリの地点、2025〜2027 年）", url: null },
  ],
};

export const RISSHUN: Article = {
  ...ARTICLE,
  sections: ARTICLE.sections.map((s) => ({ ...s, blocks: s.blocks.map((b) => (b.k === "p" ? { ...b, s: b.s.map((x) => ({ ...x, text: keep(x.text) })) } : b)) })),
  notes: ARTICLE.notes.map((x) => ({ ...x, text: keep(x.text) })),
};
