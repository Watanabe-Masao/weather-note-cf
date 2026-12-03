// wpe-22 続き：調整の期間（2018〜2022）の中だけで、(a) 時刻の合わせ方、(b) 日射の項、(c) 年の段差（夜の Tg − Ta）を調べる（12/2 23:47 メイン）。
// 評価の期間は読まない。k は 1 以下（0.2〜1.0）。式は analyze.ts と同じ（写し）。値はリポジトリに置かない。
import { readdirSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { solarAltitude, stationLatLon } from "../../shared/sunTimes";
import { clearSky } from "../../shared/mrt";

const arg = (k: string, d: string) => {
  const i = process.argv.indexOf(`--${k}`);
  return i > 0 ? process.argv[i + 1] : d;
};
const dataDir = arg("data", "research/black-globe-estimate/data");
const out = arg("out", "research/black-globe-estimate/out");
mkdirSync(out, { recursive: true });
type R = { date: string; n: number; tg: number | null; ta: number | null; rh: number | null; p: number | null; ws: number | null; sun: number | null; radMeas: number | null; radEst: number | null; cosz: number; lit: number; alt: number };
const files = readdirSync(dataDir).filter((f) => /^bg-\d{4}\.json$/.test(f));
if (files.some((f) => Number(f.slice(3, 7)) >= 2023)) throw new Error("評価の期間のデータは読まない");
const all: R[] = files.flatMap((f) => (JSON.parse(readFileSync(join(dataDir, f), "utf8")) as { rows: R[] }).rows);
// ---- 式
const SIGMA = 5.6696e-8, MAIR = 28.97, MH2O = 18.015, RGAS = 8314.34, CP = 1003.5;
const RAIR = RGAS / MAIR, PR = CP / (CP + 1.25 * RAIR);
const D = 0.15, EG = 0.95, AG = 0.05, ASFC = 0.45;
const visc = (T: number) => (0.0000026693 * Math.sqrt(28.97 * T)) / (13.082689 * (1.2945 - T / 1141.176470588));
const tcond = (T: number) => (CP + 1.25 * RAIR) * visc(T);
const esat = (T: number, ps: number) => (T > 273.15 ? 611.21 * Math.exp((17.502 * (T - 273.15)) / (T - 32.18)) * (1.0007 + 3.46e-6 * ps / 100) : 611.15 * Math.exp((22.452 * (T - 273.15)) / (T - 0.6)) * (1.0003 + 4.18e-6 * ps / 100));
const emisAtm = (T: number, rh: number, ps: number) => 0.575 * Math.pow(rh * 0.01 * esat(T, ps) * 0.01, 0.143);
const hSphere = (T: number, ps: number, u: number) => {
  const rho = ps / (RAIR * T);
  const re = (u * rho * D) / visc(T);
  return ((2 + 0.6 * Math.sqrt(re) * Math.pow(PR, 0.3333)) * tcond(T)) / D;
};
/** 直達の割合（Liljegren：S* = S / (1367 cos θ / d²)、上限 0.85。f = exp(3 − 1.34 S* − 1.65/S*)、0〜0.9）。 */
const fdirOf = (sr: number, cosz: number, date: string) => {
  if (cosz <= Math.cos((89.5 * Math.PI) / 180) || sr <= 0) return 0;
  const doy = (Date.parse(`${date}T00:00:00Z`) - Date.parse(`${date.slice(0, 4)}-01-01T00:00:00Z`)) / 86_400_000;
  const g = ((357.528 + 0.9856003 * (doy + 365.25 * (Number(date.slice(0, 4)) - 2000))) % 360) * (Math.PI / 180);
  const d = 1.00014 - 0.01671 * Math.cos(g) - 0.00014 * Math.cos(2 * g);
  const s = Math.min(sr / ((1367 * cosz) / (d * d)), 0.85);
  return Math.max(0, Math.min(0.9, Math.exp(3 - 1.34 * s - 1.65 / s)));
};
function liljegren(r: R, sr: number, k: number): number {
  const T = r.ta! + 273.15, ps = (r.p ?? 1013.25) * 100, u = Math.max(k * r.ws!, 0.13);
  const f = fdirOf(sr, r.cosz, r.date);
  const c0 = 0.5 * (1 + emisAtm(T, r.rh!, ps)) * T ** 4 + (sr * (1 - AG) * (1 + (r.cosz > 0 ? 0.5 / r.cosz - 1 : 0) * f + ASFC)) / (2 * EG * SIGMA);
  const fn = (x: number) => c0 - (hSphere(0.5 * (T + x), ps, u) / (EG * SIGMA)) * (x - T) - x ** 4;
  let a = T - 50, b = T + 90;
  for (let i = 0; i < 60; i++) {
    const m = 0.5 * (a + b);
    fn(m) > 0 ? (a = m) : (b = m);
  }
  return 0.5 * (a + b) - 273.15;
}
const moe = (r: R, sr: number, sign: number) => r.ta! + sign * 0.17 + 0.029 * sr - 0.48 * Math.sqrt(r.ws!) - 1.27e-5 * sr * sr;
const sg = (r: R, sr: number) => {
  if (sr <= 0) return 0;
  const f = fdirOf(sr, r.cosz, r.date);
  const sinh = Math.max(Math.sin((Math.max(r.alt, 0) * Math.PI) / 180), 0.1);
  return sr * (1 - f + f / (2 * sinh));
};

const ll = stationLatLon("47893")!;
const DEG = Math.PI / 180;
const idx = new Map(all.map((r) => [`${r.date}|${r.n}`, r]));
const next = (r: R) => (r.n < 24 ? idx.get(`${r.date}|${r.n + 1}`) : idx.get(`${new Date(Date.parse(`${r.date}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10)}|1`));
const prev = (r: R) => (r.n > 1 ? idx.get(`${r.date}|${r.n - 1}`) : idx.get(`${new Date(Date.parse(`${r.date}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10)}|24`));
const ok = all.filter((r) => r.tg != null && r.ta != null && r.ws != null && r.rh != null && r.radMeas != null);
const L: string[] = [];
const say = (s = "") => (L.push(s), console.log(s));
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, x) => a + x, 0) / xs.length : NaN);
say("# wpe-22 続き：調整の期間の中の調べ（時刻・日射の項・年の段差）");
say(`- 時間：${all.length}、そろう ${ok.length}`);

// ---- (c) 年の段差：夜（その時間に日の当たる時が無い）の Tg − Ta
say("\n## (c) 夜の Tg − Ta（その1時間に太陽が出ていない時間）を年ごとに");
say("| 年 | 夜の時間 | Tg − Ta の平均 | 中央 | 風 <1 m/s | 風 ≥2 m/s | 昼の Tg − Ta（曇り：日照 0、日射 <0.2 MJ 相当） |");
say("|---|---|---|---|---|---|---|");
const csvY = ["year,night_n,night_mean,night_median,night_calm,night_windy,day_overcast"];
for (const y of [2018, 2019, 2020, 2021, 2022]) {
  const ys = ok.filter((r) => r.date.startsWith(String(y)));
  const night = ys.filter((r) => r.lit === 0).map((r) => r.tg! - r.ta!);
  const calm = ys.filter((r) => r.lit === 0 && r.ws! < 1).map((r) => r.tg! - r.ta!);
  const windy = ys.filter((r) => r.lit === 0 && r.ws! >= 2).map((r) => r.tg! - r.ta!);
  const oc = ys.filter((r) => r.lit > 0 && (r.sun ?? 0) === 0 && r.radMeas! < 55).map((r) => r.tg! - r.ta!);
  const med = night.length ? [...night].sort((a, b) => a - b)[Math.floor(night.length / 2)] : NaN;
  say(`| ${y} | ${night.length} | ${mean(night).toFixed(2)} | ${med.toFixed(2)} | ${mean(calm).toFixed(2)}（${calm.length}） | ${mean(windy).toFixed(2)}（${windy.length}） | ${mean(oc).toFixed(2)}（${oc.length}） |`);
  csvY.push([y, night.length, mean(night).toFixed(3), med.toFixed(3), mean(calm).toFixed(3), mean(windy).toFixed(3), mean(oc).toFixed(3)].join(","));
}
say("\n### 月ごとの夜の Tg − Ta（年 × 月）");
say("| 年 | 4 | 5 | 6 | 7 | 8 | 9 | 10 |");
say("|---|---|---|---|---|---|---|---|");
for (const y of [2018, 2019, 2020, 2021, 2022])
  say(`| ${y} | ${["04", "05", "06", "07", "08", "09", "10"].map((m) => mean(ok.filter((r) => r.date.startsWith(`${y}-${m}`) && r.lit === 0).map((r) => r.tg! - r.ta!)).toFixed(2)).join(" | ")} |`);

// ---- (a)(b) 変え方
type V = { name: string; sr: (r: R) => number | null; cz: (r: R) => number; alt: (r: R) => number; asfc: number; fdir: "lil" | "app" };
const altAt = (r: R, minutes: number) => solarAltitude(r.date, minutes, ll.lat, ll.lon);
const instCz = (r: R) => Math.max(Math.sin(altAt(r, r.n * 60) * DEG), 0);
const sMid = (r: R) => { const b = next(r); return b && b.radMeas != null && r.radMeas != null ? 0.5 * (r.radMeas + b.radMeas) : null; };
const variants: V[] = [
  { name: "T0 いまの形（日射 n−1〜n、cos は時間の平均）", sr: (r) => r.radMeas, cz: (r) => r.cosz, alt: (r) => r.alt, asfc: 0.45, fdir: "lil" },
  { name: "T1 n 時をはさむ平均（n と n+1 の半分ずつ）、太陽は n 時ちょうど", sr: sMid, cz: instCz, alt: (r) => altAt(r, r.n * 60), asfc: 0.45, fdir: "lil" },
  { name: "T2 1時間あとの日射（n〜n+1）", sr: (r) => next(r)?.radMeas ?? null, cz: (r) => next(r)?.cosz ?? 0, alt: (r) => next(r)?.alt ?? -90, asfc: 0.45, fdir: "lil" },
  { name: "T3 1時間まえの日射（n−2〜n−1）", sr: (r) => prev(r)?.radMeas ?? null, cz: (r) => prev(r)?.cosz ?? 0, alt: (r) => prev(r)?.alt ?? -90, asfc: 0.45, fdir: "lil" },
];
// 日射の項の変え方は、時刻の合わせ方の良い方（あとで選ぶ）に重ねる
function model(r: R, v: V, k: number): number | null {
  const sr = v.sr(r);
  if (sr == null) return null;
  const cz = v.cz(r);
  const T = r.ta! + 273.15, ps = (r.p ?? 1013.25) * 100, u = Math.max(k * r.ws!, 0.13);
  let f = fdirOf(sr, cz, r.date);
  if (v.fdir === "app") {
    const a = v.alt(r);
    const sky = a > 0 ? clearSky(a, r.date) : { dni: 0, ghi: 0 };
    const share = Math.min(1, Math.max(0, r.sun ?? 0));
    const beamH = sky.dni >= 120 ? share * sky.dni * Math.sin(Math.max(a, 0) * DEG) : 0;
    f = sr > 0 ? Math.min(0.95, beamH / sr) : 0;
  }
  const c0 = 0.5 * (1 + emisAtm(T, r.rh!, ps)) * T ** 4 + (sr * (1 - AG) * (1 + (cz > 0 ? 0.5 / cz - 1 : 0) * f + v.asfc)) / (2 * EG * SIGMA);
  const fn = (x: number) => c0 - (hSphere(0.5 * (T + x), ps, u) / (EG * SIGMA)) * (x - T) - x ** 4;
  let a = T - 50, b = T + 90;
  for (let i = 0; i < 50; i++) { const m = 0.5 * (a + b); fn(m) > 0 ? (a = m) : (b = m); }
  return 0.5 * (a + b) - 273.15;
}
const err = (rs: R[], v: V, k: number) => {
  const e = rs.map((r) => { const m = model(r, v, k); return m == null ? null : m - r.tg!; }).filter((x): x is number => x !== null);
  return { n: e.length, mae: mean(e.map(Math.abs)), bias: mean(e) };
};
const G: [string, (r: R) => boolean][] = [
  ["全体", () => true],
  ["夜", (r) => r.lit === 0],
  ["晴れの昼", (r) => r.alt > 0 && (r.sun ?? 0) >= 0.8],
  ["曇りの昼", (r) => r.alt > 0 && (r.sun ?? 0) === 0],
  ["高さ 0〜15°", (r) => r.alt > 0 && r.alt < 15],
  ["高さ 15〜34°", (r) => r.alt >= 15 && r.alt < 34],
  ["高さ ≥34°", (r) => r.alt >= 34],
  ["S1", (r) => r.alt > 0 && r.alt < 34],
  ["S2", (r) => ["04", "10"].includes(r.date.slice(5, 7))],
  ["S3", (r) => r.ta! <= 18.4],
  ["S4", (r) => r.ws! >= 2.4],
];
const KS = [0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1.0];
const csvV = ["period,variant,k,group,n,mae,bias"];
function study(title: string, rs: R[], vs: V[]) {
  say(`\n## ${title}`);
  say("| 変え方 | k（0.2〜1.0 で全体の MAE 最小） | 端か | " + G.map((g) => g[0]).join(" | ") + " |");
  say("|---|---|---|" + G.map(() => "---").join("|") + "|");
  const res: { v: V; k: number; mae: number }[] = [];
  for (const v of vs) {
    let best = { k: 0, mae: Infinity };
    for (const k of KS) { const m = err(rs, v, k).mae; if (m < best.mae) best = { k, mae: m }; }
    const cells = G.map(([g, f]) => { const s = err(rs.filter(f), v, best.k); csvV.push([title.slice(0, 12), v.name.split(" ")[0], best.k, g, s.n, s.mae.toFixed(3), s.bias.toFixed(3)].join(",")); return `${s.mae.toFixed(2)}／${s.bias >= 0 ? "+" : ""}${s.bias.toFixed(2)}`; });
    say(`| ${v.name} | ${best.k} | ${best.k === 1.0 ? "上の端" : best.k === 0.2 ? "下の端" : "内側"} | ${cells.join(" | ")} |`);
    res.push({ v, ...best });
  }
  return res;
}
const P = { all: ok, late: ok.filter((r) => r.date >= "2020") };
const t = study("(a) 時刻の合わせ方（2018〜2022、日射は気象台の実測）", P.all, variants);
const bestT = t.reduce((a, b) => (b.mae < a.mae ? b : a)).v;
say(`- 時刻の合わせ方で全体の MAE がいちばん小さいのは「${bestT.name}」`);
const rad: V[] = [
  { ...bestT, name: `R0 ${bestT.name.split(" ")[0]}＋地面の照り返し 0.45・直達は Liljegren の推し量り` },
  { ...bestT, name: "R1 照り返し 0.2（アプリの SolarCal と同じ）", asfc: 0.2 },
  { ...bestT, name: "R2 直達の割合をアプリと同じ分け方（日照×晴天の直達）", fdir: "app" },
  { ...bestT, name: "R3 R1＋R2", asfc: 0.2, fdir: "app" },
];
const r1 = study("(b) 日射の項（時刻の合わせ方は上の良い方、2018〜2022）", P.all, rad);
study("(b') 同じ変え方を 2020〜2022 だけで", P.late, rad);

// 残差の向き：R0 と良い方の、太陽の高さ × 晴れ曇り
const bestR = r1.reduce((a, b) => (b.mae < a.mae ? b : a));
say(`\n### ずれの向き（偏り、K）：太陽の高さ × 晴れ・曇り（k はそれぞれの最小）`);
for (const x of [r1[0], bestR]) {
  say(`- ${x.v.name}（k=${x.k}）`);
  for (const [w, f] of [["晴れ", (r: R) => (r.sun ?? 0) >= 0.8], ["一部晴れ", (r: R) => (r.sun ?? 0) > 0 && (r.sun ?? 0) < 0.8], ["曇り", (r: R) => (r.sun ?? 0) === 0]] as const)
    say(`  - ${w}：` + [[0, 10], [10, 20], [20, 34], [34, 50], [50, 90]].map(([lo, hi]) => { const s = err(P.all.filter((r) => r.alt > lo && r.alt <= hi && f(r)), x.v, x.k); return `${lo}〜${hi}° ${s.bias >= 0 ? "+" : ""}${s.bias.toFixed(2)}（${s.n}）`; }).join("、"));
}
for (const [n, c] of [["night_by_year.csv", csvY], ["variants.csv", csvV]] as const) {
  writeFileSync(join(out, n), c.join("\n") + "\n");
  console.log(`CSV-BEGIN ${n}\n${c.join("\n")}\nCSV-END ${n}`);
}
writeFileSync(join(out, "diag.md"), L.join("\n") + "\n");
