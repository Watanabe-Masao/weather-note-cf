// 候の話：立春から穀雨までの候（下書き、12/22 渡辺さん「残りのものも下書きを進めて」）。立春・雨水・啓蟄は暮らし歳時記の説明の原文を写して読み、春分・清明・穀雨は要約で読んだ（natsu.ts の頭と同じ）。
// 決まりと資料の読み方は kan.ts の頭と同じ（情景・発見・暮らし＝暮らし歳時記、文化・歴史＝暦Wiki の表）。
import type { KouNote } from "../kouNotes";
import {
  BR_MAGAN,
  EIC_YOSHI,
  HONDA_FUYUME,
  IMIDAS_KEICHITSU,
  JMA_FUKUOKA_NIJI,
  JMA_KIDS_KIRI,
  JMA_KIDS_YUKI,
  JMA_KIDS_ZENSEN,
  JMA_SAKURA_FAQ,
  JMA_SAKURA_KOCHI,
  JMA_SEIBUTSU,
  JMA_TOKYO_YUKI,
  KOYOMI_WIKI,
  KOYOMI_WIKI_KEICHITSU,
  KURASHI,
  NAGOYA_MOMO,
  NDL_BOTAN,
  SAME_NAME as SAME,
  SHIMANE_MONSHIRO,
  SUNTORY_SUZUME,
  SUNTORY_UGUISU,
  TENKI_88YA,
  TENKI_KIRI,
  TENKI_UO,
  TENKI_YOSHI,
  WN_BOTAN,
  WN_NIJI,
  WN_TSUBAME,
  YAMATOUTA_MICHIZANE,
} from "./sources";

export const KOU_NOTES_HARU: Readonly<Record<string, KouNote>> = {
  東風解凍: {
    art: {
      file: "kou-kochi",
      alt: "岸の氷が縁から解け、水面に小さな波紋の広がる流れ",
      credit: "ChatGPT（AI 生成）",
    },
    head: "氷を解かす、春の風",
    parts: [
      {
        stage: "情景",
        text: "春の風が、川や湖の氷を解かし始めるころ。",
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
        text: "東風は、春を運ぶ風として歌にも詠まれてきました。\n［歌］\n都を離れて遠くへ移されるとき、家の梅の花を見て詠んだ歌です。東の風が吹いたら、香りを届けておくれ。主がいなくても、春を忘れずに咲いておくれ、と。",
        verse: {
          lines: ["こちふかば", "匂ひおこせよ", "梅の花", "あるじなしとて", "春をわするな"],
          by: "菅原道真（拾遺和歌集）",
        },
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
    head: "山里に、鶯の初音",
    parts: [
      {
        stage: "情景",
        text: "山里で、鶯が鳴き始めるころ。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "春の訪れを告げる鶯は、「春告鳥（はるつげどり）」とも呼ばれます。",
        sources: [KURASHI],
      },
      {
        stage: "科学",
        title: "春の歌と、冬の声",
        text: "「ホーホケキョ」は、鶯のさえずりです。ホーは吸う息、ホケキョは吐く息。胸をいっぱいにふくらませて鳴きます。\n秋や冬、山から平地へ下りてきた鶯は、「チャッ、チャッ」と短く鳴くだけです。\n羽の色は、緑というより暗い緑茶色。いつもやぶに隠れていて、声ははっきり聞こえても、姿はなかなか見えません。",
        sources: [SUNTORY_UGUISU],
      },
      {
        stage: "文化・歴史",
        title: "初鳴きの記録",
        text: "気象台は、鶯の初鳴きのような生きものの季節も、長く観測していました。\n2021年からは、生物季節の観測は梅や桜など植物の六つに絞られ、鶯の初鳴きは気象台の記録から外れています。\n今年はじめての声を聞いた日は、自分の暦に書き留めておくのもよさそうです。",
        sources: [JMA_SEIBUTSU],
      },
    ],
    origin: { text: "中国の暦では、ここは「蟄虫始振」、冬ごもりの虫が動き始める候でした。\n貞享暦では「梅花乃芳」、梅の花が香る候に。\n宝暦暦で、今の鶯の候になりました。", sources: [KOYOMI_WIKI] },
    tie: "鶯",
    checked: "2026-12-22",
  },
  魚上氷: {
    art: {
      file: "kou-uo",
      alt: "割れた氷のあいだの水に、魚の姿が見える流れ",
      credit: "ChatGPT（AI 生成）",
    },
    head: "割れた氷のあいだに、魚",
    parts: [
      {
        stage: "情景",
        text: "水がぬるみ、割れた氷の間から魚が跳ねるころ。",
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
        text: "大寒の「水沢腹堅」で見たように、氷の下の水は、凍らずに残っています。\n池のコイやフナは、冬のあいだ体の働きを落とし、ほとんど餌を食べずに、水の深いところでじっと過ごします。\n水がぬるみはじめると、深いところから浅いところへ、餌を探して動き出します。",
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
    head: "春の雨に、潤う土",
    parts: [
      {
        stage: "情景",
        text: "雪がしっとりとした春の雨に変わり、大地が潤い始めるころ。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "「脉」は「脈」の俗字です。\n土の中を、水が脈のようにめぐりはじめます。",
        sources: [KURASHI],
      },
      {
        stage: "科学",
        title: "雪か、雨か",
        text: "空から落ちてくるものが雪になるか雨になるかは、上空と地面近くの気温、そして湿度で決まります。\n空気が乾いていると、気温が高めでも雪のまま降ってくることがあります。\n雪が雨に変わっていくのは、上空の空気も、地面近くの空気も、少しずつ春に近づいているしるしです。",
        sources: [JMA_KIDS_YUKI, JMA_TOKYO_YUKI],
      },
    ],
    origin: { text: "中国の暦では、ここは「獺祭魚」、獺（かわうそ）と魚の候でした。\n江戸時代の貞享暦で、日本の暦は土の潤いに替えました。", sources: [KOYOMI_WIKI] },
    tie: "土",
    checked: "2026-12-22",
  },
  霞始靆: {
    art: {
      file: "kou-kasumi",
      alt: "春霞にかすむ遠くの山並みと、手前の芽吹く枝",
      credit: "ChatGPT（AI 生成）",
    },
    head: "遠くの山に、春霞",
    parts: [
      {
        stage: "情景",
        text: "春霞が、たなびき始めるころ。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "霞んだ春の月は、「朧月（おぼろづき）」と呼ばれます。\n景色の輪郭がやわらかくなるのも、春のしるしです。",
        sources: [KURASHI],
      },
      {
        stage: "科学",
        title: "霞は、天気予報に出てこない",
        text: "霧ともやは、空気中の水蒸気が細かい水滴になって浮かんでいるもの。見通せる距離が一キロメートルより短ければ霧、それより長ければもやと呼び分けます。\n霞は、気象の言葉ではありません。水滴に限らず、ちりや花粉、黄砂などの細かい粒で、遠くがぼんやりかすんで見えることをいいます。\nそのため天気予報では使われず、歌や句の中で、春の言葉として生きてきました。",
        sources: [JMA_KIDS_KIRI, TENKI_KIRI],
      },
    ],
    origin: { text: "中国の暦では、ここは「鴻雁来」、雁が来る候でした。この名前は今、秋の寒露の候に残っています。\n貞享暦では「霞彩碧空」。宝暦暦で、今の名前になりました。", sources: [KOYOMI_WIKI] },
    tie: "霞",
    checked: "2026-12-22",
  },
  草木萌動: {
    art: {
      file: "kou-somoku",
      alt: "枯れ葉の間から伸びる若い草と、芽のふくらむ枝",
      credit: "ChatGPT（AI 生成）",
    },
    head: "野に広がる、芽吹きの色",
    parts: [
      { stage: "情景", text: "草木が、芽吹き始めるころ。", sources: [KURASHI] },
      {
        stage: "発見",
        text: "草の芽が萌え出すことを、「草萌え」と言います。",
        sources: [KURASHI],
      },
      {
        stage: "科学",
        title: "芽は、去年のうちに",
        text: "木の芽吹きは、春に急に始まるわけではありません。\n木は夏から秋のうちに次の春の準備を整え、葉や花や枝になる小さな芽を「冬芽」に包んで冬を越します。\n鱗のような皮を重ねたもの、ふさふさの毛に覆われたもの。冬芽の形は木によってさまざまですが、どれも寒さに耐えるための形です。暖かくなると、その冬芽がほころび、新しい芽が顔を出します。",
        sources: [HONDA_FUYUME],
      },
    ],
    origin: { text: SAME, sources: [KOYOMI_WIKI] },
    tie: "萌",
    checked: "2026-12-22",
  },
  蟄虫啓戸: {
    art: {
      file: "kou-sugomori",
      alt: "土の穴から這い出してくる虫と、すみれの咲く地面",
      credit: "ChatGPT（AI 生成）",
    },
    head: "土の戸をひらく、虫たち",
    parts: [
      {
        stage: "情景",
        text: "冬ごもりの虫が、戸をひらいて出てくるころ。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "「蟄」は、冬のあいだ土の中にこもっている虫のこと。「啓」は、ひらくこと。\n節気の名前「啓蟄」も、この候と同じ字でできています。冬ごもりの虫たちに、世界がひらかれる季節です。",
        sources: [IMIDAS_KEICHITSU],
      },
      {
        stage: "文化・歴史",
        title: "中国では「驚蟄」",
        text: "中国では、この節気を「驚蟄」と書きます。漢の景帝の名「啓」を避けるため、字を「驚」に改めたと伝わります。\n日本でも、平安時代の暦では「驚蟄」が使われていました。江戸時代の貞享暦から「啓蟄」となり、今もその名前が使われています。",
        sources: [KOYOMI_WIKI_KEICHITSU],
      },
    ],
    origin: { text: "中国の暦では、ここは「桃始華」、桃の花が咲き始める候でした。\n貞享暦でここは虫の候になり、桃の花は宝暦暦で次の候（桃始笑）に置かれました。", sources: [KOYOMI_WIKI] },
    tie: "戸",
    checked: "2026-12-22",
  },
  桃始笑: {
    art: {
      file: "kou-momo",
      alt: "つぼみの多い枝に、ひとつ咲いた桃の花",
      credit: "ChatGPT（AI 生成）",
    },
    head: "ほころぶ、桃の花",
    parts: [
      { stage: "情景", text: "桃の花が、咲き始めるころ。", sources: [KURASHI] },
      {
        stage: "発見",
        text: "名前では、花が咲くことを「笑う」と書きます。\n春の山を「山笑う」と言うのも、同じ見立てです。",
        sources: [KURASHI],
      },
      {
        stage: "文化・歴史",
        title: "邪気を払う花",
        text: "桃は古代の中国から、邪気を払う神聖な木として大切にされてきました。\n三月三日の節句が「桃の節句」と呼ばれるのも、この花の力にあやかって、春を迎える行事だったからです。",
        sources: [NAGOYA_MOMO],
      },
    ],
    origin: { text: "中国の暦では、ここは「倉庚鳴」、鳥が鳴く候でした。\n貞享暦では「寒雨間熟」。宝暦暦で桃の候になりました。\n中国の暦の「桃始華」の「華」を、日本の暦は「笑」と書いています。", sources: [KOYOMI_WIKI] },
    tie: "笑",
    checked: "2026-12-22",
  },
  菜虫化蝶: {
    art: {
      file: "kou-monshiro",
      alt: "菜の花にとまる紋白蝶",
      credit: "ChatGPT（AI 生成）",
    },
    head: "青虫から、紋白蝶へ",
    parts: [
      { stage: "情景", text: "青虫が、紋白蝶になるころ。", sources: [KURASHI] },
      {
        stage: "発見",
        text: "「菜虫」は、菜を食べる青虫のこと。\n菜の花が咲き、春は本番を迎えます。",
        sources: [KURASHI],
      },
      {
        stage: "科学",
        title: "さなぎで、冬を越す",
        text: "紋白蝶は、さなぎの姿で冬を越します。さなぎがいるのは、畑のまわりの溝や壁、石垣など、植物から離れた場所が多いといいます。\n幼虫の青虫は、キャベツや白菜、大根など、アブラナ科の野菜の葉を食べて育ちます。\n暖かい平野では、一年に四、五回も代を重ねます。春いちばんに飛ぶ紋白蝶は、冬を越したさなぎから生まれた蝶です。",
        sources: [SHIMANE_MONSHIRO],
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
    head: "雀の、巣づくり",
    parts: [
      { stage: "情景", text: "雀が、巣を作り始めるころ。", sources: [KURASHI] },
      {
        stage: "発見",
        text: "昼が少しずつ長くなり、多くの小鳥が子育ての季節を迎えます。",
        sources: [KURASHI],
      },
      {
        stage: "科学",
        title: "家のすき間で、子育て",
        text: "雀は、家のすき間や木のうろに巣を作ります。屋根瓦の下は、昔からよく使われてきた場所です。\nところが近年は、すき間の少ない家が増え、巣を作れる場所が減っていると考えられています。古い家の多い町ほど、巣が多く見つかります。\n雀の数は全国で少しずつ減っていて、二〇〇〇年からの十八年間で、およそ六割になったと推測されています。いちばん身近な鳥の子育ては、家の形の移り変わりとも結びついています。",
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
    head: "桜の、咲きはじめ",
    parts: [
      { stage: "情景", text: "桜が、咲き始めるころ。", sources: [KURASHI] },
      {
        stage: "科学",
        title: "開花は、五、六輪から",
        text: "気象台は、決まった桜の木（標本木）を見て、花が五、六輪開いた日を「開花日」とします。八割ほどが咲いた日が「満開日」です。\n見ているのは、いちばん広く植えられているソメイヨシノ。ソメイヨシノの少ない北海道の一部ではエゾヤマザクラ、南西諸島ではヒカンザクラを見ています。\n高知のソメイヨシノの開花は、平年で三月二十二日。この候が始まるころには、高知の桜はもう咲き始めています。",
        sources: [JMA_SAKURA_FAQ, JMA_SAKURA_KOCHI],
      },
      {
        stage: "暮らし",
        text: "桜前線の北上を待ち、お花見の季節がやってきます。",
        sources: [KURASHI],
      },
    ],
    origin: { text: "中国の暦でも、江戸時代の貞享暦でも、ここは雷の候（雷乃発声）でした。\n貞享暦は次の候に「桜始開桃始笑」と桜と桃を並べ、宝暦暦で桜をここへ、雷を次の候へ移しました。\n今の七十二候で桜の名前を持つのは、この候だけです。", sources: [KOYOMI_WIKI] },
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
    parts: [
      { stage: "情景", text: "雷が、鳴り始めるころ。", sources: [KURASHI] },
      {
        stage: "発見",
        text: "春の雷は、「虫出しの雷」とも呼ばれます。",
        sources: [KURASHI, KOYOMI_WIKI],
      },
      {
        stage: "科学",
        title: "空気が入れ替わる季節の雷",
        text: "春は、冷たい空気と暖かい空気が入れ替わる季節です。\n冷たい空気が暖かい空気の下にもぐりこむ寒冷前線が通ると、空気が急に持ち上げられ、にわか雨や雷雨が起こります。",
        sources: [JMA_KIDS_ZENSEN],
      },
    ],
    origin: { text: "中国の暦では、ここは「始電」、稲妻が光り始める候でした。\n日本の暦は、一つ前にあった雷の声の候をここへ移しています。", sources: [KOYOMI_WIKI] },
    tie: "雷",
    checked: "2026-12-22",
  },
  玄鳥至: {
    art: {
      file: "kou-tsubame",
      alt: "春の空を飛ぶ燕と、花の咲く枝",
      credit: "ChatGPT（AI 生成）",
    },
    head: "南の国から、燕が来る",
    parts: [
      {
        stage: "情景",
        text: "燕が、南の国から渡ってくるころ。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "「玄鳥」は、燕の別の名前です。",
        sources: [KURASHI, KOYOMI_WIKI],
      },
      {
        stage: "科学",
        title: "人のそばの、泥の巣",
        text: "燕は、三月上旬ごろから東南アジアなどを発ち、日本の各地へ渡ってきます。\n巣は、泥とわらを重ねて、軒下や店先に作ります。人の出入りの多い場所を選ぶのは、カラスが近寄りにくいからだと考えられています。\n新しく作るより、前の年の巣を直して使うことが多く、九月から十月ごろには、また南へ帰っていきます。",
        sources: [WN_TSUBAME],
      },
      {
        stage: "文化・歴史",
        title: "迎えられてきた鳥",
        text: "田畑の虫を食べてくれる燕は、農家では昔から縁起のよい鳥として迎えられてきました。\n人の暮らしのすぐそばで子を育てる、めずらしい野鳥です。",
        sources: [WN_TSUBAME],
      },
    ],
    origin: { text: "中国の暦では、ここは「桐始華」、桐の花が咲き始める候でした。\n燕の候はもともと春分の初めにあり、日本の暦が一つ節気を遅らせてここへ置きました。", sources: [KOYOMI_WIKI] },
    tie: "玄鳥",
    checked: "2026-12-22",
  },
  鴻雁北: {
    art: {
      file: "kou-gan",
      alt: "列になって北の空へ飛んでいく雁",
      credit: "ChatGPT（AI 生成）",
    },
    head: "北へ帰る、雁の列",
    parts: [
      { stage: "情景", text: "雁が、北へ帰っていくころ。", sources: [KURASHI] },
      {
        stage: "発見",
        text: "雁は、冬を日本で過ごし、春に北へ帰っていく渡り鳥です。",
        sources: [KURASHI, KOYOMI_WIKI],
      },
      {
        stage: "科学",
        title: "北へ、乗り継いで",
        text: "日本で冬を越すマガンの多くは、宮城県の北部に集まります。\n衛星で追いかけた調べでは、春の雁は秋田の八郎潟や北海道の宮島沼などに立ち寄りながら北へ進み、カムチャツカ半島へ渡りました。行き着く先は、ロシアの北極海に近い繁殖地です。\n雁は一夫一妻で、ペアは生涯続きます。親子も二、三年いっしょに過ごすことが多く、秋に繁殖地を離れるときも、家族の群れで旅立ちます。",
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
    head: "雨上がりの、淡い虹",
    parts: [
      {
        stage: "情景",
        text: "雨上がりに、虹が見え始めるころ。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "春の虹は淡く、消えやすいもの。季節が進むにつれ、くっきりしてきます。",
        sources: [KURASHI, KOYOMI_WIKI],
      },
      {
        stage: "科学",
        title: "虹は、太陽を背にして",
        text: "虹は、雨粒の中で曲げられ、はね返された日の光です。だから、太陽を背にして、雨の降っている方を向いたときにだけ見えます。\n虹は、太陽と反対の方向から、いつもおよそ四十二度の角度に現れます。太陽が高く昇る夏の真昼には、虹は地平線の下に沈んで見えにくくなります。\n虹を探すなら、日の低い朝や夕方、にわか雨が通りすぎたあとです。",
        sources: [JMA_FUKUOKA_NIJI, WN_NIJI],
      },
      {
        stage: "暮らし",
        title: "雨上がりに、ふり返る",
        text: "夕方、にわか雨が上がって西の空が明るくなったら、東の空をふり返ってみてください。",
        sources: [WN_NIJI],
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
    head: "水辺に、葭の芽",
    parts: [
      {
        stage: "情景",
        text: "水辺の葭（あし）が、芽吹き始めるころ。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "葭は夏に背を伸ばし、秋には黄金色の穂をなびかせます。",
        sources: [KURASHI],
      },
      {
        stage: "科学",
        title: "水辺を支える、深い地下茎",
        text: "葭は、北海道から沖縄まで、湖や川、水路や湿原に生える草です。背の高さは一から四メートル、地下茎は深さ一メートル近くまで伸びます。\n茂った葭原は、水鳥や魚、水の中の虫たちのすみかです。水に沈んだ茎には、コイやフナが卵を産みつけます。\n葭と、そこに付く小さな生き物たちは、水の汚れを取り込む働きでも知られています。",
        sources: [EIC_YOSHI, TENKI_YOSHI],
      },
      {
        stage: "文化・歴史",
        title: "「あし」と「よし」",
        text: "葭は、「あし」とも「よし」とも読みます。\n「あし」は「悪し」に通じるので「良し」と言い替えた、という話がよく知られていますが、確かな根拠はないともいわれます。役に立つ葭を、葭を扱う人たちが「よし」と呼んだのが広まった、という見方もあります。",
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
      alt: "山あいの田に、青々と並ぶ稲の苗",
      credit: "ChatGPT（AI 生成）",
    },
    head: "霜が終わり、苗が育つ",
    parts: [
      {
        stage: "情景",
        text: "霜が降りなくなり、苗代で稲の苗が育つころ。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "霜は、作物の大敵とされてきました。\nその霜が止んで、苗が育ちはじめます。",
        sources: [KURASHI],
      },
      {
        stage: "科学",
        title: "昼は暖かくても、夜は冷える",
        text: "春は、昼は暖かくても、夜になると放射冷却で急に冷え込むことがあります。\n霜のおそれは、四月下旬から五月上旬ごろまで続きます。候の名前が告げる霜の終わりは、実際には、もう少し先までかかることもあります。",
        sources: [TENKI_88YA],
      },
      {
        stage: "文化・歴史",
        title: "八十八夜の別れ霜",
        text: "八十八夜のころに降りる霜は、「八十八夜の別れ霜」と呼ばれ、遅霜への戒めの言葉として伝えられてきました。\nさらに遅い霜を嘆く、「九十九夜の泣き霜」という言葉もあります。",
        sources: [TENKI_88YA],
      },
      {
        stage: "暮らし",
        title: "新茶と、霜",
        text: "新芽の育つこの時期に霜が降りると、茶の芽は凍って枯れてしまいます。\n茶畑に高く立つ扇風機のような防霜ファンは、そのための備えです。",
        sources: [TENKI_88YA],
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
    head: "大きくひらく、牡丹の花",
    parts: [
      {
        stage: "情景",
        text: "牡丹が、大きな花を咲かせるころ。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "牡丹は、「百花の王」と呼ばれます。\n春の候は、この大きな花で終わります。",
        sources: [KURASHI],
      },
      {
        stage: "科学",
        title: "牡丹は木、芍薬は草",
        text: "よく似た花の芍薬は草ですが、牡丹は背の低い木です。\n芍薬はまっすぐ伸び、牡丹は枝分かれして横へ広がります。「立てば芍薬、座れば牡丹」という言葉は、この姿の違いから生まれたのかもしれません。",
        sources: [WN_BOTAN],
      },
      {
        stage: "文化・歴史",
        title: "薬の木から、花の王へ",
        text: "牡丹は、中国の生まれです。日本には奈良時代、薬の木として渡ってきました。\n江戸時代になると、見て楽しむ花として庶民にまで広がり、元禄から宝永のころには大はやりします。三百をこえる種類の牡丹を載せた園芸の本も出ました。",
        sources: [NDL_BOTAN],
      },
    ],
    origin: { text: "中国の暦では、ここは「戴勝降桑」、戴勝（やつがしら）という鳥が桑の木に降りる候でした。\n貞享暦で一つ前の候に入った牡丹を、宝暦暦でここへ移しました。", sources: [KOYOMI_WIKI] },
    tie: "牡丹",
    checked: "2026-12-22",
  },
};
