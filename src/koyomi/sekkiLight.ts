// 二十四節気の「昼の光の一瞬」（2026-12-22 渡辺さん「その書き方なら重なりにくいですね」、外部レビュー 2 件を反映した第2版）。
// 全体を貫く主題：光の季節が先に進み、暖かさの季節があとから来る。真昼の日は、冬至に部屋の奥の壁まで届き、立春に床の途中で
// 止まり、夏至に影が足もとに集まり、立冬からまた奥へ入る。決まり：docs/koyomi.md 3e。
//   - 比べたいときは、数を言わず、前に見た同じ場所へ戻る（冬至の壁と立春の畳、冬至の細い道と夏至の足もと、春分と秋分の道の先）。
//   - 情景（scene）は描写で、資料の写しではない。発見（find）は計算か資料で言えることだけ。turn は次へ渡す一行。
//   - 日の時刻・影・薄明の数は test/koyomi-sekki-light.test.ts が 4 地点（札幌・東京・高知・那覇）で確かめる。
//   - 真昼は南中のとき。影は平らな地面の同じ高さの物で比べる。空に明るさが残る時間は市民薄明（太陽の中心が −6°）で確かめた。
import { JMA_KISETSU_YOGO, JMA_TSUYU_HOKKAIDO, NAO_HAKUMEI, NAO_HIRU, TENKI_KOHARU, WN_GESHI_KAGE, WN_TOJI_KAGE } from "./kouNotes/sources";

export interface SekkiLight {
  /** 見出し：場所と時だけを示し、発見の答えは言わない。 */
  head: string;
  scene: readonly string[];
  find: readonly string[];
  turn: string;
  /** 挿絵：src/koyomi/art/ の名前（拡張子なし）。 */
  art: { file: `sekki-${string}`; alt: string; credit: string };
  /** 計算のほかに読んだ資料。計算だけなら空。 */
  sources: readonly string[];
}

export const SEKKI_LIGHT: Readonly<Record<string, SekkiLight>> = {
  冬至: {
    head: "真昼の、奥の壁",
    scene: [
      "畳を渡った日が、奥の壁に当たっています。",
      "外へ出ると、影の頭が、細い道を越えていました。",
    ],
    find: ["真昼の日が、一年でいちばん奥まで入ってくるころです。"],
    turn: "日はここから少しずつ、窓の方へ帰っていきます。",
    art: { file: "sekki-toji", alt: "古い和室。南の窓からの日が畳を渡り、奥の壁に窓の桟の影を映している", credit: "ChatGPT（AI 生成）" },
    sources: [WN_TOJI_KAGE, NAO_HIRU],
  },
  大寒: {
    head: "夕方の、窓",
    scene: [
      "冬至のころ、灯りをともしていた時刻です。",
      "窓に、まだ外の明るさが残っています。",
    ],
    find: ["朝の窓は、暗いままです。"],
    turn: "そちらが明るくなるのは、もう少しあとです。",
    art: { file: "sekki-daikan", alt: "夕方の木枠の窓。外の空に青と淡い桃色の明るさが残り、窓辺に灯していないランプがある", credit: "ChatGPT（AI 生成）" },
    sources: [],
  },
  立春: {
    head: "床の途中の、日",
    scene: [
      "畳の途中に、窓の形の日が落ちています。",
      "塀の影の中では、土がまだ黒く濡れています。",
    ],
    find: ["冬至には、奥の壁にあった日です。"],
    turn: "寒い部屋の中で、日だけが、先に動いていました。",
    art: { file: "sekki-risshun", alt: "古い和室の畳の途中に、窓の形の日が落ちて、奥の壁には届いていない。窓の外の低い土塀の影では、土が黒く湿っている", credit: "ChatGPT（AI 生成）" },
    sources: [],
  },
  春分: {
    head: "道の先の、日",
    scene: [
      "西へのびる帰り道の、ちょうど先に、日が沈んでいきます。",
      "道ばたの草に、新しい緑がまじっています。",
    ],
    find: ["冬のあいだは、左の屋根のうしろに沈んでいました。"],
    turn: "明日からは、少しずつ、右へ寄っていきます。",
    art: { file: "sekki-shunbun", alt: "瓦屋根の家にはさまれた細い道。まっすぐ先の低い空に、沈みかけた日が見える。枯れ草に新しい緑がまじる", credit: "ChatGPT（AI 生成）" },
    sources: [],
  },
  立夏: {
    head: "若葉の下の、明るい影",
    scene: [
      "木の下に入ると、影が、うすい緑です。",
      "開いた本の白いページにも、緑が落ちています。",
    ],
    find: ["三か月あとの立秋も、昼の長さは、この日と同じくらいです。", "あの暑さは、まだ来ていません。"],
    turn: "日の暮れるのも、少しずつ遅くなっていきます。",
    art: { file: "sekki-rikka", alt: "若葉の枝の下に開いた白い本。ページに葉の影と緑が落ちている", credit: "ChatGPT（AI 生成）" },
    sources: [JMA_KISETSU_YOGO],
  },
  小満: {
    head: "日が沈んだあとの、田の水",
    scene: [
      "畦はもう暗く、田の水だけが、まだ白く見えます。",
      "日が沈んで、しばらくたっています。",
    ],
    find: [],
    turn: "いちばん遅い夕方は、もうひと月あまり先です。",
    art: { file: "sekki-shoman", alt: "日が沈んだあとの田。水の面が空の明るさを映して白く見える", credit: "ChatGPT（AI 生成）" },
    sources: [NAO_HAKUMEI],
  },
  夏至: {
    head: "雲の切れた、真昼",
    scene: [
      "足もとに、影が落ちました。",
      "靴のまわりに、小さく収まっています。",
    ],
    find: ["冬至の日、細い道を越えていた、同じ人の影です。", "梅雨の雲の下で、見ないまま過ぎる年もあります。"],
    turn: "影は、ここからまた伸びはじめます。",
    art: { file: "sekki-geshi", alt: "雨上がりの庭に立つ短い杭。影は根もとにごく短く、水たまりに雲の切れ間が映る", credit: "ChatGPT（AI 生成）" },
    sources: [WN_GESHI_KAGE, JMA_TSUYU_HOKKAIDO],
  },
  秋分: {
    head: "同じ道の、先",
    scene: [
      "春と同じ道の先に、日が沈んでいきます。",
      "道ばたの草は、もう穂を出しています。",
    ],
    find: ["夏のあいだは、右の屋根のうしろに沈んでいました。"],
    turn: "ここからは、冬の屋根の方へ寄っていきます。",
    art: { file: "sekki-shubun", alt: "春分の絵と同じ道の同じ先に、沈みかけた日が見える。道ばたの草は背が高くなり、穂を出している", credit: "ChatGPT（AI 生成）" },
    sources: [],
  },
  寒露: {
    head: "帰り道の、日暮れ",
    scene: [
      "夕焼けの中を歩きはじめて、いつもの角に着くころには、もう暗くなっています。",
      "手に触れた草が、冷たく濡れています。",
    ],
    find: ["夏なら、この時刻は、まだ明るかった角です。"],
    turn: "日暮れは、もうしばらく早くなっていきます。",
    art: { file: "sekki-kanro", alt: "日が沈んだあとの田舎の道。空の低い所に橙色が残り、道ばたの草に露がついている", credit: "ChatGPT（AI 生成）" },
    sources: [NAO_HAKUMEI],
  },
  立冬: {
    head: "腕にかけた、上着",
    scene: [
      "朝は息の白かった道を、昼は、上着を腕にかけて戻ります。",
      "こんな日を、「小春日和」と呼びます。",
    ],
    find: ["部屋の日は、立春と同じ、畳の途中まで来ています。"],
    turn: "ここからまた、奥の壁へ向かいます。",
    art: { file: "sekki-ritto", alt: "日の当たる古い石段に、たたんだ上着が置かれている", credit: "ChatGPT（AI 生成）" },
    sources: [TENKI_KOHARU],
  },
};
