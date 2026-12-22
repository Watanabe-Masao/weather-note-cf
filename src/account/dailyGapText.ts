// 週の点検の「日ごとの観測の欠け」（worker/src/dailyGaps.ts）を文字にする。データの保守の画面と「全部コピー」が同じ文を使う。
import { OBS_GAP, OBS_GAPS, type ObsGap, type ObsGapField } from "../../shared/availability";

type Span = { from: string; to: string; kind: ObsGap; fields: ObsGapField[]; error?: string };
export type DailyGaps = {
  station: string;
  from: string | null;
  to: string | null;
  days: number;
  items: { field: ObsGapField; have: number; gaps: Record<ObsGap, number>; sum: number }[];
  toTake: number;
  bad: Span[];
  badCount: number;
};

const FIELD: Record<ObsGapField, string> = { temp: "平均気温", max: "最高気温", min: "最低気温", rain: "降水量", sun: "日照時間" };
const slash = (d: string) => d.split("-").map(Number).join("/");

/** 見出しの1行、項目ごとの1行、正当でない日の件数。0 も数えた結果として書く。 */
export function dailyGapLines(g: DailyGaps): string[] {
  return [
    `日ごとの観測の欠け ${g.station}：${g.from && g.to ? `${slash(g.from)}〜${slash(g.to)}・` : ""}予定 ${g.days.toLocaleString()}日${g.toTake ? `・これから取る ${g.toTake}か月` : ""}`,
    ...g.items.map((x) => {
      const kinds = OBS_GAPS.filter((k) => x.gaps[k]);
      const n = x.sum - x.have;
      return `${FIELD[x.field]}：値あり ${x.have.toLocaleString()}日・欠け ${n.toLocaleString()}日${n ? `（${kinds.map((k) => `${OBS_GAP[k].label} ${x.gaps[k].toLocaleString()}`).join("・")}）` : ""}`;
    }),
    g.badCount ? `こちらで確かめる欠け：${g.badCount}件${g.badCount > g.bad.length ? `（新しい順に ${g.bad.length}件）` : ""}` : "こちらで確かめる欠け：なし",
  ];
}

export function dailyGapSpan(b: Span): string {
  return `${slash(b.from)}${b.from === b.to ? "" : `〜${slash(b.to)}`} ${b.fields.map((f) => FIELD[f]).join("・")}：${OBS_GAP[b.kind].label}${b.error ? `（${b.error}）` : ""}`;
}
