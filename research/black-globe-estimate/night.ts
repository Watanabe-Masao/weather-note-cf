// wpe-22 続き：高知の夜の「黒球温度 − 気温」を、年・月・品質コードごとに（気温は気象庁の表）。式は使わない。値はリポジトリに置かない。
import { readdirSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
const arg = (k: string, d: string) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const dir = arg("data", "research/black-globe-estimate/data"), out = arg("out", "research/black-globe-estimate/out");
mkdirSync(out, { recursive: true });
type R = { date: string; n: number; tg: number | null; ta: number | null; q?: number | null; lit: number };
const rows: R[] = readdirSync(dir).filter((f) => /^bg-\d{4}\.json$/.test(f)).flatMap((f) => (JSON.parse(readFileSync(join(dir, f), "utf8")) as { rows: R[] }).rows);
const acc = new Map<string, { n: number; s: number; same: number }>();
for (const r of rows) {
  if (r.tg == null || r.ta == null || r.lit !== 0) continue;
  const k = `${r.date.slice(0, 7)}|${r.q ?? "?"}`;
  const a = acc.get(k) ?? { n: 0, s: 0, same: 0 };
  a.n++; a.s += r.tg - r.ta; if (Math.round(r.tg * 10) === Math.round(r.ta * 10)) a.same++;
  acc.set(k, a);
}
const L = ["# 高知の夜の Tg − Ta（年・月・品質コード、気温は気象庁の表）", "| 月 | 品質 | 夜の時間 | Tg − Ta の平均 | 0.1℃ で同じ |", "|---|---|---|---|---|"];
const csv = ["month,quality,n,mean,same"];
for (const [k, a] of [...acc].sort()) { const [m, q] = k.split("|"); L.push(`| ${m} | ${q} | ${a.n} | ${(a.s / a.n).toFixed(2)} | ${a.same}（${((100 * a.same) / a.n).toFixed(1)}%） |`); csv.push([m, q, a.n, (a.s / a.n).toFixed(3), a.same].join(",")); }
for (const y of [...new Set([...acc.keys()].map((k) => k.slice(0, 4)))].sort())
  for (const q of ["3", "4"]) { const ks = [...acc].filter(([k]) => k.startsWith(y) && k.endsWith(`|${q}`)); const n = ks.reduce((s, [, a]) => s + a.n, 0); if (n) L.push(`- ${y} 品質 ${q}：夜 ${n} 時間、Tg − Ta の平均 ${(ks.reduce((s, [, a]) => s + a.s, 0) / n).toFixed(2)} K`); }
writeFileSync(join(out, "night_kochi.md"), L.join("\n") + "\n");
console.log(L.join("\n"));
console.log("CSV-BEGIN night_kochi.csv\n" + csv.join("\n") + "\nCSV-END night_kochi.csv");
