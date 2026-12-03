// wpe-22 3回目：環境省の WebAPI（getSurveyData）で高知の黒球温度の実測を取り、年・月ごとの有無を数える。
// 2025年の夏（6〜9月）を気象庁の時別の表（アプリと同じ読み方）と合わせ、黒球温度から直した Tmrt と、アプリの見積もり
// （shared/mrt.ts の hourRadiation → solarCalDmrt）を比べて当たりをつける（結論は出さない）。
// 出典：環境省熱中症予防情報サイト（WebAPI）、気象庁ホームページ（過去の気象データ）。取った値は成果物にだけ置く。
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import stations from "../../shared/stations.json";
import type { Station } from "../../shared/types";
import { hourRadiation } from "../../shared/mrt";
import { solarAltitude, stationLatLon } from "../../shared/sunTimes";
import { fetchHourlyDay } from "../../worker/src/jma-tables";

const arg = (k: string, d: string) => {
  const i = process.argv.indexOf(`--${k}`);
  return i > 0 ? process.argv[i + 1] : d;
};
const out = arg("out", "research/black-globe/out");
mkdirSync(out, { recursive: true });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const UA = { "User-Agent": "weather-note-cf research (wpe-22)" };
const L: string[] = [];
const say = (s = "") => (L.push(s), console.log(s));

type Rec = Record<string, unknown>;
async function survey(no: number, type: number, from: string, to: string): Promise<Rec[] | null> {
  const u = `https://www.wbgt.env.go.jp/api/v1/getSurveyData?data_type=${type}&location_type=1&wbgt_nos=${no}&date_from=${from}&date_to=${to}`;
  for (let k = 0; k < 3; k++) {
    try {
      const r = await fetch(u, { headers: UA });
      const j = (await r.json()) as { status: string; data?: Rec[]; errMsg?: string };
      await sleep(2000);
      if (j.status !== "success") {
        say(`- API ${no} type=${type} ${from}〜${to}：${j.status} ${j.errMsg ?? ""}`);
        return null;
      }
      return j.data ?? [];
    } catch (e) {
      say(`- API ${no} ${from}：${String(e).slice(0, 80)}`);
      await sleep(5000);
    }
  }
  return null;
}

say("# wpe-22 3回目");
// 1. 何年・何月の実測があるか
const asked: [number, number, string, string][] = [];
for (const y of [2018, 2019, 2020, 2021, 2022]) asked.push([74181, 1, `${y}0101000000`, `${y}1231230000`]);
asked.push([74181, 1, "20230101000000", "20230301230000"]);
for (const y of [2023, 2024, 2025]) asked.push([74182, 1, `${y}0101000000`, `${y}1231230000`]);
asked.push([74182, 1, "20260101000000", "20261130230000"]);
const all: Rec[] = [];
say("\n## 1. 実況実測値（data_type=1）を年ごとに取った数");
for (const [no, t, f, to] of asked) {
  const d = await survey(no, t, f, to);
  if (!d) continue;
  writeFileSync(join(out, `survey_${no}_${f.slice(0, 8)}.json`), JSON.stringify(d));
  if (d.length && all.length === 0) say(`- 1件目の項目：${JSON.stringify(d[0])}`);
  all.push(...d.map((x) => ({ ...x, _no: no })));
  const byMonth = new Map<string, { n: number; meas: number; tg: number }>();
  for (const x of d) {
    const ds = String(x.wbgt_date ?? "").replace(/\D/g, "");
    const m = ds.slice(0, 6);
    const e = byMonth.get(m) ?? { n: 0, meas: 0, tg: 0 };
    e.n++;
    if (Number(x.wbgt_class) === 1) e.meas++;
    if (x.wbgt_Tg !== null && x.wbgt_Tg !== undefined && x.wbgt_Tg !== "") e.tg++;
    byMonth.set(m, e);
  }
  say(`- ${no} ${f.slice(0, 8)}〜${to.slice(0, 8)}：${d.length} 件。月ごと（件／地点の種別 class=1（その時刻に測ったかではない。12/3 直した）／黒球あり）：${[...byMonth].map(([m, e]) => `${m} ${e.n}/${e.meas}/${e.tg}`).join("、")}`);
}
const csvM = ["no,month,rows,class1,tg"];
{
  const g = new Map<string, { n: number; c: number; t: number }>();
  for (const x of all) {
    const k = `${x._no},${String(x.wbgt_date ?? "").replace(/\D/g, "").slice(0, 6)}`;
    const e = g.get(k) ?? { n: 0, c: 0, t: 0 };
    e.n++;
    if (Number(x.wbgt_class) === 1) e.c++;
    if (x.wbgt_Tg != null && x.wbgt_Tg !== "") e.t++;
    g.set(k, e);
  }
  for (const [k, e] of [...g].sort()) csvM.push(`${k},${e.n},${e.c},${e.t}`);
  writeFileSync(join(out, "months.csv"), csvM.join("\n") + "\n");
  console.log("CSV-BEGIN months.csv\n" + csvM.join("\n") + "\nCSV-END months.csv");
}

// 2. 2025年の夏を気象庁の表と合わせる
const station = (stations as Station[]).find((s) => s.blockNo === "47893")!;
const ll = stationLatLon("47893")!;
const tg = new Map<string, { tg: number; cls: number; wbgt: number }>();
for (const x of all.filter((x) => x._no === 74182)) {
  const ds = String(x.wbgt_date ?? "").replace(/\D/g, "");
  if (x.wbgt_Tg == null || x.wbgt_Tg === "") continue;
  tg.set(ds.slice(0, 10), { tg: Number(x.wbgt_Tg), cls: Number(x.wbgt_class), wbgt: Number(x.wbgt_value ?? x.wbgt ?? NaN) });
}
say(`\n## 2. 2025年6〜9月を気象庁の時別の表と合わせる（黒球の値 ${tg.size} 時刻を読んだ）`);
type Row = { date: string; n: number; ta: number; wind: number; sun: number | null; rad: number | null; rain: number; hum: number };
const rows: Row[] = [];
for (let t = Date.parse("2025-06-01T00:00:00Z"); t <= Date.parse("2025-09-30T00:00:00Z"); t += 86_400_000) {
  const day = new Date(t).toISOString().slice(0, 10);
  for (let k = 0; k < 3; k++) {
    try {
      const { rows: rs } = await fetchHourlyDay(station, day);
      for (const r of rs as unknown as Record<string, number>[]) rows.push({ date: day, n: r.n, ta: r.temp, wind: r.wind, sun: r.sun ?? null, rad: r.radiation ?? null, rain: r.rain ?? 0, hum: r.humidity });
      await sleep(1000);
      break;
    } catch (e) {
      await sleep(5000);
    }
  }
}
// 時刻の決まりの確かめ：黒球の時刻キー（YYYYMMDDHH）を、気象庁の n 時に k 時間ずらして合わせ、ΔTg と日射の相関を見る
const key = (date: string, n: number, lag: number) => {
  const ms = Date.parse(`${date}T00:00:00Z`) + (n + lag) * 3_600_000;
  const d = new Date(ms);
  // 24時は前の日の 24 として書かれているかもしれないので、両方を探す
  const a = d.toISOString().slice(0, 13).replace(/\D/g, "");
  return a;
};
const key24 = (date: string, n: number) => (n === 24 ? `${date.replace(/\D/g, "")}24` : null);
const corr = (a: number[], b: number[]) => {
  const ma = a.reduce((s, x) => s + x, 0) / a.length, mb = b.reduce((s, x) => s + x, 0) / b.length;
  const num = a.reduce((s, x, i) => s + (x - ma) * (b[i] - mb), 0);
  return num / Math.sqrt(a.reduce((s, x) => s + (x - ma) ** 2, 0) * b.reduce((s, x) => s + (x - mb) ** 2, 0));
};
for (const lag of [-1, 0, 1]) {
  const xs: number[] = [], ys: number[] = [];
  for (const r of rows) {
    const v = tg.get(key(r.date, r.n, lag)) ?? (lag === 0 && key24(r.date, r.n) ? tg.get(key24(r.date, r.n)!) : undefined);
    if (!v || r.rad == null || !Number.isFinite(r.ta)) continue;
    xs.push(v.tg - r.ta);
    ys.push(r.rad);
  }
  say(`- ずらし ${lag} 時間：組 ${xs.length}、ΔTg と気象庁の全天日射の相関 ${xs.length ? corr(xs, ys).toFixed(3) : "—"}`);
}

// ISO 7726（強制対流）：Tmrt = [(Tg+273)^4 + 1.1e8 Va^0.6 /(ε D^0.4) (Tg − Ta)]^(1/4) − 273、D = 0.15 m、ε = 0.95
const tmrtOf = (tgv: number, ta: number, va: number) => Math.pow((tgv + 273.15) ** 4 + (1.1e8 * Math.max(va, 0.1) ** 0.6 / (0.95 * 0.15 ** 0.4)) * (tgv - ta), 0.25) - 273.15;
type J = { date: string; n: number; dtg: number; meas: number; app: number | null; alt: number; sun: number | null; rad: number | null; wind: number; cls: number };
const joined: J[] = [];
for (const r of rows) {
  const v = tg.get(key(r.date, r.n, 0)) ?? (key24(r.date, r.n) ? tg.get(key24(r.date, r.n)!) : undefined);
  if (!v || !Number.isFinite(r.ta) || !Number.isFinite(r.wind)) continue;
  const alt = solarAltitude(r.date, (r.n - 0.5) * 60, ll.lat, ll.lon);
  const hr = hourRadiation(r.date, r.n, "47893", r.sun, r.rain);
  joined.push({ date: r.date, n: r.n, dtg: v.tg - r.ta, meas: tmrtOf(v.tg, r.ta, r.wind) - r.ta, app: hr ? hr.dmrtSun : null, alt, sun: r.sun, rad: r.rad, wind: r.wind, cls: v.cls });
}
say(`- 合わせた時刻：${joined.length}（うち地点の種別 class=1 ${joined.filter((j) => j.cls === 1).length}）`);
const stat = (xs: number[]) => {
  if (!xs.length) return "—";
  const s = [...xs].sort((a, b) => a - b);
  const mean = xs.reduce((a, x) => a + x, 0) / xs.length;
  const mae = xs.reduce((a, x) => a + Math.abs(x), 0) / xs.length;
  return `n ${xs.length}、平均 ${mean.toFixed(1)}、中央 ${s[Math.floor(s.length / 2)].toFixed(1)}、平均絶対 ${mae.toFixed(1)}`;
};
const day = joined.filter((j) => j.alt > 5 && j.app !== null && j.cls === 1);
const groups: [string, (j: J) => boolean][] = [
  ["昼（太陽高度 >5°）全部", () => true],
  ["晴れ（日照 ≥0.8 時間）", (j) => (j.sun ?? 0) >= 0.8],
  ["曇り（日照 0）", (j) => (j.sun ?? 0) === 0],
  ["10〜14時", (j) => j.n >= 11 && j.n <= 14],
  ["15〜18時", (j) => j.n >= 16 && j.n <= 18],
  ["風 <2 m/s", (j) => j.wind < 2],
  ["風 ≥4 m/s", (j) => j.wind >= 4],
  ["晴れ・風 <2", (j) => (j.sun ?? 0) >= 0.8 && j.wind < 2],
  ["晴れ・風 ≥4", (j) => (j.sun ?? 0) >= 0.8 && j.wind >= 4],
];
say("\n### ΔTg（黒球 − 気温）、黒球から直した ΔMRT（Tmrt − 気温）、アプリの ΔMRT（日なた）、差（アプリ − 実測から直した値）。単位 K");
say("| 組 | ΔTg | 実測から直した ΔMRT | アプリの ΔMRT | 差（アプリ − 直した値） |");
say("|---|---|---|---|---|");
const csvG = ["group,n,dtg_mean,meas_dmrt_mean,app_dmrt_mean,diff_mean,diff_mae"];
for (const [name, f] of groups) {
  const g = day.filter(f);
  const m = (xs: number[]) => (xs.length ? xs.reduce((a, x) => a + x, 0) / xs.length : NaN);
  const diff = g.map((j) => (j.app as number) - j.meas);
  say(`| ${name} | ${stat(g.map((j) => j.dtg))} | ${stat(g.map((j) => j.meas))} | ${stat(g.map((j) => j.app as number))} | ${stat(diff)} |`);
  csvG.push([name, g.length, m(g.map((j) => j.dtg)).toFixed(2), m(g.map((j) => j.meas)).toFixed(2), m(g.map((j) => j.app as number)).toFixed(2), m(diff).toFixed(2), m(diff.map(Math.abs)).toFixed(2)].join(","));
}
// 風の高さの影響の参考：風を 0.5 倍（黒球の高さの風が弱いと仮定、推測）
const half = day.map((j) => {
  const r = rows.find((x) => x.date === j.date && x.n === j.n)!;
  const v = tg.get(key(j.date, j.n, 0)) ?? tg.get(key24(j.date, j.n) ?? "")!;
  return (j.app as number) - (tmrtOf(v.tg, r.ta, r.wind * 0.5) - r.ta);
});
say(`- 参考：風を 0.5 倍にして直したときの差（アプリ − 直した値）：${stat(half)}`);
// 太陽高度・日射と ΔTg
say("\n### ΔTg を全天日射（MJ/m²・時）の区分ごとに（昼。2025年は品質コード 4＝黒球観測あり、12/3 に確かめた）");
const csvR = ["rad_bin,n,dtg_mean,wind_mean"];
for (const [lo, hi] of [[0, 0.5], [0.5, 1], [1, 1.5], [1.5, 2], [2, 2.5], [2.5, 4]]) {
  const g = day.filter((j) => j.rad != null && j.rad >= lo && j.rad < hi);
  const m = g.length ? g.reduce((a, j) => a + j.dtg, 0) / g.length : NaN;
  say(`- ${lo}〜${hi}：${g.length} 時刻、ΔTg 平均 ${m.toFixed(1)}`);
  csvR.push(`${lo}-${hi},${g.length},${m.toFixed(2)},${g.length ? (g.reduce((a, j) => a + j.wind, 0) / g.length).toFixed(2) : ""}`);
}
for (const [n, c] of [["groups.csv", csvG], ["dtg_by_radiation.csv", csvR]] as const) {
  writeFileSync(join(out, n), c.join("\n") + "\n");
  console.log(`CSV-BEGIN ${n}\n${c.join("\n")}\nCSV-END ${n}`);
}
writeFileSync(join(out, "joined_2025summer.json"), JSON.stringify(joined));
writeFileSync(join(out, "report.md"), L.join("\n") + "\n");
