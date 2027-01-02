// 空の読みもの「立秋」（第 6 話、下書き）のシート。冬至と同じ読みもののシートに、立秋の記事・図・絵・扉を渡す。
// 下書きの間は、開発の画面だけで読める（使う所の import.meta.env.DEV。./catalog.ts の頭）。
import fuurin from "./art/risshu-fuurin.webp";
import { ReadingSheet, type Reading } from "./ReadingSheet";
import { RISSHU } from "./risshu";
import { HalfWayFig, HeatTopFig, RisshuTables } from "./risshuFigs";
import { SUN_PATH_CAPTION, SunPathFig } from "./sunPath";
import "./risshu.css";

export const RISSHU_READING: Reading = {
  a: RISSHU,
  art: { "risshu-fuurin": fuurin },
  figs: {
    halfWay: { fig: <HalfWayFig />, caption: "割合は、夏至から秋分までを 100 としたもの。柱の「三分の一」「半分」は、短くなった割合の目盛り。柱は 2027 年、東経 135 度・北緯 35 度の計算。輪は観覧車のたとえで、模式図です" },
    heatTop: { fig: <HeatTopFig />, caption: "昼の長さは 2027 年の計算、気温は日平均の平年値（1991〜2020 年）で、その年の観測ではありません。町ごとに縦の目盛りが変わります。上下の大きさではなく、頂の時期をくらべる図です" },
    sunPath: { fig: <SunPathFig term="risshu" />, caption: SUN_PATH_CAPTION },
  },
  tables: <RisshuTables />,
  arcs: {
    label: "模式図：立秋の太陽は、夏至より少し低い道を通る",
    main: { d: "M30 112 Q160 -28 290 112", name: "立秋の日の道", y: 64 },
    other: { d: "M22 112 Q160 -40 298 112", name: "夏至の日の道", y: 22 },
    at: 0.85,
    end: { x: 246, y: 73 },
  },
};

export function RisshuSheet({ onClose }: { onClose: () => void }) {
  return <ReadingSheet onClose={onClose} reading={RISSHU_READING} />;
}
