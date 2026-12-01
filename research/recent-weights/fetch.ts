// ui-14「ここ5年」の重みの調べ（research/recent-weights）：高知の日別値を、アプリと同じ読み方（worker/src/jma-tables.ts の
// fetchDailyMonth）で月ごとに読み、平均気温・降水量・日照時間と品質の印を CSV にする。1か月 1 回、1 秒あけて読む。
// 出典：気象庁「過去の気象データ」日別値（公共データ利用規約）。アプリの入力は何も変えない。
//
//   npx --yes tsx@4.19.2 research/recent-weights/fetch.ts --station 47893 --from 2010-01 --to 2026-11 --out research/recent-weights/data
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import stations from "../../shared/stations.json";
import type { Station } from "../../shared/types";
import { fetchDailyMonth } from "../../worker/src/jma-tables";

const arg = (k: string, d: string) => {
  const i = process.argv.indexOf(`--${k}`);
  return i > 0 ? process.argv[i + 1] : d;
};
const blockNo = arg("station", "47893");
const from = arg("from", "2010-01");
const to = arg("to", "2026-11");
const out = arg("out", "research/recent-weights/data");
const station = (stations as Station[]).find((s) => s.blockNo === blockNo);
if (!station) throw new Error(`no station ${blockNo}`);
mkdirSync(out, { recursive: true });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const months: string[] = [];
for (let [y, m] = from.split("-").map(Number); `${y}-${String(m).padStart(2, "0")}` <= to; m === 12 ? ((y += 1), (m = 1)) : (m += 1)) months.push(`${y}-${String(m).padStart(2, "0")}`);
const today = new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);
const lines = ["date,temp,rain,sun,q_temp,q_rain,q_sun,raw_temp,raw_rain,raw_sun"];
const failed: string[] = [];
for (const month of months) {
  let ok = false;
  for (let k = 0; k < 3 && !ok; k++) {
    try {
      const { rows } = await fetchDailyMonth(station, month, today);
      for (const r of rows) {
        const v = (f: string) => (typeof r[f] === "number" ? String(r[f]) : "");
        const q = (f: string) => r.quality?.[f] ?? "";
        const raw = (f: string) => `"${(r.raw?.[f] ?? "").replace(/"/g, "'")}"`;
        lines.push([r.date, v("temp"), v("rain"), v("sun"), q("temp"), q("rain"), q("sun"), raw("temp"), raw("rain"), raw("sun")].join(","));
      }
      ok = true;
    } catch (e) {
      console.error(month, String(e));
      await sleep(5000);
    }
  }
  if (!ok) failed.push(month);
  await sleep(1000);
}
writeFileSync(join(out, `kochi_${blockNo}_daily_${from}_${to}.csv`), lines.join("\n") + "\n");
writeFileSync(join(out, "fetch-log.md"), `# 取得の記録\n\n- 観測所 ${blockNo}、${from}〜${to}（${months.length} か月）\n- 取得日 ${today}\n- 読めなかった月：${failed.length ? failed.join("、") : "なし"}\n`);
console.log(`months ${months.length}, rows ${lines.length - 1}, failed ${failed.length}`);
