// 候の話：立春から穀雨までの候（下書き、12/22 渡辺さん「残りのものも下書きを進めて」）。立春・雨水・啓蟄は暮らし歳時記の説明の原文を写して読み、春分・清明・穀雨は要約で読んだ（natsu.ts の頭と同じ）。
// 決まりと資料の読み方は kan.ts の頭と同じ（情景・発見・暮らし＝暮らし歳時記、文化・歴史＝暦Wiki の表）。
import type { KouNote } from "../kouNotes";
import {
  BR_MAGAN,
  HONDA_FUYUME,
  IMIDAS_KEICHITSU,
  KOYOMI_WIKI,
  KURASHI,
  NAGOYA_MOMO,
  NDL_BOTAN,
  SAME_NAME as SAME,
  SHIMANE_MONSHIRO,
  SUNTORY_SUZUME,
  SUNTORY_UGUISU,
  TENKI_UO,
  TENKI_YOSHI,
  WN_BOTAN,
  WN_TSUBAME,
  YAMATOUTA_MICHIZANE,
  WN_MUSHIDASHI,
} from "./sources";

export const KOU_NOTES_HARU: Readonly<Record<string, KouNote>> = {
  東風解凍: {
    art: {
      file: "kou-kochi",
      alt: "岸の氷が縁から解け、水面に小さな波紋の広がる流れ",
      credit: "ChatGPT（AI 生成）",
    },
    head: "氷をほどく、春の風",
    turn: "張りつめた氷を、春の風がゆるめはじめます。",
    parts: [
      {
        stage: "情景",
        text: "春の風が、川や湖の氷を解かし始めるころ。\n岸に張った氷の縁が、丸くなっています。\n風が渡ると、その先の水に、小さなさざ波が立ちます。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "「東風」は「こち」とも読み、春風を表す言葉です。\n暦の上の春は、風から始まります。",
        sources: [KURASHI],
      },
      {
        stage: "文化・歴史",
        title: "東風吹かば",
        text: "東風は、春を運ぶ風として歌にも詠まれてきました。\n［歌］\n都を離れて遠くへ移されるとき、家の梅の花を見て詠んだと伝わる歌です。東の風が吹いたら、香りを届けておくれ。主がいなくても、春を忘れずに咲いておくれ、と。",
        verse: { lines: ["こちふかば", "匂ひおこせよ", "梅の花", "あるじなしとて", "春をわするな"], by: "菅原道真（拾遺和歌集）" },
        sources: [YAMATOUTA_MICHIZANE],
      },
    ],
    origin: { text: SAME, sources: [KOYOMI_WIKI] },
    tie: "東風",
    checked: "2026-12-22",
  },
  黄鶯睍睆: {
    art: {
      file: "kou-uguisu",
      alt: "芽のふくらみかけた枝にとまって鳴く鶯",
      credit: "ChatGPT（AI 生成）",
    },
    head: "姿より先に、声が届く",
    turn: "寒のうちの雉の声から、山里の鶯の声へ。",
    parts: [
      {
        stage: "情景",
        text: "山里で、鶯が鳴き始めるころ。\nまだ芽の固い枝のあたりから、声が聞こえてきます。\n節回しはまだ少しぎこちなく、途中で切れます。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "枝を見上げても、姿はありません。\nもう一度、同じあたりから声がします。",
        sources: [SUNTORY_UGUISU, KURASHI],
      },
      {
        stage: "科学",
        title: "冬は、チャッ、チャッ",
        text: "鶯は、やぶの中にいることの多い鳥です。声ははっきり聞こえても、姿はなかなか見えません。\n「ホーホケキョ」は、春のさえずり。ホーは吸う息、ホケキョは吐く息です。\n秋や冬、平地へ下りてきた鶯は「チャッ、チャッ」と短く鳴きます。同じ鳥の声が、春に変わります。",
        sources: [SUNTORY_UGUISU],
      },
    ],
    origin: { text: "中国の暦では、ここは「蟄虫始振」、冬ごもりの虫が動き始める候でした。\n貞享暦では「梅花乃芳」、梅の花が香る候に。宝暦暦で、今の鶯の候になりました。\n鶯は、春を告げる鳥、「春告鳥（はるつげどり）」とも呼ばれます。", sources: [KOYOMI_WIKI, KURASHI] },
    tie: "鶯",
    checked: "2026-12-22",
  },
  魚上氷: {
    art: {
      file: "kou-uo",
      alt: "割れた氷のあいだの水に、魚の姿が見える流れ",
      credit: "ChatGPT（AI 生成）",
    },
    head: "薄くなった氷の、すき間",
    turn: "大寒に厚く張った氷が、薄くなって割れはじめます。",
    parts: [
      {
        stage: "情景",
        text: "水がぬるみ、割れた氷の間から魚が跳ねるころ。\n薄くなった氷のすき間に、黒い水がのぞいています。\nその水の中で、ときおり魚の背が光ります。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "春先の、薄く張る氷を「薄氷」と呼びます。\n凍っては解ける、その行き来が春の入口です。",
        sources: [KURASHI],
      },
      {
        stage: "科学",
        title: "氷の下の冬ごし",
        text: "池のフナなどは、冬のあいだ体の働きを落とし、ほとんど餌を食べずに、水の深いところでじっと過ごします。\n水がぬるみはじめると、深いところから浅いところへ、餌を探して動き出します。",
        sources: [TENKI_UO],
      },
    ],
    origin: { text: SAME, sources: [KOYOMI_WIKI] },
    tie: "氷",
    checked: "2026-12-22",
  },
  土脉潤起: {
    art: {
      file: "kou-tsuchi",
      alt: "雨にしっとり濡れた黒い土と、芽吹き始めた草",
      credit: "ChatGPT（AI 生成）",
    },
    head: "土にしみる、春の水",
    turn: "氷から、雨へ。姿を変えた水が、土にしみていきます。",
    parts: [
      {
        stage: "情景",
        text: "雪がしっとりとした春の雨に変わり、大地が潤い始めるころ。\n霜で白かった畑の土が、雨のあと、黒く湿った色に変わっています。\n歩いたあとに、足跡がやわらかく残ります。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "土の中を、水が脈のようにめぐりはじめます。",
        sources: [KURASHI],
      },
    ],
    origin: { text: "中国の暦では、ここは「獺祭魚」、獺（かわうそ）と魚の候でした。\n江戸時代の貞享暦で、日本の暦は土の潤いに替えました。\n「脉」は「脈」の俗字です。", sources: [KOYOMI_WIKI, KURASHI] },
    tie: "土",
    checked: "2026-12-22",
  },
  霞始靆: {
    art: {
      file: "kou-kasumi",
      alt: "春霞にかすむ遠くの山並みと、手前の芽吹く枝",
      credit: "ChatGPT（AI 生成）",
    },
    head: "輪郭のほどける、遠い山",
    parts: [
      {
        stage: "情景",
        text: "春霞が、たなびき始めるころ。\n昨日までくっきりしていた尾根が、今日は空にとけています。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "夜には、月の輪郭もほどけます。\n「朧月（おぼろづき）」と呼ばれます。",
        sources: [KURASHI],
      },
    ],
    origin: { text: "中国の暦では、ここは「鴻雁来」（「鴻雁北」とも）、雁の候でした。鴻雁来の名前は今、秋の寒露の候に残っています。\n貞享暦では「霞彩碧空」。宝暦暦で、今の名前になりました。", sources: [KOYOMI_WIKI] },
    tie: "霞",
    checked: "2026-12-22",
  },
  草木萌動: {
    art: {
      file: "kou-somoku",
      alt: "枯れ葉の間から伸びる若い草と、芽のふくらむ枝",
      credit: "ChatGPT（AI 生成）",
    },
    head: "枯れ枝に見えた、枝の先",
    turn: "水辺の芹から、野の草木へ。芽吹きが、あちこちで始まります。",
    parts: [
      {
        stage: "情景",
        text: "草木が、芽吹き始めるころ。\n枝の先の芽が、少しふくらんでいます。\n重なった皮のすき間から、淡い緑がのぞいています。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "この芽は、去年の夏から秋のあいだに、もうできていました。",
        sources: [HONDA_FUYUME],
      },
      {
        stage: "科学",
        title: "枝の先の、冬芽",
        text: "落葉樹の多くは、夏から秋のうちに次の春の芽をつくり、そのまま冬を越します。\n冬の枝の先にあるこの芽を、「冬芽」と呼びます。",
        sources: [HONDA_FUYUME],
      },
    ],
    origin: { text: "中国の暦のころから、名前は変わっていません。", sources: [KOYOMI_WIKI] },
    tie: "萌",
    checked: "2026-12-22",
  },
  蟄虫啓戸: {
    art: {
      file: "kou-sugomori",
      alt: "土の穴から這い出してくる虫と、すみれの咲く地面",
      credit: "ChatGPT（AI 生成）",
    },
    head: "土の戸が、ひらく",
    parts: [
      {
        stage: "情景",
        text: "冬ごもりの虫が、戸をひらいて出てくるころ。\n日だまりの土の上に、小さな穴がいくつも開いています。\nそのひとつから、虫が一匹、土をつけた体を半分だけ出しています。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "冬のあいだは、この土の下にこもっていました。",
        sources: [IMIDAS_KEICHITSU],
      },
    ],
    origin: { text: "中国の暦では、ここは「桃始華」、桃の花が咲き始める候でした。\n貞享暦でここは虫の候になり、桃は春分の終わりに桜と一つの候に並びました。宝暦暦で、桃は次の候（桃始笑）に置かれました。\n「蟄」は、冬のあいだ土の中にこもっている虫のこと。「啓」は、ひらくこと。", sources: [KOYOMI_WIKI, IMIDAS_KEICHITSU] },
    tie: "戸",
    checked: "2026-12-22",
  },
  桃始笑: {
    art: {
      file: "kou-momo",
      alt: "つぼみの多い枝に、ひとつ咲いた桃の花",
      credit: "ChatGPT（AI 生成）",
    },
    head: "花が咲くことを、笑うと書く",
    turn: "雪間のふきのとうのあと、桃の花がほころびます。",
    parts: [
      {
        stage: "情景",
        text: "桃の花が、咲き始めるころ。\nつぼみばかりの枝に、ひとつだけ、ほどけた花があります。\n隣のつぼみの先にも、もう色がのぞいています。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "名前では、花が咲くことを「笑う」と書きます。\n春の山を「山笑う」と言うのも、同じ見立てです。",
        sources: [KURASHI],
      },
      {
        stage: "文化・歴史",
        title: "邪気を払う花",
        text: "桃は古代の中国から、邪気を払う木として大切にされてきました。\n三月三日の節句は、「桃の節句」とも呼ばれます。",
        sources: [NAGOYA_MOMO],
      },
    ],
    origin: { text: "中国の暦では、ここは「倉庚鳴」、鳥が鳴く候でした。貞享暦では「寒雨間熟」。宝暦暦で、ここが桃の候になりました。", sources: [KOYOMI_WIKI] },
    tie: "笑",
    checked: "2026-12-22",
  },
  菜虫化蝶: {
    art: {
      file: "kou-monshiro",
      alt: "菜の花にとまる紋白蝶",
      credit: "ChatGPT（AI 生成）",
    },
    head: "冬を越した、さなぎから",
    turn: "土の戸をひらいた虫のあと、畑では青虫が蝶になります。",
    parts: [
      {
        stage: "情景",
        text: "青虫が、紋白蝶になるころ。\n菜の花の畑の上を、白い蝶が低く、ふらふらと飛んでいます。\nその一匹が花にとまり、翅を閉じて、花といっしょに揺れています。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "春いちばんに飛ぶ紋白蝶は、冬を越したさなぎから生まれた蝶です。\nさなぎがいるのは、畑のまわりの堀や壁、石垣など、植物から離れた場所が多いといいます。",
        sources: [SHIMANE_MONSHIRO],
      },
      {
        stage: "科学",
        title: "菜を食べる、青虫",
        text: "「菜虫」は、菜を食べる青虫のこと。\n青虫は、キャベツや白菜、大根など、アブラナ科の野菜の葉を食べて育ちます。",
        sources: [KURASHI, SHIMANE_MONSHIRO],
      },
    ],
    origin: { text: "中国の暦では、ここは「鷹化為鳩」、鷹が鳩になるという候でした。\n貞享暦で、日本の暦は畑の青虫が蝶になる姿に替えました。", sources: [KOYOMI_WIKI] },
    tie: "蝶",
    checked: "2026-12-22",
  },
  雀始巣: {
    art: {
      file: "kou-suzume",
      alt: "枯れ草をくわえて巣の材料を運ぶ雀",
      credit: "ChatGPT（AI 生成）",
    },
    head: "瓦の下の、小さな巣",
    turn: "卵を産みはじめた鶏のあと、雀は巣を作りはじめます。",
    parts: [
      {
        stage: "情景",
        text: "雀が、巣を作り始めるころ。\n枯れ草や羽毛をくわえた雀が、屋根の下を何度も行き来しています。\n瓦のすき間から、細い草の端がはみ出しています。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "その下の部屋には、人が暮らしています。",
        sources: [SUNTORY_SUZUME],
      },
      {
        stage: "科学",
        title: "人の家の、すぐそばで",
        text: "雀は、家のすき間や木のうろに巣を作ります。\n屋根瓦の下も、そのひとつです。",
        sources: [SUNTORY_SUZUME],
      },
    ],
    origin: { text: "中国の暦では、ここは「玄鳥至」、燕が来る候でした。\n日本の暦は燕を次の清明へ移し、ここを雀にしました。", sources: [KOYOMI_WIKI] },
    tie: "雀",
    checked: "2026-12-22",
  },
  桜始開: {
    art: {
      file: "kou-sakura",
      alt: "つぼみの間に、咲き始めた桜の花",
      credit: "ChatGPT（AI 生成）",
    },
    head: "桜の名前を持つ、ただ一つの候",
    turn: "桃に続いて、桜が咲きはじめます。",
    parts: [
      {
        stage: "情景",
        text: "桜が、咲き始めるころ。\nまだ枝の色が目立つ木に、白い花がぽつぽつと散らばっています。\n遠くから見ると、梢のあたりが、うっすらと霞んで見えます。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "今の七十二候で、桜の名前を持つのはこの候だけです。",
        sources: [KOYOMI_WIKI],
      },
    ],
    origin: { text: "中国の暦でも、江戸時代の貞享暦でも、ここは雷の候（雷乃発声）でした。\n宝暦暦で桜をここへ、雷を次の候へ移しました。\n貞享暦の桜は、桃と一つの候に並んでいました（桜始開桃始笑）。", sources: [KOYOMI_WIKI] },
    tie: "桜",
    checked: "2026-12-22",
  },
  雷乃発声: {
    art: {
      file: "kou-kaminari",
      alt: "遠くの山の上の雨雲に光る、春の雷",
      credit: "ChatGPT（AI 生成）",
    },
    head: "遠くに聞く、春の雷",
    turn: "春の霞の向こうで、雷が鳴りはじめます。",
    parts: [
      { stage: "情景", text: "雷が、鳴り始めるころ。\n遠くの山の上に、暗い雲がかかっています。\n一度だけ光って、しばらくしてから、低い音が転がってきます。", sources: [KURASHI] },
      {
        stage: "発見",
        text: "春の雷は、「虫出しの雷」とも呼ばれます。\n土の戸は、啓蟄にもうひらいています。",
        sources: [KURASHI, KOYOMI_WIKI, WN_MUSHIDASHI],
      },
    ],
    origin: { text: "中国の暦では、ここは「始電」、稲妻が光り始める候でした。\n宝暦暦で、一つ前にあった雷の声の候をここへ移しています。", sources: [KOYOMI_WIKI] },
    tie: "雷",
    checked: "2026-12-22",
  },
  玄鳥至: {
    art: {
      file: "kou-tsubame",
      alt: "春の空を飛ぶ燕と、花の咲く枝",
      credit: "ChatGPT（AI 生成）",
    },
    head: "人の出入りの多い、軒下に",
    turn: "雀が巣を作るころ、南の国から燕が渡ってきます。",
    parts: [
      {
        stage: "情景",
        text: "燕が、南の国から渡ってくるころ。\n去年の巣の残る軒下を、燕が何度も出入りしています。\n巣のふちに、新しい泥が、濡れた色で乗っています。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "去年の巣を、直して使っています。",
        sources: [KURASHI, WN_TSUBAME],
      },
      {
        stage: "科学",
        title: "人のそばを、選ぶわけ",
        text: "燕は、泥とわらを重ねた巣を、軒下や店先に作ります。\n人の出入りの多い場所を選ぶのは、カラスが近寄りにくいからだと考えられています。\n新しく作るより、前の年の巣を直して使うことも多いといいます。",
        sources: [WN_TSUBAME],
      },
    ],
    origin: { text: "中国の暦では、ここは「桐始華」、桐の花が咲き始める候でした。\n燕の候はもともと春分の初めにあり、日本の暦が一つ節気を遅らせてここへ置きました。\n「玄鳥」は、燕の別の名前です。", sources: [KOYOMI_WIKI, KURASHI] },
    tie: "玄鳥",
    checked: "2026-12-22",
  },
  鴻雁北: {
    art: {
      file: "kou-gan",
      alt: "列になって北の空へ飛んでいく雁",
      credit: "ChatGPT（AI 生成）",
    },
    head: "沼から沼へ、乗り継いで",
    turn: "燕が来るころ、冬を越した雁は北へ帰っていきます。",
    parts: [
      {
        stage: "情景",
        text: "雁が、北へ帰っていくころ。\nよく晴れた空を、雁の列が北へ遠ざかっていきます。\n姿が見えなくなってからも、声が少し残っています。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "次に降りるのは、もっと北の沼です。",
        sources: [BR_MAGAN],
      },
      {
        stage: "科学",
        title: "北へ、乗り継いで",
        text: "日本で冬を越すマガンの多くは、宮城県の北部に集まります。\n衛星で追いかけた雁は、秋田の八郎潟や北海道の宮島沼などに立ち寄りながら北へ進み、カムチャツカ半島へ渡りました。\n行き着いた先は、ロシアの、ベーリング海に面した湿原でした。",
        sources: [BR_MAGAN],
      },
    ],
    origin: { text: "中国の暦では、ここは「田鼠化為鴽」、野ねずみが鳥になるという候でした。\n中国の暦の雁は、もっと早い小寒のころに北へ向かっていました（雁北郷）。", sources: [KOYOMI_WIKI] },
    tie: "雁",
    checked: "2026-12-22",
  },
  虹始見: {
    art: {
      file: "kou-niji",
      alt: "雨上がりの田と山の上にかかる、淡い虹",
      credit: "ChatGPT（AI 生成）",
    },
    head: "春の虹は、淡い",
    turn: "雷の鳴る季節になって、雨上がりに虹が見えはじめます。",
    parts: [
      {
        stage: "情景",
        text: "雨上がりに、虹が見え始めるころ。\nにわか雨が通りすぎたあとの空に、淡い弧がかかっています。\n見ているうちに、端のほうから薄れていきます。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "春の虹は淡く、消えやすいものとされます。\n季節が進むにつれ、少しずつ、はっきり見えるようになるといいます。",
        sources: [KURASHI],
      },
    ],
    origin: { text: SAME, sources: [KOYOMI_WIKI] },
    tie: "虹",
    checked: "2026-12-22",
  },
  葭始生: {
    art: {
      file: "kou-yoshi",
      alt: "春の水辺に、細く伸び始めた葭の若い芽",
      credit: "ChatGPT（AI 生成）",
    },
    head: "枯れた葭の、足もと",
    turn: "野の芽吹きは、水辺へ。水の中から、葭の芽が出てきます。",
    parts: [
      {
        stage: "情景",
        text: "水辺の葭（あし）が、芽吹き始めるころ。\n枯れた去年の葭が、まだ立ったまま残っています。\nその足もとの水から、筆の穂のようにとがった先が、いくつも出ています。",
        sources: [KURASHI],
      },
      {
        stage: "文化・歴史",
        title: "「あし」と「よし」",
        text: "葭は、「あし」とも「よし」とも読みます。\n「あし」は「悪し」に通じるので「良し」と言い替えた、という話がよく知られていますが、確かな根拠はないともいわれます。",
        sources: [TENKI_YOSHI],
      },
      {
        stage: "暮らし",
        title: "夏の日よけに",
        text: "刈り取った葭は、夏の窓辺に立てかける葭簀（よしず）になります。\nいま芽吹いたばかりの葭が、いつか夏の日陰になります。",
        sources: [TENKI_YOSHI],
      },
    ],
    origin: { text: "中国の暦では、ここは「萍始生」、浮草が生え始める候でした。\n江戸時代の貞享暦で、日本の暦は水辺の葭に替えました。", sources: [KOYOMI_WIKI] },
    tie: "葭",
    checked: "2026-12-22",
  },
  霜止出苗: {
    art: {
      file: "kou-nawashiro",
      alt: "土の畦に囲まれた小さな苗代に、短い稲の苗がぎっしりと育つ",
      credit: "ChatGPT（AI 生成）",
    },
    head: "霜が終わり、苗が育つ",
    turn: "雪の下の麦から、春の苗代へ。田畑の主役が、稲の苗に替わります。",
    parts: [
      {
        stage: "情景",
        text: "霜が降りなくなり、苗代で稲の苗が育つころ。\n苗代に、短い苗がぎっしりと並んでいます。\n朝の葉先に光っているのは、霜ではなく、水の玉です。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "霜の心配が、ようやく遠のきました。",
        sources: [KURASHI],
      },
    ],
    origin: { text: "中国の暦では、ここは「鳴鳩払其羽」、鳩が羽を払う候でした。\n貞享暦では牡丹と霜の候が逆の順に並び、宝暦暦で今の順になりました。", sources: [KOYOMI_WIKI] },
    tie: "苗",
    checked: "2026-12-22",
  },
  牡丹華: {
    art: {
      file: "kou-botan",
      alt: "大きく開いた薄紅の牡丹の花とつぼみ",
      credit: "ChatGPT（AI 生成）",
    },
    head: "春の候の、最後の花",
    turn: "桜のあと、春の候は大きな牡丹の花で終わります。",
    parts: [
      {
        stage: "情景",
        text: "牡丹が、大きな花を咲かせるころ。\n重なり合った花びらが、自分の重みで少しうつむいています。\n風が吹くと、花がゆっくりと揺れます。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "「百花の王」と呼ばれる花を、低い木の枝が支えています。",
        sources: [KURASHI, WN_BOTAN],
      },
      {
        stage: "文化・歴史",
        title: "薬の木から、花の王へ",
        text: "牡丹は、中国の生まれです。日本には奈良時代、薬の木として渡ってきました。\n江戸時代になると、見て楽しむ花として庶民にまで広がり、三百をこえる種類の牡丹を載せた園芸の本も出ました。",
        sources: [NDL_BOTAN],
      },
    ],
    origin: { text: "中国の暦では、ここは「戴勝降桑」、戴勝（やつがしら）という鳥が桑の木に降りる候でした。\n貞享暦で一つ前の候に入った牡丹を、宝暦暦でここへ移しました。", sources: [KOYOMI_WIKI] },
    tie: "牡丹",
    checked: "2026-12-22",
  },
};
