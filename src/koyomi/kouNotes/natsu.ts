// 候の話：立夏から大暑までの 18 候（下書き、12/22 渡辺さん「残りの69の下書きをまずは完成させ」）。決まりは ../kouNotes.ts の頭と docs/koyomi.md 3b。
// 情景・発見・暮らしは暮らし歳時記「七十二候」の説明だけで書く（12/22 WebFetch の要約＝説明の事実の箇条書きで読んだ。原文の一字一句は写していない。公開前に原文と照らす）。
// 文化・歴史は暦Wiki「七十二候」の表（宣明暦以前・貞享暦・宝暦暦以降、12/21 WebFetch の要約）。中国の名前の言い換えは字の意味から（公開前に辞書と照らす）。
import type { KouNote } from "../kouNotes";
import {
  BRAIN_MUGI,
  CANON_OOTAKA,
  GOV_KIRI,
  HONDA_OOKAMAKIRI,
  KORAKUEN_HASU,
  KOYOMI_WIKI,
  KURASHI,
  LS_WORM,
  MAFF_BENIBANA,
  NDL_HANASHOBU,
  SAGAMI_KAIKO,
  SAME_NAME as SAME,
  WN_HANGE,
  WN_HOTARU_HIKARI,
  WN_TAKE,
  YAMATOUTA_KANAJO,
  WN_TSUYU,
  BEPAL_KAMAKIRI,
  KINDAI_YAKUSOU,
  TUS_UTSUBO,
} from "./sources";

export const KOU_NOTES_NATSU: Readonly<Record<string, KouNote>> = {
  蛙始鳴: {
    art: {
      file: "kou-kaeru",
      alt: "水辺の石の上で、喉をふくらませて鳴く蛙",
      credit: "ChatGPT（AI 生成）",
    },
    head: "鶯の次に、蛙の歌",
    turn: "鶯の声のあと、田んぼに蛙の声。",
    parts: [
      {
        stage: "情景",
        text: "蛙が、鳴き始めるころ。\n水を張ったばかりの夜の田の、暗い隅で、一匹が鳴きます。\n少し間を置いて、向こうの隅からも、声がします。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "二匹の声が、少しずつ重なっていきます。",
        sources: [KURASHI],
      },
      {
        stage: "文化・歴史",
        title: "鶯と、蛙",
        text: "千百年ほど前、紀貫之は『古今和歌集』の序に、鶯と並べて蛙の声を書きました。\n［歌］\n花に鳴く鶯や、水に住む蛙の声を聞けば、生きているもので、歌をよまないものがあるだろうか。\n春の鶯の候から、夏の蛙の候へ。暦の声も、この序と同じ順に進みます。",
        verse: { lines: ["花になくうぐひす、", "水にすむかはづのこゑをきけば、", "いきとしいけるもの、", "いづれかうたをよまざりける"], by: "紀貫之（古今和歌集 仮名序）" },
        sources: [YAMATOUTA_KANAJO],
      },
    ],
    origin: { text: "中国の暦では、ここは「螻蟈鳴」の候でした。\n貞享暦では別の字で書かれ、宝暦暦で今の「蛙」の字になりました。\n名前の「蛙」は、「かわず」と読みます。歌に詠むときの、蛙の雅な呼び名です。", sources: [KOYOMI_WIKI, KURASHI] },
    tie: "蛙",
    checked: "2026-12-22",
  },
  蚯蚓出: {
    art: {
      file: "kou-mimizu",
      alt: "湿った土の上に這い出してきたみみず",
      credit: "ChatGPT（AI 生成）",
    },
    head: "雨の日の、みみず",
    turn: "蝶の舞う下で、足元の土からはみみずが出てきます。",
    parts: [
      {
        stage: "情景",
        text: "みみずが、地上に出てくるころ。\n雨の上がった朝、湿った道の上に、みみずが何本も出てきています。\n水たまりのふちを、ゆっくりと渡っていきます。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "晴れた日には、あまり見かけません。\nふだんは、この下の土の中にいます。",
        sources: [KURASHI, LS_WORM],
      },
      {
        stage: "科学",
        title: "雨の日に、地上へ",
        text: "雨のあとに出てくるのは、土が水につかっておぼれるからだ、と言われることがあります。けれど、みみずは皮膚から酸素を取り入れていて、その見方には疑問も出されています。\nぬれた地面は、遠くへ移るのにも動きやすい道です。理由は一つではなく、今も確かめられている途中です。",
        sources: [LS_WORM],
      },
    ],
    origin: { text: "中国の暦のころから、名前は変わっていません。\n中国の暦には冬至にもみみずの候（蚯蚓結）があり、日本の暦はそれを夏枯草の候に替えました。", sources: [KOYOMI_WIKI] },
    tie: "蚯蚓",
    checked: "2026-12-22",
  },
  竹笋生: {
    art: {
      file: "kou-takenoko",
      alt: "竹林の落ち葉の間から顔を出したたけのこ",
      credit: "ChatGPT（AI 生成）",
    },
    head: "伸びきったら、もう伸びない",
    turn: "水辺の葭から、竹林の土の中へ。たけのこが顔を出します。",
    parts: [
      {
        stage: "情景",
        text: "たけのこが、出てくるころ。\n竹林の落ち葉が、ところどころ小さく盛り上がっています。\nその下から、茶色い皮に包まれた先がのぞいています。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "たけのこは育つのが早く、一晩でひと節伸びると言われます。",
        sources: [KURASHI],
      },
      {
        stage: "科学",
        title: "節の数は、たけのこのうちに",
        text: "竹は、節ごとに、細胞を増やして伸びる組織を持っています。節の数はたけのこのうちに決まっていて、その一つ一つが伸びていくので、速いのです。\n伸びきってしまうと、それからは背が伸びることも、太ることもありません。",
        sources: [WN_TAKE],
      },
    ],
    origin: { text: "中国の暦では、ここは「王瓜生」、王瓜（からすうり）が生える候でした。\n江戸時代の貞享暦で、日本の暦はたけのこに替えました。", sources: [KOYOMI_WIKI] },
    tie: "笋",
    checked: "2026-12-22",
  },
  蚕起食桑: {
    art: {
      file: "kou-kaiko",
      alt: "桑の葉の上で葉を食べる白い蚕",
      credit: "ChatGPT（AI 生成）",
    },
    head: "眠って、起きて、また食べる",
    turn: "土の中のみみずから、桑の葉の上の蚕へ。",
    parts: [
      {
        stage: "情景",
        text: "蚕が、桑の葉を盛んに食べ始めるころ。\n桑の葉の上を、白い蚕が少しずつ進んでいきます。\n静かにしていると、葉をかじる小さな音が聞こえてきます。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "蚕は、脱皮の前に一日ほど何も食べずにじっとしています。この時間を「眠（みん）」と呼びます。\n眠から起きては、また食べる。",
        sources: [SAGAMI_KAIKO],
      },
      {
        stage: "科学",
        title: "最後の一週間",
        text: "繭を作るまでに、脱皮は四回。\n幼虫のあいだに食べる桑の葉は、およそ二十五グラム。そのほとんどを、最後の一週間ほどで食べます。",
        sources: [SAGAMI_KAIKO],
      },
    ],
    origin: { text: "中国の暦では、ここは「苦菜秀」、苦菜が穂を出す候でした。\n江戸時代の貞享暦で、日本の暦は蚕と桑に替えました。", sources: [KOYOMI_WIKI] },
    tie: "蚕",
    checked: "2026-12-22",
  },
  紅花栄: {
    art: {
      file: "kou-benibana",
      alt: "黄色から紅に色づく紅花の花",
      credit: "ChatGPT（AI 生成）",
    },
    head: "紅のもとになる花",
    turn: "牡丹の春が過ぎ、初夏の畑に紅花が咲きます。",
    parts: [
      {
        stage: "情景",
        text: "紅花が、咲きほこるころ。\nひと株に、黄色い花と、赤みの差した花が並んでいます。\n摘もうとした指に、葉のとげが当たります。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "黄色い花の中に、口紅の紅が入っています。",
        sources: [KURASHI, MAFF_BENIBANA],
      },
      {
        stage: "文化・歴史",
        title: "京都へ送られた、紅",
        text: "紅花は、古くから染めものや口紅のもとに使われてきました。\n江戸時代、全国でも指折りの産地だった山形からは、「最上紅花」が京都へ送られていました。",
        sources: [MAFF_BENIBANA],
      },
    ],
    origin: { text: "中国の暦では、ここは「靡草死」、なびく細い草が枯れる候でした。\n貞享暦で、日本の暦は枯れる草の候を、咲く花の候に替えました。", sources: [KOYOMI_WIKI] },
    tie: "紅花",
    checked: "2026-12-22",
  },
  麦秋至: {
    art: {
      file: "kou-mugiaki",
      alt: "黄金色に実った麦の穂が揺れる畑",
      credit: "ChatGPT（AI 生成）",
    },
    head: "初夏の、麦の秋",
    turn: "冬に雪の下で芽を出していた麦が、初夏に実りのときを迎えます。",
    parts: [
      {
        stage: "情景",
        text: "麦の穂が、実り始めるころ。\n黄金色になった麦畑を、風が渡っていきます。\n水を張った田では、植えたばかりの苗の葉先が、水の上でそよいでいます。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "「麦秋」の「秋」は、実りの季節のこと。\n初夏のこの時期は、麦にとっての秋です。",
        sources: [KURASHI],
      },
      {
        stage: "科学",
        title: "梅雨の前に、刈りたい",
        text: "小麦は、実った穂に雨が当たると、穂についたまま芽を出してしまうことがあります。「穂発芽」と呼ばれます。\n本州の多くでは、麦の刈り入れが梅雨のころに重なります。",
        sources: [BRAIN_MUGI],
      },
      {
        stage: "暮らし",
        text: "穂を揺らして渡る風は、「麦の秋風」と呼ばれます。",
        sources: [KURASHI],
      },
    ],
    origin: { text: "中国の暦では、ここは「小暑至」、暑さがやって来る候でした。\n江戸時代の貞享暦で、日本の暦は麦の実りに替えました。", sources: [KOYOMI_WIKI] },
    tie: "秋",
    checked: "2026-12-22",
  },
  蟷螂生: {
    art: {
      file: "kou-kamakiri",
      alt: "若葉の上にいる、生まれたばかりの小さなかまきり",
      credit: "ChatGPT（AI 生成）",
    },
    head: "泡のかたまりから、いっせいに",
    turn: "蚕が桑を食べるころ、草むらではかまきりの子がかえります。",
    parts: [
      {
        stage: "情景",
        text: "かまきりが、卵からかえるころ。\n枝についた茶色い泡のかたまりから、細い糸のような子が、次々とぶら下がって出てきます。\n先に出た一匹は、もう若葉の上で、鎌の形の前脚をそろえています。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "卵は、ピンポン球ほどの泡のかたまり（卵鞘）に包まれて冬を越します。\nオオカマキリの卵鞘ひとつから、二百匹ほどの幼虫がいっせいにかえります。",
        sources: [KURASHI, HONDA_OOKAMAKIRI],
      },
      {
        stage: "科学",
        title: "二百のうち",
        text: "かえるのは、図鑑では四月ごろ、関東では四月から五月ごろとされます。候の名前の季節よりも、早めです。\n成虫まで育つのは、そのうち二、三匹とされます。",
        sources: [HONDA_OOKAMAKIRI, BEPAL_KAMAKIRI],
      },
    ],
    origin: { text: SAME, sources: [KOYOMI_WIKI] },
    tie: "蟷螂",
    checked: "2026-12-22",
  },
  腐草為蛍: {
    art: {
      file: "kou-hotaru",
      alt: "夕暮れの水辺の草むらに光る蛍",
      credit: "ChatGPT（AI 生成）",
    },
    head: "光の間隔は、東と西で",
    turn: "かまきりの子が育つころ、水辺の草むらに蛍の光。",
    parts: [
      {
        stage: "情景",
        text: "草の中から蛍が舞い、光を放ち始めるころ。\n日が暮れて、川べりの草むらが暗くなりました。\n草の葉の上で、小さな光が、ふっと灯っては消えます。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "昔は、腐った草が蛍になると考えられていました。\n名前は、その古い見方をそのまま残しています。",
        sources: [KURASHI],
      },
      {
        stage: "科学",
        title: "四秒と、二秒",
        text: "ゲンジボタルの明滅の間隔は、東日本ではおよそ四秒ごと、西日本や九州では二秒ごととされます。\n長崎の五島列島の一部には、一秒ごとに光るものもいます。どうして違うのかは、まだよく分かっていません。",
        sources: [WN_HOTARU_HIKARI],
      },
    ],
    origin: { text: "中国の暦では、この候は真夏の大暑の初めにありました。日本の暦は、蛍の見られるこの季節へ移しました。\n「〜が〜になる」という中国の名前のうち、今の暦に残るのはこの候だけです。", sources: [KOYOMI_WIKI] },
    tie: "蛍",
    checked: "2026-12-22",
  },
  梅子黄: {
    art: {
      file: "kou-ume",
      alt: "黄色く色づいた梅の実のなる枝",
      credit: "ChatGPT（AI 生成）",
    },
    head: "雨の季節に、色づく",
    turn: "紅花の咲くころ、梅の実は黄色みを帯びていきます。",
    parts: [
      {
        stage: "情景",
        text: "梅の実が、黄ばんで熟すころ。\n葉の陰の実に、片側だけ、黄みが差しています。\n雨粒がひとつ、その実の先にとどまっています。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "この雨を、「梅雨」と書きます。",
        sources: [KURASHI, WN_TSUYU],
      },
    ],
    origin: { text: "中国の暦では、ここは「反舌無声」、鳥が鳴かなくなる候でした。\n貞享暦では「梅始黄」、宝暦暦で「梅子黄」と字が替わりました。", sources: [KOYOMI_WIKI] },
    tie: "梅",
    checked: "2026-12-22",
  },
  乃東枯: {
    art: {
      file: "kou-utsubogusa",
      alt: "紫の花穂と、茶色く枯れ始めた花穂の夏枯草",
      credit: "ChatGPT（AI 生成）",
    },
    head: "野の緑の中の、茶色",
    turn: "冬至の草が、花の季節を終えていきます。",
    parts: [
      {
        stage: "情景",
        text: "夏枯草の花穂が黒ずみ、枯れたように見えるころ。\n野の草が勢いよく伸びる中で、その花穂だけが、茶色く変わっています。\nその穂の先に、紫の花が、まだ少し残っています。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "冬至のころ、霜の土の上で、小さな葉を出していた草です。",
        sources: [KURASHI, KOYOMI_WIKI],
      },
      {
        stage: "科学",
        title: "枯れて見えるのは、花穂",
        text: "うつぼぐさは、夏至を過ぎると、花穂が下のほうから枯れて茶色に変わっていきます。\n「夏枯草」という名前は、この夏の姿から付きました。",
        sources: [KINDAI_YAKUSOU, TUS_UTSUBO],
      },
    ],
    origin: { text: "中国の暦では、ここは「鹿角解」、鹿の角が落ちる候でした。\n冬至の「麋角解」と対になる夏の角の話を、日本の暦は夏枯草に替えました。", sources: [KOYOMI_WIKI] },
    tie: "乃東",
    checked: "2026-12-22",
  },
  菖蒲華: {
    art: {
      file: "kou-hanashobu",
      alt: "水辺に咲く紫の花菖蒲",
      credit: "ChatGPT（AI 生成）",
    },
    head: "水辺に立つ、紫の花",
    turn: "梅の実が熟すころ、水辺に花菖蒲が咲きます。",
    parts: [
      {
        stage: "情景",
        text: "花菖蒲が、咲き始めるころ。\n水辺に、紫の花が、すっと立ち上がっています。\n細い葉が揺れて、少し遅れて、花が揺れます。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "名前は「あやめ」と読みますが、ここでいう花は花菖蒲のこと。\n端午の節供に使う菖蒲とは、別の草です。",
        sources: [KURASHI],
      },
      {
        stage: "文化・歴史",
        title: "江戸の、花菖蒲",
        text: "江戸時代の後期、旗本の松平定朝は、六十年あまりをかけて新しい花を生み出しました。",
        sources: [NDL_HANASHOBU],
      },
    ],
    origin: { text: "中国の暦では、ここは「蜩始鳴」、蝉が鳴き始める候でした。\n貞享暦では「分龍雨」、宝暦暦で花の候になりました。", sources: [KOYOMI_WIKI] },
    tie: "菖蒲",
    checked: "2026-12-22",
  },
  半夏生: {
    art: {
      file: "kou-hange",
      alt: "細い葉と、筒のような花を立てた半夏（からすびしゃく）",
      credit: "ChatGPT（AI 生成）",
    },
    head: "夏の半ばに生える、半夏",
    turn: "夏枯草が枯れて見えたあと、田の畦には半夏が生えはじめます。",
    parts: [
      {
        stage: "情景",
        text: "半夏（はんげ）が、生え始めるころ。\n田の畦や畑の隅に、三枚に分かれた葉と、緑の筒に包まれた花が、ひょろりと立っています。\n筒の先から、細い糸のようなものが、上へ長く伸びています。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "畦の向こうの田は、もう植え終わっています。",
        sources: [KURASHI],
      },
      {
        stage: "文化・歴史",
        title: "半夏半作",
        text: "「半夏半作」という言葉があります。半夏生を過ぎてから植えた田は、実りが半分になる。田植えを遅らせないための、戒めの言葉として伝えられてきました。",
        sources: [WN_HANGE],
      },
      {
        stage: "暮らし",
        title: "田植えのあとの、タコ",
        text: "関西の米どころには、半夏生にタコを食べる習わしがあります。植えた苗が、タコの足のようにしっかり根付くように、との願いが込められているとされます。",
        sources: [WN_HANGE],
      },
    ],
    origin: { text: "中国の暦のころから、名前は変わっていません。\n「半夏生」は今も雑節として、暦に日付が載っています。\n「半夏」は、烏柄杓（からすびしゃく）の別の名前です。", sources: [KOYOMI_WIKI, KURASHI] },
    tie: "半夏",
    checked: "2026-12-22",
  },
  温風至: {
    art: {
      file: "kou-atsukaze",
      alt: "夏の風に揺れる、野の草むら",
      credit: "ChatGPT（AI 生成）",
    },
    head: "草の原を渡る、熱",
    turn: "淡い虹の春が過ぎ、熱をふくんだ風が吹きはじめます。",
    parts: [
      { stage: "情景", text: "熱い風が、吹き始めるころ。\n草の原を、風の通った跡が、こちらへ近づいてきます。\n頬に当たって、熱が通りすぎます。", sources: [KURASHI] },
      {
        stage: "発見",
        text: "暦では、ひと月あと、涼しい風の番になります。",
        sources: [KURASHI],
      },
    ],
    origin: { text: `${SAME}\n温風は、梅雨明けのころに吹く南風のことです。`, sources: [KOYOMI_WIKI, KURASHI] },
    tie: "風",
    checked: "2026-12-22",
  },
  蓮始開: {
    art: {
      file: "kou-hasu",
      alt: "大きな葉の間に開いた薄紅の蓮の花",
      credit: "ChatGPT（AI 生成）",
    },
    head: "四日間だけの、花",
    turn: "花菖蒲の水辺から、朝の蓮の池へ。",
    parts: [
      {
        stage: "情景",
        text: "蓮の花が、咲き始めるころ。\n夜明けの池で、大きな葉のあいだのつぼみが、静かにほどけていきます。\n水面には、昨日までの花の、花びらが一枚浮いています。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "その花は、四日目を終えました。\n隣のつぼみは、きょうが一日目です。",
        sources: [KORAKUEN_HASU],
      },
      {
        stage: "科学",
        title: "四日の、開き方",
        text: "蓮の花は夜明けとともに開き、日が高くなると閉じます。\n一日目はわずかに開いて閉じ、二日目に大きく開き、三日目は色が白っぽくなり、四日目に開ききって散ります。",
        sources: [KORAKUEN_HASU],
      },
      {
        stage: "文化・歴史",
        title: "二千年の眠りから",
        text: "一九五一年、植物学者の大賀一郎は、千葉の検見川の地層から見つかった蓮の実を芽吹かせました。\nおよそ二千年前の実と推定され、「大賀ハス」と呼ばれています。",
        sources: [KORAKUEN_HASU],
      },
    ],
    origin: { text: "中国の暦では、ここは「蟋蟀居壁」、こおろぎが壁にいる候でした。\n貞享暦では「蓮始華」、宝暦暦で「蓮始開」と字が替わりました。", sources: [KOYOMI_WIKI] },
    tie: "蓮",
    checked: "2026-12-22",
  },
  鷹乃学習: {
    art: {
      file: "kou-taka",
      alt: "枝から飛び立ち、翼を広げる若い鷹",
      credit: "ChatGPT（AI 生成）",
    },
    head: "先に飛んだ、一羽",
    turn: "雁が北へ帰ったあと、夏の森では鷹の子が飛ぶことを覚えます。",
    parts: [
      {
        stage: "情景",
        text: "鷹の子が、飛ぶ技を覚えるころ。\n夏の森の枝から、若い鷹が翼を広げて飛び立ちます。\nもう一羽は、まだ枝の上にとまっています。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "先に飛んだ一羽も、狩りは、まだ覚えはじめたばかりです。",
        sources: [KURASHI],
      },
      {
        stage: "科学",
        title: "子育ての狩り",
        text: "オオタカのひなが小さいうちは、メスがひなを温めるために巣を離れにくく、オスが小さな獲物を運びます。\nひなが育つと、メスも狩りに出て、少し大きな獲物を持ち帰ります。",
        sources: [CANON_OOTAKA],
      },
    ],
    origin: { text: "中国の暦のころから、名前は変わっていません。\n中国の暦にあったほかの鷹の候（啓蟄の鷹化為鳩、処暑の鷹乃祭鳥）は外れ、ここだけが残りました。", sources: [KOYOMI_WIKI] },
    tie: "鷹",
    checked: "2026-12-22",
  },
  桐始結花: {
    art: {
      file: "kou-kirinohana",
      alt: "大きな葉の間に、緑の丸い実をつけた桐の枝",
      credit: "ChatGPT（AI 生成）",
    },
    head: "花の候から、実の候へ",
    turn: "蓮の咲く夏、桐は実を結びはじめます。",
    parts: [
      {
        stage: "情景",
        text: "桐の花が、実を結び始めるころ。\n大きな葉の陰に、実が房になって下がっています。\n葉も実も、まだ同じ緑です。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "春には、この枝に花がありました。",
        sources: [KOYOMI_WIKI],
      },
      {
        stage: "文化・歴史",
        title: "花と葉の紋",
        text: "桐の花と葉を形にした桐紋は、日本の家紋の代表の一つです。",
        sources: [GOV_KIRI],
      },
    ],
    origin: { text: "中国の暦では、ここは蛍の候（腐草為蛍）でした。\n日本の暦は蛍を芒種へ移し、ここに桐を置きました。\n中国の暦では、桐は春の清明に「桐始華」、花の候でした。", sources: [KOYOMI_WIKI] },
    tie: "桐",
    checked: "2026-12-22",
  },
  土潤溽暑: {
    art: {
      file: "kou-mushiatsu",
      alt: "雨のしずくが残る、湿った土と夏草",
      credit: "ChatGPT（AI 生成）",
    },
    head: "雨のあがった、朝の庭",
    turn: "吹きはじめた熱い風が、土まで蒸すようになります。",
    parts: [
      {
        stage: "情景",
        text: "土がじっとりとして、蒸し暑くなるころ。\n朝の草の葉に、昨日の雨のしずくが残っています。\n日が昇ると、地面から、むっとした空気が立ちのぼってきます。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "春の雨に湿ったのと、同じ土です。",
        sources: [KURASHI],
      },
    ],
    origin: { text: `${SAME}\n蒸し暑いことを、「溽暑（じょくしょ）」と言います。`, sources: [KOYOMI_WIKI, KURASHI] },
    tie: "暑",
    checked: "2026-12-22",
  },
  大雨時行: {
    art: {
      file: "kou-taiu",
      alt: "向こうの林を白く煙らせて降る、夏の大雨",
      credit: "ChatGPT（AI 生成）",
    },
    head: "大粒の雨の、少し前",
    turn: "蒸した空気は、ときどきの大雨になって落ちてきます。",
    parts: [
      { stage: "情景", text: "ときどき、大雨が降るころ。\n午後の空に、白い雲がもくもくと高く盛り上がっていきます。\n急に風が冷たくなって、大粒の雨が地面をたたきはじめます。", sources: [KURASHI] },
      {
        stage: "発見",
        text: "さっきまで白く光っていた雲の、下にいます。",
        sources: [KURASHI],
      },
    ],
    origin: { text: SAME, sources: [KOYOMI_WIKI] },
    tie: "雨",
    checked: "2026-12-22",
  },
};
