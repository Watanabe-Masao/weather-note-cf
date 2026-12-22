// 候の話：立冬から大雪までの 9 候（冬至の 3 候は ../kouNotes.ts）（下書き、12/22 渡辺さん「残りの69の下書きをまずは完成させ」）。決まりは ../kouNotes.ts の頭と docs/koyomi.md 3b。
// 情景・発見・暮らしは暮らし歳時記「七十二候」の説明だけで書く（12/22 WebFetch の要約＝説明の事実の箇条書きで読んだ。原文の一字一句は写していない。公開前に原文と照らす）。
// 文化・歴史は暦Wiki「七十二候」の表（宣明暦以前・貞享暦・宝暦暦以降、12/21 WebFetch の要約）。中国の名前の言い換えは字の意味から（公開前に辞書と照らす）。
import type { KouNote } from "../kouNotes";
import {
  ENV_TACHIBANA,
  HOKUDAI_SAKE,
  HONDA_SAKE,
  JMA_KIDS_SHIMOBASHIRA,
  KOYOMI_WIKI,
  KURASHI,
  MHLW_SUISEN,
  SAME_NAME as SAME,
  TENKI_KUMA,
  WN_SAZANKA,
  ENV_KUMA,
  WN_NIJI_FUYU,
  BOTANIC_TACHIBANA,
} from "./sources";

export const KOU_NOTES_FUYU: Readonly<Record<string, KouNote>> = {
  山茶始開: {
    art: {
      file: "kou-sazanka",
      alt: "薄紅の花を開いた、山茶花の枝",
      credit: "ChatGPT（AI 生成）",
    },
    head: "花びらで散る、山茶花",
    turn: "色づいた葉が落ちるころ、冬の入口に山茶花が咲きます。",
    parts: [
      {
        stage: "情景",
        text: "山茶花が、咲き始めるころ。\n葉の濃い緑の中で、薄紅の花がいくつか開いています。\n根もとの土に、花びらが一枚落ちています。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "椿の多くは、花の頭ごと、ぽとりと落ちます。",
        sources: [KURASHI, KOYOMI_WIKI, WN_SAZANKA],
      },
      {
        stage: "科学",
        title: "ツバキの仲間",
        text: "山茶花の多くは、花びらが一枚ずつ、はらはらと散ります。\n山茶花と椿は、どちらもツバキの仲間です。\n山茶花の仲間には咲く時期の違う品種のまとまりがあり、冬のあいだは椿と花の季節が重なることもあります。",
        sources: [WN_SAZANKA],
      },
    ],
    origin: { text: "中国の暦では、ここは「水始氷」、水が凍り始める候でした。\n江戸時代の貞享暦で、日本の暦は冬の花に替えました。\n名前の読みは「つばき」。ここでは山茶花のことです。", sources: [KOYOMI_WIKI, KURASHI] },
    tie: "山茶",
    checked: "2026-12-22",
  },
  地始凍: {
    art: {
      file: "kou-shimobashira",
      alt: "霜柱の立つ、凍り始めた土",
      credit: "ChatGPT（AI 生成）",
    },
    head: "土の中の水が、柱になる",
    turn: "春に土を潤した水が、冬は土の中で凍ります。",
    parts: [
      {
        stage: "情景",
        text: "大地が、凍り始めるころ。\n朝の畑の土が、ところどころ、わずかに持ち上がっています。\n崩れたかけらの断面に、細い氷の柱が並んでいます。",
        sources: [KURASHI],
      },
      {
        stage: "科学",
        title: "霜柱ができるまで",
        text: "霜柱は、土の中の水分が凍ってできたものです。地面がとても冷えていて、土の中が湿っているとき、土の中の水は地面に近づいたところで凍っていきます。\n霜柱の高さは、土の種類や温度によって変わります。",
        sources: [JMA_KIDS_SHIMOBASHIRA],
      },
    ],
    origin: { text: SAME, sources: [KOYOMI_WIKI] },
    tie: "地",
    checked: "2026-12-22",
  },
  金盞香: {
    art: {
      file: "kou-suisen",
      alt: "白い花びらに黄色い副花冠の、水仙",
      credit: "ChatGPT（AI 生成）",
    },
    head: "金の盃に見立てた、水仙",
    turn: "山茶花に続いて、水仙が香ります。",
    parts: [
      {
        stage: "情景",
        text: "水仙が咲き、香りを放つころ。\n庭の隅へ近づくと、花より先に、香りが届きます。\n細い葉の陰で、白い花がうつむいています。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "「きんせんか」と読みますが、花のキンセンカではなく水仙のこと。\n「金盞」は金の盃。水仙の黄色い冠を、盃に見立てています。",
        sources: [KURASHI],
      },
      {
        stage: "暮らし",
        title: "ニラに似た葉",
        text: "水仙は、毒のある草です。\n葉がニラによく似ていて、取り違えて食べ、食中毒になる人が少なくありません。",
        sources: [MHLW_SUISEN],
      },
    ],
    origin: { text: "中国の暦では、ここは「野雉入大水為蜃」、雉が海に入って大蛤になるという候でした。\n貞享暦では水仙は大雪の候（水仙開）にあり、宝暦暦でここへ移りました。", sources: [KOYOMI_WIKI] },
    tie: "金盞",
    checked: "2026-12-22",
  },
  虹蔵不見: {
    art: {
      file: "kou-nijikakure",
      alt: "低い雲のたれこめる、冬の山",
      credit: "ChatGPT（AI 生成）",
    },
    head: "暦の中で、虹が隠れる",
    turn: "春に現れた虹が、暦の中で姿を隠します。",
    parts: [
      {
        stage: "情景",
        text: "虹を見かけることが、少なくなるころ。\n雨が上がったあとの空は、ただ灰色に明るくなっていきます。\n低い日差しが、濡れた屋根を一瞬だけ光らせます。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "春には、同じ空に、淡い弧がかかっていました。",
        sources: [KURASHI, KOYOMI_WIKI, WN_NIJI_FUYU],
      },
    ],
    origin: { text: `${SAME}\n隠れるのは、暦の中でのこと。この候のころに、虹が出ることもあります。`, sources: [KOYOMI_WIKI, WN_NIJI_FUYU] },
    tie: "虹",
    checked: "2026-12-22",
  },
  朔風払葉: {
    art: {
      file: "kou-kogarashi",
      alt: "北風に払われて舞う、枯れ葉",
      credit: "ChatGPT（AI 生成）",
    },
    head: "残った葉を鳴らす、風",
    parts: [
      {
        stage: "情景",
        text: "北風が、木の葉を吹き払うころ。\n枝に残った葉が、かさかさと鳴っては、ちぎれて飛んでいきます。\n道の端に、落ち葉が吹き寄せられて重なっています。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "葉のなくなった枝は、もう鳴りません。",
        sources: [KURASHI],
      },
    ],
    origin: { text: "中国の暦では、ここは「天気上騰地気下降」、天の気が昇り地の気が降りる候でした。\n貞享暦では「樹葉咸落」、葉がみな落ちる候。宝暦暦で、葉を払う北風の候になりました。\n「朔風」は北の風のこと。木枯らしをさします。", sources: [KOYOMI_WIKI, KURASHI] },
    tie: "風",
    checked: "2026-12-22",
  },
  橘始黄: {
    art: {
      file: "kou-tachibana",
      alt: "黄色く色づいた、橘の実",
      credit: "ChatGPT（AI 生成）",
    },
    head: "冬にも葉を茂らせる、橘",
    turn: "冬の花のあと、庭の橘の実が色づきます。",
    parts: [
      {
        stage: "情景",
        text: "橘の実が、黄色く色づき始めるころ。\n葉に隠れて、実がひとつ、もう黄色くなっています。\n隣の実は、まだ葉と同じ色です。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "橘は、寒い季節にも葉を茂らせ、よく実をつけます。\nその姿から、長寿のしるしのめでたい木として伝えられてきました。",
        sources: [ENV_TACHIBANA],
      },
      {
        stage: "文化・歴史",
        title: "右近の橘",
        text: "橘は、静岡から西の、暖かい海沿いに自生するミカンの仲間です。台湾や済州島にも分布しています。\n京都御所の紫宸殿には「右近の橘」が植えられています。",
        sources: [BOTANIC_TACHIBANA, ENV_TACHIBANA],
      },
    ],
    origin: { text: "中国の暦では、ここは「閉塞而成冬」、冬になる候でした。\n日本の暦はこの冬の候を次の大雪へ移し、ここに橘を置きました。", sources: [KOYOMI_WIKI] },
    tie: "橘",
    checked: "2026-12-22",
  },
  閉塞成冬: {
    art: {
      file: "kou-fuyuzora",
      alt: "雪の野と、重い雲に閉ざされた冬の山",
      credit: "ChatGPT（AI 生成）",
    },
    head: "昼の、雪の野",
    turn: "葉を払った北風のあと、空が閉ざされて冬になります。",
    parts: [
      {
        stage: "情景",
        text: "空が閉ざされ、真冬になるころ。\n低い雲が、山の背にふれています。\n昼の雪の野に、影がひとつも落ちていません。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "日は、雲の上を渡っています。",
        sources: [KURASHI, KOYOMI_WIKI],
      },
    ],
    origin: { text: "中国の暦では、ここは「鶡鳥不鳴」、鳥が鳴かなくなる候でした。", sources: [KOYOMI_WIKI] },
    tie: "冬",
    checked: "2026-12-22",
  },
  熊蟄穴: {
    art: {
      file: "kou-kuma",
      alt: "うすく雪をかぶった岩のすき間に、小さな穴の口がのぞく",
      credit: "ChatGPT（AI 生成）",
    },
    head: "眠りの穴で、生まれる子",
    turn: "暦の冬には、大鹿の角の候と、熊の冬ごもりの候があります。",
    parts: [
      {
        stage: "情景",
        text: "熊が、穴にこもって冬ごもりするころ。\n雪の積もりはじめた斜面は、まだ誰にも踏まれていません。\nその途中に、暗い口がひとつ、のぞいています。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "中の熊は、春まで出てきません。",
        sources: [KURASHI, ENV_KUMA],
      },
      {
        stage: "科学",
        title: "冬ごもりの中で、子を産む",
        text: "冬ごもりをする熊は、秋のうちに多くを食べて、冬に備えます。\n子を宿した母熊は、冬ごもりの穴の中で子を産みます。年が明けた、一月の下旬から二月の上旬ごろとされます。\nその時期の母熊には近寄れないため、穴の中の子育ての様子には、まだよく分かっていないこともあるといわれます。",
        sources: [ENV_KUMA, TENKI_KUMA, KURASHI],
      },
    ],
    origin: { text: "中国の暦では、ここは「虎始交」、虎の候でした。日本に伝わった暦では、「武始交」と書かれています。\n江戸時代の貞享暦で、日本の暦は熊に替えました。", sources: [KOYOMI_WIKI] },
    tie: "熊",
    checked: "2026-12-22",
  },
  鱖魚群: {
    art: {
      file: "kou-sake",
      alt: "雪の残る川の瀬を上る、鮭の群れ",
      credit: "ChatGPT（AI 生成）",
    },
    head: "北の川を上る、鮭の群れ",
    turn: "北の川には、海で育った鮭が帰ってきます。暦は、もうすぐ冬至へ戻ります。",
    parts: [
      {
        stage: "情景",
        text: "鮭が群がって、川を上るころ。\n岸の石に雪の積もった川の瀬で、水面が大きくうねっています。\n背びれを水の上に出しながら、鮭が上流へ進んでいきます。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "海から、生まれた川へ帰ってきました。",
        sources: [KURASHI, HONDA_SAKE],
      },
      {
        stage: "科学",
        title: "生まれた川のにおい",
        text: "鮭が上るのは、おもに北の川。日本海側では九州の北、太平洋側では利根川のあたりまでです。\n秋、海から帰ってくるシロザケの親は、およそ九割の精度で、生まれた川を選ぶといわれています。海へ出た鮭の九割が帰る、ということではありません。\n川ごとのにおいを嗅ぎ分けて帰る、という考えが、長く調べられてきました。",
        sources: [HOKUDAI_SAKE, HONDA_SAKE],
      },
    ],
    origin: { text: "中国の暦では、ここは「茘挺出」の候でした。\n貞享暦では水仙の候、宝暦暦で鮭の候になりました。\n名前の「鱖魚」は、ここでは鮭のことです。", sources: [KOYOMI_WIKI, KURASHI] },
    tie: "鱖",
    checked: "2026-12-22",
  },
};
