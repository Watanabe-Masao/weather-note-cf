// 空の読みもの「立夏」（第 4 話、下書き）のシート。冬至と同じ読みもののシートに、立夏の記事・図・絵・扉を渡す。
// 下書きの間は、開発の画面だけで読める（使う所の import.meta.env.DEV。./catalog.ts の頭）。
import yunomi from "./art/rikka-yunomi.webp";
import { ReadingSheet, type Reading } from "./ReadingSheet";
import { RIKKA } from "./rikka";
import { NinetyWindowFig, RikkaTables, TwoNinetiesFig } from "./rikkaFigs";
import { SUN_PATH_CAPTION, SunPathFig } from "./sunPath";
import "./rikka.css";

export const RIKKA_READING: Reading = {
  a: RIKKA,
  art: { "rikka-yunomi": yunomi },
  figs: {
    sunPath: { fig: <SunPathFig term="rikka" />, caption: SUN_PATH_CAPTION },
    ninetyWindow: { fig: <NinetyWindowFig />, caption: "高知の 2027 年の計算で、観測ではありません。窓の始まりの日を動かせます" },
    twoNineties: { fig: <TwoNinetiesFig />, caption: "昼の長さは 2027 年の計算、気温は日平均の平年値（1991〜2020 年）で、その年の観測ではありません。縦の目盛りは、上と下で別々です" },
  },
  tables: <RikkaTables />,
  arcs: {
    label: "模式図：立夏と立秋の太陽は、同じくらいの道を通る。夏至の道はそれより少し高い",
    main: { d: "M30 112 Q160 -28 290 112", name: "立夏と立秋の日の道", y: 64 },
    other: { d: "M22 112 Q160 -40 298 112", name: "夏至の日の道", y: 22 },
    at: 0.5,
    end: { x: 160, y: 42 },
  },
};

export function RikkaSheet({ onClose }: { onClose: () => void }) {
  return <ReadingSheet onClose={onClose} reading={RIKKA_READING} />;
}
