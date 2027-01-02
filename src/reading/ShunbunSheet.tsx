// 空の読みもの「春分」（第 3 話、下書き）のシート。冬至と同じ読みもののシートに、春分の記事・図・絵・扉を渡す。
// 下書きの間は、開発の画面だけで読める（使う所の import.meta.env.DEV。./catalog.ts の頭）。
import botamochi from "./art/shunbun-botamochi.webp";
import { ReadingSheet, type Reading } from "./ReadingSheet";
import { EquinoxGo } from "./EquinoxGo";
import { SHUNBUN } from "./shunbun";
import { LastSliverFig, TwelveHoursFig } from "./shunbunFigs";
import { SUN_PATH_CAPTION, SunPathFig } from "./sunPath";
import "./shunbun.css";

export const SHUNBUN_READING: Reading = {
  a: SHUNBUN,
  art: { "shunbun-botamochi": botamochi },
  figs: {
    sunPath: { fig: <SunPathFig term="shunbun" />, caption: SUN_PATH_CAPTION },
    lastSliver: { fig: <LastSliverFig />, caption: "春分の日の夕方、西の空の模式図。浮き上がる幅は、一定に描いています。実際は高さで変わり、太陽は少しつぶれて見えます。沈む速さは、高知の計算です" },
    twelveHours: { fig: <TwelveHoursFig />, caption: "2027 年の計算で、観測ではありません。縦は、昼の長さと十二時間との差（分）。輪の印は、日ごとの値で、十二時間にいちばん近い日です" },
  },
  links: { equinoxDays: <div className="rd-go"><EquinoxGo lead="どう計算して、なぜ前の年に決まるのか。くわしくは" /></div> },
  arcs: {
    label: "模式図：春分の太陽は、冬至より高く長い道を通って、西の地平線へ沈む",
    main: { d: "M46 112 Q160 -6 274 112", name: "春分の日の道", y: 44 },
    other: { d: "M74 112 Q160 58 246 112", name: "冬至の日の道", y: 102 },
    at: 0.97,
    end: { x: 267, y: 105 },
  },
};

export function ShunbunSheet({ onClose }: { onClose: () => void }) {
  return <ReadingSheet onClose={onClose} reading={SHUNBUN_READING} />;
}
