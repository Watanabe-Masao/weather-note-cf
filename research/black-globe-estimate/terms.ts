// wpe-22 続き（#725、12/3 16:35 の 6・7）：式の中での効き方と、実測での効き方を並べ、ずれ（推定 − 実測）を材料と噛み合いに当てる。
// 見方の決まりは「端と中心の確かめ.md」（結果の前に書いた）。入力は analyze.ts --dump（一時ファイル）。出力は集計だけ。式は変えない。
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
const arg = (k: string, d: string) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const out = arg("out", "research/black-globe-estimate/out"), REPS = Number(arg("boot", "1000"));
mkdirSync(out, { recursive: true });
type D = { date: string; n: number; ta: number; rh: number; ws: number; rad: number; alt: number; cosz: number; e: number; dg: number; m: number; sRad: number | null; sWs: number; sAlt: number | null; sRh: number; sTa: number };
const load = (f: string) => (JSON.parse(readFileSync(f, "utf8")) as D[]).filter((r) => r.ta != null && r.ws != null && r.rh != null);
const EVAL = load(arg("eval", "/tmp/dump_eval.json")), ADJ = load(arg("adj", "/tmp/dump_adj.json")).filter((r) => !r.date.startsWith("2017-04") && !r.date.startsWith("2017-05"));
const L: string[] = []; const say = (s = "") => (L.push(s), console.log(s));
const csvs: Record<string, string[]> = {}; const csv = (n: string, l: string) => (csvs[n] ??= []).push(l);
let seed = 20261203;
const rnd = () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const pct = (xs: number[], p: number) => { const s = xs.filter(Number.isFinite).sort((a, b) => a - b); if (!s.length) return NaN; const r = p * (s.length - 1), i = Math.floor(r); return i + 1 < s.length ? s[i] + (r - i) * (s[i + 1] - s[i]) : s[i]; };
const sg = (x: number, d = 2) => (!Number.isFinite(x) ? "—" : (x >= 0 ? "+" : "−") + Math.abs(x).toFixed(d));
const mean = (xs: number[]) => xs.reduce((a, x) => a + x, 0) / xs.length;
const day = (r: D) => r.alt > 0, night = (r: D) => !(r.alt > 0);
const days = (rs: D[]) => { const m = new Map<string, D[]>(); for (const r of rs) (m.get(r.date) ?? m.set(r.date, []).get(r.date)!).push(r); return [...m.values()]; };
const resample = (ds: D[][]) => { const o: D[] = []; for (let i = 0; i < ds.length; i++) o.push(...ds[Math.floor(rnd() * ds.length)]); return o; };
const ols = (rs: D[], x: (r: D) => number, y: (r: D) => number) => { if (rs.length < 20) return NaN; let n = 0, sx = 0, sy = 0, sxx = 0, sxy = 0; for (const r of rs) { const a = x(r), b = y(r); n++; sx += a; sy += b; sxx += a * a; sxy += a * b; } const vx = sxx - (sx * sx) / n; return vx > 1e-6 * n ? (sxy - (sx * sy) / n) / vx : NaN; };

const WSB: [string, (r: D) => boolean][] = [["風 <1", (r) => r.ws < 1], ["風 1〜2", (r) => r.ws >= 1 && r.ws < 2], ["風 2〜3", (r) => r.ws >= 2 && r.ws < 3], ["風 ≥3", (r) => r.ws >= 3]];
const RADB: [string, (r: D) => boolean][] = [["日射 <200", (r) => r.rad < 200], ["日射 200〜400", (r) => r.rad >= 200 && r.rad < 400], ["日射 400〜600", (r) => r.rad >= 400 && r.rad < 600], ["日射 ≥600", (r) => r.rad >= 600]];
const ALTB: [string, (r: D) => boolean][] = [["高さ 0〜15°", (r) => r.alt < 15], ["高さ 15〜34°", (r) => r.alt >= 15 && r.alt < 34], ["高さ 34〜55°", (r) => r.alt >= 34 && r.alt < 55], ["高さ ≥55°", (r) => r.alt >= 55]];
const RHB: [string, (r: D) => boolean][] = [["湿度 <60", (r) => r.rh < 60], ["湿度 60〜80", (r) => r.rh >= 60 && r.rh < 80], ["湿度 ≥80", (r) => r.rh >= 80]];

function run(rs: D[], label: string) {
  const D0 = rs.filter(day), N0 = rs.filter(night);
  say(`\n# ${label}（昼 ${D0.length}・夜 ${N0.length} 時刻）`);
  // ---- 6-1 式の中での効き方（中心と端）
  say(`\n## 6-1. 式の中での効き方（材料を少し動かしたときの推定の動き、K。中心＝その材料の 40〜60%、端＝0〜10%・90〜100%）`);
  say("| 材料（組） | 単位 | 下の端 | 中心 | 上の端 |\n|---|---|---|---|---|");
  const S: [string, string, (r: D) => number | null, (r: D) => number, D[]][] = [
    ["全天日射（昼）", "+100 W/m²", (r) => r.sRad, (r) => r.rad, D0],
    ["太陽の高さ（昼）", "+10°", (r) => r.sAlt, (r) => r.alt, D0],
    ["風速（昼）", "+1 m/s", (r) => r.sWs, (r) => r.ws, D0],
    ["風速（夜）", "+1 m/s", (r) => r.sWs, (r) => r.ws, N0],
    ["気温（昼、黒球 − 気温）", "+1℃", (r) => r.sTa, (r) => r.ta, D0],
    ["気温（夜、黒球 − 気温）", "+1℃", (r) => r.sTa, (r) => r.ta, N0],
    ["湿度（昼）", "+10%", (r) => r.sRh, (r) => r.rh, D0],
    ["湿度（夜）", "+10%", (r) => r.sRh, (r) => r.rh, N0],
  ];
  for (const [nm, u, s, x, set] of S) {
    const xs = set.map(x), lo = pct(xs, 0.1), c4 = pct(xs, 0.4), c6 = pct(xs, 0.6), hi = pct(xs, 0.9);
    const m = (f: (r: D) => boolean) => mean(set.filter(f).map(s).filter((v): v is number => v != null));
    say(`| ${nm} | ${u} | ${sg(m((r) => x(r) <= lo))} | ${sg(m((r) => x(r) >= c4 && x(r) <= c6))} | ${sg(m((r) => x(r) >= hi))} |`);
    csv("terms_model.csv", [label, nm, u, m((r) => x(r) <= lo).toFixed(3), m((r) => x(r) >= c4 && x(r) <= c6).toFixed(3), m((r) => x(r) >= hi).toFixed(3)].join(","));
  }
  const grid = (title: string, A: [string, (r: D) => boolean][], Bb: [string, (r: D) => boolean][], val: (rs: D[]) => string) => {
    say(`\n${title}`);
    say(`| | ${Bb.map((b) => b[0]).join(" | ")} |\n|---|${Bb.map(() => "---").join("|")}|`);
    for (const [an, af] of A) say(`| ${an} | ${Bb.map(([, bf]) => { const c = D0.filter((r) => af(r) && bf(r)); return c.length < 20 ? `—（${c.length}）` : `${val(c)}（${c.length}）`; }).join(" | ")} |`);
  };
  grid("式の中での日射の効き（+100 W/m² で、K）：風 × 日射", WSB, RADB, (c) => sg(mean(c.map((r) => r.sRad!).filter(Number.isFinite))));
  grid("式の中での日射の効き（+100 W/m² で、K）：太陽の高さ × 日射", ALTB, RADB, (c) => sg(mean(c.map((r) => r.sRad!).filter(Number.isFinite))));

  // ---- 6-2 実測での効き方と、式の効き方の比べ（同じ時刻で、「黒球 − 気温」の傾き）
  say(`\n## 6-2. 実測での効き方と、式の効き方（同じ時刻で「黒球 − 気温」を材料に当てた傾き。差 ＝ 式 − 実測、（ ）は日を単位にした 95% の幅。幅が 0 を含まなければ「ずれる」）`);
  say("| 何の効き | 組 | 点 | 実測 | 式 | 差（式 − 実測） | |\n|---|---|---|---|---|---|---|");
  const cmp = (what: string, grp: string, set: D[], x: (r: D) => number) => {
    const ds = days(set); const meas = ols(set, x, (r) => r.dg), mod = ols(set, x, (r) => r.m);
    const dd: number[] = []; for (let k = 0; k < REPS; k++) { const s = resample(ds); dd.push(ols(s, x, (r) => r.m) - ols(s, x, (r) => r.dg)); }
    const lo = pct(dd, 0.025), hi = pct(dd, 0.975), off = lo > 0 || hi < 0;
    csv("terms_compare.csv", [label, what, grp, set.length, meas.toFixed(3), mod.toFixed(3), (mod - meas).toFixed(3), lo.toFixed(3), hi.toFixed(3), off ? "ずれる" : ""].join(","));
    say(`| ${what} | ${grp} | ${set.length} | ${sg(meas)} | ${sg(mod)} | ${sg(mod - meas)}（${sg(lo)}〜${sg(hi)}） | ${off ? `ずれる（式が${mod - meas > 0 === meas >= 0 ? "強すぎ" : "弱すぎ"}）` : ""} |`);
  };
  for (const [wn, wf] of WSB) cmp("日射 100 W/m² あたり", wn, D0.filter(wf), (r) => r.rad / 100);
  for (const [an, af] of ALTB) cmp("日射 100 W/m² あたり", an, D0.filter(af), (r) => r.rad / 100);
  for (const [rn, rf] of RADB) cmp("風 1 m/s あたり", rn, D0.filter(rf), (r) => r.ws);
  cmp("風 1 m/s あたり", "夜", N0, (r) => r.ws);
  for (const [rn, rf] of RADB) cmp("太陽の高さ 10° あたり", rn, D0.filter(rf), (r) => r.alt / 10);
  cmp("湿度 10% あたり", "夜", N0, (r) => r.rh / 10);
  cmp("気温 1℃ あたり", "夜", N0, (r) => r.ta);
  cmp("湿度 10% あたり", "昼", D0, (r) => r.rh / 10);

  // ---- 7 ずれを材料と噛み合いに当てる
  say(`\n## 7-1. ずれ（推定 − 実測）の偏りの表（K、（ ）は点）`);
  const bias = (c: D[]) => sg(mean(c.map((r) => r.e)));
  grid("風 × 日射（昼）", WSB, RADB, bias);
  grid("太陽の高さ × 日射（昼）", ALTB, RADB, bias);
  say(`\n夜：風 × 湿度`);
  say(`| | ${RHB.map((b) => b[0]).join(" | ")} |\n|---|${RHB.map(() => "---").join("|")}|`);
  for (const [wn, wf] of WSB) say(`| ${wn} | ${RHB.map(([, hf]) => { const c = N0.filter((r) => wf(r) && hf(r)); return c.length < 20 ? `—（${c.length}）` : `${bias(c)}（${c.length}）`; }).join(" | ")} |`);

  say(`\n## 7-2. ずれを材料と噛み合いに当てる（ずれ を、標準化した材料の一次の式に当てる。係数は 1 標準偏差あたりの K、（ ）は日を単位にした 95% の幅。ΔR² は、その項を抜いたときに説明が減る分）`);
  const fitReg = (set: D[], terms: [string, (r: D) => number][]) => {
    const X0 = set.map((r) => terms.map(([, f]) => f(r))); const mu = terms.map((_, j) => mean(X0.map((x) => x[j]))), sd = terms.map((_, j) => Math.sqrt(mean(X0.map((x) => (x[j] - mu[j]) ** 2))));
    const Z = (x: number[]) => [1, ...x.map((v, j) => (v - mu[j]) / (sd[j] || 1))];
    const solve = (rows: number[][], y: number[]) => { const p = rows[0].length, A = Array.from({ length: p }, () => Array(p + 1).fill(0)); rows.forEach((x, i) => { for (let a = 0; a < p; a++) { for (let b = 0; b < p; b++) A[a][b] += x[a] * x[b]; A[a][p] += x[a] * y[i]; } }); for (let c = 0; c < p; c++) { let mx = c; for (let r = c + 1; r < p; r++) if (Math.abs(A[r][c]) > Math.abs(A[mx][c])) mx = r; [A[c], A[mx]] = [A[mx], A[c]]; for (let r = 0; r < p; r++) if (r !== c) { const f = A[r][c] / A[c][c]; for (let k = c; k <= p; k++) A[r][k] -= f * A[c][k]; } } return A.map((r, i) => r[p] / r[i]); };
    const r2 = (rows: number[][], y: number[], b: number[]) => { const my = mean(y); let ss = 0, st = 0; rows.forEach((x, i) => { const yh = x.reduce((a, v, j) => a + v * b[j], 0); ss += (y[i] - yh) ** 2; st += (y[i] - my) ** 2; }); return 1 - ss / st; };
    const rows = X0.map(Z), y = set.map((r) => r.e), b = solve(rows, y), R2 = r2(rows, y, b);
    const drop = terms.map((_, j) => { const rr = rows.map((x) => x.filter((_, k) => k !== j + 1)); const bb = solve(rr, y); return R2 - r2(rr, y, bb); });
    const ds = days(set); const draws: number[][] = terms.map(() => []);
    const idx = new Map<D, number>(); set.forEach((r, i) => idx.set(r, i));
    for (let k = 0; k < Math.min(REPS, 300); k++) { const s = resample(ds); const rr = s.map((r) => rows[idx.get(r)!]), yy = s.map((r) => r.e); const bb = solve(rr, yy); terms.forEach((_, j) => draws[j].push(bb[j + 1])); }
    say(`R² ＝ ${R2.toFixed(3)}（${set.length} 時刻）`);
    say("| 項 | 係数（95%） | ΔR² | |\n|---|---|---|---|");
    const order = terms.map((_, j) => j).sort((a, c) => drop[c] - drop[a]);
    for (const j of order) { const lo = pct(draws[j], 0.025), hi = pct(draws[j], 0.975); csv("terms_reg.csv", [label, terms[j][0], b[j + 1].toFixed(3), lo.toFixed(3), hi.toFixed(3), drop[j].toFixed(4)].join(",")); say(`| ${terms[j][0]} | ${sg(b[j + 1])}（${sg(lo)}〜${sg(hi)}） | ${drop[j].toFixed(4)} | ${lo > 0 || hi < 0 ? "0 でない" : ""} |`); }
  };
  say("\n昼：");
  fitReg(D0, [["日射", (r) => r.rad], ["風", (r) => r.ws], ["太陽の高さ", (r) => r.alt], ["気温", (r) => r.ta], ["湿度", (r) => r.rh], ["日射 × 風", (r) => (r.rad / 100) * r.ws], ["日射 × 太陽の高さ", (r) => (r.rad / 100) * (r.alt / 10)]]);
  say("\n夜：");
  fitReg(N0, [["風", (r) => r.ws], ["気温", (r) => r.ta], ["湿度", (r) => r.rh], ["風 × 湿度", (r) => r.ws * (r.rh / 10)]]);
}
run(EVAL, "評価の期間（2023〜2025）");
run(ADJ, "調整の期間（2017 年 6〜10 月と 2020〜2022）");
writeFileSync(join(out, "terms_report.md"), L.join("\n") + "\n");
for (const [n, ls] of Object.entries(csvs)) { writeFileSync(join(out, n), ls.join("\n") + "\n"); console.log(`CSV-BEGIN ${n}\n${ls.join("\n")}\nCSV-END ${n}`); }
