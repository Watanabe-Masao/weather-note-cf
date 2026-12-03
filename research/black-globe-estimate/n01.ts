// wpe-22 続き：環境省が黒球温度を測っている各地点で、夜の「黒球温度 − 気温」を年ごと・月ごとに並べ、段差の時期を見る（12/3 メイン）。
// 式は使わない（測った値どうしの差だけ）。夜の決め方は高知と同じ：その1時間（n−1〜n 時）に太陽が一度も出ていない時間。
// 気温は WebAPI の答え（暑さ指数 WO・湿球 Tw・黒球 Tg）から Ta ＝ 10·WO − 7·Tw − 2·Tg で戻す（WBGT ＝ 0.7Tw ＋ 0.2Tg ＋ 0.1Ta）。
// 戻した気温は、高知（2018〜2022）で気象庁の表の気温と突き合わせる（--kochi にそのデータ）。値はリポジトリに置かない（集計だけ）。
// 出典：環境省熱中症予防情報サイト（WebAPI・情報提供地点マスタ）、気象庁。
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

// 1. 地点の一覧
const mt = await (await fetch("https://www.wbgt.env.go.jp/man15NH/wbgt_point_master-20260515.csv", { headers: UA })).text();
const lines = mt.replace(/^﻿/, "").split(/\r?\n/).filter((l) => l.trim());
const head = lines[0].split(",").map((s) => s.trim());
const col = (name: string) => head.findIndex((h) => h === name);
const iNo = col("地点番号"), iName = col("観測所名"), iPref = col("振興局"), iLa = col("Latitude"), iLa3 = col("Latitude_3"), iLo = col("Longitude"), iLo4 = col("Longitude_4"), iS = col("Start Year-Start Month-Start Day"), iE = col("End Year-End Month-End Day"), iOld = col("Old Station Number"), iMs = col("実測開始日"), iMe = col("実測終了日");
type Site = { name: string; pref: string; nos: Set<number>; lat: number; lon: number; periods: string[] };
const sites = new Map<string, Site>();
for (const l of lines.slice(1)) {
  const c = l.split(",").map((s) => s.trim());
  if (!c[iMs]) continue;
  const key = `${c[iPref]}|${c[iName]}`;
  const s = sites.get(key) ?? { name: c[iName], pref: c[iPref], nos: new Set<number>(), lat: +c[iLa] + +c[iLa3] / 60, lon: +c[iLo] + +c[iLo4] / 60, periods: [] };
  s.nos.add(+c[iNo]);
  if (c[iOld]) s.nos.add(+c[iOld]);
  s.periods.push(`${c[iNo]}：運用 ${c[iS]}〜${c[iE]}、実測 ${c[iMs]}〜${c[iMe]}`);
  sites.set(key, s);
}
// 同じ名前で実測の日付の無い行（移設の前の番号）も足す
for (const l of lines.slice(1)) {
  const c = l.split(",").map((s) => s.trim());
  const s = sites.get(`${c[iPref]}|${c[iName]}`);
  if (s && !c[iMs]) (s.nos.add(+c[iNo]), s.periods.push(`${c[iNo]}：運用 ${c[iS]}〜${c[iE]}、実測の欄は空`));
}
say(`# 各地点の夜の Tg − Ta（年ごと）\n\n## 1. 実測の地点（情報提供地点マスタ 2026-05-15 で「実測開始日」のある行）：${sites.size} 地点`);
for (const s of sites.values()) say(`- ${s.pref} ${s.name}：${s.periods.join("／")}`);

// 2. API で各地点・各番号の実況実測値を取る（2010〜2025、4年ずつ）
const DEG = Math.PI / 180;
type Acc = { n: number; sum: number };
const byYear = new Map<string, Acc>(), byMonth = new Map<string, Acc>(), byYearDay = new Map<string, Acc>();
const add = (m: Map<string, Acc>, k: string, v: number) => { const a = m.get(k) ?? { n: 0, sum: 0 }; a.n++; a.sum += v; m.set(k, a); };
const firstLast = new Map<string, { first: string; last: string; rows: number }>();
const kochiTa = new Map<string, number>();
if (kochiDir && existsSync(kochiDir))
  for (const f of readdirSync(kochiDir).filter((f) => /^bg-\d{4}\.json$/.test(f)))
    for (const r of (JSON.parse(readFileSync(join(kochiDir, f), "utf8")) as { rows: { date: string; n: number; ta: number | null }[] }).rows) if (r.ta != null) kochiTa.set(`${r.date}|${r.n}`, r.ta);
const taCheck: number[] = [];
let calls = 0;
for (const s of sites.values()) {
  const seen = new Set<string>();
  for (const no of s.nos) {
    for (const [a, b] of [[2010, 2013], [2014, 2017], [2018, 2021], [2022, 2025]]) {
      const u = `https://www.wbgt.env.go.jp/api/v1/getSurveyData?data_type=1&location_type=1&wbgt_nos=${no}&date_from=${a}0101000000&date_to=${b}1231235959`;
      let data: Record<string, unknown>[] = [];
      for (let k = 0; k < 3; k++) {
        try {
          const j = (await (await fetch(u, { headers: UA })).json()) as { status: string; data?: Record<string, unknown>[]; errMsg?: string };
          if (j.status !== "success") { say(`- ${s.name} ${no} ${a}〜${b}：${j.status} ${j.errMsg ?? ""}`); break; }
          data = j.data ?? [];
          break;
        } catch (e) { await sleep(5000); }
      }
      calls++;
      await sleep(2000);
      for (const x of data) {
        if (Number(x.wbgt_class) !== 1 || x.wbgt_Tg == null || x.wbgt_Tg === "" || x.wbgt_WO == null || x.wbgt_Tw == null) continue;
        const ds = String(x.wbgt_date).replace(/\D/g, ""); // YYYYMMDDHHmmss
        if (seen.has(ds)) continue;
        seen.add(ds);
        const hh = +ds.slice(8, 10);
        let date = `${ds.slice(0, 4)}-${ds.slice(4, 6)}-${ds.slice(6, 8)}`, n = hh;
        if (hh === 0) (date = new Date(Date.parse(`${date}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10)), (n = 24);
        const tg = Number(x.wbgt_Tg), tw = Number(x.wbgt_Tw), wo = Number(x.wbgt_WO);
        const ta = 10 * wo - 7 * tw - 2 * tg;
        if (s.name === "高知") { const jt = kochiTa.get(`${date}|${n}`); if (jt != null) taCheck.push(ta - jt); }
        let lit = false;
        for (let m = (n - 1) * 60 + 2.5; m < n * 60 && !lit; m += 5) if (solarAltitude(date, m, s.lat, s.lon) > 0) lit = true;
        const y = date.slice(0, 4), mo = date.slice(5, 7);
        const fl = firstLast.get(s.name) ?? { first: date, last: date, rows: 0 };
        fl.rows++; if (date < fl.first) fl.first = date; if (date > fl.last) fl.last = date; firstLast.set(s.name, fl);
        if (!lit) { add(byYear, `${s.name}|${y}`, tg - ta); add(byMonth, `${s.name}|${y}-${mo}`, tg - ta); }
        else add(byYearDay, `${s.name}|${y}`, tg - ta);
      }
    }
  }
  void DEG;
}
say(`\n- API の呼び出し：${calls} 回（2秒おき）`);
if (taCheck.length) {
  const m = taCheck.reduce((a, x) => a + x, 0) / taCheck.length;
  const sd = Math.sqrt(taCheck.reduce((a, x) => a + (x - m) ** 2, 0) / taCheck.length);
  say(`- 戻した気温の確かめ（高知 2018〜2022、気象庁の表の気温との差）：${taCheck.length} 時刻、平均 ${m.toFixed(3)} K、標準偏差 ${sd.toFixed(3)} K、|差| >1 K の割合 ${(100 * taCheck.filter((x) => Math.abs(x) > 1).length / taCheck.length).toFixed(2)}%`);
}

// 3. 表
const years = Array.from({ length: 16 }, (_, i) => String(2010 + i));
say("\n## 2. 夜の Tg − Ta の平均（年ごと、K。空欄は値なし）");
say(`| 地点 | 実測の期間（API） | ${years.join(" | ")} |`);
say(`|---|---|${years.map(() => "---").join("|")}|`);
const csvY = ["site,year,night_n,night_mean,day_n,day_mean"];
const csvM = ["site,month,night_n,night_mean"];
const steps: string[] = [];
for (const s of sites.values()) {
  const fl = firstLast.get(s.name);
  const ms = years.map((y) => { const a = byYear.get(`${s.name}|${y}`); return a && a.n >= 300 ? a.sum / a.n : null; });
  say(`| ${s.pref} ${s.name} | ${fl ? `${fl.first}〜${fl.last}` : "取れず"} | ${ms.map((m) => (m === null ? "" : m.toFixed(2))).join(" | ")} |`);
  years.forEach((y) => { const a = byYear.get(`${s.name}|${y}`), d = byYearDay.get(`${s.name}|${y}`); if (a || d) csvY.push([s.name, y, a?.n ?? 0, a ? (a.sum / a.n).toFixed(3) : "", d?.n ?? 0, d ? (d.sum / d.n).toFixed(3) : ""].join(",")); });
  // 段差：隣り合う年（値のある年どうし）の差が 0.5 K 以上
  const have = years.map((y, i) => ({ y, m: ms[i] })).filter((x) => x.m !== null) as { y: string; m: number }[];
  for (let i = 1; i < have.length; i++) { const d = have[i].m - have[i - 1].m; if (Math.abs(d) >= 0.5) steps.push(`${s.name}：${have[i - 1].y}→${have[i].y} ${d >= 0 ? "+" : ""}${d.toFixed(2)} K`); }
}
for (const [k, a] of [...byMonth].sort()) { const [s, m] = k.split("|"); csvM.push([s, m, a.n, (a.sum / a.n).toFixed(3)].join(",")); }
say("\n## 3. 隣り合う年の差が 0.5 K 以上の所（夜、300 時間以上ある年どうし）");
for (const x of steps) say(`- ${x}`);
for (const [n, c] of [["night_sites_by_year.csv", csvY], ["night_sites_by_month.csv", csvM]] as const) {
  writeFileSync(join(out, n), c.join("\n") + "\n");
  console.log(`CSV-BEGIN ${n}\n${c.join("\n")}\nCSV-END ${n}`);
}
writeFileSync(join(out, "night_sites.md"), L.join("\n") + "\n");
