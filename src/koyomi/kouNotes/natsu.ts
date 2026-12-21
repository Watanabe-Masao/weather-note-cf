// 候の話：立夏から大暑までの 18 候（下書き、12/22 渡辺さん「残りの69の下書きをまずは完成させ」）。決まりは ../kouNotes.ts の頭と docs/koyomi.md 3b。
// 情景・発見・暮らしは暮らし歳時記「七十二候」の説明だけで書く（12/22 WebFetch の要約＝説明の事実の箇条書きで読んだ。原文の一字一句は写していない。公開前に原文と照らす）。
// 文化・歴史は暦Wiki「七十二候」の表（宣明暦以前・貞享暦・宝暦暦以降、12/21 WebFetch の要約）。中国の名前の言い換えは字の意味から（公開前に辞書と照らす）。
import type { KouNote } from "../kouNotes";
import {
  BRAIN_MUGI,
  CANON_OOTAKA,
  GENDAI_KAERU,
  GENDAI_TSUYU,
  GOV_KIRI,
  HONDA_KAMAKIRI,
  HONDA_OOKAMAKIRI,
  JMA_KIDS_TSUYU,
  JMA_KIDS_YUDACHI,
  KORAKUEN_HASU,
  KOYOMI_WIKI,
  KURASHI,
  LS_WORM,
  MAFF_BENIBANA,
  NDL_HANASHOBU,
  SAGAMI_KAIKO,
  SAITAMA_WBGT,
  SAME_NAME as SAME,
  SUNTORY_OOTAKA,
  TENKI_TSUYUAKE,
  WN_HANGE,
  WN_HOTARU_HIKARI,
  WN_HOTARU_YORU,
  WN_TAKE,
  YAMATOUTA_KANAJO,
} from "./sources";

export const KOU_NOTES_NATSU: Readonly<Record<string, KouNote>> = {
  蛙始鳴: {
    art: {
      file: "kou-kaeru",
      alt: "水辺の石の上で、喉をふくらませて鳴く蛙",
      credit: "ChatGPT（AI 生成）",
    },
    head: "聞こえはじめる、蛙の声",
    parts: [
      { stage: "情景", text: "蛙が、鳴き始めるころ。", sources: [KURASHI] },
      {
        stage: "発見",
        text: "名前の「蛙」は、「かわず」と読みます。\n「かわず」は、歌に詠むときの蛙の雅な呼び名です。\n水田で、蛙が活発に動き始めます。",
        sources: [KURASHI],
      },
      {
        stage: "科学",
        title: "雨の前の、ケッケッケッ",
        text: "大きな声で鳴く蛙は、たいていオスです。メスを誘うときや、ほかのオスに縄張りを知らせるときに鳴きます。\nニホンアマガエルは、雨の降る前に「ケッケッケッケッ」と鳴くことがあります。気圧の変化を感じて、雨を知るのだと考えられています。\n卵もおたまじゃくしも、水の中で育ちます。蛙にとって、雨は大切なものです。",
        sources: [GENDAI_KAERU],
      },
      {
        stage: "文化・歴史",
        title: "歌をよまないものは、いない",
        text: "千百年ほど前、紀貫之は『古今和歌集』の序に、鶯と並べて蛙の声を書きました。\n［歌］\n花に鳴く鶯や、水に住む蛙の声を聞けば、生きているもので、歌をよまないものがあるだろうか。",
        verse: { lines: ["花になくうぐひす、", "水にすむかはづのこゑをきけば、", "いきとしいけるもの、", "いづれかうたをよまざりける"], by: "紀貫之（古今和歌集 仮名序）" },
        sources: [YAMATOUTA_KANAJO],
      },
      {
        stage: "暮らし",
        title: "夕方の声に、耳を",
        text: "夕方、田んぼの蛙の声がにぎやかになったら、明日の空模様を確かめてみてください。",
        sources: [GENDAI_KAERU],
      },
    ],
    origin: { text: "中国の暦では、ここは「螻蟈鳴」の候でした。\n貞享暦では別の字で書かれ、宝暦暦で今の「蛙」の字になりました。", sources: [KOYOMI_WIKI] },
    tie: "蛙",
    checked: "2026-12-22",
  },
  蚯蚓出: {
    art: {
      file: "kou-mimizu",
      alt: "湿った土の上に這い出してきたみみず",
      credit: "ChatGPT（AI 生成）",
    },
    head: "足元の土から、みみず",
    parts: [
      {
        stage: "情景",
        text: "みみずが、地上に出てくるころ。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "動き始めるのは、少し遅め。\nみみずは、畑の土をほぐします。",
        sources: [KURASHI],
      },
      {
        stage: "科学",
        title: "雨の日に、地上へ",
        text: "雨のあと、道にみみずが出ているのを見かけます。\n土が水につかっておぼれるから、と言われることがありますが、みみずには肺がなく、皮膚から酸素を取り入れています。おぼれないために出てくる、という見方には、疑問も出されています。\n酸素を多く必要とする種類ほど、強い雨で巣穴を出やすいという調べがあります。ぬれた地面は、遠くへ移るのにも動きやすい道です。理由は一つではなく、今も確かめられている途中です。",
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
    head: "土から顔を出す、たけのこ",
    parts: [
      { stage: "情景", text: "たけのこが、出てくるころ。", sources: [KURASHI] },
      {
        stage: "発見",
        text: "たけのこは育つのが早く、一晩でひと節伸びると言われます。",
        sources: [KURASHI],
      },
      {
        stage: "科学",
        title: "すべての節が、伸びる",
        text: "モウソウチクのような大きな竹では、一日に一・二メートル伸びた記録があるとされます。\n竹は、すべての節に、細胞を増やして伸びる組織を持っています。節の数はたけのこのうちに決まっていて、その一つ一つが伸びるので、速いのです。\n二、三か月で十から二十メートルに育つと、それからは伸びることも、太ることもありません。地面の下では、竹どうしが地下茎でつながっています。",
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
    head: "桑の葉を食む、蚕",
    parts: [
      {
        stage: "情景",
        text: "蚕が、桑の葉を盛んに食べ始めるころ。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "蚕のつむいだ繭から、絹の糸ができます。",
        sources: [KURASHI],
      },
      {
        stage: "科学",
        title: "眠って、脱いで、大きくなる",
        text: "卵からかえった蚕は、三日から五日ごとに皮を脱いで大きくなります。脱皮の前には一日ほど、何も食べずにじっとしています。この時間を「眠（みん）」と呼びます。\n繭を作るまでに、脱皮は四回。そのあいだに、長さは三十倍、重さは二千倍にもなるといわれます。\n一生で食べる桑の葉は、およそ二十五グラム。そのほとんどを、最後の一週間ほどで食べます。眠から起きては、また食べる。候の名前の「起」は、その姿とも重なります。",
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
    head: "咲きほこる、紅花",
    parts: [
      { stage: "情景", text: "紅花が、咲きほこるころ。", sources: [KURASHI] },
      {
        stage: "発見",
        text: "紅花は染料や口紅になり、大切にされてきました。",
        sources: [KURASHI],
      },
      {
        stage: "文化・歴史",
        title: "山形から、京都へ",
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
    parts: [
      { stage: "情景", text: "麦の穂が、実り始めるころ。", sources: [KURASHI] },
      {
        stage: "発見",
        text: "「麦秋」の「秋」は、実りの季節のこと。\n初夏のこの時期は、麦にとっての秋です。",
        sources: [KURASHI],
      },
      {
        stage: "科学",
        title: "梅雨の前に、刈りたい",
        text: "小麦は、実った穂に雨が当たると、穂についたまま芽を出してしまうことがあります。「穂発芽」と呼ばれます。\n芽を出しかけた麦は、種の中のでんぷんやたんぱく質が分かれてしまい、パンがふくらみにくくなります。\n本州の多くでは、麦の刈り入れが梅雨のころに重なります。穂発芽しにくい麦の品種づくりが、長く望まれてきました。",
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
    head: "卵の袋から、かまきりの子",
    parts: [
      {
        stage: "情景",
        text: "かまきりが、卵からかえるころ。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "卵は、ピンポン球ほどの泡のかたまり（卵鞘）に包まれて冬を越します。\nそのひとつから、たくさんの子がいっせいにかえります。",
        sources: [KURASHI, HONDA_KAMAKIRI],
      },
      {
        stage: "科学",
        title: "二百のうち、二、三匹",
        text: "オオカマキリの卵鞘からは、二百匹ほどの幼虫がいっせいにかえります。図鑑では、そのころは四月ごろとされていて、候の名前の季節より少し早めです。\n幼虫は六、七回皮を脱いで、七月には成虫になります。\n無事に成虫まで育つのは、そのうち二、三匹。多くは、仲間どうしで食べ合ったり、ほかの生き物に食べられたりします。",
        sources: [HONDA_OOKAMAKIRI],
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
    head: "草むらに、蛍の光",
    parts: [
      {
        stage: "情景",
        text: "草の中から蛍が舞い、光を放ち始めるころ。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "昔は、腐った草が蛍になると考えられていました。\n名前は、その古い見方をそのまま残しています。",
        sources: [KURASHI],
      },
      {
        stage: "科学",
        title: "光の間隔は、東と西で違う",
        text: "ゲンジボタルの幼虫は、川の中で育ちます。広い川で、オスとメスが出会うために使うのが光です。\n明滅の間隔は、東日本ではおよそ四秒ごと、西日本や九州では二秒ごと。長崎の五島列島の一部には、一秒ごとに光るものもいます。どうして違うのかは、まだよく分かっていません。",
        sources: [WN_HOTARU_HIKARI],
      },
      {
        stage: "暮らし",
        title: "蛍を見に行く夜",
        text: "月明かりがなく、蒸して暖かく、風のない夜。八時過ぎから九時半ごろが、いちばんよく飛ぶ時間です。",
        sources: [WN_HOTARU_YORU],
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
    head: "黄色みを帯びる、梅の実",
    parts: [
      {
        stage: "情景",
        text: "梅の実が、黄ばんで熟すころ。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "青い梅が、少しずつ黄色みを帯びていきます。",
        sources: [KURASHI],
      },
      {
        stage: "文化・歴史",
        title: "「梅雨」という名前",
        text: "「梅雨」という名前には、いくつかの説があります。梅の実が黄色く熟すころの雨だから。かびが生えやすく「黴雨（ばいう）」と呼ばれたのが転じたから。\nこの言葉が日本に伝わったのは平安時代とされ、そのころは「五月雨（さみだれ）」と呼ぶのが主でした。",
        sources: [GENDAI_TSUYU],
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
    head: "冬に芽吹いた草の、夏の姿",
    parts: [
      {
        stage: "情景",
        text: "夏枯草の花穂が黒ずみ、枯れたように見えるころ。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "冬至の初候「乃東生」で芽を出した草です。\n昼がいちばん長くなるころ、同じ草が枯れて見えます。",
        sources: [KURASHI, KOYOMI_WIKI],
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
    head: "水辺に、花菖蒲",
    parts: [
      {
        stage: "情景",
        text: "花菖蒲が、咲き始めるころ。",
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
        text: "花菖蒲には、江戸・肥後・伊勢の三つの系統があります。\n江戸時代の終わり、自らを菖翁と名のった旗本の松平定朝は、六十年あまりをかけて新しい花を生み出しました。天保のころには、堀切が花菖蒲の名所として知られ、錦絵にも描かれます。",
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
    parts: [
      {
        stage: "情景",
        text: "半夏（はんげ）が、生え始めるころ。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "「半夏」は、烏柄杓（からすびしゃく）の別の名前です。",
        sources: [KURASHI],
      },
      {
        stage: "文化・歴史",
        title: "半夏半作と、半夏雨",
        text: "半夏生のころまでに田植えを終えないと「半夏半作」、収穫が半分に減ると伝えられてきました。\nまた、このころは「半夏雨」と呼ばれる大雨になることが多い、ともいわれます。",
        sources: [WN_HANGE],
      },
      {
        stage: "暮らし",
        title: "田植えのあとの、タコ",
        text: "関西の米どころには、半夏生にタコを食べる習わしがあります。植えた苗が、タコの足のようにしっかり根付くように、との願いが込められているとされます。\n香川では、麦刈りや田植えを手伝った人に、うどんをふるまってねぎらいました。",
        sources: [WN_HANGE],
      },
    ],
    origin: { text: "中国の暦のころから、名前は変わっていません。\n「半夏生」は今も雑節として、暦に日付が載っています。", sources: [KOYOMI_WIKI] },
    tie: "半夏",
    checked: "2026-12-22",
  },
  温風至: {
    art: {
      file: "kou-atsukaze",
      alt: "夏の風に揺れる、野の草むら",
      credit: "ChatGPT（AI 生成）",
    },
    head: "熱をはらんだ、夏の風",
    parts: [
      { stage: "情景", text: "熱い風が、吹き始めるころ。", sources: [KURASHI] },
      {
        stage: "発見",
        text: "温風は、梅雨明けのころに吹く南風のこと。\n日に日に、暑さが増していきます。",
        sources: [KURASHI],
      },
      {
        stage: "科学",
        title: "二つの高気圧の境目が、北へ",
        text: "梅雨前線は、南から張り出す暖かく湿った太平洋高気圧と、北の冷たいオホーツク海高気圧がぶつかる境目にできます。\n夏に向かって太平洋高気圧が強まると、境目は北へ押し上げられ、晴れる日が多くなっていきます。\n候の名前の熱い風は、この梅雨の終わりのころ、南から吹いてくる風です。",
        sources: [JMA_KIDS_TSUYU, TENKI_TSUYUAKE, KURASHI],
      },
    ],
    origin: { text: SAME, sources: [KOYOMI_WIKI] },
    tie: "風",
    checked: "2026-12-22",
  },
  蓮始開: {
    art: {
      file: "kou-hasu",
      alt: "大きな葉の間に開いた薄紅の蓮の花",
      credit: "ChatGPT（AI 生成）",
    },
    head: "朝の水面に、蓮の花",
    parts: [
      { stage: "情景", text: "蓮の花が、咲き始めるころ。", sources: [KURASHI] },
      {
        stage: "発見",
        text: "優美で清らかな蓮は、天上の花にたとえられます。",
        sources: [KURASHI],
      },
      {
        stage: "科学",
        title: "四日間の花",
        text: "蓮の花は夜明けとともに開き、日が高くなると閉じます。開いた花を楽しめるのは、午前中の早い時間だけです。\n一日目はわずかに開いて閉じ、二日目に大きく開いて見ごろに。三日目はさらに開いて色が白っぽくなり、四日目に開ききって散ります。",
        sources: [KORAKUEN_HASU],
      },
      {
        stage: "文化・歴史",
        title: "二千年の眠りから",
        text: "一九五一年、植物学者の大賀一郎は、千葉の検見川の地層から見つかった三粒の蓮の実のうち、一粒を芽吹かせました。\n同じ地層の丸木舟の年代から、およそ二千年前の実と推定されています。この花は「大賀ハス」と呼ばれ、各地で咲いています。",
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
    head: "空を覚える、鷹の子",
    parts: [
      {
        stage: "情景",
        text: "鷹の子が、飛ぶ技を覚えるころ。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "巣立ちを迎え、獲物をとらえながら一人前になっていきます。",
        sources: [KURASHI],
      },
      {
        stage: "科学",
        title: "子育ての狩り",
        text: "オオタカは、山地から平地の森で子を育てます。都市の近くで繁殖が確かめられたこともあります。\nひなが小さいうちは、メスがひなを温めるために巣を離れにくく、オスが小さな獲物を運びます。ひなが育つと、メスも狩りに出て、少し大きな獲物を持ち帰ります。\nふだんの獲物も、オスはスズメからハトほど、メスはムクドリからカラスほどの鳥と、大きさが違います。",
        sources: [CANON_OOTAKA, SUNTORY_OOTAKA],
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
    head: "花から実へ、桐の夏",
    parts: [
      {
        stage: "情景",
        text: "桐の花が、実を結び始めるころ。",
        sources: [KURASHI],
      },
      {
        stage: "文化・歴史",
        title: "花と葉の紋",
        text: "桐の花と葉を形にした桐紋は、日本の家紋の代表の一つです。",
        sources: [GOV_KIRI],
      },
      {
        stage: "暮らし",
        text: "桐は、箪笥や下駄など、暮らしの道具に欠かせない木です。",
        sources: [KURASHI],
      },
    ],
    origin: { text: "中国の暦では、ここは蛍の候（腐草為蛍）でした。\n日本の暦は蛍を芒種へ移し、ここに桐を置きました。\n中国の暦では、桐の花は春の清明の候（桐始華）でした。花から実へ、桐の話は夏に続きます。", sources: [KOYOMI_WIKI] },
    tie: "桐",
    checked: "2026-12-22",
  },
  土潤溽暑: {
    art: {
      file: "kou-mushiatsu",
      alt: "雨のしずくが残る、湿った土と夏草",
      credit: "ChatGPT（AI 生成）",
    },
    head: "じっとりと、蒸す土",
    parts: [
      {
        stage: "情景",
        text: "土がじっとりとして、蒸し暑くなるころ。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "蒸し暑いことを、「溽暑（じょくしょ）」と言います。",
        sources: [KURASHI],
      },
      {
        stage: "科学",
        title: "汗が乾かない暑さ",
        text: "蒸し暑さのもとは、空気の湿り気です。湿度が高いと汗が乾きにくくなり、体の熱を逃がしにくくなります。\n熱中症の目安に使われる「暑さ指数」は、気温だけでなく、湿度や日差しの熱を取り入れて計算されます。日の当たる屋外では、その七割を湿り気を含めて測る温度（湿球温度）が占めます。",
        sources: [SAITAMA_WBGT],
      },
      {
        stage: "暮らし",
        title: "暑さ指数に、目を",
        text: "同じ気温の日でも、湿った日は体にこたえます。天気予報で暑さ指数を見かけたら、目を留めてみてください。",
        sources: [SAITAMA_WBGT],
      },
    ],
    origin: { text: SAME, sources: [KOYOMI_WIKI] },
    tie: "暑",
    checked: "2026-12-22",
  },
  大雨時行: {
    art: {
      file: "kou-taiu",
      alt: "向こうの林を白く煙らせて降る、夏の大雨",
      credit: "ChatGPT（AI 生成）",
    },
    head: "ときどきの、夏の大雨",
    parts: [
      { stage: "情景", text: "ときどき、大雨が降るころ。", sources: [KURASHI] },
      {
        stage: "発見",
        text: "湧き上がる入道雲が夕立になり、乾いた大地を潤します。",
        sources: [KURASHI],
      },
      {
        stage: "科学",
        title: "午後に湧く雲",
        text: "夏の強い日差しで、地面近くの湿った空気が暖められて上昇し、積乱雲ができて雨を降らせます。\n午後になって地面近くの気温が上がると、上空との温度の差が大きくなり、上昇する空気の流れが起こりやすくなります。夕立が夕方に多いのは、そのためです。",
        sources: [JMA_KIDS_YUDACHI],
      },
    ],
    origin: { text: SAME, sources: [KOYOMI_WIKI] },
    tie: "雨",
    checked: "2026-12-22",
  },
};
