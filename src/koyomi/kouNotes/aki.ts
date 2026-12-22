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
  JMA_KAMINARI,
} from "./sources";

export const KOU_NOTES_AKI: Readonly<Record<string, KouNote>> = {
  涼風至: {
    art: {
      file: "kou-suzukaze",
      alt: "穂の出始めた薄と、秋の草花",
      credit: "ChatGPT（AI 生成）",
    },
    head: "真夏のような日の、夕方",
    turn: "夏の大雨のあと、ふと涼しい風が混じりはじめます。",
    parts: [
      {
        stage: "情景",
        text: "涼しい風が、吹き始めるころ。\n昼の暑さは、まだ真夏のままです。\n夕方、草の穂を揺らした風が、腕にひやりとふれて通ります。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "春も、はじめに来たのは風でした。",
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
    head: "夏から続いていた声",
    turn: "夜の田んぼの蛙から、夕暮れの林のひぐらしへ。",
    parts: [
      {
        stage: "情景",
        text: "ひぐらしが、カナカナと鳴き始めるころ。\n日が傾くころ、林の奥から、澄んだ声が届きます。\nひと声が途切れると、少し離れた木から、次の声が始まります。",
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
    head: "霞ではなく、霧",
    turn: "涼しい風が吹くころ、朝の水辺や山に霧が立ちます。",
    parts: [
      { stage: "情景", text: "深い霧が、立ちこめるころ。\n白い谷の底から、川の音だけが聞こえてきます。\n山の上のほうだけが、霧の上に浮かんで見えます。", sources: [KURASHI] },
      {
        stage: "発見",
        text: "春なら、「霞」と呼んでいた白さです。",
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
        text: "綿を包むがくが、開き始めるころ。\n畑の綿の木で、はじけはじめた実から、白いものがのぞいています。\n指で触れると、ふわりとへこみます。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "名前の「柎」は、花のがくのこと。\n名前にあるのは、白い綿ではなく、それを包んでいた、がくです。",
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
    head: "昼の、木の陰",
    turn: "霧の立つ朝を重ねて、天地の暑さがしずまりはじめます。",
    parts: [
      {
        stage: "情景",
        text: "天地の暑さが、ようやくおさまり始めるころ。\n木の陰に入ると、汗がすっと引いていきます。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "日なたへ戻ると、まだ夏です。",
        sources: [KURASHI],
      },
    ],
    origin: { text: `${SAME}\n「粛」は、縮む、しずまるという意味です。`, sources: [KOYOMI_WIKI, KURASHI] },
    tie: "粛",
    checked: "2026-12-22",
  },
  禾乃登: {
    art: {
      file: "kou-minoru",
      alt: "黄金色に実って穂を垂れる稲",
      credit: "ChatGPT（AI 生成）",
    },
    head: "実った田の、音",
    turn: "半夏生のころまでに植えた苗が、穂を垂れるほどに実りました。",
    parts: [
      {
        stage: "情景",
        text: "稲が実り、穂を垂らすころ。\n畦の上まで、稲の穂がかぶさっています。\n風が渡ると、穂の擦れ合う乾いた音がします。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "初夏には、空を映していた田です。",
        sources: [KURASHI],
      },
      {
        stage: "科学",
        title: "実りきるまで",
        text: "稲づくりでは今も、花が咲いてから実りきるまでを、「登熟」と呼びます。",
        sources: [TARC_INE],
      },
    ],
    origin: { text: "中国の暦のころから、名前は変わっていません。\n「禾」は、稲穂が実った様子をかたどった字です。", sources: [KOYOMI_WIKI, KURASHI] },
    tie: "禾",
    checked: "2026-12-22",
  },
  草露白: {
    art: {
      file: "kou-tsuyu",
      alt: "露をのせた薄と、秋の野の花",
      credit: "ChatGPT（AI 生成）",
    },
    head: "朝の草を、歩く",
    turn: "天地の暑さがしずまり、朝の草が濡れるようになりました。",
    parts: [
      {
        stage: "情景",
        text: "草に降りた露が、白く光って見えるころ。\n朝の草むらが、ひと晩のうちに、細かな水の粒で覆われています。\n歩いたあとの草だけ、露が落ちて、緑の筋になっています。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "同じ草が、やがて霜で白くなります。",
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
    head: "川原の石から、石へ",
    turn: "夕暮れのひぐらしのあと、水辺にせきれいの声。",
    parts: [
      {
        stage: "情景",
        text: "せきれいが、鳴き始めるころ。\n川原の石から石へ、小さな鳥が、長い尾を上下に振りながら渡っていきます。\n瀬の音にまじって、「チチン、チチン」と鳴く声が続きます。",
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
    turn: "春分の候で鳴りはじめた雷が、暦の上では、ここで声をおさめます。",
    parts: [
      {
        stage: "情景",
        text: "夏のあいだ鳴っていた雷が、声をおさめていくころ。\n夕立のあとの遠雷を、しばらく聞いていないことに気づきます。\n今日の空には、薄い雲が高く広がっているだけです。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "春に一度だけ光った山の上にも、いまは暗い雲がありません。",
        sources: [KURASHI, KOYOMI_WIKI, JMA_KAMINARI],
      },
    ],
    origin: { text: "中国の暦でも、ここは雷の候でした。\n貞享暦では一度、雁の候（鴻雁来）に替わり、宝暦暦で雷が戻りました。\n声をおさめるのは、暦の上のこと。冬にも、日本海の沿岸では雷が鳴ります。", sources: [KOYOMI_WIKI, JMA_KAMINARI] },
    tie: "雷",
    checked: "2026-12-22",
  },
  蟄虫坏戸: {
    art: {
      file: "kou-mushikakure",
      alt: "落ち葉の土手の穴に、こもる虫",
      credit: "ChatGPT（AI 生成）",
    },
    head: "春にひらいた戸が、閉じる",
    turn: "土の戸をひらく候から、ふさぐ候へ。",
    parts: [
      {
        stage: "情景",
        text: "虫が土にもぐり、入口をふさぐころ。\n落ち葉の混じる土手に、小さな穴がひとつ開いています。\n口もとに、虫が一匹。その奥は、もう暗くて見えません。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "春には、ここから体を半分だけ出していました。",
        sources: [KOYOMI_WIKI],
      },
      {
        stage: "科学",
        title: "一匹より、集まって",
        text: "土の中ではなく、建物などに集まって冬を越す虫もいます。\nナミテントウが白い建物などに集まるのは、もう少し先の十一月ごろです。\n一匹でいるより、集まって冬を越すほうが、生き残る割合が高くなるとされています。\n越冬の場所を探して、家の中へ入ってくることもあります。",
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
      alt: "穂を垂れた稲の足もとで、水が引いて土が見え、浅い水がわずかに残る",
      credit: "ChatGPT（AI 生成）",
    },
    head: "刈り取りの前に、水を落とす",
    turn: "穂を垂れた稲の足もとから、水が引いていきます。",
    parts: [
      {
        stage: "情景",
        text: "田の水を抜き、稲刈りの支度をするころ。\n水を落とした田の、端の土は白っぽく乾き、まんなかはまだ黒く濡れています。\n残った浅い水に、空が小さく映っています。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "土が乾けば、刈り取りに入れます。",
        sources: [KURASHI],
      },
      {
        stage: "科学",
        title: "刈り取りの前の、水",
        text: "実りの時期の田んぼでは、穂が出てからしばらくは、水を切らさないことが大切とされます。\n水を落とすのは、刈り取りのおよそ五日から七日前までが目安で、田の土によっても違います。早く抜きすぎると、米の質にも響くと考えられています。",
        sources: [ZENNOH_RAKUSUI],
      },
    ],
    origin: { text: `${SAME}\n井戸の水が枯れ始めるころ、という見方もあります。`, sources: [KOYOMI_WIKI, KURASHI] },
    tie: "水",
    checked: "2026-12-22",
  },
  鴻雁来: {
    art: {
      file: "kou-gankitaru",
      alt: "稲架の並ぶ田の上を、列になって渡る雁",
      credit: "ChatGPT（AI 生成）",
    },
    head: "春に帰った雁が、また",
    turn: "燕が南へ帰ったあと、北から雁が渡ってきます。",
    parts: [
      {
        stage: "情景",
        text: "雁が、渡ってくるころ。\n稲刈りの済んだ田の上を、雁の列が低く渡っていきます。\n鳴き交わす声が、少し遅れて届きます。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "春の清明に北へ見送った声が、また同じ空に戻ってきます。",
        sources: [KURASHI, KOYOMI_WIKI],
      },
      {
        stage: "科学",
        title: "宮城の沼に、十数万羽",
        text: "二〇一〇年から二〇一四年の調査の平均では、東北地方で冬を越すマガンはおよそ十五万羽。そのほとんどが、宮城県の北部に集まっていました。",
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
    parts: [
      {
        stage: "情景",
        text: "菊の花が、咲き始めるころ。\n朝の庭に、外側の花びらだけほどけた一輪があります。\nまんなかは、まだ固く巻いたままです。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "旧暦の重陽の節供には、この花に、長寿を願いました。",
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
    turn: "水辺のせきれいから、夜の戸口のこおろぎへ。",
    parts: [
      {
        stage: "情景",
        text: "戸口で、秋の虫が鳴くころ。\n日の暮れた戸口の隅で、こおろぎが一匹、翅をふるわせています。\n戸を閉めても、その声は部屋の中まで届きます。",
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
        text: "こおろぎの声は、雄が左右の前翅（まえばね）をこすり合わせて出す音です。\nまわりの気温で体の温かさが変わる生きものなので、同じ種類でも、冷えた夜には鳴き方がゆっくりになります。\nただし、その関係は虫の種類によって違い、声から気温を言い当てられるわけではありません。",
        sources: [WN_MUSHI, NOAA_CRICKET],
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
    head: "日が差すまでの、白",
    turn: "朝の草を白く見せるものが、露の候から、霜の候へ移ります。",
    parts: [
      {
        stage: "情景",
        text: "山里に、霜が降り始めるころ。\n冷えこんだ朝、畑の端の枯れ草や落ち葉の縁が、白く粉をふいたように見えます。\n山の端を越えた日が差しこむと、その白さは、ほどなく消えていきます。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "春、苗代の葉先から消えていた霜が、帰ってきました。",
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
    head: "濡れて濃くなる、落ち葉",
    turn: "霜の降りはじめた山里に、ときどき小雨が通ります。",
    parts: [
      { stage: "情景", text: "ときどき、小雨が降るころ。\n晴れていた空から、さっと細かい雨が落ちてきて、すぐにまた日が差します。\n濡れた落ち葉の色が、少し濃くなっています。", sources: [KURASHI] },
      {
        stage: "発見",
        text: "傘をひらく間もなく、過ぎていきます。",
        sources: [KURASHI],
      },
    ],
    origin: { text: "中国の暦では、ここは「草木黄落」、草木の葉が黄ばんで落ちる候でした。\n貞享暦では「蔦楓紅葉」、宝暦暦で雨の候になり、色づく葉は次の候へ移りました。\n「霎」は、「しぐれ」と読むこともあります。", sources: [KOYOMI_WIKI, KURASHI] },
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
        text: "楓や蔦の葉が、色づくころ。\n一枚の楓の葉に、緑と黄が入りまじっています。",
        sources: [KURASHI],
      },
      {
        stage: "発見",
        text: "夏の緑の下に、この黄色は、もうありました。",
        sources: [WN_KOUYOU],
      },
      {
        stage: "科学",
        title: "残る黄色と、生まれる赤",
        text: "葉の黄色い色素は、夏のあいだも葉の中にあります。ふだんは緑の色素が多いので、緑に見えているだけです。\n落葉の前に緑の色素が分解されると、残った黄色が見えてきます。\n赤い色は、アントシアニンという色素によるものです。昼と夜の気温の差や日当たりが関わるとされ、木の種類や年によっても色づき方は違います。",
        sources: [WN_KOUYOU],
      },
    ],
    origin: { text: "中国の暦では、ここは「蟄虫咸俯」、虫たちがみな冬ごもりに入る候でした。\n貞享暦では「鶯雛鳴」、宝暦暦で色づく葉の候になりました。", sources: [KOYOMI_WIKI] },
    tie: "楓",
    checked: "2026-12-22",
  },
};
