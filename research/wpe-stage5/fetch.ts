// wpe-17 段階5：高知（47893）の時別の値と、日別の表の天気概況（昼・夜）を、アプリと同じ読み方で1年分取る。
// 一時のワークフロー（.github/workflows/research-wpe-stage5.yml）で動かす。取った物は成果物にし、リポジトリには入れない。
// 時別は1秒に1日。失敗したら 5秒待って3回まで（research/brightness/h02.ts と同じ）。出典：気象庁ホームページ（過去の気象データ）。
//
// 評価の期間（2023〜2025）は、閾値の案が承認されるまで取らない（評価の決まり 6章）。--eval を付けない限り断る。
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import stations from "../../shared/stations.json";
import type { Station, WeatherRow } from "../../shared/types";
import { fetchDailyMonth, fetchHourlyDay } from "../../worker/src/jma-tables";

const arg = (k: string, d: string) => {
  const i = process.argv.indexOf(`--${k}`);
  return i > 0 ? process.argv[i + 1] : d;
};
const year = Number(arg("year", "2016"));
const out = arg("out", "research/wpe-stage5/data");
if (year >= 2023 && !process.argv.includes("--eval")) throw new Error(`評価の期間（${year}）は、閾値の案の承認まで取らない`);
const station = (stations as Station[]).find((s) => s.blockNo === "47893");
if (!station) throw new Error("no station 47893");
mkdirSync(out, { recursive: true });

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function tryThree<T>(what: string, f: () => Promise<T>): Promise<T | null> {
  for (let k = 0; k < 3; k++) {
    try {
      const v = await f();
      await sleep(1000);
      return v;
    } catch (e) {
      console.error(what, String(e));
      await sleep(5000);
    }
  }
  return null;
}

const KEEP = ["rain", "temp", "humidity", "wind"] as const;
const slim = (r: WeatherRow) => ({ n: r.n, ...Object.fromEntries(KEEP.map((k) => [k, r[k] ?? null])), q: Object.fromEntries(KEEP.map((k) => [k, r.quality?.[k] ?? "missing"])), raw: { rain: (r as { raw?: Record<string, string> }).raw?.rain ?? "" } });

const hourly: Record<string, ReturnType<typeof slim>[] | null> = {};
const failed: string[] = [];
for (let t = Date.parse(`${year}-01-01T00:00:00Z`); t <= Date.parse(`${year}-12-31T00:00:00Z`); t += 86_400_000) {
  const day = new Date(t).toISOString().slice(0, 10);
  const got = await tryThree(day, () => fetchHourlyDay(station, day));
  hourly[day] = got ? got.rows.map(slim) : null;
  if (!got) failed.push(day);
}
const daily: Record<string, { rain: unknown; dayWeather: unknown; nightWeather: unknown }> = {};
const failedMonths: string[] = [];
for (let m = 1; m <= 12; m++) {
  const month = `${year}-${String(m).padStart(2, "0")}`;
  const got = await tryThree(month, () => fetchDailyMonth(station, month, "2099-01-01"));
  if (!got) failedMonths.push(month);
  else for (const r of got.rows) daily[r.date] = { rain: r.rain ?? null, dayWeather: r.dayWeather ?? null, nightWeather: r.nightWeather ?? null };
}
writeFileSync(join(out, `kochi-${year}.json`), JSON.stringify({ station: "47893", year, hourly, daily, failed, failedMonths }));
console.log(`${year}: 時別 ${Object.keys(hourly).length} 日（取れなかった ${failed.length}）、日別 ${Object.keys(daily).length} 日（取れなかった月 ${failedMonths.length}）`);
