// 空の読みもの「秋分」（第 7 話、下書き）のシート。冬至と同じ読みもののシートに、秋分の記事・図・絵・扉を渡す。
// 下書きの間は、開発の画面だけで読める（使う所の import.meta.env.DEV。./catalog.ts の頭）。
import kage from "./art/shubun-kage.webp";
import { EquinoxGo } from "./EquinoxGo";
import { SoraGo } from "./ReadingGo";
import { ReadingSheet, type Reading } from "./ReadingSheet";
import { SHUBUN } from "./shubun";
import { BandShiftFig, NoonYearFig, ShubunTables } from "./shubunFigs";
import { SUN_PATH_CAPTION, SunPathFig } from "./sunPath";
import "./shubun.css";

export const SHUBUN_READING: Reading = {
  a: SHUBUN,
  art: { "shubun-kage": kage },
  figs: {
    bandShift: { fig: <BandShiftFig />, caption: "2027 年の計算で、観測ではありません。下の 3 つの窓は、朝・真昼・夕方を大きくしたもので、ひと目盛りが 15 分です。昼の長さは、春分との差が 1 分半より小さいとき「同じくらい」と出します。差は、丸める前の時刻でくらべています" },
    noonYear: { fig: <NoonYearFig />, caption: "2027 年の計算で、観測ではありません。太い線が、実際の真昼の時刻です（一年の平均より、上が遅い、下が早い）。細い 2 本は、真昼を動かす二つの分で、足すと太い線とほとんど同じになります（丸める前の値で、差は 3 秒まで）。どの町でも同じ形です" },
    sunPath: { fig: <SunPathFig term="shubun" />, caption: SUN_PATH_CAPTION },
  },
  links: { equinoxDays: <div className="rd-go"><EquinoxGo lead="どう計算して、なぜ前の年に決まるのか。くわしくは" /></div>, sora: <SoraGo lead="秋の空の青と雲の話は" /> },
  tables: <ShubunTables />,
  arcs: {
    label: "模式図：秋分の太陽は、春分と同じくらいの道を通って、西の地平線へ沈む。夏至の道はそれより高い",
    main: { d: "M46 112 Q160 -6 274 112", name: "秋分と春分の日の道", y: 90 },
    other: { d: "M22 112 Q160 -40 298 112", name: "夏至の日の道", y: 22 },
    at: 0.97,
    end: { x: 267, y: 105 },
  },
};

export function ShubunSheet({ onClose }: { onClose: () => void }) {
  return <ReadingSheet onClose={onClose} reading={SHUBUN_READING} />;
}
