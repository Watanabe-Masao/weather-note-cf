// 候の話：小寒・大寒の 6 候（下書き、12/22 渡辺さん「残りのものも下書きを進めて」）。決まりは ../kouNotes.ts の頭と docs/koyomi.md 3b。
// 情景・発見・暮らしは暮らし歳時記「七十二候」の説明（12/22 WebFetch で原文を写して読んだ）の中だけで書く。
// 文化・歴史は暦Wiki「七十二候」の表（宣明暦以前・貞享暦・宝暦暦以降、12/21 WebFetch の要約）。中国の名前の言い換えは字の意味から（公開前に辞書と照らす）。
import type { KouNote } from "../kouNotes";
import {
  BEPAL_HORO,
  BOTANIC_FUKI,
  KOYOMI_WIKI,
  KURASHI,
  MAFF_SERI,
  SUNTORY_KIJI,
  TENKI_UO,
  WTAMU_ICE,
  YAMANASHI_TOU,
  WORLDATLAS_ICE,
  KURASHI_SEKKI,
} from "./sources";

export const KOU_NOTES_KAN: Readonly<Record<string, KouNote>> = {
  芹乃栄: {
    art: {
      file: "kou-seri",
      alt: "水の張った浅い水辺に、青々とした芹の葉が群れて育つ",
      credit: "ChatGPT（AI 生成）",
    },
    head: "冬の水辺に、芹の緑",
    turn: "冬至に芽吹いた野の草から、水辺の芹へ。",
    parts: [
      {
        stage: "情景",
        text: "芹が、盛んに育つころ。\n冬の田の畦を、細い水が流れています。\nその水の上に、芹の葉が小さく揺れています。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "芹は、田の畦や湿地に群れて生える草です。\n冬枯れの野でも、水のあるところには、ひと足早い緑が残っています。",
        sources: [MAFF_SERI],
      },
      {
        stage: "文化・歴史",
        title: "競り合うように、伸びる草",
        text: "群れて生えた芹は、まるで競り合うように丈を伸ばしていきます。「せり」という名前は、その姿から付いたともいわれています。",
        sources: [MAFF_SERI],
      },
      {
        stage: "暮らし",
        title: "七日の粥に",
        text: "一月七日の七草粥にも、芹が入ります。",
        sources: [KURASHI],
      },
    ],
    origin: { text: "中国の暦では、ここは「雁北郷」、雁が北へ向かう候でした。\n江戸時代の貞享暦で、日本の暦は水辺の芹に替えました。", sources: [KOYOMI_WIKI] },
    tie: "芹",
    checked: "2026-12-22",
  },
  水泉動: {
    art: {
      file: "kou-shimizu",
      alt: "霜と薄い雪の残る草むらの中で、小さな泉の水がにじみ出ている",
      credit: "ChatGPT（AI 生成）",
    },
    head: "凍った土の下で、動く水",
    parts: [
      {
        stage: "情景",
        text: "地中で凍っていた泉が、動き始めるころ。\n霜で白い草むらの中で、湧き水の出る所だけが、黒く濡れています。\n冷えこんだ朝。その水の上に、かすかな湯気が立っています。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "名前の読みは「しみずあたたかをふくむ」。\n寒さの底へ向かうころに、暦は凍った地面ではなく、その下の水を見ていました。",
        sources: [KURASHI],
      },
    ],
    origin: { text: "中国の暦では、水泉動は冬至の末候にありました。\n貞享暦ではここは「風気乃行」。宝暦暦で、水泉動がこの場所に移ってきました。", sources: [KOYOMI_WIKI] },
    tie: "泉",
    checked: "2026-12-22",
  },
  雉始雊: {
    art: {
      file: "kou-kiji",
      alt: "枯れ草の野に立ち、首を上げて鳴く雄の雉",
      credit: "ChatGPT（AI 生成）",
    },
    head: "寒のうちに、春の声",
    parts: [
      {
        stage: "情景",
        text: "雉が、鳴き始めるころ。\n枯れ草の野は、まだ冬の色のままです。\nその奥から、短く鋭い声が響いて、また静かになります。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "雄が甲高い声で「ケーン」と鳴くのは、相手を呼ぶ声です。\n一年でいちばん寒いころとされる大寒は、まだこの先です。",
        sources: [KURASHI, SUNTORY_KIJI, KURASHI_SEKKI],
      },
      {
        stage: "科学",
        title: "声と、翼の音",
        text: "雄は胸を張って「ケン、ケーン」と二度鳴き、続けて短い翼を打ち鳴らします。「母衣打ち（ほろうち）」と呼ばれ、居場所を知らせるためのものとされます。\n「母衣」は、鎧の背に張った布。風を受けてはためく音に、翼の音をなぞらえた名前です。\n野で見やすくなるのは、春の四月ごろ。暦の声は、それよりずっと早く始まります。",
        sources: [BEPAL_HORO],
      },
    ],
    origin: { text: "中国の暦でも、ここは雉の候（野雉始雊）でした。", sources: [KOYOMI_WIKI] },
    tie: "雉",
    checked: "2026-12-22",
  },
  款冬華: {
    art: {
      file: "kou-fukinoto",
      alt: "解けかけた雪と落ち葉のあいだから顔を出す、ふきのとう",
      credit: "ChatGPT（AI 生成）",
    },
    head: "葉より先に、花",
    parts: [
      {
        stage: "情景",
        text: "雪の下から、ふきのとうが顔を出すころ。\n解けかけた雪を割って、淡い緑の小さな玉がのぞいています。\n玉の先に、雪どけの水がひとつぶ光っています。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "ふきのとうの中には、ふきの花の芽が入っています。\nふきの葉が地上に出てくるのは、花が終わるころ。葉を待たずに、花だけが先に顔を出します。",
        sources: [BOTANIC_FUKI, KURASHI],
      },
      {
        stage: "科学",
        title: "苞に包まれた、花の芽",
        text: "花の芽を、苞（ほう）という葉が包んで守っています。\nふきには雌の株と雄の株があり、ひとつの株には、どちらか一方の花だけが咲きます。",
        sources: [BOTANIC_FUKI],
      },
      {
        stage: "暮らし",
        title: "早春の、ほろ苦さ",
        text: "香りが強く、ほろ苦いふきのとうは、早春の味です。",
        sources: [KURASHI],
      },
    ],
    origin: { text: "中国の暦では、ここは鶏の候（鶏始乳）でした。\n貞享暦で日本の暦はふきの花に替え、鶏の候は大寒の終わりへ移しました。", sources: [KOYOMI_WIKI] },
    tie: "款冬",
    checked: "2026-12-22",
  },
  水沢腹堅: {
    art: {
      file: "kou-sawamizu",
      alt: "枯れた葦に囲まれ、一面に厚い氷の張った沢",
      credit: "ChatGPT（AI 生成）",
    },
    head: "音の消えた、冬の沢",
    turn: "土の下で動きはじめた水の上で、地上の氷は厚くなっていきます。",
    parts: [
      {
        stage: "情景",
        text: "沢に、厚い氷が張りつめるころ。\n枯れた葦の根もとが、氷に閉じこめられています。\n落ち葉が一枚、沈みかけた姿のまま、氷の中に止まっています。",
        sources: [KURASHI],
      },
      {
        stage: "科学",
        title: "氷は、上から張る",
        text: "水は冷えると重くなって沈みます。ところが、四度ほどを下回ると、今度は軽くなって水面に残ります。\nそのため、池や湖の氷は水面から張り、その下には凍らない水が残ります。\n流れる水は、上から下まで混ざるので、凍り方が違います。",
        sources: [WTAMU_ICE, TENKI_UO, WORLDATLAS_ICE],
      },
    ],
    origin: { text: "中国の暦では、この氷の候は大寒の末候にありました。ここは「鷙鳥厲疾」、鷹のような猛禽の候でした。\n日本の暦は氷の候を一つ前へ移し、大寒の終わりを鶏に渡しました。", sources: [KOYOMI_WIKI] },
    tie: "沢",
    checked: "2026-12-22",
  },
  鶏始乳: {
    art: {
      file: "kou-niwatori",
      alt: "藁の巣にうずくまる茶色の鶏と、そばの白い卵",
      credit: "ChatGPT（AI 生成）",
    },
    head: "わずかに延びた昼の、合図",
    parts: [
      {
        stage: "情景",
        text: "鶏が鳥屋（とや）に入って、卵を産み始めるころ。\n藁を敷いた小屋の隅で、鶏がじっとうずくまっています。\n立ち上がったあとに、まだ温かい卵がひとつ。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "昔の鶏は、冬のあいだ卵を産むことが少なく、春が近づくと産みはじめたといいます。\n冬至を過ぎて、昼は少しずつ延びはじめています。",
        sources: [KURASHI],
      },
      {
        stage: "科学",
        title: "鶏は、日の長さを知っている",
        text: "鶏が卵を産む量は、明るい時間の長さに左右されます。\n明るい時間を短くすると、産む卵が少なくなることが、養鶏の試験でも確かめられています。",
        sources: [YAMANASHI_TOU],
      },
    ],
    origin: { text: "中国の暦では、この鶏の候は大寒の初候にありました。\n日本の暦は、立春のすぐ手前へ移しています。", sources: [KOYOMI_WIKI] },
    tie: "鶏",
    checked: "2026-12-22",
  },
};
