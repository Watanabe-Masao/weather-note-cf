// 候の話：立冬から大雪までの 9 候（冬至の 3 候は ../kouNotes.ts）（下書き、12/22 渡辺さん「残りの69の下書きをまずは完成させ」）。決まりは ../kouNotes.ts の頭と docs/koyomi.md 3b。
// 情景・発見・暮らしは暮らし歳時記「七十二候」の説明だけで書く（12/22 WebFetch の要約＝説明の事実の箇条書きで読んだ。原文の一字一句は写していない。公開前に原文と照らす）。
// 文化・歴史は暦Wiki「七十二候」の表（宣明暦以前・貞享暦・宝暦暦以降、12/21 WebFetch の要約）。中国の名前の言い換えは字の意味から（公開前に辞書と照らす）。
import type { KouNote } from "../kouNotes";
import {
  ENV_TACHIBANA,
  HOKUDAI_SAKE,
  HONDA_SAKE,
  JMA_FUKUOKA_NIJI,
  JMA_KIDS_FUYU,
  JMA_KIDS_SHIMOBASHIRA,
  JMA_KOGARASHI,
  KOYOMI_WIKI,
  KURASHI,
  MHLW_SUISEN,
  SAME_NAME as SAME,
  TENKI_KUMA,
  WN_SAZANKA,
} from "./sources";

export const KOU_NOTES_FUYU: Readonly<Record<string, KouNote>> = {
  山茶始開: {
    art: {
      file: "kou-sazanka",
      alt: "薄紅の花を開いた、山茶花の枝",
      credit: "ChatGPT（AI 生成）",
    },
    head: "冬の入口に、山茶花",
    parts: [
      { stage: "情景", text: "山茶花が、咲き始めるころ。", sources: [KURASHI] },
      {
        stage: "発見",
        text: "名前の読みは「つばき」。ここでは山茶花のことです。\n椿と混同されがちですが、先に咲くのは山茶花。",
        sources: [KURASHI, KOYOMI_WIKI],
      },
      {
        stage: "科学",
        title: "花びらで散るか、花ごと落ちるか",
        text: "山茶花と椿は、どちらもツバキの仲間です。花の季節に見分けやすいのは、花の終わり方。椿は花の頭ごとぽとりと落ち、山茶花は花びらが一枚ずつはらはらと散ります。\n山茶花の花びらは平たく薄く、香りがあります。ただ、山茶花の仲間には咲く時期の違う品種のまとまりがあり、冬のあいだは椿と花の季節が重なることもあります。",
        sources: [WN_SAZANKA],
      },
    ],
    origin: { text: "中国の暦では、ここは「水始氷」、水が凍り始める候でした。\n江戸時代の貞享暦で、日本の暦は冬の花に替えました。", sources: [KOYOMI_WIKI] },
    tie: "山茶",
    checked: "2026-12-22",
  },
  地始凍: {
    art: {
      file: "kou-shimobashira",
      alt: "霜柱の立つ、凍り始めた土",
      credit: "ChatGPT（AI 生成）",
    },
    head: "凍りはじめる、大地",
    parts: [
      { stage: "情景", text: "大地が、凍り始めるころ。", sources: [KURASHI] },
      {
        stage: "科学",
        title: "土の中の水が、柱になる",
        text: "霜柱は、土の中の水分が凍ってできたものです。地面がとても冷えていて、土の中が湿っているとき、土の中の水は地面に近づいたところで凍っていきます。\n霜柱の高さは、土の種類や温度によって変わります。",
        sources: [JMA_KIDS_SHIMOBASHIRA],
      },
      { stage: "暮らし", text: "霜柱を踏む季節です。", sources: [KURASHI] },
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
    parts: [
      {
        stage: "情景",
        text: "水仙が咲き、香りを放つころ。",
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
        text: "水仙は、葉がニラによく似ています。間違えて食べ、食中毒になる人が少なくありません。食べられる草か迷ったら、食べないこと。水仙は、香りと花を楽しむ草です。",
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
    head: "虹の、見えない季節へ",
    parts: [
      {
        stage: "情景",
        text: "虹を見かけることが、少なくなるころ。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "「蔵」には、潜むという意味があります。\n春の清明に「虹始見」で現れた虹が、ここで隠れます。",
        sources: [KURASHI, KOYOMI_WIKI],
      },
      {
        stage: "科学",
        title: "冬の虹の、条件",
        text: "冬にも、虹は現れます。虹に要るのは、背中から差す日の光と、空に浮かぶ水のつぶ。その二つがそろえば、季節を問いません。\n冬の太平洋側では、山を越えて吹き下りる乾いた風で、晴れて乾いた日が多くなります。日本海側では、雨や雪の日が多くなります。虹に出会えるかどうかは、土地ごとの冬の空模様によっても変わります。",
        sources: [JMA_FUKUOKA_NIJI, JMA_KIDS_FUYU],
      },
    ],
    origin: { text: SAME, sources: [KOYOMI_WIKI] },
    tie: "虹",
    checked: "2026-12-22",
  },
  朔風払葉: {
    art: {
      file: "kou-kogarashi",
      alt: "北風に払われて舞う、枯れ葉",
      credit: "ChatGPT（AI 生成）",
    },
    head: "木の葉を払う、北の風",
    parts: [
      {
        stage: "情景",
        text: "北風が、木の葉を吹き払うころ。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "「朔風」は北の風のこと。木枯らしをさします。",
        sources: [KURASHI],
      },
      {
        stage: "科学",
        title: "木枯らし一号の決まり",
        text: "東京の「木枯らし一号」には、気象庁の決まりがあります。十月半ばから十一月末までのあいだで、西高東低の冬型の気圧配置となって季節風が吹くこと。東京の風向きが西北西から北で、最大風速がおよそ毎秒八メートル以上であること。\n冬の入口を告げる北風は、この決まりのもとで、その年はじめての一回が数えられます。",
        sources: [JMA_KOGARASHI],
      },
    ],
    origin: { text: "中国の暦では、ここは「天気上騰地気下降」、天の気が昇り地の気が降りる候でした。\n貞享暦では「樹葉咸落」、葉がみな落ちる候。宝暦暦で、葉を払う北風の候になりました。", sources: [KOYOMI_WIKI] },
    tie: "風",
    checked: "2026-12-22",
  },
  橘始黄: {
    art: {
      file: "kou-tachibana",
      alt: "黄色く色づいた、橘の実",
      credit: "ChatGPT（AI 生成）",
    },
    head: "冬へ向かう庭に、黄色い実",
    parts: [
      {
        stage: "情景",
        text: "橘の実が、黄色く色づき始めるころ。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "橘は、永遠の象徴とされてきました。",
        sources: [KURASHI],
      },
      {
        stage: "文化・歴史",
        title: "右近の橘",
        text: "橘は、和歌山から九州の海に近い山地に自生する、日本固有のミカンの仲間です。\n京都御所の紫宸殿には「右近の橘」が植えられています。寒い季節にも葉を茂らせ、よく実をつける姿から、長寿のしるしのめでたい木として伝えられてきました。",
        sources: [ENV_TACHIBANA],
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
    head: "空が閉ざされ、冬になる",
    parts: [
      {
        stage: "情景",
        text: "空が閉ざされ、真冬になるころ。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "読みは「そらさむくふゆとなる」。\n閉ざされた空、という言い方で、冬の重さを書いています。",
        sources: [KURASHI, KOYOMI_WIKI],
      },
      {
        stage: "科学",
        title: "日本海を渡る風",
        text: "冬になると、シベリアや中国大陸から、乾いた非常に冷たい北西の風が吹きます。この冷たい空気は、比較的暖かい日本海を渡るあいだに、海から熱と水蒸気を受け取ります。空気が上へのぼって雲が育ち、雪を降らせる雲になります。\n雪雲は高い山にぶつかって、日本海側の山沿いに多くの雪を降らせます。山を越えて吹き下りるころには、風はすっかり乾き、太平洋側は晴れて乾いた冬になります。同じ季節風が、山を境に、違う冬の景色をつくっています。",
        sources: [JMA_KIDS_FUYU],
      },
    ],
    origin: { text: "中国の暦では、ここは「鶡鳥不鳴」、鳥が鳴かなくなる候でした。", sources: [KOYOMI_WIKI] },
    tie: "冬",
    checked: "2026-12-22",
  },
  熊蟄穴: {
    art: {
      file: "kou-kuma",
      alt: "雪の岩穴で冬ごもりする熊",
      credit: "ChatGPT（AI 生成）",
    },
    head: "穴にこもる、熊の冬",
    parts: [
      {
        stage: "情景",
        text: "熊が、穴にこもって冬ごもりするころ。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "冬ごもりの間は何も食べずに過ごすため、熊は秋に食いだめをします。",
        sources: [KURASHI],
      },
      {
        stage: "科学",
        title: "冬ごもりの中で、子を産む",
        text: "熊は、自分で穴を掘ることもあれば、ちょうどよい穴を見つけてこもることもあります。\n母熊は冬ごもりの間に子を産み、その数は一、二頭ほどとされます。それから春まで何か月も、飲まず食わずのまま乳を与えるといわれます。熊の種類や一頭一頭によっても違い、母熊には近寄れないため、穴の中の子育ての様子は、まだよく分かっていません。",
        sources: [TENKI_KUMA],
      },
    ],
    origin: { text: "中国の暦では、ここは「虎始交」、虎の候でした。\n江戸時代の貞享暦で、日本の暦は熊に替えました。", sources: [KOYOMI_WIKI] },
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
    parts: [
      {
        stage: "情景",
        text: "鮭が群がって、川を上るころ。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "名前の「鱖魚」は、ここでは鮭のこと。\n川で生まれた鮭は海を回遊し、生まれた川へ帰ってきます。\n鮭が上るのは北の川。日本海側では九州の北、太平洋側では利根川のあたりまでです。",
        sources: [KURASHI, HONDA_SAKE],
      },
      {
        stage: "科学",
        title: "生まれた川のにおい",
        text: "秋、親になったシロザケは、生まれた川へ高い割合で帰ってきます。その割合を、およそ九割とする研究もあります。\n川ごとのにおいを嗅ぎ分けて帰る、という考え（嗅覚仮説）は、一九五〇年代にアメリカで唱えられました。広い北の海から北海道へ向かう道すじも、調べられてきています。",
        sources: [HOKUDAI_SAKE],
      },
    ],
    origin: { text: "中国の暦では、ここは「茘挺出」の候でした。\n貞享暦では水仙の候、宝暦暦で鮭の候になりました。", sources: [KOYOMI_WIKI] },
    tie: "鱖",
    checked: "2026-12-22",
  },
};
