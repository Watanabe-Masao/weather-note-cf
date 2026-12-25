// 月・年の概要の、数字のすぐ下の 1 行：欠けた日と理由（12/23 渡辺さん 案 A）。欠けが無ければ・読み込み中は何も出さない。文は src/gapWords.ts。
import { INSUFFICIENT, type ObsGapField } from "../../shared/availability";
import type { WeatherStore } from "../data/store";
import { GAP_FIELD_NAME, gapGroups, gapLine, gapMore } from "../gapWords";
import { InfoNote } from "./kit";
import type { MonthStats } from "../monthStats";

export function GapNote({ s, days, store, station, today }: { s: MonthStats; days: readonly string[]; store: WeatherStore | null; station: string; today: string }) {
  if (s.loading) return null;
  const groups = gapGroups(days, s.rows, s.usedDays, (d) => store?.getDay(station, d).state === "error", today);
  if (!groups.length) return null;
  return (
    <InfoNote
      className="chart-key-note month-gap-note"
      more={
        <span className="recent-more">
          {gapMore(groups).map((x) => (
            <span key={x}>{x}</span>
          ))}
        </span>
      }
    >
      {gapLine(groups)}
    </InfoNote>
  );
}

/** 資料不足で計算から外した値（DS-10、ui-9）：数を言い、ⓘ に日付・項目。無ければ出さない。時間帯で絞ったときだけ使う。 */
export function InsufficientNote({ list }: { list: MonthStats["insufficient"] }) {
  if (!list.length) return null;
  const md = (d: string) => `${+d.slice(5, 7)}/${+d.slice(8, 10)}`;
  return (
    <InfoNote
      className="chart-key-note month-ins-note"
      more={
        <span className="recent-more">
          <span>足りない資料：</span>
          {list.map((x) => (
            <span key={`${x.date}-${x.key}`}>
              ・{md(x.date)} {GAP_FIELD_NAME[x.key as ObsGapField] ?? x.key}：{INSUFFICIENT.label}
            </span>
          ))}
          <span>{INSUFFICIENT.note}</span>
        </span>
      }
    >
      {INSUFFICIENT.label}の値（{list.length}）は、平均・合計・日数・目立った日に入れていません。
    </InfoNote>
  );
}
