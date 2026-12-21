// 候の話：小寒・大寒の 6 候（下書き、12/22 渡辺さん「残りのものも下書きを進めて」）。決まりは ../kouNotes.ts の頭と docs/koyomi.md 3b。
// 情景・発見・暮らしは暮らし歳時記「七十二候」の説明（12/22 WebFetch で原文を写して読んだ）の中だけで書く。
// 文化・歴史は暦Wiki「七十二候」の表（宣明暦以前・貞享暦・宝暦暦以降、12/21 WebFetch の要約）。中国の名前の言い換えは字の意味から（公開前に辞書と照らす）。
import type { KouNote } from "../kouNotes";
import {
  BEPAL_HORO,
  BOTANIC_FUKI,
  GSJ_CHIKA,
  JK_KAN,
  KOYOMI_WIKI,
  KURASHI,
  MAFF_SERI,
  SUNTORY_KIJI,
  TENKI_UO,
  WTAMU_ICE,
  YAMANASHI_TOU,
} from "./sources";

export const KOU_NOTES_KAN: Readonly<Record<string, KouNote>> = {
  芹乃栄: {
    art: {
      file: "kou-seri",
      alt: "水の張った浅い水辺に、青々とした芹の葉が群れて育つ",
      credit: "ChatGPT（AI 生成）",
    },
    head: "冬の水辺に、芹の緑",
    parts: [
      {
        stage: "情景",
        text: "芹が、盛んに育つころ。",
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
        text: "群れて生えた芹は、まるで競り合うように丈を伸ばしていきます。「せり」という名前は、その姿から付いたともいわれています。\n春の七草のひとつで、昔から日本の野にあった草です。",
        sources: [MAFF_SERI],
      },
      {
        stage: "暮らし",
        title: "七日の粥に",
        text: "一月七日には、芹を入れた七草粥を食べる習わしがあります。\n秋田の湯沢では、白く長い根まで食べる芹が育てられ、きりたんぽ鍋に欠かせない味になっています。",
        sources: [KURASHI, MAFF_SERI],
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
    head: "土の下の、泉のぬくもり",
    parts: [
      {
        stage: "情景",
        text: "地中で凍っていた泉が、動き始めるころ。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "名前の読みは「しみずあたたかをふくむ」。\n寒さの底へ向かうなか、暦は土の下の泉に、かすかなあたたかさを見ていました。",
        sources: [KURASHI],
      },
      {
        stage: "科学",
        title: "土の深くは、季節がゆっくり",
        text: "地面の温度は、深くなるほど季節の変化が小さくなります。\nさらに深いところでは、一年を通してほとんど変わらず、その土地の平均の気温に近い温度に保たれています。\n深い井戸の水には、冬にいちばん温かく、夏にいちばん冷たくなるものもあります。真冬に湧き水がぬるく感じられるのは、土の下が季節を遅らせて伝えているからです。",
        sources: [GSJ_CHIKA],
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
    head: "野に響く、雉の声",
    parts: [
      { stage: "情景", text: "雉が、鳴き始めるころ。", sources: [KURASHI] },
      {
        stage: "発見",
        text: "雄がケーンケーンと甲高い声をあげて、求愛します。\n冬の野に、春の支度の声が混じりはじめます。",
        sources: [KURASHI, SUNTORY_KIJI],
      },
      {
        stage: "科学",
        title: "声と、翼の音",
        text: "繁殖の季節になると、雄の顔は赤く、ハートのような形に目立ってきます。\n雄は胸を張って「ケン、ケーン」と二度鳴き、続けて短い翼を勢いよく打ち鳴らします。この「母衣打ち（ほろうち）」は、縄張りを示し、雌に自分の居場所を知らせるためのものとされます。見やすくなるのは、春の四月ごろです。",
        sources: [SUNTORY_KIJI, BEPAL_HORO],
      },
      {
        stage: "文化・歴史",
        title: "国の鳥、昔話の鳥",
        text: "雉は日本の国鳥で、「桃太郎」をはじめ、多くの昔話に登場します。\n「母衣」は、武士が流れ矢を防ぐために鎧の背に張った布。風を受けてはためく音に、翼の音をなぞらえた名前です。\n地震が近づくと大きな声で鳴く、とも伝わります。",
        sources: [SUNTORY_KIJI, BEPAL_HORO],
      },
    ],
    origin: { text: "中国の暦でも、ここは雉の候（野雉始雊）でした。\n字がひとつ減っただけで、同じ鳥がずっとこの場所にいます。", sources: [KOYOMI_WIKI] },
    tie: "雉",
    checked: "2026-12-22",
  },
  款冬華: {
    art: {
      file: "kou-fukinoto",
      alt: "解けかけた雪と落ち葉のあいだから顔を出す、ふきのとう",
      credit: "ChatGPT（AI 生成）",
    },
    head: "雪の間から、ふきのとう",
    parts: [
      {
        stage: "情景",
        text: "雪の下から、ふきのとうが顔を出すころ。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "名前の「款冬」は、ふきのこと。\n寒さのきわまる大寒の入口に、もう花の候が置かれています。",
        sources: [KURASHI],
      },
      {
        stage: "科学",
        title: "葉より先に、花",
        text: "ふきのとうは、ふきの花のつぼみです。花の芽を、苞（ほう）という葉が包んで守っています。\nふきの葉が地上に出てくるのは、花が終わるころ。ふきは、葉より先に花を咲かせる草です。\nふきには雌の株と雄の株があり、ひとつの株には、どちらか一方の花だけが咲きます。",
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
    head: "沢に張る、厚い氷",
    parts: [
      {
        stage: "情景",
        text: "沢に、厚い氷が張りつめるころ。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "沢に流れる水さえ凍る、厳しい冬ならではの景色です。\n名前の「腹堅」は、沢の水が奥まで固く凍ること。",
        sources: [KURASHI],
      },
      {
        stage: "科学",
        title: "氷は、上から張る",
        text: "水は冷えると重くなって沈みます。ところが、ある温度より冷えると、今度は軽くなって水面に残ります。\nそのため、沢や池の氷は水面から張り、その下には凍らない水が残ります。厚い氷の下でも、水の底はまだ水のままです。",
        sources: [WTAMU_ICE, TENKI_UO],
      },
      {
        stage: "文化・歴史",
        title: "寒の内",
        text: "小寒から節分までのおよそ一か月を「寒の内」と呼びます。\n大寒はその真ん中。寒が明ける立春の前日まで、一年でいちばん寒さの厳しい季節が続きます。",
        sources: [JK_KAN],
      },
    ],
    origin: { text: "中国の暦では、この氷の候は大寒の末候にありました。\nここは「鷙鳥厲疾」、鷹のような猛禽の候でした。\n日本の暦は氷の候を一つ前へ移し、大寒の終わりを鶏に渡しました。", sources: [KOYOMI_WIKI] },
    tie: "沢",
    checked: "2026-12-22",
  },
  鶏始乳: {
    art: {
      file: "kou-niwatori",
      alt: "藁の巣にうずくまる茶色の鶏と、そばの白い卵",
      credit: "ChatGPT（AI 生成）",
    },
    head: "春を待つ、鶏の卵",
    parts: [
      {
        stage: "情景",
        text: "鶏が鳥屋（とや）に入って、卵を産み始めるころ。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "昔の鶏は、冬のあいだ卵を産むことが少なく、春が近づくと産みはじめたといいます。\n大寒の終わりの候は、春の近さを卵で知らせています。",
        sources: [KURASHI],
      },
      {
        stage: "科学",
        title: "鶏は、日の長さを知っている",
        text: "鶏が卵を産む量は、明るい時間の長さに左右されます。\n明るい時間を短くすると、産む卵が少なくなることが、養鶏の試験でも確かめられています。\n今の養鶏場では明かりをともす時間を整え、一年中、卵が産まれるようにしています。日が長くなり始める大寒のころは、昔の鶏にとって、ちょうど春の合図でした。",
        sources: [YAMANASHI_TOU],
      },
    ],
    origin: { text: "中国の暦では、この鶏の候は大寒の初候にありました。\n日本の暦は、立春のすぐ手前へ移しています。", sources: [KOYOMI_WIKI] },
    tie: "鶏",
    checked: "2026-12-22",
  },
};
