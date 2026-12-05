// wpe-29 Phase 3：高知（47893）の時別の表を、元の文字のまま1年分取る（評価の決まり v2、3-2 と 7章）。
// 一時のワークフロー（.github/workflows/research-wpe-phase3.yml）で動かす。取った物は成果物にし、リポジトリには入れない。
// 時別は1秒に1日。失敗したら 5秒待って3回まで（research/wpe-stage5/fetch.ts と同じ）。出典：気象庁ホームページ（過去の気象データ）。
//
// 取ってよい期間（6-3、T15）：要素ごとに mayFetch で決める。気温は 2022 年まで、風（風速・風向）は 2020 年まで。
// それより後は research/wpe-phase3/approved-eval.txt が無い限り、気温の年でも風の文字は捨てる（取らないのと同じ。保存も表示もしない）。
// 承認のあとも、評価の期間の終わり（lib の EVAL_LAST：気温 2025-12-31、風 2023-03-01）より後の値は、日ごとに捨てる（mayUse）。
// 年の先頭の変化のために、前の年の 12月31日も取る（3-1：前日の値は変化の計算にだけ借りる）。
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import stations from "../../shared/stations.json";
import type { Station } from "../../shared/types";
import { fetchDailyMonth, fetchHourlyDay } from "../../worker/src/jma-tables";
import { mayFetch, mayUse } from "./lib";

const arg = (k: string, d: string) => {
  const i = process.argv.indexOf(`--${k}`);
  return i > 0 ? process.argv[i + 1] : d;
};
const year = Number(arg("year", "2016"));
const out = arg("out", "research/wpe-phase3/data");
const approved = existsSync("research/wpe-phase3/approved-eval.txt");
const stage2 = existsSync("research/wpe-phase3/approved-stage2.txt"); // 風の第2段（移設のあと）の承認の印
const temp = mayFetch("temp", year, approved);
const wind = mayFetch("wind", year, approved);
if (!temp && !wind) throw new Error(`評価の期間（${year}）は、承認の印（approved-eval.txt）が無い限り取らない`);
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

// 元の文字だけを残す（品質の印を読むため。数にはしない）。要素ごとに、その日を使ってよいときだけ（mayUse。風は評価の期間でも 2023-03-01 まで）。
const TEMP_KEYS = ["temp", "sun", "rain", "pressure"];
const WIND_KEYS = ["wind", "direction"];
const KEEP = [...TEMP_KEYS, ...WIND_KEYS];
const keysFor = (day: string) => [...(mayUse("temp", day, approved, stage2) ? TEMP_KEYS : []), ...(mayUse("wind", day, approved, stage2) ? WIND_KEYS : [])];
const slim = (day: string) => (r: { n: number }) => ({ n: r.n, raw: Object.fromEntries(keysFor(day).map((k) => [k, (r as { raw?: Record<string, string> }).raw?.[k] ?? null])) });

const hourly: Record<string, ReturnType<ReturnType<typeof slim>>[] | null> = {};
const failed: string[] = [];
for (let t = Date.parse(`${year - 1}-12-31T00:00:00Z`); t <= Date.parse(`${year}-12-31T00:00:00Z`); t += 86_400_000) {
  const day = new Date(t).toISOString().slice(0, 10);
  const got = await tryThree(day, () => fetchHourlyDay(station, day));
  hourly[day] = got ? got.rows.map(slim(day)) : null;
  if (!got) failed.push(day);
}
// 日別の表（4章・5章の今ある指標と外の物差し）：日最高・日最低気温（気温の年）、日最大風速・日最大瞬間風速（風を取ってよい年だけ）。
const dailyKeys = (day: string) => [...(mayUse("temp", day, approved, stage2) ? ["max", "min", "sun"] : []), ...(mayUse("wind", day, approved, stage2) ? ["windMax", "gust"] : [])];
const daily: Record<string, Record<string, string | null>> = {};
const failedMonths: string[] = [];
for (let m = 1; m <= 12; m++) {
  const month = `${year}-${String(m).padStart(2, "0")}`;
  const got = await tryThree(month, () => fetchDailyMonth(station, month, "2099-01-01"));
  if (!got) failedMonths.push(month);
  else for (const r of got.rows) daily[r.date] = Object.fromEntries(dailyKeys(r.date).map((k) => [k, (r as { raw?: Record<string, string> }).raw?.[k] ?? null]));
}
writeFileSync(join(out, `kochi-${year}.json`), JSON.stringify({ station: "47893", year, elements: { temp, wind }, keep: KEEP, hourly, daily, failed, failedMonths }));
console.log(`${year}: 時別 ${Object.keys(hourly).length} 日（取れなかった ${failed.length}）、気温 ${temp ? "取る" : "取らない"}、風 ${wind ? "取る" : "捨てた"}`);
