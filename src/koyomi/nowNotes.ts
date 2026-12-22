// 「いま」の層の説明（下書き）。観測の決まり・平年・予報の見方は、候や節気の本文ではなく、天気の札の説明（ⓘ）が受け持つ
// （docs/koyomi.md 3d、2026-12-22）。from は元の候。札にはまだつないでいない。つなぐときは、その札の根拠と同じ物差しで。
import {
  JMA_FUKUOKA_SHIMO,
  JMA_KOGARASHI,
  JMA_SAKURA_FAQ,
  JMA_SAKURA_KOCHI,
  JMA_SEIBUTSU,
  SAITAMA_WBGT,
} from "./kouNotes/sources";

export interface NowNote {
  /** 何の説明か（つなぐ札の話題）。 */
  topic: string;
  from: string;
  title: string;
  text: string;
  sources: readonly string[];
}

export const NOW_NOTES: readonly NowNote[] = [
  {
    topic: "生物季節の観測",
    from: "黄鶯睍睆",
    title: "初鳴きの記録",
    text: "気象台は、鶯の初鳴きのような生きものの季節も、長く観測していました。\n2021年からは、生物季節の観測は梅や桜など植物の六つに絞られ、鶯の初鳴きは気象台の記録から外れています。\n今年はじめての声を聞いた日は、自分の暦に書き留めておくのもよさそうです。",
    sources: [JMA_SEIBUTSU],
  },
  {
    topic: "桜の開花",
    from: "桜始開",
    title: "開花は、五、六輪から",
    text: "気象台は、決まった桜の木（標本木）を見て、花が五、六輪開いた日を「開花日」とします。八割ほどが咲いた日が「満開日」です。\n見ているのは、いちばん広く植えられているソメイヨシノ。ソメイヨシノの少ない北海道の一部ではエゾヤマザクラ、南西諸島ではヒカンザクラを見ています。\n高知のソメイヨシノの開花は、平年で三月二十二日。この候が始まるころには、高知の桜はもう咲き始めています。",
    sources: [JMA_SAKURA_FAQ, JMA_SAKURA_KOCHI],
  },
  {
    topic: "暑さ指数",
    from: "土潤溽暑",
    title: "暑さ指数に、目を",
    text: "同じ気温の日でも、湿った日は体にこたえます。天気予報で暑さ指数を見かけたら、目を留めてみてください。",
    sources: [SAITAMA_WBGT],
  },
  {
    topic: "霜と放射冷却",
    from: "霜始降",
    title: "晴れた夜の、予報に",
    text: "雲のない夜に、風も弱い予報が出ていたら、明け方の草の上を見てみてください。",
    sources: [JMA_FUKUOKA_SHIMO],
  },
  {
    topic: "木枯らし一号",
    from: "朔風払葉",
    title: "木枯らし一号の決まり",
    text: "東京の「木枯らし一号」には、気象庁の決まりがあります。十月半ばから十一月末までのあいだで、西高東低の冬型の気圧配置となって季節風が吹くこと。東京の風向きが西北西から北で、最大風速がおよそ毎秒八メートル以上であること。\n冬の入口を告げる北風は、この決まりのもとで、その年はじめての一回が数えられます。",
    sources: [JMA_KOGARASHI],
  },
];
