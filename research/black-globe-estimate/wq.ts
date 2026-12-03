// wpe-22 続き（#725、12/3 9:4x のメインのコメント 1〜6）：4〜10 月の風の分位の表と、換算の形 (a) 分位の対応表・(b) 一つの割合 の比べ。
// 黒球温度は使わない（風速だけ）。材料は wcal.ts --fetch の時別の表（高知 s:47893、南国日章 a:1476）。
// 分位は「連続にした分位」：0.1 m/s 刻みの値 v を [v−0.05, v+0.05)（0 は [0, 0.05)）に一様に広がるとみて、累積の中で直線で読む。
// 並べ直しは、期間×月の中で日を単位に（1000 回、種は固定）。
import { readdirSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { solarAltitude, stationLatLon } from "../../shared/sunTimes";

const arg = (k: string, d: string) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const dataDir = arg("data", "research/black-globe-estimate/wdata"), out = arg("out", "research/black-globe-estimate/out");
const REPS = Number(arg("boot", "1000"));
mkdirSync(out, { recursive: true });
const ll = stationLatLon("47893")!;
type Hr = [string, number, number | null, string | null];
const series: Record<string, Map<string, number>> = {};
for (const f of readdirSync(dataDir).filter((f) => /^wc-.*\.json$/.test(f))) {
  const j = JSON.parse(readFileSync(join(dataDir, f), "utf8")) as { station: string; rows: Hr[] };
  const m = (series[j.station] ??= new Map());
  for (const [d, n, ws] of j.rows) if (ws != null) m.set(`${d}|${n}`, ws);
}
const K = series["s:47893"], N = series["a:1476"];
if (!K || !N) throw new Error("高知か南国日章が無い");
const L: string[] = [];
const say = (s = "") => (L.push(s), console.log(s));
const csvs: Record<string, string[]> = {};
const csv = (n: string, l: string) => (csvs[n] ??= []).push(l);
let seed = 20261203;
const rnd = () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const f2 = (x: number) => x.toFixed(2), f3 = (x: number) => x.toFixed(3), sg = (x: number, d = 2) => (x >= 0 ? "+" : "−") + Math.abs(x).toFixed(d);

// ---- 時刻（4〜10 月だけ）
type H = { key: string; d: string; y: number; m: number; lit: boolean };
const litOf = (d: string, n: number) => { for (let x = (n - 1) * 60 + 2.5; x < n * 60; x += 5) if (solarAltitude(d, x, ll.lat, ll.lon) > 0) return true; return false; };
const hours: H[] = [];
for (let y = 2020; y <= 2025; y++) for (let t = Date.parse(`${y}-04-01T00:00:00Z`); t <= Date.parse(`${y}-10-31T00:00:00Z`); t += 86_400_000) {
  const d = new Date(t).toISOString().slice(0, 10);
  for (let n = 1; n <= 24; n++) hours.push({ key: `${d}|${n}`, d, y, m: +d.slice(5, 7), lit: litOf(d, n) });
}
const NB = 400; // 0.0〜39.9 m/s
const bin = (v: number) => Math.min(NB - 1, Math.max(0, Math.round(v * 10)));
/** 日ごとの度数（月ごとにまとめる）。 */
function dayHists(s: Map<string, number>, f: (h: H) => boolean) {
  const cells = new Map<number, Map<string, Int32Array>>();
  for (const h of hours) {
    if (!f(h)) continue;
    const v = s.get(h.key); if (v == null) continue;
    const c = cells.get(h.m) ?? new Map(); cells.set(h.m, c);
    const a = c.get(h.d) ?? new Int32Array(NB); c.set(h.d, a);
    a[bin(v)]++;
  }
  return [...cells.values()].map((c) => [...c.values()]);
}
const sumH = (cells: Int32Array[][], boot: boolean) => { const t = new Float64Array(NB); for (const days of cells) for (let i = 0; i < days.length; i++) { const a = days[boot ? Math.floor(rnd() * days.length) : i]; for (let b = 0; b < NB; b++) t[b] += a[b]; } return t; };
/** 連続にした分位。 */
function cq(hist: Float64Array, p: number) {
  const n = hist.reduce((a, x) => a + x, 0); const r = p * n; let c = 0;
  for (let b = 0; b < NB; b++) { if (hist[b] > 0 && c + hist[b] >= r) { const f = (r - c) / hist[b]; const lo = b === 0 ? 0 : b / 10 - 0.05, w = b === 0 ? 0.05 : 0.1; return lo + w * f; } c += hist[b]; }
  return (NB - 1) / 10;
}
/** 刻みのままの分位（参考）。 */
function rq(hist: Float64Array, p: number) { const n = hist.reduce((a, x) => a + x, 0); let c = 0; for (let b = 0; b < NB; b++) { c += hist[b]; if (c >= p * n) return b / 10; } return (NB - 1) / 10; }
const meanH = (h: Float64Array) => { let s = 0, n = 0; for (let b = 0; b < NB; b++) { s += h[b] * b / 10; n += h[b]; } return s / n; };
const nH = (h: Float64Array) => h.reduce((a, x) => a + x, 0);
const pctl = (xs: number[], p: number) => { const s = [...xs].sort((a, b) => a - b); return s[Math.round(p * (s.length - 1))]; };
const P1 = Array.from({ length: 99 }, (_, i) => (i + 1) / 100);
const PT = [0.01, 0.02, 0.03, 0.04, ...Array.from({ length: 19 }, (_, i) => (i + 1) * 0.05), 0.96, 0.97, 0.98, 0.99].map((p) => +p.toFixed(2));

/** 分位の比の表（前 ÷ 後、日を単位に並べ直す）。 */
function qtable(s: Map<string, number>, fb: (h: H) => boolean, fa: (h: H) => boolean, ps: number[], reps = REPS) {
  const cb = dayHists(s, fb), ca = dayHists(s, fa);
  const hb = sumH(cb, false), ha = sumH(ca, false);
  const draws: number[][] = ps.map(() => []);
  for (let r = 0; r < reps; r++) { const b = sumH(cb, true), a = sumH(ca, true); ps.forEach((p, i) => draws[i].push(cq(a, p) / cq(b, p))); }
  return { hb, ha, rows: ps.map((p, i) => ({ p, b: cq(hb, p), a: cq(ha, p), rb: rq(hb, p), ra: rq(ha, p), r: cq(ha, p) / cq(hb, p), lo: pctl(draws[i], 0.025), hi: pctl(draws[i], 0.975) })) };
}
const BEFORE = (h: H) => h.y <= 2022, AFTER = (h: H) => h.y >= 2023;

say("# 4〜10 月の風の分位と、換算の形の比べ（wpe-22、#725 12/3 9:4x の 1〜6）");
say(`- 前：2020〜2022 年の 4〜10 月（15.5 m）。後：2023〜2025 年の 4〜10 月（58.8 m）。昼夜は混ぜる（昼夜別は 3 の手がかりに別に出す）。`);
say(`- 高知の時別の表（毎正時の前 10 分間の平均風速、品質の印がない値）。分位は連続にした分位（0.1 m/s 刻みの値を ±0.05 m/s に一様に広げて読む）。（ ）の刻みのままの値は参考。`);
say(`- 95% の幅：期間×月の中で日を単位に並べ直す（${REPS} 回、前と後を別々に）。`);

// ---- 2. 表
const T = qtable(K, BEFORE, AFTER, P1);
say(`\n## 2. 分位の表（時刻：前 ${nH(T.hb)}、後 ${nH(T.ha)}。平均 前 ${f2(meanH(T.hb))}、後 ${f2(meanH(T.ha))} m/s）`);
say("| 分位 | 前 m/s | 後 m/s | 倍率 | 95% の幅 | 幅の広さ |\n|---|---|---|---|---|---|");
csv("wq_quantile_aprOct.csv", "p,before,after,ratio,lo,hi,rel_width,before_raw,after_raw");
for (const x of T.rows) {
  csv("wq_quantile_aprOct.csv", [x.p, f3(x.b), f3(x.a), f3(x.r), f3(x.lo), f3(x.hi), f3((x.hi - x.lo) / x.r), x.rb, x.ra].join(","));
  if (PT.includes(x.p)) say(`| ${Math.round(x.p * 100)}% | ${f2(x.b)}（${x.rb.toFixed(1)}） | ${f2(x.a)}（${x.ra.toFixed(1)}） | ${f3(x.r)} | ${f3(x.lo)}〜${f3(x.hi)} | ${((100 * (x.hi - x.lo)) / x.r).toFixed(1)}% |`);
}
const share = (h: Float64Array, v: number) => { let c = 0; for (let b = 0; b <= Math.round(v * 10); b++) c += h[b]; return c / nH(h); };
say(`- ≤0.2 m/s：前 ${(100 * share(T.hb, 0.2)).toFixed(1)}%・後 ${(100 * share(T.ha, 0.2)).toFixed(1)}%。≤0.5：${(100 * share(T.hb, 0.5)).toFixed(1)}%・${(100 * share(T.ha, 0.5)).toFixed(1)}%。≤1.0：${(100 * share(T.hb, 1.0)).toFixed(1)}%・${(100 * share(T.ha, 1.0)).toFixed(1)}%。`);

// ---- 3. 両端の境の案（決まり：結果を見る前に文書に書いたもの）
// 弱い端：前の分位が 0.5 m/s 以上になる最初の 1% 刻みの分位。強い端：倍率の 95% の幅の広さ（幅 ÷ 倍率）が 10% 以下で、99% 以下の最も上の分位。
const bounds = (rows: typeof T.rows) => {
  const lo = rows.find((x) => x.b >= 0.5)!.p;
  const hi = [...rows].reverse().find((x) => (x.hi - x.lo) / x.r <= 0.10 && x.p > lo)!.p;
  return { lo, hi };
};
const BD = bounds(T.rows);
const rowAt = (rows: typeof T.rows, p: number) => rows.find((x) => Math.abs(x.p - p) < 1e-9)!;
say(`\n## 3. 両端の境の案（決まりは文書のとおり。前の分位 ≥0.5 m/s の最初／幅の広さ ≤10% の最後）`);
say(`- 弱い端：**${Math.round(BD.lo * 100)}%**（前 ${f2(rowAt(T.rows, BD.lo).b)} m/s、後 ${f2(rowAt(T.rows, BD.lo).a)} m/s、倍率 ${f3(rowAt(T.rows, BD.lo).r)}）。これより下は倍率 ${f3(rowAt(T.rows, BD.lo).r)} で一定。`);
say(`- 強い端：**${Math.round(BD.hi * 100)}%**（前 ${f2(rowAt(T.rows, BD.hi).b)} m/s、後 ${f2(rowAt(T.rows, BD.hi).a)} m/s、倍率 ${f3(rowAt(T.rows, BD.hi).r)}）。これより上は倍率 ${f3(rowAt(T.rows, BD.hi).r)} で一定。`);

say(`\n### 弱い端の手がかり`);
// (i) 昼夜別の分位の比
const TD = qtable(K, (h) => BEFORE(h) && h.lit, (h) => AFTER(h) && h.lit, [0.05, 0.1, 0.25, 0.5, 0.9], 300);
const TN = qtable(K, (h) => BEFORE(h) && !h.lit, (h) => AFTER(h) && !h.lit, [0.05, 0.1, 0.25, 0.5, 0.9], 300);
say("| 分位 | 昼 前→後 m/s | 昼 倍率（95%） | 夜 前→後 m/s | 夜 倍率（95%） |\n|---|---|---|---|---|");
TD.rows.forEach((x, i) => { const y = TN.rows[i]; say(`| ${x.p * 100}% | ${f2(x.b)}→${f2(x.a)} | ${f3(x.r)}（${f3(x.lo)}〜${f3(x.hi)}） | ${f2(y.b)}→${f2(y.a)} | ${f3(y.r)}（${f3(y.lo)}〜${f3(y.hi)}） |`); });
// (ii) 対照（南国日章）の分位の比（気候の分）
const TNs = qtable(N, BEFORE, AFTER, [0.05, 0.1, 0.25, 0.5, 0.75, 0.9, 0.95], 300);
say(`\n南国日章（対照、移設なし、10.2 m）の同じ期間の分位の比：`);
say("| 分位 | 前 m/s | 後 m/s | 倍率（95%） |\n|---|---|---|---|");
for (const x of TNs.rows) say(`| ${x.p * 100}% | ${f2(x.b)} | ${f2(x.a)} | ${f3(x.r)}（${f3(x.lo)}〜${f3(x.hi)}） |`);
// (iii) 南国日章の風の強さで分けた、高知の平均の比（同じ外の風のときの比）
say(`\n南国日章の風の強さで分けた、高知の平均の比（後 ÷ 前。同じ外の風のときに、高知の風が何倍か）：`);
say("| 南国日章の風 | 時刻 前／後 | 高知 前 m/s | 高知 後 m/s | 倍率 | 南国日章の平均 前→後 |\n|---|---|---|---|---|---|");
const EDG = [0, 0.5, 1, 1.5, 2, 3, 4, 6, 99];
csv("wq_conditional.csv", "nissho_lo,nissho_hi,n_before,n_after,kochi_before,kochi_after,ratio,nissho_before,nissho_after");
for (let i = 0; i < EDG.length - 1; i++) {
  const sel = (f: (h: H) => boolean) => hours.filter((h) => f(h) && K.has(h.key) && N.has(h.key) && N.get(h.key)! >= EDG[i] && N.get(h.key)! < EDG[i + 1]);
  const b = sel(BEFORE), a = sel(AFTER);
  const m = (xs: H[], s: Map<string, number>) => xs.reduce((p, h) => p + s.get(h.key)!, 0) / xs.length;
  csv("wq_conditional.csv", [EDG[i], EDG[i + 1], b.length, a.length, f3(m(b, K)), f3(m(a, K)), f3(m(a, K) / m(b, K)), f3(m(b, N)), f3(m(a, N))].join(","));
  say(`| ${EDG[i]}〜${EDG[i + 1] === 99 ? "" : EDG[i + 1]} | ${b.length}／${a.length} | ${f2(m(b, K))} | ${f2(m(a, K))} | ${f3(m(a, K) / m(b, K))} | ${f2(m(b, N))}→${f2(m(a, N))} |`);
}

// ---- 4. 比べ
const monthRatio = (s: Map<string, number>, fb: (h: H) => boolean, fa: (h: H) => boolean) => {
  let A = 0, B = 0;
  for (let m = 4; m <= 10; m++) {
    const mm = (f: (h: H) => boolean) => { const xs = hours.filter((h) => h.m === m && f(h) && s.has(h.key)); return xs.reduce((p, h) => p + s.get(h.key)!, 0) / xs.length; };
    A += mm(fa); B += mm(fb);
  }
  return A / B;
};
/** 分位の対応表をつくる。knots：(後の分位, 前の分位)。target を変えると気候の分を除いた形にもなる。 */
function buildMap(hb: Float64Array, ha: Float64Array, lo: number, hi: number, climate?: (p: number) => number) {
  const xs: number[] = [], ys: number[] = [];
  for (const p of P1) { if (p < lo - 1e-9 || p > hi + 1e-9) continue; const x = cq(ha, p), y = cq(hb, p) * (climate ? climate(p) : 1); if (xs.length && x <= xs[xs.length - 1]) continue; xs.push(x); ys.push(y); }
  const rLo = xs[0] / ys[0], rHi = xs[xs.length - 1] / ys[ys.length - 1];
  return { g: (x: number) => { if (x <= xs[0]) return x / rLo; if (x >= xs[xs.length - 1]) return x / rHi; let i = 1; while (xs[i] < x) i++; const t = (x - xs[i - 1]) / (xs[i] - xs[i - 1]); return ys[i - 1] + t * (ys[i] - ys[i - 1]); }, rLo, rHi, knots: xs.length };
}
const histOf = (s: Map<string, number>, f: (h: H) => boolean) => sumH(dayHists(s, f), false);
const convStats = (ha: Float64Array, g: (x: number) => number) => {
  let s = 0, n = 0; for (let b = 0; b < NB; b++) if (ha[b]) { s += ha[b] * g(b / 10); n += ha[b]; }
  return { mean: s / n, q: (p: number) => g(cq(ha, p)) };
};
const QP = [0.1, 0.5, 0.9, 0.95];
const hbAll = T.hb;
const mB = meanH(hbAll);
const row4 = (name: string, yr: number, g: (x: number) => number) => {
  const ha = histOf(K, (h) => h.y === yr), c = convStats(ha, g);
  const d = QP.map((p) => c.q(p) - cq(hbAll, p));
  csv("wq_holdout.csv", [name, yr, f3(c.mean - mB), ...d.map(f3)].join(","));
  return { md: c.mean - mB, d, line: `| ${name} | ${yr} | ${sg(c.mean - mB)} | ${d.map((x) => sg(x)).join("／")} |` };
};
say(`\n## 4. (a) と (b) を同じ条件で比べる（後の 1 年目 2023 年 4〜10 月で作り、2024・2025 年の 4〜10 月に当てる）`);
const T1 = qtable(K, BEFORE, (h) => h.y === 2023, P1, 300);
const BD1 = bounds(T1.rows);
const mapA = buildMap(T1.hb, T1.ha, BD1.lo, BD1.hi);
const rB = monthRatio(K, BEFORE, (h) => h.y === 2023);
say(`- (a)：1 年目の表で同じ決まりの境 → 弱い端 ${Math.round(BD1.lo * 100)}%（倍率 ${f3(mapA.rLo)}）、強い端 ${Math.round(BD1.hi * 100)}%（倍率 ${f3(mapA.rHi)}）、節 ${mapA.knots}。`);
say(`- (b)：1 年目の一つの割合（月をそろえた平均の比）${f3(rB)}。`);
// 気候の分（南国日章）
const N1 = qtable(N, BEFORE, (h) => h.y === 2023, P1, 50);
const nq = (p: number) => cq(N1.ha, p) / cq(N1.hb, p);
const rN = monthRatio(N, BEFORE, (h) => h.y === 2023);
const mapA2 = buildMap(T1.hb, T1.ha, BD1.lo, BD1.hi, nq);
say(`- 参考（5）：南国日章の同じ年の変わり方で気候の分を除いたもの。(a′) 分位ごとに南国日章の分位の比をかけた前の分位へ対応、(b′) ${f3(rB)} ÷ 南国日章の比 ${f3(rN)} ＝ ${f3(rB / rN)}。`);
say(`\n前（3 年）の分布：平均 ${f2(mB)}、10/50/90/95% ＝ ${QP.map((p) => f2(cq(hbAll, p))).join("／")} m/s。下は、換算した分布 − 前の分布（m/s）。`);
say("| 形 | 年 | 平均の差 | 10/50/90/95% の差 |\n|---|---|---|---|");
csv("wq_holdout.csv", "form,year,mean_diff,d10,d50,d90,d95");
const res: Record<string, ReturnType<typeof row4>[]> = {};
for (const [name, g] of [["なし（そのまま）", (x: number) => x], ["(a) 分位の対応表", mapA.g], ["(b) 一つの割合", (x: number) => x / rB], ["(a′) 気候の分を除く（参考）", mapA2.g], ["(b′) 気候の分を除く（参考）", (x: number) => x / (rB / rN)]] as [string, (x: number) => number][]) {
  res[name] = [2024, 2025].map((y) => row4(name, y, g));
  for (const r of res[name]) say(r.line);
}
say(`\n物差し（移設のない年どうし）：前の各年 − 残りの 2 年`);
say("| 年 | 平均の差 | 10/50/90/95% の差 |\n|---|---|---|");
for (const y of [2020, 2021, 2022]) {
  const a = histOf(K, (h) => h.y === y), b = histOf(K, (h) => h.y <= 2022 && h.y !== y);
  say(`| ${y} | ${sg(meanH(a) - meanH(b))} | ${QP.map((p) => sg(cq(a, p) - cq(b, p))).join("／")} |`);
}
// 決まりで選ぶ
const okMean = (k: string) => res[k].every((r) => Math.abs(r.md) <= 0.05);
const S = (k: string) => res[k].reduce((a, r) => a + Math.max(Math.abs(r.d[2]), Math.abs(r.d[3])), 0) / res[k].length;
const kA = "(a) 分位の対応表", kB = "(b) 一つの割合";
let pick: string;
if (okMean(kA) && okMean(kB)) pick = S(kA) < S(kB) - 0.05 ? kA : S(kB) < S(kA) - 0.05 ? kB : kB;
else if (okMean(kA) !== okMean(kB)) pick = okMean(kA) ? kA : kB;
else pick = Math.max(...res[kA].map((r) => Math.abs(r.md))) < Math.max(...res[kB].map((r) => Math.abs(r.md))) ? kA : kB;
say(`\n決まり（結果の前に文書に書いたもの）で選ぶと：平均の差が ±0.05 以内 (a) ${okMean(kA) ? "はい" : "いいえ"}・(b) ${okMean(kB) ? "はい" : "いいえ"}。90・95% の差の大きい方の平均 S：(a) ${f3(S(kA))}・(b) ${f3(S(kB))} m/s → **${pick}**`);

// ---- 5. 気候の分（全期間）
const rAll = monthRatio(K, BEFORE, AFTER), rNAll = monthRatio(N, BEFORE, AFTER);
say(`\n## 5. 気候の分（全期間の 4〜10 月）`);
say(`- 高知の一つの割合 ${f3(rAll)}、南国日章の比 ${f3(rNAll)} → 気候の分を除いた割合 ${f3(rAll / rNAll)}。`);
say(`- 分位ごとの気候の分（南国日章の分位の比）は 3 の表。全年での差の差は前回の報告（南国日章 1.579、ERA5 1.627、4〜10 月は 1.522・1.595）。`);

// ---- 6. S4 の境（上位 20%）
const hA = T.ha, mapFull = buildMap(T.hb, T.ha, BD.lo, BD.hi);
const NF = qtable(N, BEFORE, AFTER, P1, 1);
const mapFull2 = buildMap(T.hb, T.ha, BD.lo, BD.hi, (p) => cq(NF.ha, p) / cq(NF.hb, p));
const q80 = (g: (x: number) => number) => g(cq(hA, 0.8));
/** 連続にした分布で、g で直した値が th 以上の割合（刻みの中を 10 点に分けて数える）。 */
const overH = (h: Float64Array, g: (x: number) => number, th: number) => { let c = 0; for (let b = 0; b < NB; b++) if (h[b]) { const lo = b === 0 ? 0 : b / 10 - 0.05, w = b === 0 ? 0.05 : 0.1; for (let k = 0; k < 10; k++) if (g(lo + w * (k + 0.5) / 10) >= th) c += h[b] / 10; } return c / nH(h); };
const over = (g: (x: number) => number, th: number) => overH(hA, g, th);
say(`\n## 6. S4（風の強い時間＝上位 20%）の境（4〜10 月の全部の時刻。決まりの S4 ＝ 2.3 m/s は、調整の期間の品質 4 の時刻から決めたもの）`);
say("| | 80% の分位（m/s） | 2.3 m/s 以上の割合（連続にした分布） |\n|---|---|---|");
say(`| 前（15.5 m） | ${f2(cq(T.hb, 0.8))}（${rq(T.hb, 0.8).toFixed(1)}） | ${(100 * overH(T.hb, (x) => x, 2.3)).toFixed(1)}%（刻みのままの値で ≥2.3：${(100 * (1 - share(T.hb, 2.2))).toFixed(1)}%） |`);
say(`| 後・換算なし（58.8 m） | ${f2(cq(hA, 0.8))}（${rq(hA, 0.8).toFixed(1)}） | ${(100 * over((x) => x, 2.3)).toFixed(1)}% |`);
for (const [n, g] of [["後・(a) 分位の対応表（全期間で作る）", mapFull.g], [`後・(b) 一つの割合 ${f3(rAll)}`, (x: number) => x / rAll], ["後・(a′) 気候の分を除く（参考）", mapFull2.g], [`後・(b′) 気候の分を除く ${f3(rAll / rNAll)}（参考）`, (x: number) => x / (rAll / rNAll)]] as [string, (x: number) => number][])
  say(`| ${n} | ${f2(q80(g))} | ${(100 * over(g, 2.3)).toFixed(1)}% |`);

writeFileSync(join(out, "wq_report.md"), L.join("\n") + "\n");
for (const [n, ls] of Object.entries(csvs)) { writeFileSync(join(out, n), ls.join("\n") + "\n"); console.log(`CSV-BEGIN ${n}\n${ls.join("\n")}\nCSV-END ${n}`); }
