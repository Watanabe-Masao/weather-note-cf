// wpe-22 の続き：ほかの地点での確かめ。手順 1（データを開く前）。
// 黒球の値は取らない。地点の情報だけを集める。
//   1. 気象庁「アメダス地点情報履歴ファイル」（amdmaster.index4）から、各地点の行を全部出す（風速計の高さ・移設・統計の切れ目を読むため）。
//   2. 各地点の気象台の時別の表（過去の気象データ、s1）を、2020〜2025 年の 7 月 15 日だけ読み、日射の欄に値があるかを数える。気温などの値は保存しない。
// 出典：気象庁ホームページ（過去の気象データ、地点情報履歴）。
import { mkdirSync, writeFileSync } from "node:fs";
import stations from "../../shared/stations.json";
import type { Station } from "../../shared/types";
import { parseTable, tableUrl } from "../../worker/src/jma-tables";
import { SITES } from "./sites";

const out = process.argv[2] ?? "research/black-globe-sites/out";
mkdirSync(out, { recursive: true });
const UA = { headers: { "user-agent": "weather-note-cf research (GitHub Actions, wpe-22)" } };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function get(url: string): Promise<string | null> {
  for (let k = 0; k < 3; k++) {
    try { const r = await fetch(url, { ...UA, signal: AbortSignal.timeout(30_000) }); if (r.ok) { const t = await r.text(); await sleep(1000); return t; } } catch { /* もう一度 */ }
    await sleep(5000);
  }
  return null;
}

// 1. 地点情報履歴
const buf = new Uint8Array(await (await fetch("https://www.data.jma.go.jp/stats/data/mdrr/chiten/meta/amdmaster.index4", UA)).arrayBuffer());
let txt = new TextDecoder("utf-8").decode(buf);
if (txt.includes("�")) txt = new TextDecoder("shift_jis").decode(buf);
const all = txt.split(/\r?\n/);
console.log(`amdmaster：${all.length} 行。先頭 3 行：`);
for (const l of all.slice(0, 3)) console.log("  " + l);
const nos = new Set(SITES.flatMap((s) => s.amedas));
const hit = all.filter((l) => nos.has(l.split(",")[0]));
writeFileSync(`${out}/amdmaster_sites.csv`, hit.join("\n") + "\n");
console.log(`META-BEGIN（${hit.length} 行）`);
for (const l of hit) console.log(l);
console.log("META-END");

// 2. 日射の欄
const rows: string[] = ["site,year,hours,rad_values"];
for (const s of SITES) {
  const st = (stations as Station[]).find((x) => x.blockNo === s.block);
  if (!st) { console.log(`${s.name}：stations.json に無い`); continue; }
  for (let y = 2020; y <= 2025; y++) {
    const html = await get(tableUrl(st, y, 7, 15));
    if (!html) { rows.push(`${s.name},${y},取れない,`); continue; }
    try {
      const t = parseTable(html, true);
      const rad = t.filter((r) => typeof r.radiation === "number").length;
      rows.push(`${s.name},${y},${t.length},${rad}`);
    } catch (e) { rows.push(`${s.name},${y},読めない,${String(e).slice(0, 40)}`); }
  }
}
writeFileSync(`${out}/radiation_check.csv`, rows.join("\n") + "\n");
console.log("RAD-BEGIN"); for (const r of rows) console.log(r); console.log("RAD-END");
