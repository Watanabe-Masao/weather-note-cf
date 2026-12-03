// wpe-22 続き（#725、12/3 17:05 と訂正）：式の手直しの試作。調整の期間（2017 年 6〜10 月と 2020〜2022 年）だけを使う。
// 評価の期間（2023〜2025）と 2026 年は読まない（この道具は 2023 年以後のファイルを読むと止まる）。
// 候補：日射の項（直達の割合の求め方、地面の照り返し）→ 風の項（対流の形）。k は 0.2〜1.0（これまでの上限のまま）で、学ぶ年だけで決める。
// 年を 1 つずつ外して確かめる（4 回：2017・2020・2021・2022）。出力は集計だけ。
import { readdirSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
const arg = (k: string, d: string) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const dataDir = arg("data", "research/black-globe-estimate/data"), out = arg("out", "research/black-globe-estimate/out");
mkdirSync(out, { recursive: true });
const P = JSON.parse(readFileSync(arg("params", "research/black-globe-estimate/params.json"), "utf8")) as { asfc: number; night: { lo: number; hi: number; N: number }; s3: number; s4: number };
type R = { q?: number | null; date: string; n: number; tg: number | null; ta: number | null; rh: number | null; p: number | null; ws: number | null; sun: number | null; radMeas: number | null; cosz: number; alt: number };
const files = readdirSync(dataDir).filter((f) => /^bg-\d{4}\.json$/.test(f));
if (files.some((f) => +f.slice(3, 7) >= 2023)) throw new Error("評価の期間・2026 年のファイルは読まない");
const all = files.flatMap((f) => (JSON.parse(readFileSync(join(dataDir, f), "utf8")) as { rows: R[] }).rows).filter((r) => !(r.date < "2017-06-01"));
// 夜の測りの異常（確定の決まり）
const isOut = (r: R) => r.q === 4 && r.alt <= 0 && r.tg != null && r.ta != null && (r.tg - r.ta < P.night.lo || r.tg - r.ta > P.night.hi);
const badDays = new Set(all.filter(isOut).map((r) => r.date));
const rows = all.filter((r) => r.q === 4 && !badDays.has(r.date) && r.tg != null && r.ta != null && r.ws != null && r.rh != null && r.radMeas != null);
const yearOf = (r: R) => +r.date.slice(0, 4);
const YEARS = [2017, 2020, 2021, 2022];
const L: string[] = []; const say = (s = "") => (L.push(s), console.log(s));
const csvs: Record<string, string[]> = {}; const csv = (n: string, l: string) => (csvs[n] ??= []).push(l);

// ---- 式の部品（analyze.ts と同じ）
const SIGMA = 5.6696e-8, MAIR = 28.97, RGAS = 8314.34, CP = 1003.5, RAIR = RGAS / MAIR, PR = CP / (CP + 1.25 * RAIR), GRAV = 9.81;
const D = 0.15, EG = 0.95, AG = 0.05;
const visc = (T: number) => (0.0000026693 * Math.sqrt(28.97 * T)) / (13.082689 * (1.2945 - T / 1141.176470588));
const tcond = (T: number) => (CP + 1.25 * RAIR) * visc(T);
const esat = (T: number, ps: number) => (T > 273.15 ? 611.21 * Math.exp((17.502 * (T - 273.15)) / (T - 32.18)) * (1.0007 + 3.46e-6 * ps / 100) : 611.15 * Math.exp((22.452 * (T - 273.15)) / (T - 0.6)) * (1.0003 + 4.18e-6 * ps / 100));
const emisAtm = (T: number, rh: number, ps: number) => 0.575 * Math.pow(rh * 0.01 * esat(T, ps) * 0.01, 0.143);
const dist2 = (date: string) => { const doy = (Date.parse(`${date}T00:00:00Z`) - Date.parse(`${date.slice(0, 4)}-01-01T00:00:00Z`)) / 86_400_000; const g = ((357.528 + 0.9856003 * (doy + 365.25 * (Number(date.slice(0, 4)) - 2000))) % 360) * (Math.PI / 180); const d = 1.00014 - 0.01671 * Math.cos(g) - 0.00014 * Math.cos(2 * g); return d * d; };
const kt = (sr: number, cosz: number, date: string) => sr / ((1367 * cosz) / dist2(date));
/** 直達の割合。lil：Liljegren（今の式）。erbs：Erbs の散乱の割合から。lilsun：Liljegren だが、その時間の日照が 0 なら直達 0。 */
const fdir = (mode: string, sr: number, r: R) => {
  if (r.cosz <= Math.cos((89.5 * Math.PI) / 180) || sr <= 0) return 0;
  if (mode === "erbs") { const k = Math.min(kt(sr, r.cosz, r.date), 1.0); const kd = k <= 0.22 ? 1 - 0.09 * k : k <= 0.8 ? 0.9511 - 0.1604 * k + 4.388 * k * k - 16.638 * k ** 3 + 12.336 * k ** 4 : 0.165; return Math.max(0, Math.min(0.9, 1 - kd)); }
  const s = Math.min(kt(sr, r.cosz, r.date), 0.85), f = Math.max(0, Math.min(0.9, Math.exp(3 - 1.34 * s - 1.65 / s)));
  if (mode === "lilsun") return (r.sun ?? 0) <= 0 ? 0 : f;
  return f;
};
/** 地面の照り返し。const：0.2。mu：太陽の高さで変わる形（Briegleb の形 α(μ) ＝ α₀(1+d)/(1+2dμ)、d ＝ 0.4、μ ＝ 0.5 で 0.2 になるよう α₀ ＝ 0.2）。 */
const asfc = (mode: string, cosz: number) => (mode === "mu" ? (0.2 * 1.4) / (1 + 0.8 * Math.max(cosz, 0)) : P.asfc);
/** 対流の熱の伝わりやすさ。lil：Nu ＝ 2 ＋ 0.6 Re^0.5 Pr^(1/3)（今の式）。whit：Whitaker（2 ＋ (0.4 Re^0.5 ＋ 0.06 Re^(2/3)) Pr^0.4）。mixed：今の式と自然対流（Churchill）を 3 乗で合わせる。 */
const hconv = (mode: string, T: number, Tg: number, ps: number, u: number) => {
  const Tf = 0.5 * (T + Tg), rho = ps / (RAIR * Tf), nu = visc(Tf) / rho, re = (u * D) / nu;
  let Nu = mode === "whit" ? 2 + (0.4 * Math.sqrt(re) + 0.06 * Math.pow(re, 2 / 3)) * Math.pow(PR, 0.4) : 2 + 0.6 * Math.sqrt(re) * Math.pow(PR, 0.3333);
  if (mode === "mixed") { const ra = Math.max(0, (GRAV * Math.abs(Tg - T) * D ** 3) / (Tf * nu * nu)) * PR; const Nn = 2 + (0.589 * Math.pow(ra, 0.25)) / Math.pow(1 + Math.pow(0.469 / PR, 9 / 16), 4 / 9); Nu = Math.cbrt(Nu ** 3 + Nn ** 3); }
  return (Nu * tcond(Tf)) / D;
};
type M = { name: string; fd: string; alb: string; cv: string };
function est(m: M, r: R, k: number) {
  const T = r.ta! + 273.15, ps = (r.p ?? 1013.25) * 100, u = Math.max(k * r.ws!, 0.13), sr = r.radMeas!;
  const f = fdir(m.fd, sr, r);
  const c0 = 0.5 * (1 + emisAtm(T, r.rh!, ps)) * T ** 4 + (sr * (1 - AG) * (1 + (r.cosz > 0 ? 0.5 / r.cosz - 1 : 0) * f + asfc(m.alb, r.cosz))) / (2 * EG * SIGMA);
  let a = T - 50, b = T + 90;
  for (let i = 0; i < 40; i++) { const x = 0.5 * (a + b); const v = c0 - (hconv(m.cv, T, x, ps, u) / (EG * SIGMA)) * (x - T) - x ** 4; v > 0 ? (a = x) : (b = x); }
  return 0.5 * (a + b) - 273.15;
}
// ---- 組と物差し
const day = (r: R) => r.alt > 0;
const G: [string, (r: R) => boolean][] = [
  ["全体", () => true], ["晴れの昼（日照 ≥0.8）", (r) => day(r) && (r.sun ?? 0) >= 0.8], ["夜", (r) => !day(r)],
  ["S1 太陽の低い昼", (r) => day(r) && r.alt < 34], ["S2 4月と10月", (r) => ["04", "10"].includes(r.date.slice(5, 7))], [`S3 気温 ≤${P.s3}`, (r) => r.ta! <= P.s3], [`S4 風 ≥${P.s4}`, (r) => r.ws! >= P.s4],
  ["太陽の高さ ≥55°", (r) => day(r) && r.alt >= 55], ["曇りの昼（日照 0）", (r) => day(r) && (r.sun ?? 0) === 0], ["弱い風の昼（<0.7 m/s）", (r) => day(r) && r.ws! < 0.7],
];
const stat = (rs: R[], e: Map<R, number>) => { let n = 0, a = 0, b = 0; for (const r of rs) { const v = e.get(r)!; n++; a += Math.abs(v - r.tg!); b += v - r.tg!; } return { n, mae: a / n, bias: b / n }; };
const ols = (rs: R[], x: (r: R) => number, y: (r: R) => number) => { let n = 0, sx = 0, sy = 0, sxx = 0, sxy = 0; for (const r of rs) { const a = x(r), b = y(r); n++; sx += a; sy += b; sxx += a * a; sxy += a * b; } const vx = sxx - (sx * sx) / n; return vx > 1e-6 * n ? (sxy - (sx * sy) / n) / vx : NaN; };
/** 風の効きのずれ（式 − 実測、「黒球 − 気温」の風 1 m/s あたりの傾き）：日射 <600 と ≥600（昼）。 */
const windGap = (rs: R[], e: Map<R, number>) => { const g = (f: (r: R) => boolean) => { const s = rs.filter((r) => day(r) && f(r)); return ols(s, (r) => r.ws!, (r) => e.get(r)! - r.ta!) - ols(s, (r) => r.ws!, (r) => r.tg! - r.ta!); }; return [g((r) => r.radMeas! < 600), g((r) => r.radMeas! >= 600)]; };
/** 太陽の高さの効きのずれ（同じ日射の組の中で、10° あたり）：日射 200〜600。 */
const altGap = (rs: R[], e: Map<R, number>) => { const s = rs.filter((r) => day(r) && r.radMeas! >= 200 && r.radMeas! < 600); return ols(s, (r) => r.alt / 10, (r) => e.get(r)! - r.ta!) - ols(s, (r) => r.alt / 10, (r) => r.tg! - r.ta!); };
// 選ぶための点（結果の前に決めた）：J ＝ 10 の組の MAE の平均
const J = (rs: R[], e: Map<R, number>) => { const v = G.map(([, f]) => stat(rs.filter(f), e).mae).filter(Number.isFinite); return v.reduce((a, x) => a + x, 0) / v.length; };
const KS = [0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 1.0];
const fitK = (m: M, rs: R[]) => { let best = { k: 1, mae: Infinity }; for (const k of KS) { let a = 0; for (const r of rs) a += Math.abs(est(m, r, k) - r.tg!); if (a / rs.length < best.mae) best = { k, mae: a / rs.length }; } return best.k; };

const CANDS: M[] = [
  { name: "C0 今の式", fd: "lil", alb: "const", cv: "lil" },
  { name: "R1 直達の割合を Erbs に", fd: "erbs", alb: "const", cv: "lil" },
  { name: "R2 日照 0 の時間は直達 0", fd: "lilsun", alb: "const", cv: "lil" },
  { name: "R3 照り返しを太陽の高さで変える", fd: "lil", alb: "mu", cv: "lil" },
  { name: "R1+R3", fd: "erbs", alb: "mu", cv: "lil" },
  { name: "R2+R3", fd: "lilsun", alb: "mu", cv: "lil" },
];
say("# 式の手直しの試作（調整の期間だけ。評価の期間と 2026 年は読んでいない）");
say(`- 材料：${rows.length} 時刻（2017 年 6〜10 月と 2020〜2022 年の 4〜10 月、品質 4、夜の異常の決まりのとおり。年ごと ${YEARS.map((y) => `${y} ${rows.filter((r) => yearOf(r) === y).length}`).join("・")}）。`);
say("- k は学ぶ年の全体の MAE が最小になる値（0.2〜1.0、0.1 刻み。今の式の上限のまま）。年を 1 つずつ外して学び、外した年で測る（4 回）。表は 4 回の外した年をつないだもの。");

function evaluate(cands: M[], label: string) {
  say(`\n## ${label}`);
  const res: { m: M; ks: number[]; e: Map<R, number> }[] = [];
  for (const m of cands) {
    const e = new Map<R, number>(), ks: number[] = [];
    for (const y of YEARS) { const train = rows.filter((r) => yearOf(r) !== y), test = rows.filter((r) => yearOf(r) === y); const k = m.name.startsWith("C0") ? 1.0 : fitK(m, train); ks.push(k); for (const r of test) e.set(r, est(m, r, k)); }
    res.push({ m, ks, e });
  }
  say(`| 組（MAE／偏り、K） | ${res.map((x) => x.m.name).join(" | ")} |\n|---|${res.map(() => "---").join("|")}|`);
  for (const [g, f] of G) { const rs = rows.filter(f); say(`| ${g}（${rs.length}） | ${res.map((x) => { const s = stat(rs, x.e); return `${s.mae.toFixed(2)}／${s.bias >= 0 ? "+" : ""}${s.bias.toFixed(2)}`; }).join(" | ")} |`); res.forEach((x) => { const s = stat(rs, x.e); csv("revise.csv", [label, x.m.name, g, s.n, s.mae.toFixed(3), s.bias.toFixed(3)].join(",")); }); }
  say(`| J（10 の組の MAE の平均） | ${res.map((x) => J(rows, x.e).toFixed(3)).join(" | ")} |`);
  say(`| 風の効きのずれ 日射 <600・≥600（K/(m/s)） | ${res.map((x) => windGap(rows, x.e).map((v) => (v >= 0 ? "+" : "") + v.toFixed(2)).join("・")).join(" | ")} |`);
  say(`| 太陽の高さの効きのずれ 日射 200〜600（K/10°） | ${res.map((x) => { const v = altGap(rows, x.e); return (v >= 0 ? "+" : "") + v.toFixed(2); }).join(" | ")} |`);
  say(`| k（外した年 2017・2020・2021・2022 ごと） | ${res.map((x) => x.ks.join("・")).join(" | ")} |`);
  say("\n外した年ごとの全体の MAE と、太陽の高さ ≥55° の偏り：");
  say(`| 外した年 | ${res.map((x) => x.m.name).join(" | ")} |\n|---|${res.map(() => "---").join("|")}|`);
  for (const y of YEARS) { const rs = rows.filter((r) => yearOf(r) === y), hs = rs.filter((r) => day(r) && r.alt >= 55); say(`| ${y} | ${res.map((x) => `${stat(rs, x.e).mae.toFixed(2)}・${(stat(hs, x.e).bias >= 0 ? "+" : "") + stat(hs, x.e).bias.toFixed(2)}`).join(" | ")} |`); }
  return res;
}
const step1 = evaluate(CANDS, "1. 日射の項（対流は今の式のまま）");
// 日射の項の選び方（結果の前に決めた）：J が最も小さい日射の候補。ただし今の式より J が 0.02 K 以上小さくないなら、今の日射の項のまま。
const c0J = J(rows, step1[0].e);
const bestR = step1.slice(1).reduce((b, x) => (J(rows, x.e) < J(rows, b.e) ? x : b), step1[1]);
const Rm = J(rows, bestR.e) <= c0J - 0.02 ? bestR.m : step1[0].m;
say(`\n- 日射の項の選び：${Rm.name}（J：今の式 ${c0J.toFixed(3)}、いちばん小さい候補 ${bestR.m.name} ${J(rows, bestR.e).toFixed(3)}。0.02 以上小さいときだけ採る）`);
const step2 = evaluate([
  { ...Rm, name: `${Rm.name === "C0 今の式" ? "C0′ 今の日射の項" : Rm.name}＋今の対流` },
  { ...Rm, cv: "whit", name: "＋W1 対流を Whitaker に" },
  { ...Rm, cv: "mixed", name: "＋W2 自然対流を合わせる" },
], `2. 風の項（日射の項は ${Rm.name}）`);
writeFileSync(join(out, "revise_report.md"), L.join("\n") + "\n");
for (const [n, ls] of Object.entries(csvs)) { writeFileSync(join(out, n), ls.join("\n") + "\n"); console.log(`CSV-BEGIN ${n}\n${ls.join("\n")}\nCSV-END ${n}`); }
