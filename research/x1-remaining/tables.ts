// X1 の調べ残し（research/x1-remaining/README.md 問い 1・問い 2 (i)）：気象庁「過去の気象データ」の表を、アプリと同じ読み方
// （worker/src/jma-tables.ts）で読み、(1) 日の最高（連続の極値）と毎正時の値の最大の差、(2) 毎正時の気温の欠け・資料不足を数える。
// 1 秒に 1 回まで。表そのものは out/ に置くだけで、コミットしない。
//
//   npx --yes tsx@4.19.2 research/x1-remaining/tables.ts --from 2025-12-01 --to 2026-11-30 --out research/x1-remaining/out

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import stations from "../../shared/stations.json";
import type { Station, WeatherRow } from "../../shared/types";
import { fetchDailyMonth, fetchHourlyDay } from "../../worker/src/jma-tables";

const arg = (k: string, d: string) => {
  const i = process.argv.indexOf(`--${k}`);
  return i > 0 ? process.argv[i + 1] : d;
};
const from = arg("from", "2025-12-01");
const to = arg("to", "2026-11-30");
const out = arg("out", "research/x1-remaining/out");
const station = (stations as Station[]).find((s) => s.blockNo === "47893")!;
mkdirSync(join(out, "hourly"), { recursive: true });
mkdirSync(join(out, "daily"), { recursive: true });

const DAY = 86_400_000;
const addDays = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const days: string[] = [];
for (let d = addDays(from, -1); d <= to; d = addDays(d, 1)) days.push(d); // 前の日の 24 時（= その日の 0 時）も要る
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);
const today = new Date(Date.now() + 9 * 3_600_000).toISOString().slice(0, 10);

async function cached<T>(file: string, get: () => Promise<T>): Promise<T> {
  if (existsSync(file)) return JSON.parse(readFileSync(file, "utf8")) as T;
  await sleep(1000);
  const v = await get();
  writeFileSync(file, JSON.stringify(v));
  return v;
}

// 日ごとの表（月ごと）
const months = [...new Set(days.map((d) => d.slice(0, 7)))];
const daily = new Map<string, WeatherRow>();
for (const m of months) {
  const { rows } = await cached(join(out, "daily", `${m}.json`), () => fetchDailyMonth(station, m, today));
  for (const r of rows) daily.set(r.date, r);
}
// 1 時間ごとの表（日ごと）
const hourly = new Map<string, WeatherRow[]>();
let failed = 0;
for (const d of days) {
  try {
    const { rows } = await cached(join(out, "hourly", `${d}.json`), () => fetchHourlyDay(station, d));
    hourly.set(d, rows);
  } catch (e) {
    failed++;
    console.error(d, (e as Error).message);
  }
}

const target = days.filter((d) => d >= from);
const lines: string[] = [];
const say = (s = "") => lines.push(s);
say(`# 表で数えた結果（${from}〜${to}、高知 47893）`);
say();
say(`- 日ごとの表：${months.length} か月、1 時間ごとの表：${hourly.size} 日（取れなかった日 ${failed}）。読み方は worker/src/jma-tables.ts（アプリと同じ）。`);

// ---- 問い 1（U6）：日の最高 − 毎正時の値の最大 ----
const q = (xs: number[], p: number) => {
  // 並びの位置 p×(n−1) の線形補間（R の type 7、Excel の PERCENTILE.INC と同じ）
  const s = [...xs].sort((a, b) => a - b);
  const i = p * (s.length - 1);
  const lo = Math.floor(i);
  return s.length ? s[lo] + (s[Math.min(lo + 1, s.length - 1)] - s[lo]) * (i - lo) : NaN;
};
const hourTemp = (d: string, n: number) => {
  const r = hourly.get(d)?.find((x) => x.n === n);
  return r && r.quality?.temp === "normal" ? num(r.temp) : null;
};
for (const [name, hoursOf] of [
  ["0〜23 時（Open-Meteo の日の時刻。主）", (d: string) => [hourTemp(addDays(d, -1), 24), ...Array.from({ length: 23 }, (_, i) => hourTemp(d, i + 1))]],
  ["1〜24 時（気象庁の表の日。並べて出すだけ）", (d: string) => Array.from({ length: 24 }, (_, i) => hourTemp(d, i + 1))],
] as const) {
  const diffs: number[] = [];
  let skipped = 0;
  for (const d of target) {
    const r = daily.get(d);
    const dm = r && r.quality?.max === "normal" ? num(r.max) : null;
    const hs = hoursOf(d);
    if (dm == null || hs.some((h) => h == null)) {
      skipped++;
      continue;
    }
    diffs.push(Math.round((dm - Math.max(...(hs as number[]))) * 10) / 10);
  }
  say();
  say(`## 問い 1：日の最高 − 毎正時の値の最大（${name}）`);
  say();
  say(`- 使った日 ${diffs.length}、外した日 ${skipped}（日の最高か、使う時刻の気温が「正常」でない）`);
  if (diffs.length) {
    say(`- 中央値 ${q(diffs, 0.5).toFixed(2)}℃、90% 点 ${q(diffs, 0.9).toFixed(2)}℃、最大 ${Math.max(...diffs).toFixed(1)}℃、最小 ${Math.min(...diffs).toFixed(1)}℃（分位は並びの位置 p×(n−1) の線形補間）`);
    say(`- 差が 0.5℃ 以上の日：${diffs.filter((x) => x >= 0.5).length} 日（${((100 * diffs.filter((x) => x >= 0.5).length) / diffs.length).toFixed(1)}%）、1.0℃ 以上：${diffs.filter((x) => x >= 1).length} 日`);
    say(`- 負の差（毎正時の方が高い。あれば読み方か表の誤り）：${diffs.filter((x) => x < 0).length} 日`);
  }
}

// ---- 問い 2 (i)（U11）：毎正時の気温の欠け・資料不足 ----
const kinds = ["normal", "partial", "insufficient", "missing", "none", "absent"] as const;
const byHour = Array.from({ length: 25 }, () => Object.fromEntries(kinds.map((k) => [k, 0])) as Record<(typeof kinds)[number], number>);
const here = (d: string, n: number) => {
  const r = hourly.get(d)?.find((x) => x.n === n);
  return !!r && num(r.temp) != null && r.quality?.temp !== "insufficient";
};
let daysSeen = 0;
for (const d of target) {
  if (!hourly.has(d)) continue;
  daysSeen++;
  for (let n = 1; n <= 24; n++) {
    const r = hourly.get(d)!.find((x) => x.n === n);
    const k = !r ? "absent" : num(r.temp) == null ? (r.quality?.temp === "none" ? "none" : "missing") : (r.quality?.temp as (typeof kinds)[number]) ?? "normal";
    byHour[n][k]++;
  }
}
say();
say(`## 問い 2 (i)：毎正時の気温（1 時間ごとの表、${daysSeen} 日）`);
say();
say("| 時 | 正常 | 準正常 ) | 資料不足 ] | 欠け（値なし） | -- | 行が無い |");
say("|---|---|---|---|---|---|---|");
for (let n = 1; n <= 24; n++) {
  const b = byHour[n];
  say(`| ${n} | ${b.normal} | ${b.partial} | ${b.insufficient} | ${b.missing} | ${b.none} | ${b.absent} |`);
}
say();
say("| T | 1〜T 時がそろった日 | 割合 |");
say("|---|---|---|");
for (let T = 1; T <= 24; T++) {
  const ok = target.filter((d) => hourly.has(d) && Array.from({ length: T }, (_, i) => here(d, i + 1)).every(Boolean)).length;
  say(`| ${T} | ${ok} / ${daysSeen} | ${((100 * ok) / Math.max(daysSeen, 1)).toFixed(1)}% |`);
}
const bad = target.flatMap((d) => (hourly.has(d) ? Array.from({ length: 24 }, (_, i) => i + 1).filter((n) => !here(d, n)).map((n) => `${d} ${n}時`) : []));
say();
say(`- そろわなかった時刻（全部）：${bad.length ? bad.join("、") : "なし"}`);

writeFileSync(join(out, "tables-report.md"), lines.join("\n") + "\n");
console.log(lines.join("\n"));
