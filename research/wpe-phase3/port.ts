// wpe-30：WPE Phase 3 の気温の2つ（下がり A・上がり D）を shared/wpe に移すための、研究の側の道具。
//   baseline … いつもの変化の表（上がり D の w1。調整の期間 2016〜2022 だけ）を、研究と同じ作り方（lib の buildBaseline）で出す。
//   parity   … 2016〜2025 の全部の日で、研究の判定（lib）と本体の判定（shared/wpe の patternsOf）が同じかを照らし合わせる。
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { buildBaseline, mayUse, type Obs, obsOf, tempChange } from "./lib";

const mode = process.argv[2];
const arg = (k: string, d: string) => {
  const i = process.argv.indexOf(`--${k}`);
  return i > 0 ? process.argv[i + 1] : d;
};
const dataDir = arg("data", "research/wpe-phase3/data");

type Raw = Record<string, string | null>;
interface File {
  year: number;
  hourly: Record<string, { n: number; raw: Raw }[] | null>;
}
const files = readdirSync(dataDir)
  .filter((f) => /^kochi-\d{4}\.json$/.test(f))
  .map((f) => JSON.parse(readFileSync(join(dataDir, f), "utf-8")) as File)
  .sort((a, b) => a.year - b.year);
export const rowsOf = new Map<string, { n: number; raw: Raw }[] | null>();
for (const f of files) for (const [d, rows] of Object.entries(f.hourly)) if (Number(d.slice(0, 4)) === f.year || !rowsOf.has(d)) rowsOf.set(d, rows);
const addDay = (d: string, k: number) => new Date(Date.parse(`${d}T00:00:00Z`) + k * 86_400_000).toISOString().slice(0, 10);
const all = [...rowsOf.keys()].sort();
export const dates: string[] = [];
for (let d = all[0]; d <= all[all.length - 1]; d = addDay(d, 1)) dates.push(d);
// 気温だけ（風は使わない）。気温を使ってよい期間（調整・評価）だけ。
export const obs: Obs[] = dates.flatMap((date) => {
  const rows = rowsOf.get(date);
  return Array.from({ length: 24 }, (_, i) => {
    const o = obsOf(date, i + 1, rows?.find((r) => r.n === i + 1)?.raw);
    if (!mayUse("temp", date, true)) o.temp = null;
    return { ...o, wind: null, dir: null };
  });
});

if (mode === "baseline") {
  const tune = obs.filter((o) => Number(o.date.slice(0, 4)) >= 2016 && Number(o.date.slice(0, 4)) <= 2022);
  const b = buildBaseline(tune, [1], [2016, 2017, 2018, 2019, 2020, 2021, 2022], tempChange);
  const rows = Array.from({ length: 12 }, (_, m) => Array.from({ length: 24 }, (_, h) => b.table.get(`${String(m + 1).padStart(2, "0")}-${h + 1}-1`) ?? null));
  console.log("=====BASELINE=====");
  console.log(JSON.stringify(rows));
  console.log("=====END=====");
  console.log(`かぎ ${b.table.size}、数が足りない ${[...b.table.values()].filter((v) => v == null).length}`);
}
