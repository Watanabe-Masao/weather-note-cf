// wpe-22 続き：品質コードの確かめ（12/3 メインの追記）。式は使わない。
// 1. WebAPI の説明書で、答えの項目（wbgt_WI・wbgt_WO など）と品質コードの意味を読む。
// 2. 実測の長い地点で、品質コードを年ごと（高知は月ごとも）に数え、品質コードごとの夜の Tg − Ta を出す。
// 3. 高知 2018〜2022 で、気象庁の表の気温と黒球温度が 0.1℃ 単位で同じ時刻の割合を、年ごと・夜昼・品質コードごとに数える。
// 値はリポジトリに置かない（集計だけ）。出典：環境省熱中症予防情報サイト（WebAPI・説明書）、気象庁。
import { execFileSync } from "node:child_process";
import { mkdirSync, readdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { solarAltitude } from "../../shared/sunTimes";

const arg = (k: string, d: string) => {
  const i = process.argv.indexOf(`--${k}`);
  return i > 0 ? process.argv[i + 1] : d;
};
const out = arg("out", "research/black-globe-estimate/out");
const kochiDir = arg("kochi", "");
mkdirSync(out, { recursive: true });
const UA = { "User-Agent": "weather-note-cf research (wpe-22)" };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const L: string[] = [];
const say = (s = "") => (L.push(s), console.log(s));

// 1. 説明書
say("# 品質コードの確かめ\n\n## 1. WebAPI の説明書（getSurveyData の答えの項目と、品質の判定）");
const pdf = Buffer.from(await (await fetch("https://www.wbgt.env.go.jp/man15NH/wbgt_data_api_service_manual.pdf", { headers: UA })).arrayBuffer());
writeFileSync(join(out, "manual.pdf"), pdf);
const txt = execFileSync("pdftotext", ["-layout", join(out, "manual.pdf"), "-"], { encoding: "utf8" });
writeFileSync(join(out, "manual.txt"), txt);
const tl = txt.split("\n");
const hit = new Set<number>();
tl.forEach((l, i) => { if (/品質|wbgt_W|wbgt_class|wbgt_T|黒球観測|判定|欠測|推定値を使用|実測値であっても/.test(l)) for (let k = Math.max(0, i - 1); k <= Math.min(tl.length - 1, i + 2); k++) hit.add(k); });
for (const i of [...hit].sort((a, b) => a - b)) say(`    ${String(i).padStart(4)}: ${tl[i].replace(/\s+/g, " ").trim().slice(0, 160)}`);
await sleep(2000);

// 2. 地点ごとの品質コード
const SITES: [string, number[], number, number][] = [
  ["札幌", [14163], 43.06, 141.33], ["仙台", [34392], 38.26, 140.9], ["東京", [44132], 35.69, 139.75], ["新潟", [54232], 37.89, 139.02],
  ["名古屋", [51106], 35.17, 136.97], ["大阪", [62078], 34.68, 135.52], ["広島", [67437], 34.4, 132.46], ["高知", [74181, 74182], 33.57, 133.55],
  ["福岡", [82182], 33.58, 130.38], ["鹿児島", [88317], 31.55, 130.55], ["那覇", [91197], 26.21, 127.69],
];
type Acc = { n: number; sum: number };
const add = (m: Map<string, Acc>, k: string, v: number) => { const a = m.get(k) ?? { n: 0, sum: 0 }; a.n++; a.sum += v; m.set(k, a); };
const cnt = new Map<string, number>(), night = new Map<string, Acc>();
const kochiRec = new Map<string, { q: string; tg: number }>();
for (const [name, nos, lat, lon] of SITES) {
  const seen = new Set<string>();
  for (const no of nos)
    for (const [a, b] of [[2010, 2013], [2014, 2017], [2018, 2021], [2022, 2025]]) {
      const u = `https://www.wbgt.env.go.jp/api/v1/getSurveyData?data_type=1&location_type=1&wbgt_nos=${no}&date_from=${a}0101000000&date_to=${b}1231235959`;
      let data: Record<string, unknown>[] = [];
      try { const j = (await (await fetch(u, { headers: UA })).json()) as { status: string; data?: Record<string, unknown>[] }; data = j.status === "success" ? j.data ?? [] : []; } catch { /* 取れず */ }
      await sleep(2000);
      for (const x of data) {
        const ds = String(x.wbgt_date).replace(/\D/g, "");
        if (seen.has(ds)) continue;
        seen.add(ds);
        const q = String(x.wbgt_WI ?? "");
        const y = ds.slice(0, 4), mo = ds.slice(4, 6);
        cnt.set(`${name}|${y}|${q}`, (cnt.get(`${name}|${y}|${q}`) ?? 0) + 1);
        if (name === "高知") cnt.set(`高知月|${y}-${mo}|${q}`, (cnt.get(`高知月|${y}-${mo}|${q}`) ?? 0) + 1);
        const hh = +ds.slice(8, 10);
        let date = `${y}-${mo}-${ds.slice(6, 8)}`, n = hh;
        if (hh === 0) (date = new Date(Date.parse(`${date}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10)), (n = 24);
        const tg = Number(x.wbgt_Tg), tw = Number(x.wbgt_Tw), wo = Number(x.wbgt_WO);
        if (name === "高知") kochiRec.set(`${date}|${n}`, { q, tg });
        if (!Number.isFinite(tg) || !Number.isFinite(tw) || !Number.isFinite(wo)) continue;
        let lit = false;
        for (let m = (n - 1) * 60 + 2.5; m < n * 60 && !lit; m += 5) if (solarAltitude(date, m, lat, lon) > 0) lit = true;
        if (!lit) add(night, `${name}|${y}|${q}`, tg - (10 * wo - 7 * tw - 2 * tg));
      }
    }
}
const years = Array.from({ length: 16 }, (_, i) => String(2010 + i));
const qs = [...new Set([...cnt.keys()].map((k) => k.split("|")[2]))].sort();
say(`\n## 2. 品質コード（wbgt_WI）の年ごとの数（data_type=1 の答え）。出てきた値：${qs.join("・")}`);
say(`| 地点 | ${years.join(" | ")} |`);
say(`|---|${years.map(() => "---").join("|")}|`);
for (const [name] of SITES)
  say(`| ${name} | ${years.map((y) => qs.map((q) => { const c = cnt.get(`${name}|${y}|${q}`); return c ? `${q}:${c}` : ""; }).filter(Boolean).join(" ")).join(" | ")} |`);
say("\n### 高知の月ごと");
const kmonths = [...new Set([...cnt.keys()].filter((k) => k.startsWith("高知月|")).map((k) => k.split("|")[1]))].sort();
for (const m of kmonths) say(`- ${m}：${qs.map((q) => { const c = cnt.get(`高知月|${m}|${q}`); return c ? `${q}:${c}` : ""; }).filter(Boolean).join(" ")}`);
say("\n## 3. 品質コードごとの夜の Tg − Ta（気温は答えから戻した値、K。（ ）は時間の数）");
say(`| 地点 | ${years.join(" | ")} |`);
say(`|---|${years.map(() => "---").join("|")}|`);
const csv = ["site,year,quality,night_n,night_mean"];
for (const [name] of SITES)
  say(`| ${name} | ${years.map((y) => qs.map((q) => { const a = night.get(`${name}|${y}|${q}`); if (a) csv.push([name, y, q, a.n, (a.sum / a.n).toFixed(3)].join(",")); return a && a.n >= 100 ? `${q}:${(a.sum / a.n).toFixed(2)}` : ""; }).filter(Boolean).join(" ")).join(" | ")} |`);

// 4. 高知 2018〜2022：気象庁の気温と黒球温度が 0.1℃ で同じ時刻の割合
say("\n## 4. 高知：気象庁の表の気温と黒球温度が 0.1℃ 単位で同じ時刻の割合（2018〜2022）");
const eq = new Map<string, { n: number; same: number }>();
if (kochiDir && existsSync(kochiDir))
  for (const f of readdirSync(kochiDir).filter((f) => /^bg-\d{4}\.json$/.test(f)))
    for (const r of (JSON.parse(readFileSync(join(kochiDir, f), "utf8")) as { rows: { date: string; n: number; ta: number | null; tg: number | null; lit: number }[] }).rows) {
      if (r.ta == null || r.tg == null) continue;
      const q = kochiRec.get(`${r.date}|${r.n}`)?.q ?? "?";
      const k = `${r.date.slice(0, 4)}|${r.lit === 0 ? "夜" : "昼"}|${q}`;
      const e = eq.get(k) ?? { n: 0, same: 0 };
      e.n++; if (Math.round(r.ta * 10) === Math.round(r.tg * 10)) e.same++;
      eq.set(k, e);
    }
say("| 年 | 夜・品質 | 夜：同じ／時間 | 昼・品質 | 昼：同じ／時間 |");
say("|---|---|---|---|---|");
const csvE = ["year,part,quality,n,same"];
for (const y of ["2018", "2019", "2020", "2021", "2022"]) {
  const part = (p: string) => [...eq].filter(([k]) => k.startsWith(`${y}|${p}|`)).map(([k, e]) => { csvE.push([y, p, k.split("|")[2], e.n, e.same].join(",")); return `${k.split("|")[2]}：${e.same}/${e.n}（${((100 * e.same) / e.n).toFixed(1)}%）`; }).join("、");
  say(`| ${y} | ${part("夜")} | | ${part("昼")} | |`);
}
for (const [n, c] of [["quality_night.csv", csv], ["kochi_equal.csv", csvE]] as const) {
  writeFileSync(join(out, n), c.join("\n") + "\n");
  console.log(`CSV-BEGIN ${n}\n${c.join("\n")}\nCSV-END ${n}`);
}
writeFileSync(join(out, "quality.md"), L.join("\n") + "\n");
