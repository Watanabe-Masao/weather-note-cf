// 「比べる」「日ごと」の画面の部品（表・グラフ・時間帯・日ごとの概要）。1 つの塊にまとめて、あとから読む（lazyScreens.tsx の useBoardParts）。
// アプリはいつも「今日」のページから開くので、最初に読む JS には要らない。
// ここを App などから直に読むと、最初に読む JS に戻る（test/board-parts.test.ts が見張る）。
export { AirCompareDays } from "./AirCompare";
export { Chart } from "./Chart";
export { CompareBoard } from "./CompareBoard";
export { DayDetail } from "./DayDetail";
export { GlanceTiles } from "./DayGlance";
export { FeelPairCard } from "./FeelPairCard";
export { HourFace } from "./HourFace";
export { LineBoard } from "./chart/LineBoard";
export { LightTrend } from "./LightTrend";
export { metricById } from "../metrics";
