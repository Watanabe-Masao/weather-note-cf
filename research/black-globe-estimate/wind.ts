// wpe-22 続き：高知の風速計の移設（2023-03-02、高さ 15.5 m → 58.8 m）の前後で、風速と日照時間に段差があるか（式は使わない）。
// --year Y：気象庁の時別の表（4〜10月、アプリと同じ読み方）の風速・日照を、昼・夜に分けて年の平均に。黒球温度は取らない。
// --daily：日別の表（2016〜2025 の全部の月）の日平均風速・日照時間を月ごとに。出典：気象庁ホームページ（過去の気象データ）。
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import stations from "../../shared/stations.json";
import type { Station } from "../../shared/types";
import { solarAltitude, stationLatLon } from "../../shared/sunTimes";
import { fetchDailyMonth, fetchHourlyDay } from "../../worker/src/jma-tables";
const arg = (k: string, d: string) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const out = arg("out", "research/black-globe-estimate/out");
mkdirSync(out, { recursive: true });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const st = (stations as Station[]).find((s) => s.blockNo === "47893")!;
const ll = stationLatLon("47893")!;
async function tries<T>(f: () => Promise<T>): Promise<T | null> { for (let k = 0; k < 3; k++) { try { const v = await f(); await sleep(1000); return v; } catch { await sleep(5000); } } return null; }
if (process.argv.includes("--daily")) {
  const csv = ["month,days,wind_mean,wind_days,sun_sum,sun_days"];
  for (let y = 2016; y <= 2025; y++) for (let m = 1; m <= 12; m++) {
    const month = `${y}-${String(m).padStart(2, "0")}`;
    const got = await tries(() => fetchDailyMonth(st, month, "2099-01-01"));
    if (!got) { csv.push(`${month},取れず,,,,`); continue; }
    const rs = got.rows as unknown as Record<string, number>[];
    const w = rs.map((r) => r.wind).filter((v) => Number.isFinite(v)), s = rs.map((r) => r.sun).filter((v) => Number.isFinite(v));
    csv.push([month, rs.length, w.length ? (w.reduce((a, b) => a + b, 0) / w.length).toFixed(2) : "", w.length, s.reduce((a, b) => a + b, 0).toFixed(1), s.length].join(","));
  }
  writeFileSync(join(out, "daily_wind_sun.csv"), csv.join("\n") + "\n");
  console.log("CSV-BEGIN daily_wind_sun.csv\n" + csv.join("\n") + "\nCSV-END daily_wind_sun.csv");
} else {
  const year = Number(arg("year", "2023"));
  const a = { dayW: [] as number[], nightW: [] as number[], daySun: [] as number[], dayHours: 0, nightSunNonZero: 0 };
  let failed = 0;
  for (let t = Date.parse(`${year}-04-01T00:00:00Z`); t <= Date.parse(`${year}-10-31T00:00:00Z`); t += 86_400_000) {
    const day = new Date(t).toISOString().slice(0, 10);
    const got = await tries(() => fetchHourlyDay(st, day));
    if (!got) { failed++; continue; }
    for (const r of got.rows as unknown as Record<string, number>[]) {
      let lit = false;
      for (let m = (r.n - 1) * 60 + 2.5; m < r.n * 60 && !lit; m += 5) if (solarAltitude(day, m, ll.lat, ll.lon) > 0) lit = true;
      if (Number.isFinite(r.wind)) (lit ? a.dayW : a.nightW).push(r.wind);
      if (lit) { a.dayHours++; if (Number.isFinite(r.sun)) a.daySun.push(r.sun); } else if (Number.isFinite(r.sun) && r.sun > 0) a.nightSunNonZero++;
    }
  }
  const m = (x: number[]) => (x.length ? x.reduce((p, q) => p + q, 0) / x.length : NaN);
  const q = (x: number[], p: number) => [...x].sort((u, v) => u - v)[Math.floor(p * (x.length - 1))];
  const line = [year, a.nightW.length, m(a.nightW).toFixed(2), q(a.nightW, 0.5), q(a.nightW, 0.8), a.dayW.length, m(a.dayW).toFixed(2), q(a.dayW, 0.5), q(a.dayW, 0.8), a.daySun.length, m(a.daySun).toFixed(3), (a.daySun.filter((v) => v === 0).length / a.daySun.length).toFixed(3), failed].join(",");
  writeFileSync(join(out, `wind_${year}.csv`), line + "\n");
  console.log(`WIND-ROW ${line}`);
}
