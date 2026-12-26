// 言葉：1 日の概要・比べのまとめの札の見出しと根拠の行、図の説明（読み上げ）、日付を動かす間の手がかり。どれを出すかと、書式の済んだ数は受け取るだけ。
// 図の読み上げの名前（aria-label）と表の見出しの欄が受けるので、文字で返す。

/** 1 日の概要の項目の名前（グラフの見出し）。 */
export const GLANCE_TITLE = { temp: "気温", rain: "降水", sun: "日照", wind: "風", humidity: "湿度", pressure: "気圧", air: "空気（PM2.5）" } as const;
/** 項目の帯・ページでの、空気の短い名前。 */
export const AIR_SHORT = "空気";
/** 比べのまとめの行の名前。 */
export const ROW_NAME = {
  mean: "平均",
  radiation: "日射",
  sun: "日照",
  humidity: "湿度",
  wind: "風速",
  pmMean: "PM2.5 平均",
  dustMax: "黄砂 最大",
  measuredPm: "実測 PM2.5",
  visibilityMin: "視程最小",
  pressureMax: "気圧最高",
  pressureMin: "気圧最低",
  sunTimes: "日の出",
  windDir: "主な風向",
} as const;

/** 札の根拠の行・添え書き。 */
export const BASIS = {
  dayMean: "1日の平均",
  hourly: "1時間ごと",
  flow: "1日の流れ",
  flowWidth: "数＝1日の幅",
  forecastMark: "網かけ・点線＝予報",
  radar: "レーダー：",
  now: "いま",
  observed: "観測",
  noDay: "該当日なし",
  other: "比較日",
  withForecast: "予報含む",
  dot: "・",
} as const;
/** 1 日の流れの見出し：線は 1 時間ごと、「いま」の印だけは最新の観測の時刻（12/26 渡辺さん）。 */
export const flowHead = (at: string | null): string => (at ? `1 日の流れ（1時間ごと、${BASIS.now}は ${at}）` : "1 日の流れ（1時間ごと）");
export const upToText = (hour: number): string => `${hour}時まで`;
/** 今日の雨・日照の「ここまで」の終わり（「14:20まで」。正時の値だけなら「14時まで」）。 */
export const splitEndText = (s: { upTo: number; at?: string }): string => `${s.at ?? `${s.upTo}時`}まで`;
export const windFrameText = (max: string): string => `枠＝最大 ${max}`;
export const gustText = (gust: string): string => `（最大瞬間 ${gust} m/s）`;
export const bandText = (name: string): string => `帯＝${name}`;
export const noteText = (note: string): string => `・${note}`;
export const pmBasisText = (standard: number): string => `基準 ${standard} は点線`;

/** 図の説明（読み上げ）。 */
type WindLines = Readonly<Record<"strong" | "storm", { mean: number }>>;
const windLines = (s: WindLines): string => `強風 ${s.strong.mean}・暴風 ${s.storm.mean}`;
export const windMaxLabel = (max: string, s: WindLines): string => `最大風速 ${max}。${windLines(s)}`;
export const windPairLabel = (s: WindLines): string => `平均風速と最大風速。${windLines(s)}`;
export const pmLabel = (standard: number | null): string => (standard === null ? "PM2.5" : `環境基準 ${standard}`);
export const pmPairLabel = (standard: number | null): string => (standard === null ? "PM2.5" : `PM2.5 と環境基準 ${standard}`);
export const usualBandLabel = (key: "max" | "min", band: string): string => `${key === "max" ? "最高" : "最低"}気温と、${band}の幅`;
export const monthRangeLabel = (min: number, max: number): string => `この1か月 ${min}〜${max}℃ の中の、この日の最低〜最高`;
export const pressureRangeLabel = (min: number, max: number, mark: number): string => `${min}〜${max} hPa の中の位置。線は ${mark}（標準）`;
export const pageLabel = (item: string, partner: string): string => `${item}：${partner}と比べる`;
export const hoursChartLabel = (item: string, partner: string): string => `この日の時間ごとの${item}と、${partner}`;
/** 時刻の目盛り。 */
export const hourTick = (hour: number): string => `${hour}時`;

/** 日の値の棒の下の説明。 */
export const DAY_BARS = { head: "日の値（色の数は この日 − その日）", cut: "・目盛りは0からではない" } as const;

/** 肌感の帯の説明。 */
export const FEEL_BAR = { sun: "肌感（日なた）", shade: "肌感（日かげ）", estimate: "（日別の値からの目安）", now: "（今）" } as const;

/** 日付を長く押して週を選ぶ間の手がかり。weeks が null は取り消し。 */
export const weeksText = (weeks: number | null, back: boolean): string => (weeks === null ? "取り消し" : `${weeks}週${back ? "前" : "後"}`);
export const weeksHint = (weeks: number | null): string => (weeks === null ? "下へ引くと週を選べます" : "↓で増える・↑で取り消し");
