// 空の読みもの「立冬」（第 8 話、下書き）のシート。冬至と同じ読みもののシートに、立冬の記事・図・絵・扉を渡す。
// 下書きの間は、開発の画面だけで読める（使う所の import.meta.env.DEV。./catalog.ts の頭）。
import kotatsu from "./art/rittou-kotatsu.webp";
import { ReadingSheet, type Reading } from "./ReadingSheet";
import { RITTOU } from "./rittou";
import { ReturnOrderFig, RittouTables, TwoEndsFig } from "./rittouFigs";
import { SUN_PATH_CAPTION, SunPathFig } from "./sunPath";
import "./rittou.css";

export const RITTOU_READING: Reading = {
  a: RITTOU,
  art: { "rittou-kotatsu": kotatsu },
  figs: {
    twoEnds: { fig: <TwoEndsFig />, caption: "2027 年の秋分から 2028 年の春分までの計算で、観測ではありません。縦が日付、横が時刻。1 分の幅は朝と夕方で同じで、あいだの時間は省いています。点線は立冬の日の時刻。本文の「道のり」は、秋分から丸い印までの、横の動きです。下の欄の遅い・早いは、立冬の日とくらべた差で、丸める前の時刻から出しています" },
    returnOrder: { fig: <ReturnOrderFig />, caption: "一つの冬の記録ではなく、戻ってくる時期の幅をまとめた図です。夕方・昼の長さ・朝は、アプリの全地点の 2025〜2027 年の立冬から先の計算。暖かさは、7 つの町の日平均気温の平年値（1991〜2020 年）で、その年の気温ではありません" },
    sunPath: { fig: <SunPathFig term="rittou" />, caption: SUN_PATH_CAPTION },
  },
  tables: <RittouTables />,
  arcs: {
    label: "模式図：立冬の太陽は、立春と同じくらいの道を通って、西の地平線へ沈む。冬至の道はそれより低い",
    main: { d: "M52 112 Q160 14 268 112", name: "立冬と立春の日の道", y: 48 },
    other: { d: "M74 112 Q160 58 246 112", name: "冬至の日の道", y: 102 },
    at: 0.94,
    end: { x: 255, y: 101 },
  },
};

export function RittouSheet({ onClose }: { onClose: () => void }) {
  return <ReadingSheet onClose={onClose} reading={RITTOU_READING} />;
}
