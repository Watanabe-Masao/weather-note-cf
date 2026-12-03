// wpe-22 続き（#725、12/3 16:31 の 5）：冬（暦の 1・2・12 月）の高知の材料を、気象庁の時別の表から取る（アプリと同じ読み方）。黒球温度は無い（取らない）。
// 出力：wint-YEAR.json（date, n, ta, rh, ws, radMeas, alt）。太陽の高さは fetch.ts と同じ（その時間の真ん中の高さ）。
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import stations from "../../shared/stations.json";
import type { Station } from "../../shared/types";
import { solarAltitude, stationLatLon } from "../../shared/sunTimes";
import { fetchHourlyDay } from "../../worker/src/jma-tables";
const arg = (k: string, d: string) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const year = Number(arg("year", "2020")), out = arg("data", "research/black-globe-estimate/wdata");
mkdirSync(out, { recursive: true });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const station = (stations as Station[]).find((s) => s.blockNo === "47893")!;
const ll = stationLatLon("47893")!;
const rows: Record<string, unknown>[] = [];
const failed: string[] = [];
const days: string[] = [];
for (const [a, b] of [[`${year}-01-01`, `${year}-02-28`], [`${year}-12-01`, `${year}-12-31`]]) for (let t = Date.parse(`${a}T00:00:00Z`); t <= Date.parse(`${b}T00:00:00Z`) + (b.endsWith("02-28") && year % 4 === 0 ? 86_400_000 : 0); t += 86_400_000) days.push(new Date(t).toISOString().slice(0, 10));
for (const day of days) {
  let got: Awaited<ReturnType<typeof fetchHourlyDay>> | null = null;
  for (let k = 0; k < 3 && !got; k++) { try { got = await fetchHourlyDay(station, day); } catch (e) { console.error(day, String(e)); await sleep(5000); } }
  await sleep(1000);
  if (!got) { failed.push(day); continue; }
  for (const r of got.rows as unknown as Record<string, number>[]) {
    const n = r.n;
    let lit = 0; for (let m = (n - 1) * 60 + 2.5; m < n * 60; m += 5) if (solarAltitude(day, m, ll.lat, ll.lon) > 0) lit++;
    const radMeas = typeof r.radiation === "number" && Number.isFinite(r.radiation) ? (r.radiation * 1e6) / 3600 : lit === 0 ? 0 : null;
    rows.push({ date: day, n, ta: r.temp ?? null, rh: r.humidity ?? null, ws: r.wind ?? null, radMeas, alt: solarAltitude(day, (n - 0.5) * 60, ll.lat, ll.lon) });
  }
}
writeFileSync(join(out, `wint-${year}.json`), JSON.stringify({ year, rows, failed }));
console.log(`wint-${year}.json: ${rows.length} 時刻、取れなかった日 ${failed.length}`);
