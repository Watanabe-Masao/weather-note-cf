// 説明の型の確かめ（過去の予報で、文がどれだけ成り立ったか）の Q1・Q4・Q5 のために、
// 高知（47893）の時別の気温を 2021-11-01〜2026-11-01 で取る。決め方は research/setsumei-check/05_kimekata.md。
// 出典：気象庁ホームページ「過去の気象データ」（時別の表）。数にせず元の文字も残す（品質の印を読むため）。
// 決まり：先に robots.txt を確かめる（禁止なら取らない）。1秒に1日。失敗したら5秒待って3回まで（research/wpe-phase3/fetch.ts と同じ）。
// ログには件数だけを出し、URL や値は出さない。
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import stations from "../../shared/stations.json";
import type { Station } from "../../shared/types";
import { fetchHourlyDay } from "../../worker/src/jma-tables";

const FROM = "2021-11-01";
const TO = "2026-11-01"; // 2026-10-31 の翌朝（Q4）まで
const OUT = "research/setsumei-check/data";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// robots.txt：無い（404）か、時別の表の道（/obd/stats/etrn/）を禁止していなければ進む。
const robots = await fetch("https://www.data.jma.go.jp/robots.txt", { signal: AbortSignal.timeout(25_000) });
let robotsNote = `status ${robots.status}`;
if (robots.ok) {
  const text = await robots.text();
  let star = false;
  for (const line of text.split(/\r?\n/)) {
    const [k, ...rest] = line.split(":");
    const v = rest.join(":").trim();
    if (/^user-agent$/i.test(k.trim())) star = v === "*";
    if (star && /^disallow$/i.test(k.trim()) && v && ("/obd/stats/etrn/view/".startsWith(v) || v === "/")) {
      throw new Error("robots.txt が時別の表を禁止しているので取らない");
    }
  }
  robotsNote += "（時別の表の道を禁止していない）";
}
console.log(`robots.txt: ${robotsNote}`);

const station = (stations as Station[]).find((s) => s.blockNo === "47893");
if (!station) throw new Error("no station 47893");
mkdirSync(OUT, { recursive: true });

const lines = ["date,hour,temp,temp_raw"];
const failed: string[] = [];
let days = 0;
for (let t = Date.parse(`${FROM}T00:00:00Z`); t <= Date.parse(`${TO}T00:00:00Z`); t += 86_400_000) {
  const day = new Date(t).toISOString().slice(0, 10);
  let got: Awaited<ReturnType<typeof fetchHourlyDay>> | null = null;
  for (let k = 0; k < 3 && !got; k++) {
    try {
      got = await fetchHourlyDay(station, day);
    } catch {
      await sleep(5000);
    }
  }
  await sleep(1000);
  days++;
  if (!got) {
    failed.push(day);
    continue;
  }
  for (const r of got.rows as unknown as { n: number; temp?: number | null; raw?: Record<string, string> }[]) {
    const raw = (r.raw?.temp ?? "").replace(/[",]/g, "");
    lines.push(`${day},${r.n},${r.temp ?? ""},${raw}`);
  }
  if (days % 100 === 0) console.log(`${days} 日（取れなかった ${failed.length}）`);
}
writeFileSync(join(OUT, "kochi-hourly-47893.csv"), lines.join("\n") + "\n");
writeFileSync(
  join(OUT, "meta.json"),
  JSON.stringify({ station: "47893", from: FROM, to: TO, fetchedAt: new Date().toISOString(), robots: robotsNote, days, rows: lines.length - 1, failed, source: "気象庁ホームページ「過去の気象データ」時別値（高知）を Weather Note の調査が取得" }, null, 1),
);
console.log(`終わり：${days} 日、行 ${lines.length - 1}、取れなかった ${failed.length} 日`);
