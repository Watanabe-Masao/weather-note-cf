// 空の読みもの「立春」（第 2 話、下書き）のシート。冬至と同じ読みもののシートに、立春の記事・図・絵・扉を渡す。
// 下書きの間は、開発の画面だけで読める（使う所の import.meta.env.DEV。./catalog.ts の頭）。
import mame from "./art/risshun-mame.webp";
import { ReadingSheet, type Reading } from "./ReadingSheet";
import { RISSHUN } from "./risshun";
import { SunReturnFig, WarmReturnFig } from "./risshunFigs";
import { SUN_PATH_CAPTION, SunPathFig } from "./sunPath";
import "./risshun.css";

export const RISSHUN_READING: Reading = {
  a: RISSHUN,
  art: { "risshun-mame": mame },
  figs: {
    sunPath: { fig: <SunPathFig term="risshun" />, caption: SUN_PATH_CAPTION },
    sunReturn: { fig: <SunReturnFig />, caption: "日付を動かすと、日は奥の壁まで進み、同じ所へ戻ってくる。角度は、東経 135 度・北緯 35 度の真昼（模式図）" },
    warmReturn: { fig: <WarmReturnFig />, caption: "昼の長さは計算、気温は日平均の平年値。この冬の観測ではありません" },
  },
  arcs: {
    label: "模式図：立春の太陽は、立冬と同じくらいの道を通る。冬至の道はそれより低い",
    main: { d: "M52 112 Q160 14 268 112", name: "立冬と立春の日の道", y: 48 },
    other: { d: "M74 112 Q160 58 246 112", name: "冬至の日の道", y: 102 },
    at: 0.5,
    end: { x: 160, y: 63 },
  },
};

export function RisshunSheet({ onClose }: { onClose: () => void }) {
  return <ReadingSheet onClose={onClose} reading={RISSHUN_READING} />;
}
