// 候の話：立秋から霜降までの 18 候（下書き、12/22 渡辺さん「残りの69の下書きをまずは完成させ」）。決まりは ../kouNotes.ts の頭と docs/koyomi.md 3b。
// 情景・発見・暮らしは暮らし歳時記「七十二候」の説明だけで書く（12/22 WebFetch の要約＝説明の事実の箇条書きで読んだ。原文の一字一句は写していない。公開前に原文と照らす）。
// 文化・歴史は暦Wiki「七十二候」の表（宣明暦以前・貞享暦・宝暦暦以降、12/21 WebFetch の要約）。中国の名前の言い換えは字の意味から（公開前に辞書と照らす）。
import type { KouNote } from "../kouNotes";
import {
  ENV_MAGAN,
  HONDA_TENTOU,
  IMIDAS_210,
  IMIDAS_SHIGURE,
  JMA_FUKUOKA_SHIMO,
  JMA_KAMINARI,
  JMA_KISETSU_YOGO,
  JMA_SAT_KIRI,
  KOBE_HIGURASHI,
  KOYOMI_WIKI,
  KURASHI,
  MATSUE_MOMEN,
  METOFFICE_DEW,
  METRO_KOROGI,
  NOAA_CRICKET,
  SAMAC_91,
  SAME_NAME as SAME,
  STRIX_SEKIREI,
  TARC_INE,
  TENKI_KIKU,
  TENKI_TSUBAMESARU,
  WN_KOUYOU,
  WN_MUSHI,
  ZENNOH_RAKUSUI,
} from "./sources";

export const KOU_NOTES_AKI: Readonly<Record<string, KouNote>> = {
  涼風至: {
    art: {
      file: "kou-suzukaze",
      alt: "穂の出始めた薄と、秋の草花",
      credit: "ChatGPT（AI 生成）",
    },
    head: "夏の終わりに、涼しい風",
    parts: [
      {
        stage: "情景",
        text: "涼しい風が、吹き始めるころ。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "まだ暑いからこそ、ふとしたときに涼しさを感じます。\n立春の初候が春の風だったように、暦の秋も風から始まります。",
        sources: [KURASHI, KOYOMI_WIKI],
      },
      {
        stage: "科学",
        title: "暦の秋と、残る暑さ",
        text: "気象庁の言葉では、立秋から秋分までの暑さを「残暑」と呼びます。暦の上で秋が始まっても、暑さは「残るもの」として数えられています。\n一方の「盛夏」は、おおよそ梅雨明けから八月いっぱい。立秋は、その盛夏のさなかに置かれています。涼しい風は、暑さの終わりではなく、その中にまじり始めるものです。",
        sources: [JMA_KISETSU_YOGO],
      },
    ],
    origin: { text: SAME, sources: [KOYOMI_WIKI] },
    tie: "涼",
    checked: "2026-12-22",
  },
  寒蝉鳴: {
    art: {
      file: "kou-higurashi",
      alt: "木の幹にとまる、ひぐらし",
      credit: "ChatGPT（AI 生成）",
    },
    head: "夕暮れに、ひぐらしの声",
    parts: [
      {
        stage: "情景",
        text: "ひぐらしが、カナカナと鳴き始めるころ。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "日暮れに響く声は、涼しさを感じさせます。",
        sources: [KURASHI],
      },
      {
        stage: "科学",
        title: "夕方と、夜明けの声",
        text: "ひぐらしは、夕方と早朝に、いっせいに「カナカナ」と鳴きます。曇りの日には、昼間に鳴くこともあります。\n成虫は六月下旬ごろに現れ、七月から八月に多く、九月まで鳴き続けます。夏の初めから聞こえている声が、涼しさとともに耳に残るようになるころです。",
        sources: [KOBE_HIGURASHI],
      },
    ],
    origin: { text: "中国の暦では、ひぐらしの候は一つ後の立秋の終わりにありました。\n貞享暦ではさらに後の処暑に置かれ、宝暦暦でここへ移りました。", sources: [KOYOMI_WIKI] },
    tie: "蝉",
    checked: "2026-12-22",
  },
  蒙霧升降: {
    art: {
      file: "kou-fukakiri",
      alt: "山あいの谷に立ちこめる、深い霧",
      credit: "ChatGPT（AI 生成）",
    },
    head: "立ちこめる、深い霧",
    parts: [
      { stage: "情景", text: "深い霧が、立ちこめるころ。", sources: [KURASHI] },
      {
        stage: "発見",
        text: "秋は「霧」、春は「霞」と呼び分けます。",
        sources: [KURASHI],
      },
      {
        stage: "科学",
        title: "晴れて、風の弱い夜に",
        text: "夜から朝にかけて、晴れて風が弱いと、地面から熱が逃げて空気が冷えます。この冷え込み（放射冷却）でできる霧を、「放射霧」と呼びます。\n放射霧は、日が昇って気温が上がるとともに薄くなり、昼ごろには消えることが多い霧です。",
        sources: [JMA_SAT_KIRI],
      },
    ],
    origin: { text: "中国の暦では、ここはひぐらしの候（寒蝉鳴）でした。\n貞享暦でも霧の候でしたが、宝暦暦で名前が今の形になりました。", sources: [KOYOMI_WIKI] },
    tie: "霧",
    checked: "2026-12-22",
  },
  綿柎開: {
    art: {
      file: "kou-wata",
      alt: "はじけた実からのぞく白い綿と、綿の花",
      credit: "ChatGPT（AI 生成）",
    },
    head: "はじけた実から、白い綿",
    parts: [
      {
        stage: "情景",
        text: "綿の実が開き、白い綿がのぞき始めるころ。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "名前の「柎」は、花のがくのこと。\nがくに守られて育った実がはじけ、中の綿が顔を出します。",
        sources: [KURASHI],
      },
      {
        stage: "文化・歴史",
        title: "麻から、木綿へ",
        text: "日本に木綿が入ってきたのは、十四世紀から十五世紀ごろ。中国や朝鮮半島から来る高級な品で、そのころの着るものは麻が中心でした。\n十五世紀の終わりには国内で作られ始め、江戸時代の前期には、関東から九州のほとんどの地域で、木綿が作られ、織られるようになりました。",
        sources: [MATSUE_MOMEN],
      },
    ],
    origin: { text: "中国の暦では、ここは鷹の候（鷹乃祭鳥）でした。\n貞享暦ではひぐらしの候、宝暦暦で綿の候になりました。", sources: [KOYOMI_WIKI] },
    tie: "綿",
    checked: "2026-12-22",
  },
  天地始粛: {
    art: {
      file: "kou-tenchi",
      alt: "実り始めた田と、山すその里",
      credit: "ChatGPT（AI 生成）",
    },
    head: "暑さが、少しずつしずまる",
    parts: [
      {
        stage: "情景",
        text: "天地の暑さが、ようやくおさまり始めるころ。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "「粛」は、縮む、しずまるという意味です。",
        sources: [KURASHI],
      },
      {
        stage: "文化・歴史",
        title: "二百十日",
        text: "立春から数えて二百十日目、九月一日ごろの「二百十日」は、台風の来る時期に重なり、農家にとって大変な厄日とされてきました。\n風雨の災いから作物を守るよう祈る「風祭」も、この前後に行われてきました。越中八尾の「おわら風の盆」も、その一つとされています。",
        sources: [IMIDAS_210],
      },
    ],
    origin: { text: SAME, sources: [KOYOMI_WIKI] },
    tie: "粛",
    checked: "2026-12-22",
  },
  禾乃登: {
    art: {
      file: "kou-minoru",
      alt: "黄金色に実って穂を垂れる稲",
      credit: "ChatGPT（AI 生成）",
    },
    head: "穂を垂れる、実りの稲",
    parts: [
      { stage: "情景", text: "稲が実り、穂を垂らすころ。", sources: [KURASHI] },
      {
        stage: "発見",
        text: "「禾」は、稲穂が実った様子をかたどった字です。",
        sources: [KURASHI],
      },
      {
        stage: "科学",
        title: "穂が出て、実るまで",
        text: "稲の穂の先が、いちばん上の葉（止葉）の付け根から顔を出すことを、「出穂」と呼びます。田んぼ全体の半分の穂が出た日が、「出穂期」です。\n花が受精を終えると、もみの中に養分がたまる「登熟」が始まります。穂が出て花が咲いてから、実りきるまでの間です。",
        sources: [TARC_INE],
      },
    ],
    origin: { text: SAME, sources: [KOYOMI_WIKI] },
    tie: "禾",
    checked: "2026-12-22",
  },
  草露白: {
    art: {
      file: "kou-tsuyu",
      alt: "露をのせた薄と、秋の野の花",
      credit: "ChatGPT（AI 生成）",
    },
    head: "草の上に、白い露",
    parts: [
      {
        stage: "情景",
        text: "草に降りた露が、白く光って見えるころ。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "朝夕の涼しさが、際立ってきます。",
        sources: [KURASHI],
      },
      {
        stage: "科学",
        title: "冷えた草に、水のつぶ",
        text: "露は、ものの表面が、まわりの空気の「露点」より冷えたときにできます。空気中の水蒸気が、その表面で小さな水のつぶに変わるのです。\n地面からの熱が伝わりにくい草の葉や車の屋根は、露がつきやすい場所です。高気圧に覆われた、穏やかな夜によく見られます。",
        sources: [METOFFICE_DEW],
      },
    ],
    origin: { text: "中国の暦では、ここは雁の候（鴻雁来）でした。\n貞享暦は雁を秋分の初めへ移し、ここを草の露にしました。雁は宝暦暦で寒露へ移っています。", sources: [KOYOMI_WIKI] },
    tie: "露",
    checked: "2026-12-22",
  },
  鶺鴒鳴: {
    art: {
      file: "kou-sekirei",
      alt: "川の石の上で鳴く、せきれい",
      credit: "ChatGPT（AI 生成）",
    },
    head: "水辺に、せきれいの声",
    parts: [
      {
        stage: "情景",
        text: "せきれいが、鳴き始めるころ。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "せきれいは日本の神話にも登場し、「恋教え鳥」という別の名前もあります。",
        sources: [KURASHI],
      },
      {
        stage: "科学",
        title: "北から広がった、ハクセキレイ",
        text: "町でよく見かけるハクセキレイは、一九三〇年代までは本州で子育てをしていませんでした。\n一九五五年ごろまでに東北へ、一九八〇年ごろまでには本州の中部まで、海岸沿いに子育ての場所を広げ、一九七〇年代には内陸にも広がりました。今ではすっかり身近な鳥です。",
        sources: [STRIX_SEKIREI],
      },
    ],
    origin: { text: "中国の暦では、ここは燕が帰る候（玄鳥帰）でした。\n日本の暦は燕を次の候へ移し、ここをせきれいにしました。", sources: [KOYOMI_WIKI] },
    tie: "鶺鴒",
    checked: "2026-12-22",
  },
  玄鳥去: {
    art: {
      file: "kou-tsubamesaru",
      alt: "夕空を南へ渡っていく燕",
      credit: "ChatGPT（AI 生成）",
    },
    head: "燕を見送る季節",
    parts: [
      {
        stage: "情景",
        text: "燕が子育てを終え、南へ帰るころ。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "春の清明に「玄鳥至」で来た燕が、ここで去っていきます。",
        sources: [KURASHI, KOYOMI_WIKI],
      },
      {
        stage: "科学",
        title: "渡る前の、大きなねぐら",
        text: "巣立った若い燕は、出発の日まで、水辺の葦原や大きな木に集まって暮らします。二度目の子育てを終えた親鳥も加わり、秋には数千から数万羽の群れになることもあります。\n親鳥から先に南へ発ち、若い燕は渡る力がつくのを待つ、ともいわれます。多くは十月ごろまでに出発し、九州や南西の島々を通って、フィリピンやマレーシアなどの東南アジアを目指します。",
        sources: [TENKI_TSUBAMESARU],
      },
    ],
    origin: { text: "中国の暦では、ここは「群鳥養羞」、鳥たちが冬に備えて食べものをたくわえる候でした。\n日本の暦は、一つ前にあった燕の候をここへ移しています。", sources: [KOYOMI_WIKI] },
    tie: "玄鳥",
    checked: "2026-12-22",
  },
  雷乃収声: {
    art: {
      file: "kou-kaminariosamu",
      alt: "高く澄んだ秋の空と、薄の野",
      credit: "ChatGPT（AI 生成）",
    },
    head: "遠のいていく、夏の雷",
    parts: [
      {
        stage: "情景",
        text: "夏のあいだ鳴っていた雷が、声をおさめていくころ。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "春分の末候「雷乃発声」で鳴り始めた雷が、ここで声をおさめます。\n春分と秋分に、雷の始まりと終わりが置かれています。",
        sources: [KURASHI, KOYOMI_WIKI],
      },
      {
        stage: "科学",
        text: "雷が冬にやむわけではありません。\n日本海の沿岸では、冬に雷が多くなります。大陸からの寒気が海で暖められて、雷雲ができるためです。",
        sources: [JMA_KAMINARI],
      },
    ],
    origin: { text: "中国の暦でも、ここは雷の候でした。\n貞享暦では一度、雁の候（鴻雁来）に替わり、宝暦暦で雷が戻りました。", sources: [KOYOMI_WIKI] },
    tie: "雷",
    checked: "2026-12-22",
  },
  蟄虫坏戸: {
    art: {
      file: "kou-mushikakure",
      alt: "落ち葉の土手の穴に、こもる虫",
      credit: "ChatGPT（AI 生成）",
    },
    head: "土の戸を閉じる、虫たち",
    parts: [
      {
        stage: "情景",
        text: "虫が土にもぐり、入口をふさぐころ。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "冬ごもりの支度の季節です。\n春の啓蟄の候「蟄虫啓戸」で、この戸がひらかれます。",
        sources: [KURASHI, KOYOMI_WIKI],
      },
      {
        stage: "科学",
        title: "集まって、冬を越す",
        text: "冬を越す虫の姿は、種類によってさまざまです。ナミテントウは、十一月ごろになると、冬を越すために白い建物などに集まります。\n一匹でいるより、集まって冬を越すほうが、生き残る割合が高くなるとされています。越冬の場所を探して、家の中へ入ってくることもあります。",
        sources: [HONDA_TENTOU],
      },
    ],
    origin: { text: SAME, sources: [KOYOMI_WIKI] },
    tie: "戸",
    checked: "2026-12-22",
  },
  水始涸: {
    art: {
      file: "kou-mizukaruru",
      alt: "水を落とし、刈り取りの進む秋の田",
      credit: "ChatGPT（AI 生成）",
    },
    head: "水を落とした、秋の田",
    parts: [
      {
        stage: "情景",
        text: "田の水を抜き、稲刈りの支度をするころ。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "井戸の水が枯れ始めるころ、という見方もあります。",
        sources: [KURASHI],
      },
      {
        stage: "科学",
        title: "刈り取りの前の、水",
        text: "実りの時期の田んぼでは、穂が出てからしばらくは、水を切らさないことが大切とされます。\n水を落とすのは、刈り取りのおよそ五日から七日前まで。早く水を抜きすぎると、実りの後半に稲の力が落ち、米の質にも響くと考えられています。",
        sources: [ZENNOH_RAKUSUI],
      },
    ],
    origin: { text: SAME, sources: [KOYOMI_WIKI] },
    tie: "水",
    checked: "2026-12-22",
  },
  鴻雁来: {
    art: {
      file: "kou-gankitaru",
      alt: "稲架の並ぶ田の上を、列になって渡る雁",
      credit: "ChatGPT（AI 生成）",
    },
    head: "北から渡ってくる、雁",
    parts: [
      { stage: "情景", text: "雁が、渡ってくるころ。", sources: [KURASHI] },
      {
        stage: "発見",
        text: "春の清明に北へ帰った雁が、ふたたびやってきます。",
        sources: [KURASHI, KOYOMI_WIKI],
      },
      {
        stage: "科学",
        title: "宮城の沼に、十数万羽",
        text: "二〇一〇年から二〇一四年の調査の平均では、東北地方で冬を越すマガンはおよそ十五万羽。そのほとんどが、宮城県の北部に集まっていました。\n蕪栗沼におよそ六万羽、伊豆沼におよそ五万羽。春の「鴻雁北」で北へ帰っていった雁の群れが、秋にはまた渡ってきます。",
        sources: [ENV_MAGAN],
      },
    ],
    origin: { text: "中国の暦では、ここは「鴻雁来賓」、雁が客として来る候でした。\n貞享暦では「棗栗零」、宝暦暦で雁の候が戻りました。", sources: [KOYOMI_WIKI] },
    tie: "雁",
    checked: "2026-12-22",
  },
  菊花開: {
    art: {
      file: "kou-kiku",
      alt: "秋の野に咲く、黄色と薄紅の菊",
      credit: "ChatGPT（AI 生成）",
    },
    head: "秋の庭に、菊の花",
    parts: [
      { stage: "情景", text: "菊の花が、咲き始めるころ。", sources: [KURASHI] },
      {
        stage: "文化・歴史",
        title: "高貴な花、薬の草",
        text: "菊は、平安時代に中国から伝わったといわれます。高貴な花として、また薬草として大切にされ、王朝の暮らしを彩りました。\n鎌倉時代の初め、後鳥羽上皇は十六弁の菊紋を自らの印とし、やがてそれが天皇家の紋として定着していきます。江戸時代には品種づくりが盛んになり、富士山や人形をかたどる「菊細工」も生まれました。",
        sources: [TENKI_KIKU],
      },
      {
        stage: "暮らし",
        text: "旧暦では、重陽の節供のころ。菊で長寿を願いました。",
        sources: [KURASHI],
      },
    ],
    origin: { text: "中国の暦では、ここは「雀入大水為蛤」、雀が海に入って蛤になるという候でした。\n菊の候は中国の暦では一つ後（菊有黄華）にあり、宝暦暦でここへ移りました。", sources: [KOYOMI_WIKI] },
    tie: "菊",
    checked: "2026-12-22",
  },
  // 12/22 渡辺さんの見本「72 本の小さな自然誌」の形（節に小見出し、題材を資料から広げる）。
  蟋蟀在戸: {
    art: {
      file: "kou-kirigirisu",
      alt: "古い家の戸口の石に、こおろぎ",
      credit: "ChatGPT（AI 生成）",
    },
    head: "秋の声が、戸口まで",
    parts: [
      {
        stage: "情景",
        text: "戸口で、秋の虫が鳴くころ。\n日が暮れるのが早くなり、夜の空気にも冷たさを感じる季節。\n草むらから聞こえていた虫の声に、ふと耳を澄ませたくなります。\n七十二候は、そんな秋の深まりを、戸口にいる小さな虫の姿で表しました。",
        sources: [KURASHI],
      },
      {
        stage: "科学",
        title: "虫の声にも、気温が表れる",
        text: "こおろぎの声は、雄が左右の前翅（まえばね）をこすり合わせて出す音です。\n翅の裏には、やすりのような細かい刻みがあります。それをもう一方の翅にこすりつけて、音を鳴らしています。\nこおろぎは、まわりの気温で体の温かさが変わる生きものです。暖かい夜ほど翅を速く動かせるので、同じ種類でも、冷えた夜には鳴き方がゆっくりになります。\nただし、気温と鳴き方の関係は、虫の種類や鳴き声の種類、温度の範囲によって違います。声から気温を言い当てられるわけではありません。\n秋の虫の声には、夜の冷え込みも少し映っています。",
        sources: [WN_MUSHI, METRO_KOROGI, NOAA_CRICKET],
      },
      {
        stage: "文化・歴史",
        title: "昔の人が聞いていた秋",
        text: "昔の日本では、今のこおろぎを「きりぎりす」と呼ぶことがありました。\n百人一首にも、こんな歌が残されています。\n［歌］\n虫の声と、霜の降りる寒い夜。八百年ほど前の歌にも、秋の深まる夜が描かれています。",
        verse: {
          lines: ["きりぎりす", "鳴くや霜夜の", "さむしろに", "衣かたしき", "ひとりかも寝む"],
          by: "後京極摂政前太政大臣（藤原良経）",
        },
        sources: [SAMAC_91, KURASHI],
      },
      {
        stage: "暮らし",
        title: "今夜、耳を澄ませて",
        text: "窓を開けたときや、夜の帰り道。\n虫の声が聞こえたら、その鳴き方や夜の空気にも、少しだけ意識を向けてみてください。\n秋は、木々の色だけでなく、音にも表れます。",
        sources: [KURASHI],
      },
    ],
    origin: {
      text: "中国の暦では、ここは菊の候（菊有黄華）でした。\n一方、夏の小暑には、同じ虫が壁にいる「蟋蟀居壁」という候がありました。\n夏は壁に、秋は戸口に。虫のいる場所の違いにも、昔の人は季節の移ろいを見ていたのでしょう。",
      sources: [KOYOMI_WIKI],
    },
    tie: "蟋蟀",
    checked: "2026-12-22",
  },
  霜始降: {
    art: {
      file: "kou-shimo",
      alt: "霜の降りた草と落ち葉",
      credit: "ChatGPT（AI 生成）",
    },
    head: "山里に、初めての霜",
    parts: [
      {
        stage: "情景",
        text: "山里に、霜が降り始めるころ。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "春の穀雨の候「霜止出苗」で止んだ霜が、ここでまた降り始めます。",
        sources: [KURASHI, KOYOMI_WIKI],
      },
      {
        stage: "科学",
        title: "気温が零度より上でも、葉は凍る",
        text: "霜は、ものの表面が零度より下まで冷え、空気中の水蒸気が細かな氷の結晶になって、表面につくものです。\n晴れて風の弱い夜は、地面や草が熱を失って、まわりの空気より冷たくなります。そのため、天気予報の気温が零度より高くても、草の葉や地面には霜が降りることがあります。気象台の資料は、晴れて風が弱く、気温が三、四度まで下がると霜が降りやすい、としています。\n風が吹くと、地面の近くで冷えた空気がまわりと混ざり、冷え方は弱まります。",
        sources: [JMA_FUKUOKA_SHIMO],
      },
      {
        stage: "暮らし",
        title: "晴れた夜の、予報に",
        text: "雲のない夜に、風も弱い予報が出ていたら、明け方の草の上を見てみてください。",
        sources: [JMA_FUKUOKA_SHIMO],
      },
    ],
    origin: { text: "中国の暦では、ここは「豺乃祭獣」、山犬が獲物を並べる候でした。\n江戸時代の貞享暦で、日本の暦は霜に替えました。", sources: [KOYOMI_WIKI] },
    tie: "霜",
    checked: "2026-12-22",
  },
  霎時施: {
    art: {
      file: "kou-kosame",
      alt: "色づき始めた林に、静かに降る小雨",
      credit: "ChatGPT（AI 生成）",
    },
    head: "ときどきの、秋の小雨",
    parts: [
      { stage: "情景", text: "ときどき、小雨が降るころ。", sources: [KURASHI] },
      {
        stage: "発見",
        text: "「霎」は、「しぐれ」と読むこともあります。",
        sources: [KURASHI],
      },
      {
        stage: "文化・歴史",
        title: "降っては止む、初時雨",
        text: "ぱらぱらと降っては止み、また降っては止みながら、数時間で通り過ぎていく雨。それが時雨です。天気予報の「一時、雨」とは違い、初冬の季節感をともなう雨の呼び名です。\n冬の季節風が吹き始めるころ、その冬はじめての時雨を「初時雨」と呼びます。\n［歌］\n松尾芭蕉の亡くなった日は、初時雨のころにあたり、「時雨忌」と呼ばれています。",
        verse: { lines: ["初しぐれ", "猿も小蓑を", "ほしげなり"], by: "松尾芭蕉（猿蓑）" },
        sources: [IMIDAS_SHIGURE],
      },
    ],
    origin: { text: "中国の暦では、ここは「草木黄落」、草木の葉が黄ばんで落ちる候でした。\n貞享暦では「蔦楓紅葉」、宝暦暦で雨の候になり、色づく葉は次の候へ移りました。", sources: [KOYOMI_WIKI] },
    tie: "霎",
    checked: "2026-12-22",
  },
  楓蔦黄: {
    art: {
      file: "kou-momiji",
      alt: "赤や黄に色づいた楓と、幹をはう蔦",
      credit: "ChatGPT（AI 生成）",
    },
    head: "色づく、楓と蔦",
    parts: [
      { stage: "情景", text: "楓や蔦の葉が、色づくころ。", sources: [KURASHI] },
      {
        stage: "科学",
        title: "黄色は、もとからあった色",
        text: "葉の黄色い色素は、夏のあいだも葉の中にあります。ふだんは緑の色素が多いので、緑に見えているだけです。落葉の前に緑の色素が分解されると、残った黄色が見えてきます。\n赤い色は、アントシアニンという色素によるものです。昼と夜の気温の差や、日当たりが深く関わり、日当たりのよい葉ほど早く鮮やかに色づくとされます。木の種類や年によっても色づき方は違い、一つの条件だけでは決まりません。",
        sources: [WN_KOUYOU],
      },
      { stage: "暮らし", text: "紅葉狩りの季節です。", sources: [KURASHI] },
    ],
    origin: { text: "中国の暦では、ここは「蟄虫咸俯」、虫たちがみな冬ごもりに入る候でした。\n貞享暦では「鶯雛鳴」、宝暦暦で色づく葉の候になりました。", sources: [KOYOMI_WIKI] },
    tie: "楓",
    checked: "2026-12-22",
  },
};
