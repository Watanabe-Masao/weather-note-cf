// 候の話：立秋から霜降までの 18 候（下書き、12/22 渡辺さん「残りの69の下書きをまずは完成させ」）。決まりは ../kouNotes.ts の頭と docs/koyomi.md 3b。
// 情景・発見・暮らしは暮らし歳時記「七十二候」の説明だけで書く（12/22 WebFetch の要約＝説明の事実の箇条書きで読んだ。原文の一字一句は写していない。公開前に原文と照らす）。
// 文化・歴史は暦Wiki「七十二候」の表（宣明暦以前・貞享暦・宝暦暦以降、12/21 WebFetch の要約）。中国の名前の言い換えは字の意味から（公開前に辞書と照らす）。
import type { KouNote } from "../kouNotes";
import {
  ENV_MAGAN,
  HONDA_TENTOU,
  KOBE_HIGURASHI,
  KOYOMI_WIKI,
  KURASHI,
  MATSUE_MOMEN,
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
    turn: "夏の大雨のあと、ふと涼しい風が混じりはじめます。",
    parts: [
      {
        stage: "情景",
        text: "涼しい風が、吹き始めるころ。\n昼の暑さは、まだ真夏のままです。\n夕方、ふいに吹いてきた風に、少しだけひんやりしたものがまじります。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "まだ暑いからこそ、ふとしたときに涼しさを感じます。\n立春の初候が春の風だったように、暦の秋も風から始まります。",
        sources: [KURASHI, KOYOMI_WIKI],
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
    head: "夏の初めからいた声",
    turn: "昼の田んぼの蛙から、夕暮れのひぐらしへ。声が、日の暮れる方へ移ります。",
    parts: [
      {
        stage: "情景",
        text: "ひぐらしが、カナカナと鳴き始めるころ。\n日が傾くころ、林の奥から、澄んだ声が届きます。\n昼の蝉が静まったあとに、よく通る声です。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "ひぐらしは、六月下旬ごろにはもう現れ、夏のあいだ鳴いています。\n暦は、その声を秋の入口に置きました。",
        sources: [KOBE_HIGURASHI],
      },
      {
        stage: "科学",
        title: "夕方と、夜明けの声",
        text: "ひぐらしは、夕方と夜明けに、いっせいに鳴きます。曇りの日には、昼間に鳴くこともあります。\n九月まで、声は続きます。",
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
    turn: "涼しい風が吹くころ、朝の水辺や山に霧が立ちます。",
    parts: [
      { stage: "情景", text: "深い霧が、立ちこめるころ。\n朝の川沿いの道が、白い霧に包まれています。\n少し先の木も、輪郭だけになって並んでいます。", sources: [KURASHI] },
      {
        stage: "発見",
        text: "秋は「霧」、春は「霞」と呼び分けます。",
        sources: [KURASHI],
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
    head: "がくに守られた、白い綿",
    turn: "桐の実のあと、秋の畑では綿の実がはじけます。",
    parts: [
      {
        stage: "情景",
        text: "綿の実が開き、白い綿がのぞき始めるころ。\n畑の綿の木で、茶色くなった実がはじけ、白いものがこぼれ出ています。\n指で触れると、ふわりとへこみます。",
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
        text: "日本に木綿が入ってきたのは、十四世紀から十五世紀ごろ。そのころの着るものは、麻が中心でした。\n江戸時代の前期には、関東から九州のほとんどの地域で、木綿が作られ、織られるようになりました。",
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
    turn: "霧の立つ朝を重ねて、天地の暑さがしずまりはじめます。",
    parts: [
      {
        stage: "情景",
        text: "天地の暑さが、ようやくおさまり始めるころ。\n朝夕の空気が、少しずつ軽くなってきました。\n昼の日差しはまだ強くても、日陰に入ると、汗がすっと引いていきます。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "「粛」は、縮む、しずまるという意味です。",
        sources: [KURASHI],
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
    turn: "半夏生のころまでに植えた苗が、穂を垂れるほどに実りました。",
    parts: [
      {
        stage: "情景",
        text: "稲が実り、穂を垂らすころ。\n重くなった稲の穂が、そろって頭を垂れています。\n風が渡ると、穂の擦れ合う乾いた音がします。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "「禾」は、稲穂が実った様子をかたどった字です。",
        sources: [KURASHI],
      },
      {
        stage: "科学",
        title: "実りきるまで",
        text: "稲づくりでは今も、花が咲いてから、もみの中に養分がたまって実りきるまでを、「登熟」と呼びます。",
        sources: [TARC_INE],
      },
    ],
    origin: { text: "中国の暦のころから、名前は変わっていません。\n七十二候のうち、もとのまま残った候のひとつです。", sources: [KOYOMI_WIKI] },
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
    turn: "暑さがしずまると、朝の草に露が白く光ります。",
    parts: [
      {
        stage: "情景",
        text: "草に降りた露が、白く光って見えるころ。\n朝の草むらが、ひと晩のうちに、細かな水の粒で覆われています。\n歩いたあとの草だけ、露が落ちて、緑の筋になっています。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "二十四節気の「白露」の名前を、そのまま朝の草の上に見るような候です。\n朝夕の涼しさが、際立ってきます。",
        sources: [KURASHI, KOYOMI_WIKI],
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
    head: "町の鳥になった、せきれい",
    turn: "夕暮れのひぐらしのあと、水辺にせきれいの声。",
    parts: [
      {
        stage: "情景",
        text: "せきれいが、鳴き始めるころ。\n川原の石の上を、長い尾を上下に振りながら、小さな鳥が歩いていきます。\n飛び立つときに、チチッと短く鳴きます。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "町でよく見かけるハクセキレイは、一九三〇年代までは、本州で子育てをしていませんでした。\n北から少しずつ子育ての場所を広げ、今ではすっかり身近な鳥です。",
        sources: [STRIX_SEKIREI],
      },
      {
        stage: "文化・歴史",
        title: "恋教え鳥",
        text: "せきれいは日本の神話にも登場し、「恋教え鳥」という別の名前もあります。",
        sources: [KURASHI],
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
    head: "渡る前の、大きなねぐら",
    turn: "春に来た燕が、子を育て終えて南へ帰ります。",
    parts: [
      {
        stage: "情景",
        text: "燕が子育てを終え、南へ帰るころ。\n夕方の葦原に、燕が次々と降りていきます。\n日が沈むころには、葦の穂先がわずかにしなっています。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "巣立った若い燕は、出発の日まで、水辺の葦原や大きな木に集まって暮らします。\n秋には、数千から数万羽の群れになることもあります。",
        sources: [TENKI_TSUBAMESARU],
      },
      {
        stage: "科学",
        title: "南への道",
        text: "多くは十月ごろまでに出発し、九州や南西の島々を通って、東南アジアを目指します。",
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
    turn: "春分に鳴りはじめた雷が、秋分で声をおさめます。",
    parts: [
      {
        stage: "情景",
        text: "夏のあいだ鳴っていた雷が、声をおさめていくころ。\n夕立のあとの遠雷を、しばらく聞いていないことに気づきます。\n空の雲も、高く湧く雲から、薄く広がる雲に変わっていきます。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "春分の末候「雷乃発声」で鳴り始めた雷が、ここで声をおさめます。\n春分と秋分に、雷の始まりと終わりが置かれています。",
        sources: [KURASHI, KOYOMI_WIKI],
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
    head: "集まって、冬を越す",
    turn: "蛍の夏が過ぎ、虫たちは土の戸を閉じはじめます。春の蟄虫啓戸でひらいた戸です。",
    parts: [
      {
        stage: "情景",
        text: "虫が土にもぐり、入口をふさぐころ。\n落ち葉の積もった土手で、虫の姿を見かけることが少なくなりました。\n日だまりの壁に、てんとう虫がいくつか身を寄せ合っています。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "冬を越す虫の姿は、種類によってさまざまです。\nナミテントウは、十一月ごろになると、冬を越すために白い建物などに集まります。",
        sources: [HONDA_TENTOU],
      },
      {
        stage: "科学",
        title: "一匹より、集まって",
        text: "一匹でいるより、集まって冬を越すほうが、生き残る割合が高くなるとされています。\n越冬の場所を探して、家の中へ入ってくることもあります。",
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
    head: "実りの前に、水を落とす",
    turn: "春に潤った田の土から、秋は水が引いていきます。",
    parts: [
      {
        stage: "情景",
        text: "田の水を抜き、稲刈りの支度をするころ。\n水を落とした田の土が、端のほうから少しずつ乾いて、白っぽくなっていきます。\n稲の株のあいだに、もう水の光は見えません。",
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
        text: "実りの時期の田んぼでは、穂が出てからしばらくは、水を切らさないことが大切とされます。\n水を落とすのは、刈り取りのおよそ五日から七日前まで。早く抜きすぎると、米の質にも響くと考えられています。",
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
    head: "春に帰った雁が、同じ沼へ",
    turn: "燕が南へ帰ったあと、北から雁が渡ってきます。",
    parts: [
      {
        stage: "情景",
        text: "雁が、渡ってくるころ。\n稲刈りの済んだ田の上を、雁の列が低く渡っていきます。\n春に北へ見送った声が、また同じ空から聞こえてきます。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "春の清明に北へ帰った雁が、ふたたびやってきます。",
        sources: [KURASHI, KOYOMI_WIKI],
      },
      {
        stage: "科学",
        title: "宮城の沼に、十数万羽",
        text: "二〇一〇年から二〇一四年の調査の平均では、東北地方で冬を越すマガンはおよそ十五万羽。そのほとんどが、宮城県の北部に集まっていました。\n蕪栗沼におよそ六万羽、伊豆沼におよそ五万羽。",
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
    head: "長寿を願った、秋の花",
    turn: "綿の実がはじけたあと、秋の庭に菊が咲きます。",
    parts: [
      {
        stage: "情景",
        text: "菊の花が、咲き始めるころ。\n庭先の菊が、黄や白の小さな花を、いくつも開きはじめています。\n朝の冷えた空気に、ほのかな香りがまじります。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "旧暦では、重陽の節供のころ。菊で長寿を願いました。",
        sources: [KURASHI],
      },
      {
        stage: "文化・歴史",
        title: "高貴な花、薬の草",
        text: "菊は、平安時代に中国から伝わったといわれます。高貴な花として、また薬草として大切にされました。\n江戸時代には品種づくりが盛んになり、富士山や人形をかたどる「菊細工」も生まれました。",
        sources: [TENKI_KIKU],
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
    head: "壁から、戸口へ",
    turn: "水辺のせきれいから、夜の戸口のこおろぎへ。声は、昼の鳥から夜の虫へ移りました。",
    parts: [
      {
        stage: "情景",
        text: "戸口で、秋の虫が鳴くころ。\n日が暮れるのが早くなり、夜の空気にも冷たさを感じる季節です。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "中国の暦には、夏の小暑に「蟋蟀居壁」、こおろぎが壁にいる候がありました。\n夏は壁に、秋は戸口に。同じ虫が、季節とともに居場所を変えて書かれています。",
        sources: [KOYOMI_WIKI],
      },
      {
        stage: "科学",
        title: "冷えた夜の、ゆっくりした声",
        text: "こおろぎの声は、雄が左右の前翅（まえばね）をこすり合わせて出す音です。\nまわりの気温で体の温かさが変わる生きものなので、同じ種類でも、冷えた夜には鳴き方がゆっくりになります。\nただし、その関係は虫の種類や鳴き声、温度の範囲によって違い、声から気温を言い当てられるわけではありません。",
        sources: [WN_MUSHI, METRO_KOROGI, NOAA_CRICKET],
      },
      {
        stage: "文化・歴史",
        title: "昔の人が聞いていた秋",
        text: "昔の日本では、今のこおろぎを「きりぎりす」と呼ぶことがありました。\n［歌］\n虫の声と、霜の降りる寒い夜。八百年ほど前の歌にも、秋の深まる夜が描かれています。",
        verse: { lines: ["きりぎりす", "鳴くや霜夜の", "さむしろに", "衣かたしき", "ひとりかも寝む"], by: "後京極摂政前太政大臣（藤原良経）" },
        sources: [SAMAC_91, KURASHI],
      },
    ],
    origin: { text: "中国の暦では、ここは菊の候（菊有黄華）でした。", sources: [KOYOMI_WIKI] },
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
    turn: "草の上の白いものが、露から霜に替わります。",
    parts: [
      {
        stage: "情景",
        text: "山里に、霜が降り始めるころ。\n冷えこんだ朝、畑の端の枯れ草や落ち葉の縁が、白く粉をふいたように見えます。\n山の端を越えた日が差しこむと、その白さは、ほどなく消えていきます。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "春の穀雨の候「霜止出苗」で止んだ霜が、ここでまた降り始めます。",
        sources: [KURASHI, KOYOMI_WIKI],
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
    turn: "霜の降りはじめた山里に、ときどき小雨が通ります。",
    parts: [
      { stage: "情景", text: "ときどき、小雨が降るころ。\n晴れていた空から、さっと細かい雨が落ちてきて、すぐにまた日が差します。\n濡れた落ち葉の色が、少し濃くなっています。", sources: [KURASHI] },
      {
        stage: "発見",
        text: "「霎」は、「しぐれ」と読むこともあります。",
        sources: [KURASHI],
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
    head: "黄色は、もとからあった色",
    turn: "菊が咲くころ、木の葉は色づきはじめます。",
    parts: [
      {
        stage: "情景",
        text: "楓や蔦の葉が、色づくころ。\n林の楓が、ところどころ、黄や赤に変わりはじめています。\n石垣をはう蔦の葉にも、赤みが差しています。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "葉の黄色い色素は、夏のあいだも葉の中にあります。ふだんは緑の色素が多いので、緑に見えているだけです。\n落葉の前に緑の色素が分解されると、残った黄色が見えてきます。",
        sources: [WN_KOUYOU],
      },
      {
        stage: "科学",
        title: "赤い色は、あとから",
        text: "赤い色は、アントシアニンという色素によるものです。昼と夜の気温の差や日当たりが関わるとされ、木の種類や年によっても色づき方は違います。",
        sources: [WN_KOUYOU],
      },
      {
        stage: "暮らし",
        text: "紅葉狩りの季節です。",
        sources: [KURASHI],
      },
    ],
    origin: { text: "中国の暦では、ここは「蟄虫咸俯」、虫たちがみな冬ごもりに入る候でした。\n貞享暦では「鶯雛鳴」、宝暦暦で色づく葉の候になりました。", sources: [KOYOMI_WIKI] },
    tie: "楓",
    checked: "2026-12-22",
  },
};
