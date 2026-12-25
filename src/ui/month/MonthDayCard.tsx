// 月の「日ごと」の、なぞった日のカード（その日と前年同曜日の値・差）。
import type { WeatherRow } from "../../../shared/types";
import { GraphReadout, type ReadoutRow } from "../kit";
import { num } from "../../design/format";
import { seriesInsufficient, withInsufficientMark } from "../../compareBoardRead";
import { formatNumber } from "../../../shared/numbers";
import { signedDiffText } from "../DiffText";
import { signedDiff } from "../../shownDiff";
import type { MonthMetric } from "./MonthGraph";
import type { SunBandId } from "../../../shared/timeBands";
import type { BandDay } from "../../bandRow";
import { claimCardRow } from "../../claimPeriodWords";
import { claimKeyText } from "../../../shared/claims/period";
import { tap } from "../../claimTap";
import { DATA } from "../../design/tokens";
import { dowName } from "./MonthCalendar";

/** 6:05 from minutes. */
export const hm = (min: number | null) => (min == null ? "—" : `${Math.floor(Math.round(min) / 60)}:${String(Math.round(min) % 60).padStart(2, "0")}`);
/** 11時間53分 from minutes. */
export const hLong = (min: number) => `${Math.floor(Math.round(min) / 60)}時間${String(Math.round(min) % 60).padStart(2, "0")}分`;

/** The day's card over the month's graph: its values beside the same date a year before. */
/**
 * 月の「日ごと」の日のカードの 1 行（値・値・差）。資料不足（気象庁の表の「]」）の値は「]」を添えて出し、
 * 差は出さない（DS-10。比べる表・グラフの読み取りの表と同じ、12/12 渡辺さん。段1 完了審査 F-05）。
 */
export function dayCardRow(label: string, key: string, unit: string, color: string, a: WeatherRow | null, b: WeatherRow | null): ReadoutRow {
  const va = num(a?.[key]);
  const vb = num(b?.[key]);
  const d = unit === "%" || unit === "hPa" ? 0 : 1;
  const insA = seriesInsufficient(a, key);
  const insB = seriesInsufficient(b, key);
  const cell = (v: number | null, ins: boolean) => withInsufficientMark(v == null ? "—" : formatNumber(v, d), ins);
  return { key, label, unit, color, a: cell(va, insA), b: cell(vb, insB), diff: insA || insB ? "" : signedDiffText(signedDiff(va, vb, unit)) };
}
export function DayCard({ m, date, dateB, a, b, station, parts, missing }: { m: MonthMetric | null; date: string; dateB: string | null; a: WeatherRow | null; b: WeatherRow | null; station: string; parts: ReadonlySet<SunBandId> | null; missing?: { a?: BandDay["missing"]; b?: BandDay["missing"] } }) {
  const md = (d: string) => `${+d.slice(5, 7)}/${+d.slice(8)}`;
  // 段2（移すだけ）：最高・最低・雨の欄は日の主張から（資料不足の「]」も主張の印から）。差は今までどおり dayCardRow。主張は地点と帯つき（MK-04）。
  const keys: string[] = [];
  const one = (label: string, key: string, unit: string, color: string): ReadoutRow => {
    const r = claimCardRow(dayCardRow(label, key, unit, color, a, b), a, b, { place: station, bands: parts, missing }); // 帯の値にしなかったわけも（MK-03 の残り）
    return (keys.push(...[r.claims?.a, r.claims?.b].flatMap((c) => (c ? [claimKeyText(c.key)] : []))), a && tap(`month.dayCard.${a.date}.${key}`, a, r.claims?.a), b && tap(`month.dayCard.${b.date}.${key}`, b, r.claims?.b), r);
  };
  const time = (label: string, key: string, color: string, long = false): ReadoutRow => {
    const va = num(a?.[key]);
    const vb = num(b?.[key]);
    // h:mm in the card (the long 11時間53分 does not fit beside its comparison).
    const f = (v: number | null) => (v == null ? "—" : hm(long ? v * 60 : v));
    const dm = va == null || vb == null ? null : Math.round((va - vb) * (long ? 60 : 1));
    return { key, label, unit: "", color, a: f(va), b: f(vb), diff: dm == null ? "" : dm === 0 ? "±0分" : `${dm > 0 ? "+" : "−"}${Math.abs(dm)}分` };
  };
  const rows =
    m == null
      ? [one("最高", "max", "℃", DATA.hot), one("最低", "min", "℃", DATA.cold)]
      : m.id === "daylight"
        ? [time("日の出", "rise", DATA.sun), time("日の入り", "set", DATA.sun), time("日の長さ", "daylen", DATA.sun, true)]
        : [one(m.label, m.key, m.unit, DATA[m.tone])];
  // 日付は列に、題は曜日だけ（360 幅に日付は入らない）。data-claim-day の鍵は試験と照らし合わせのためだけ（画面には出さない）。
  const dates = { a: md(date), b: dateB ? `’${dateB.slice(2, 4)}/${md(dateB)}` : undefined };
  return <div style={{ display: "contents" }} data-claim-day={keys.join(" ")}><GraphReadout title={`${dowName(date)}曜日`} unit="" dates={dates} rows={rows} /></div>;
}
