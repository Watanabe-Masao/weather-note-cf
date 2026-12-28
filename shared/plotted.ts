// 札の図に描く点の型（2026-12-24、1 枚目の Worker の札「最高の続き」）。文の Said（said.ts）と同じ形で、図の数を Worker から端末へ運ぶ。
// どの日のどの値を図に置くかは状態の層が決める。札の置き場・受け口・画面は中を見られないので、届いた数で文や札を選べない。
//   plotted      … 図の点にする（状態の層だけが読み込む）
//   readPlotted  … 送る直前（worker/src/cardDoor.ts）と、描く部品（src/ui/todayAnswer/RunCard.tsx・pastCard.tsx）だけが中を読む
//   heardPlotted … 端末の受け口（src/data/todayCards.ts）が、届いた物をこの型に戻す
// 読み込んでよい所は test/layers の exit.keys が見る。

/** 図の 1 点：日・値・観測か予報か。今日ここまでの観測は、何時までの分かも持つ。 */
export interface PlotPoint {
  date: string;
  v: number;
  how: "observed" | "forecast";
  upTo?: number;
}
export interface Plot {
  /** 図の「今日」の日。「昨日・今日・明日」の字はこの日から描く。 */
  day: string;
  /** 描く順（古い → 新しい。同じ日に観測と予報があれば、観測が先）。 */
  points: readonly PlotPoint[];
}

/** この型を作る鍵。外へ出さないので、値の constructor をたどっても作り直せない。 */
const KEY = Symbol("plotted");
let plotOf: (p: Plotted) => Plot;

class Plotted {
  readonly #plot: Plot;
  constructor(key: symbol, plot: Plot) {
    if (key !== KEY) throw new TypeError("図の点を作れるのは plotted だけ");
    this.#plot = plot;
  }
  static {
    plotOf = (p) => p.#plot;
  }
}
export type { Plotted };

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const isPoint = (p: PlotPoint) => DAY.test(p.date) && Number.isFinite(p.v) && (p.how === "observed" || p.how === "forecast") && (p.upTo === undefined || Number.isInteger(p.upTo));

/** 決めた欄だけを写す（余分な物は運ばない）。 */
export const plotted = ({ day, points }: Plot): Plotted => {
  if (!DAY.test(day) || !points.length || !points.every(isPoint)) throw new TypeError("図の点の形ではない");
  return new Plotted(KEY, { day, points: points.map(({ date, v, how, upTo }) => ({ date, v, how, ...(upTo === undefined ? {} : { upTo }) })) });
};
export const heardPlotted = (p: Plot): Plotted => plotted(p);
export const readPlotted = (p: Plotted): Plot => {
  if (!(p instanceof Plotted)) throw new TypeError("状態の層が作った図の点ではない");
  return plotOf(p);
};
