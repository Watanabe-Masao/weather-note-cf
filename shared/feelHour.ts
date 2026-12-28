// 1 時間の体感温度（UTCI）の計算の、ただ 1 つの入口（2026-12-28 渡辺さん「計算に使うデータの構造化…アプリ全体でも再利用できるように一度資産として」）。
// 使う所：保存する値（worker/src/computedItems.ts）と、体感が変わったわけ（shared/claims/feelReason.ts）。どちらも同じ入力・同じ範囲・同じ式を通る。
//   日差し … 日照と雨と太陽の高さから推す（shared/mrt.ts hourRadiation）。測った日射ではない
//   風     … 風速計の高さから 10m へ、いつも同じ割合で直す（windTo10）。予報の風は初めから 10m
//   欠け   … 1 つでも欠けた時刻は計算しない（埋めない）。ありえない値と、UTCI の式が使える範囲の外も、欠けと同じ
// 式・係数を変えたら、shared/computedItems.ts の FORMULAS の版を上げる（保存した値を計算し直す合図）。
import { anemometerHeightOn } from "./availability";
import { FORECAST_WIND_HEIGHT } from "./feel";
import { windTo10 } from "./feelsLike";
import { hourRadiation } from "./mrt";
import type { WeatherRow } from "./types";
import { saturationHpa, utci } from "./utci";

export type Exposure = "sun" | "shade";
export interface FeelHour {
  temp: number;
  humidity: number;
  /** 測った風と、その高さ。 */
  wind: { v: number; height: number };
  sun: { hours: number; onSun: number; onShade: number; global: number };
  forecast: boolean;
}
/** 計算できないわけ：無い項目の名前。range は、値はあるが式に入れられない。 */
export type HourLack = "temp" | "humidity" | "wind" | "sun" | "rain" | "range";

/** UTCI の式を使える範囲：気温（℃）、平均放射温度 − 気温、湿度（%）、水蒸気圧（hPa）。外の値は使わない（最初に読む JS に入る utci.ts には置かない）。 */
const UTCI_RANGE = { temp: [-50, 50], warming: [-30, 70], humidity: [5, 100], vapour: [0, 50] } as const;
const within = (v: number, [lo, hi]: readonly [number, number]) => v >= lo && v <= hi;

/** 行の値。資料不足・予報から借りた値・まだ出ていない値は、無いのと同じ。 */
export function valueOf(row: WeatherRow, key: string): number | null {
  const v = row[key];
  if (typeof v !== "number" || !Number.isFinite(v) || row.quality?.[key] === "insufficient") return null;
  const origin = row.origin as Partial<Record<string, string>> | undefined;
  return row.type === "actual" && origin?.[key] === "forecast" ? null : v;
}

/** 1 時間の計算の入力。計算できなければ、そのわけ。 */
export function readFeelHour(row: WeatherRow, station: string): FeelHour | HourLack {
  const [temp, humidity, wind] = [valueOf(row, "temp"), valueOf(row, "humidity"), valueOf(row, "wind")];
  if (temp == null) return "temp";
  if (humidity == null) return "humidity";
  if (wind == null) return "wind";
  if (!within(temp, UTCI_RANGE.temp) || !within(humidity, UTCI_RANGE.humidity) || wind < 0 || !vapourFits(temp, humidity)) return "range";
  const forecast = row.type === "forecast";
  const height = forecast ? FORECAST_WIND_HEIGHT : anemometerHeightOn(row.date).height;
  // 太陽がずっと沈んでいる 1 時間：日照の空欄は 0。
  const night = hourRadiation(row.date, row.n, station, 1)?.ghi === 0;
  const [hours, rain] = night ? [0, 0] : [valueOf(row, "sun"), valueOf(row, "rain")];
  if (hours == null) return "sun";
  if (rain == null) return "rain";
  if (!within(hours, [0, 1]) || rain < 0) return "range";
  const r = hourRadiation(row.date, row.n, station, hours, rain);
  if (!r || !within(r.dmrtSun, UTCI_RANGE.warming) || !within(r.dmrtShade, UTCI_RANGE.warming)) return "range";
  return { temp, humidity, wind: { v: wind, height }, sun: { hours, onSun: r.dmrtSun, onShade: r.dmrtShade, global: r.ghi }, forecast };
}

const vapourFits = (temp: number, humidity: number) => within((saturationHpa(temp) * humidity) / 100, UTCI_RANGE.vapour);
/**
 * 2 つの時間の値を 1 つずつ入れ替えた組も、式の範囲に入るか。気温・湿度・日差しは、それぞれが範囲の中なら入れ替えても中。
 * 水蒸気圧だけは組で決まる（昨日の気温に今日の湿度、など）ので、いちばん高い組で見る。風は式の側で端に寄せる。
 */
export const swapFits = (a: FeelHour, b: FeelHour) => vapourFits(Math.max(a.temp, b.temp), Math.max(a.humidity, b.humidity));

/** 10m の高さに直した風（m/s）。 */
export const at10m = (w: FeelHour["wind"]) => w.v * windTo10(w.height);
/** 体感温度（UTCI）。日なたは空が全部見える開けた場所、日かげは空が 4 割だけ見える建物や木のかげ。 */
export const utciOf = (h: FeelHour, exposure: Exposure): number => utci(h.temp, h.temp + (exposure === "sun" ? h.sun.onSun : h.sun.onShade), at10m(h.wind), h.humidity);
