// wpe-22 続き（#725、12/3 12:5x のメインのコメント 1〜4）：計算用の区切り（風の振る舞いが変わる所）を決め、
// (A) 区切りごとの分位の対応表 と (B) 全体の対応表＋区切りごとの高さ を、年を 1 つずつ抜いて比べる。画面の時間帯は確かめにだけ使う。
// 黒球温度は使わない（風速だけ）。材料は wcal.ts --fetch の時別の表（高知 s:47893、南国日章 a:1476 の風速・風向）。4〜10 月だけ。
// 決まり（区切りの数・選び方）は、結果の前に「計算用の区切り.md」に書いた。ここはそのとおりに計算する。
import { readdirSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { dayParts } from "../../shared/dayParts";
import { hoursOf } from "../../shared/timeBands";

const arg = (k: string, d: string) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const dataDir = arg("data", "research/black-globe-estimate/wdata"), out = arg("out", "research/black-globe-estimate/out");
const REPS = Number(arg("boot", "200"));
mkdirSync(out, { recursive: true });
type Hr = [string, number, number | null, string | null];
const ser: Record<string, Map<string, { ws: number | null; dir: string | null }>> = {};
for (const f of readdirSync(dataDir).filter((f) => /^wc-.*\.json$/.test(f))) {
  const j = JSON.parse(readFileSync(join(dataDir, f), "utf8")) as { station: string; rows: Hr[] };
  const m = (ser[j.station] ??= new Map());
  for (const [d, n, ws, dir] of j.rows) m.set(`${d}|${n}`, { ws, dir });
}
const K = ser["s:47893"], N = ser["a:1476"];
if (!K || !N) throw new Error("高知か南国日章が無い");
const L: string[] = [];
const say = (s = "") => (L.push(s), console.log(s));
const csvs: Record<string, string[]> = {};
const csv = (n: string, l: string) => (csvs[n] ??= []).push(l);
let seed = 20261203;
const rnd = () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const f2 = (x: number) => x.toFixed(2), f3 = (x: number) => x.toFixed(3), sg = (x: number) => (x >= 0 ? "+" : "−") + Math.abs(x).toFixed(2);
const DIRS = ["北", "北北東", "北東", "東北東", "東", "東南東", "南東", "南南東", "南", "南南西", "南西", "西南西", "西", "西北西", "北西", "北北西"];
const SECT = ["北", "北東", "東", "南東", "南", "南西", "西", "北西", "静穏"];
const sect = (d: string | null | undefined) => { if (!d) return -1; if (d === "静穏") return 8; const i = DIRS.indexOf(d); return i < 0 ? -1 : Math.round(i / 2) % 8; };

// ---- 時刻（4〜10 月）
type H = { key: string; d: string; y: number; m: number; n: number; band: string; nd: number; v: number | null; b: number };
const NB = 400, bin = (v: number) => Math.min(NB - 1, Math.max(0, Math.round(v * 10)));
const hours: H[] = [];
for (let y = 2020; y <= 2025; y++) for (let t = Date.parse(`${y}-04-01T00:00:00Z`); t <= Date.parse(`${y}-10-31T00:00:00Z`); t += 86_400_000) {
  const d = new Date(t).toISOString().slice(0, 10), of = new Map<number, string>();
  for (const p of dayParts(d, "47893")) for (const n of hoursOf(p)) of.set(n, p.id);
  for (let n = 1; n <= 24; n++) { const key = `${d}|${n}`, v = K.get(key)?.ws ?? null; hours.push({ key, d, y, m: +d.slice(5, 7), n, band: of.get(n) ?? "rest", nd: sect(N.get(key)?.dir), v, b: v == null ? -1 : bin(v) }); }
}
const valid = hours.filter((h) => h.v != null);
const BEF = (h: H) => h.y <= 2022;
const AFT = (y?: number) => (h: H) => (y == null ? h.y >= 2023 : h.y === y);
const AFT_EX = (k: number) => (h: H) => h.y >= 2023 && h.y !== k;

// ---- 分位（連続にした分位）と、日を単位に並べ直す
function cq(h: Float64Array, p: number) { let n = 0; for (let b = 0; b < NB; b++) n += h[b]; const r = p * n; let c = 0; for (let b = 0; b < NB; b++) { if (h[b] > 0 && c + h[b] >= r) { const f = (r - c) / h[b]; return (b === 0 ? 0 : b / 10 - 0.05) + (b === 0 ? 0.05 : 0.1) * f; } c += h[b]; } return (NB - 1) / 10; }
const meanH = (h: Float64Array) => { let s = 0, n = 0; for (let b = 0; b < NB; b++) { s += (h[b] * b) / 10; n += h[b]; } return s / n; };
const nH = (h: Float64Array) => { let n = 0; for (let b = 0; b < NB; b++) n += h[b]; return n; };
const pct = (xs: number[], p: number) => { const s = [...xs].sort((a, b) => a - b); const r = p * (s.length - 1), i = Math.floor(r); return i + 1 < s.length ? s[i] + (r - i) * (s[i + 1] - s[i]) : s[i]; };
/** 組ごと・月ごと・日ごとの値（刻みの番号）。 */
function group(f: (h: H) => boolean, cell: (h: H) => number, C: number) {
  const g: Map<number, Map<string, number[]>>[] = Array.from({ length: C }, () => new Map());
  for (const h of valid) { if (!f(h)) continue; const c = cell(h); if (c < 0 || c >= C) continue; const mm = g[c].get(h.m) ?? new Map(); g[c].set(h.m, mm); (mm.get(h.d) ?? mm.set(h.d, []).get(h.d)!).push(h.b); }
  return g.map((mm) => [...mm.values()].map((dd) => [...dd.values()]));
}
function hist(days: number[][][], boot: boolean) { const t = new Float64Array(NB); for (const ds of days) for (let i = 0; i < ds.length; i++) for (const b of ds[boot ? Math.floor(rnd() * ds.length) : i]) t[b]++; return t; }
/** 組ごとの分位の比（後 ÷ 前）と幅、平均の比と、その対数の分散（並べ直し）。 */
function ratios(cell: (h: H) => number, C: number, fb: (h: H) => boolean, fa: (h: H) => boolean, ps: number[], reps: number) {
  const gb = group(fb, cell, C), ga = group(fa, cell, C);
  return gb.map((db, c) => {
    const da = ga[c], hb = hist(db, false), ha = hist(da, false), nb = nH(hb), na = nH(ha);
    if (nb < 30 || na < 30) return null;
    const dr: number[][] = ps.map(() => []), lm: number[] = [];
    for (let r = 0; r < reps; r++) { const b = hist(db, true), a = hist(da, true); ps.forEach((p, i) => dr[i].push(cq(a, p) / cq(b, p))); lm.push(Math.log(meanH(a) / meanH(b))); }
    const mu = lm.reduce((a, x) => a + x, 0) / lm.length;
    return { nb, na, hb, ha, mr: meanH(ha) / meanH(hb), lv: lm.reduce((a, x) => a + (x - mu) ** 2, 0) / (lm.length - 1), q: ps.map((p, i) => ({ p, b: cq(hb, p), a: cq(ha, p), r: cq(ha, p) / cq(hb, p), lo: pct(dr[i], 0.025), hi: pct(dr[i], 0.975) })) };
  });
}
/** 組の違いで説明できる分（平均の比の対数の、重みつき分散 − 並べ直しの分散）。 */
function signal(rs: ReturnType<typeof ratios>) {
  const ok = rs.filter((x): x is NonNullable<typeof x> => x != null);
  const W = ok.reduce((a, x) => a + x.nb + x.na, 0), mu = ok.reduce((a, x) => a + (x.nb + x.na) * Math.log(x.mr), 0) / W;
  const obs = ok.reduce((a, x) => a + (x.nb + x.na) * (Math.log(x.mr) - mu) ** 2, 0) / W, noise = ok.reduce((a, x) => a + (x.nb + x.na) * x.lv, 0) / W;
  return { obs, noise, sig: Math.max(0, obs - noise), cells: ok.length };
}

say("# 計算用の区切りと、換算の作り方の比べ（wpe-22、#725 12/3 12:5x の 1〜4）");
say("- 4〜10 月。前：2020〜2022 年（15.5 m）、後：2023〜2025 年（58.8 m）。高知の時別の表の風速（品質の印がない値）。時刻は気象庁の n 時（n−1〜n 時の終わりの 10 分間の平均、日本時）。");
say("- 分位は連続にした分位。幅は期間×月の中で日を単位に並べ直す（" + REPS + " 回）。風向は**南国日章の風向**（移設で変わらない物差し。高知自身の風向は移設で割合が変わったため）。");

// ================= 1. 材料
const HOUR = (h: H) => h.n - 1; // 0..23（n 時 → n−1 番）
const hlabel = (i: number) => `${i}〜${i + 1}時`;
say("\n## 1. 区切りを決める材料");
say("\n### 1-1. 1 時間ごとの倍率（後 ÷ 前、4〜10 月）");
const RH = ratios(HOUR, 24, BEF, AFT(), [0.5, 0.9], REPS);
say("| 時刻 | 時刻の数 前／後 | 平均の比 | 50%（95%） | 90%（95%） |\n|---|---|---|---|---|");
csv("wz_hour.csv", "hour,season,n_before,n_after,mean_ratio,r50,lo50,hi50,r90,lo90,hi90");
RH.forEach((x, i) => { if (!x) return; csv("wz_hour.csv", [i + 1, "4-10", x.nb, x.na, f3(x.mr), ...x.q.flatMap((q) => [f3(q.r), f3(q.lo), f3(q.hi)])].join(",")); say(`| ${hlabel(i)} | ${x.nb}／${x.na} | ${f3(x.mr)} | ${x.q.map((q) => `${f3(q.r)}（${f3(q.lo)}〜${f3(q.hi)}）`).join(" | ")} |`); });
const SEAS: [string, number[]][] = [["4〜6 月", [4, 5, 6]], ["7〜8 月", [7, 8]], ["9〜10 月", [9, 10]]];
say("\n季節ごとの 1 時間ごとの倍率（50%、（ ）は 95% の幅）：");
say(`| 時刻 | ${SEAS.map((s) => s[0]).join(" | ")} |\n|---|---|---|---|`);
const RS = SEAS.map(([, ms]) => ratios(HOUR, 24, (h) => BEF(h) && ms.includes(h.m), (h) => h.y >= 2023 && ms.includes(h.m), [0.5, 0.9], Math.min(REPS, 100)));
for (let i = 0; i < 24; i++) {
  say(`| ${hlabel(i)} | ${RS.map((rs) => { const x = rs[i]; return x ? `${f3(x.q[0].r)}（${f3(x.q[0].lo)}〜${f3(x.q[0].hi)}）` : "—"; }).join(" | ")} |`);
  RS.forEach((rs, s) => { const x = rs[i]; if (x) csv("wz_hour.csv", [i + 1, SEAS[s][0], x.nb, x.na, f3(x.mr), ...x.q.flatMap((q) => [f3(q.r), f3(q.lo), f3(q.hi)])].join(",")); });
}

say("\n### 1-2. 風向（南国日章の 8 方位と静穏）ごとの倍率");
const DIR = (h: H) => h.nd;
const RD = ratios(DIR, 9, BEF, AFT(), [0.5, 0.9], REPS);
const shareD = (f: (h: H) => boolean, s: number) => { const xs = valid.filter((h) => f(h) && h.nd >= 0); return xs.filter((h) => h.nd === s).length / xs.length; };
say("| 南国日章の風向 | 割合 前→後 | 時刻 前／後 | 平均の比 | 50%（95%） | 90%（95%） |\n|---|---|---|---|---|---|");
csv("wz_dir.csv", "sector,share_before,share_after,n_before,n_after,mean_ratio,r50,lo50,hi50,r90,lo90,hi90");
RD.forEach((x, s) => { if (!x) return; csv("wz_dir.csv", [SECT[s], f3(shareD(BEF, s)), f3(shareD(AFT(), s)), x.nb, x.na, f3(x.mr), ...x.q.flatMap((q) => [f3(q.r), f3(q.lo), f3(q.hi)])].join(",")); say(`| ${SECT[s]} | ${(100 * shareD(BEF, s)).toFixed(1)}%→${(100 * shareD(AFT(), s)).toFixed(1)}% | ${x.nb}／${x.na} | ${f3(x.mr)} | ${x.q.map((q) => `${f3(q.r)}（${f3(q.lo)}〜${f3(q.hi)}）`).join(" | ")} |`); });

say("\n### 1-3. 時刻と風向の、どちらが倍率の違いをよく説明するか");
say("平均の比の対数を組ごとに出し、その重みつきの分散から、並べ直しで見た偶然の分を引いた「説明できる分」を比べる（標準偏差にして、倍率のおよその % の違い）。");
const SG: [string, ReturnType<typeof signal>][] = [];
SG.push(["時刻（24 組）", signal(RH)]);
SG.push(["風向（8 方位、静穏を除く）", signal(RD.slice(0, 8))]);
const RHD = ratios((h) => (h.nd < 0 || h.nd === 8 ? -1 : HOUR(h) * 9 + h.nd), 24 * 9, BEF, AFT(), [0.5], 100);
SG.push(["時刻×風向（192 組のうち前後とも 30 時刻以上、静穏を除く）", signal(RHD)]);
SG.push(["参考：時刻（静穏を除いた時刻だけ）", signal(ratios((h) => (h.nd < 0 || h.nd === 8 ? -1 : HOUR(h)), 24, BEF, AFT(), [0.5], REPS))]);
say("| 分け方 | 組の数 | 組の違いの分散 | 偶然の分 | 説明できる分（%） |\n|---|---|---|---|---|");
for (const [n, s] of SG) say(`| ${n} | ${s.cells} | ${s.obs.toExponential(2)} | ${s.noise.toExponential(2)} | ${(100 * Math.sqrt(s.sig)).toFixed(1)}% |`);
const sigH = SG[0][1].sig, sigD = SG[1][1].sig, sigHD = SG[2][1].sig;
const axis = sigH >= sigD ? "hour" : "dir";
say(`- 決まり（結果の前に書いたもの）：説明できる分の大きい方の軸で区切る → **${axis === "hour" ? "時刻" : "風向"}**。両方の組（時刻×風向）は、片方より説明できる分が多くても、組が多く年を抜くと揺れやすいので、区切りには使わない（数字は参考）。`);

// ================= 2. 区切りの案（輪になった並びを K 個のつながった区切りに分ける）
function segment(l: number[], w: number[], K: number) {
  const Lh = l.length; let best = { cost: Infinity, cuts: [] as number[] };
  for (let s = 0; s < Lh; s++) {
    const idx = Array.from({ length: Lh }, (_, i) => (s + i) % Lh);
    const cost = (a: number, b: number) => { let W = 0, M = 0; for (let i = a; i < b; i++) { W += w[idx[i]]; M += w[idx[i]] * l[idx[i]]; } const mu = M / W; let c = 0; for (let i = a; i < b; i++) c += w[idx[i]] * (l[idx[i]] - mu) ** 2; return c; };
    const D: number[][] = Array.from({ length: K + 1 }, () => Array(Lh + 1).fill(Infinity)), P: number[][] = Array.from({ length: K + 1 }, () => Array(Lh + 1).fill(-1));
    D[0][0] = 0;
    for (let k = 1; k <= K; k++) for (let b = 1; b <= Lh; b++) for (let a = k - 1; a < b; a++) { if (b - a < 2) continue; const v = D[k - 1][a] + cost(a, b); if (v < D[k][b]) { D[k][b] = v; P[k][b] = a; } }
    if (D[K][Lh] < best.cost) { const cuts: number[] = []; let b = Lh; for (let k = K; k >= 1; k--) { const a = P[k][b]; cuts.push(idx[a]); b = a; } best = { cost: D[K][Lh], cuts: cuts.sort((x, y) => x - y) }; }
  }
  return best;
}
const profile = (cell: (h: H) => number, C: number, fa: (h: H) => boolean) => { const rs = ratios(cell, C, BEF, fa, [0.5], 1); return { l: rs.map((x) => (x ? Math.log(x.mr) : 0)), w: rs.map((x) => (x ? x.nb + x.na : 0)) }; };
const C = axis === "hour" ? 24 : 9, CELL = axis === "hour" ? HOUR : DIR;
const lab = (i: number) => (axis === "hour" ? `${i}時` : SECT[i]);
// 風向の軸のときは、静穏（8）を一つの区切りに固定し、8 方位の輪を分ける
const segOf = (cuts: number[]) => (i: number) => { if (axis === "dir" && i === 8) return cuts.length; let s = cuts.length - 1; for (let j = 0; j < cuts.length; j++) if (i >= cuts[j]) s = j; return s; };
const ringLen = axis === "hour" ? 24 : 8;
const cutsFor = (fa: (h: H) => boolean, Kk: number) => { const p = profile(CELL, C, fa); return segment(p.l.slice(0, ringLen), p.w.slice(0, ringLen), Kk).cuts; };
const circDist = (a: number, b: number) => Math.min(Math.abs(a - b), ringLen - Math.abs(a - b));
say("\n## 2. 区切りの案");
say(`- 輪になった ${axis === "hour" ? "24 時間" : "8 方位"}を、平均の比の対数の重みつきの二乗のずれが最も小さくなるように K 個のつながった区切りに分ける（どの区切りも 2 つ以上の${axis === "hour" ? "時刻" : "方位"}）。${axis === "dir" ? "静穏は別の 1 つの区切り。" : ""}`);
say("- 決まり：K ＝ 2〜6 のうち、後の年を 1 つずつ抜いた 3 回のどれでも、境がすべて全期間の境から ±1 以内に収まり、区切りの倍率の大小の順が変わらない、いちばん大きい K。");
say("| K | 全期間の境 | 年を抜いた 3 回の境 | 揺れない | 区切りごとの平均の比 |\n|---|---|---|---|---|");
let KSEL = 2, CUTS: number[] = [];
const segRatio = (cuts: number[], fa: (h: H) => boolean) => { const so = segOf(cuts), nseg = cuts.length + (axis === "dir" ? 1 : 0); const rs = ratios((h) => { const c = CELL(h); return c < 0 ? -1 : so(c); }, nseg, BEF, fa, [0.5], 1); return rs.map((x) => (x ? x.mr : NaN)); };
for (let Kk = 2; Kk <= 6; Kk++) {
  const full = cutsFor(AFT(), Kk), folds = [2023, 2024, 2025].map((k) => cutsFor(AFT_EX(k), Kk));
  const near = folds.every((fc) => fc.length === full.length && full.every((c) => fc.some((x) => circDist(x, c) <= 1)));
  const order = (cuts: number[], fa: (h: H) => boolean) => { const r = segRatio(cuts, fa); return r.map((_, i) => i).sort((a, b) => r[a] - r[b]).join(""); };
  const ordOk = near && folds.every((fc, i) => { const mapped = full.map((c) => fc.reduce((b, x) => (circDist(x, c) < circDist(b, c) ? x : b), fc[0])).sort((a, b) => a - b); return order(mapped, AFT_EX([2023, 2024, 2025][i])) === order(full, AFT()); });
  const ok = near && ordOk;
  if (ok) { KSEL = Kk; CUTS = full; }
  say(`| ${Kk} | ${full.map(lab).join("・")} | ${folds.map((f) => f.map(lab).join("・")).join("／")} | ${ok ? "はい" : "いいえ"} | ${segRatio(full, AFT()).map(f3).join("・")} |`);
}
if (!CUTS.length) { CUTS = cutsFor(AFT(), 2); KSEL = 2; say("- どの K も揺れたので、K ＝ 2 を仮に使う。"); }
const SEGOF = segOf(CUTS), NSEG = CUTS.length + (axis === "dir" ? 1 : 0);
const segName = (s: number) => { if (axis === "dir" && s === CUTS.length) return "静穏"; const a = CUTS[s], b = CUTS[(s + 1) % CUTS.length]; return axis === "hour" ? `${a}〜${b}時` : `${SECT[a]}〜${SECT[(b + 7) % 8]}`; };
const SEG = (h: H) => { const c = CELL(h); return c < 0 ? -1 : SEGOF(c); };
say(`- 案：**K ＝ ${KSEL}**、区切りは ${Array.from({ length: NSEG }, (_, s) => segName(s)).join("／")}。`);

// ================= 3. (A) と (B)
const P1 = Array.from({ length: 99 }, (_, i) => (i + 1) / 100);
function table(fb: (h: H) => boolean, fa: (h: H) => boolean, reps: number) {
  const db = group(fb, () => 0, 1)[0], da = group(fa, () => 0, 1)[0], hb = hist(db, false), ha = hist(da, false);
  const dr: number[][] = P1.map(() => []);
  for (let r = 0; r < reps; r++) { const b = hist(db, true), a = hist(da, true); P1.forEach((p, i) => dr[i].push(cq(a, p) / cq(b, p))); }
  return { hb, ha, rows: P1.map((p, i) => ({ p, b: cq(hb, p), a: cq(ha, p), r: cq(ha, p) / cq(hb, p), lo: pct(dr[i], 0.025), hi: pct(dr[i], 0.975) })) };
}
function bounds(rows: ReturnType<typeof table>["rows"]) { const lo = rows.find((x) => x.b >= 0.5)?.p ?? 0.01; const hi = [...rows].reverse().find((x) => (x.hi - x.lo) / x.r <= 0.1 && x.p > lo)?.p ?? lo; return { lo, hi }; }
function buildMap(T: ReturnType<typeof table>) {
  const { lo, hi } = bounds(T.rows), xs: number[] = [], ys: number[] = [];
  for (const x of T.rows) { if (x.p < lo - 1e-9 || x.p > hi + 1e-9) continue; if (xs.length && x.a <= xs[xs.length - 1]) continue; xs.push(x.a); ys.push(x.b); }
  const rLo = xs[0] / ys[0], rHi = xs[xs.length - 1] / ys[ys.length - 1];
  const g = (x: number) => { if (x <= xs[0]) return x / rLo; if (x >= xs[xs.length - 1]) return x / rHi; let i = 1; while (xs[i] < x) i++; const t = (x - xs[i - 1]) / (xs[i] - xs[i - 1]); return ys[i - 1] + t * (ys[i] - ys[i - 1]); };
  return { g, lo, hi, n: xs.length, rLo, rHi };
}
type Conv = (h: H) => number;
function buildA(fa: (h: H) => boolean) { const maps = Array.from({ length: NSEG }, (_, s) => buildMap(table((h) => BEF(h) && SEG(h) === s, (h) => fa(h) && SEG(h) === s, REPS))); return { conv: ((h: H) => maps[SEG(h)].g(h.v!)) as Conv, maps, nums: maps.reduce((a, m) => a + m.n, 0) }; }
function buildB(fa: (h: H) => boolean) {
  const m = buildMap(table(BEF, fa, REPS));
  const c = Array.from({ length: NSEG }, (_, s) => { const b = valid.filter((h) => BEF(h) && SEG(h) === s), a = valid.filter((h) => fa(h) && SEG(h) === s); return (b.reduce((p, h) => p + h.v!, 0) / b.length) / (a.reduce((p, h) => p + m.g(h.v!), 0) / a.length); });
  return { conv: ((h: H) => c[SEG(h)] * m.g(h.v!)) as Conv, map: m, c, nums: m.n + NSEG };
}
const bHist = (f: (h: H) => boolean) => { const t = new Float64Array(NB); for (const h of valid) if (f(h)) t[h.b]++; return t; };
/** 換算した毎時の値の分布（刻みの中は一様に広げて、10 点で読む）と、前の分布の差。 */
function diffs(f: (h: H) => boolean, k: number, conv: Conv) {
  const xs: number[] = [];
  for (const h of valid) { if (!(h.y === k && f(h))) continue; const lo = h.b === 0 ? 0 : h.b / 10 - 0.05, w = h.b === 0 ? 0.05 : 0.1; for (let j = 0; j < 10; j++) xs.push(conv({ ...h, v: lo + (w * (j + 0.5)) / 10 })); }
  const hb = bHist((h) => BEF(h) && f(h));
  return { md: xs.reduce((a, x) => a + x, 0) / xs.length - meanH(hb), d90: pct(xs, 0.9) - cq(hb, 0.9), d95: pct(xs, 0.95) - cq(hb, 0.95) };
}
say("\n## 3. (A) 区切りごとの対応表 と (B) 全体の対応表＋区切りごとの高さ（年を 1 つずつ抜いて作り、抜いた年に当てる）");
const FOLDS = [2023, 2024, 2025];
const res: Record<"A" | "B", { k: number; s: number; md: number; d90: number; d95: number }[]> = { A: [], B: [] };
const built: Record<number, { A: ReturnType<typeof buildA>; B: ReturnType<typeof buildB> }> = {};
csv("wz_ab.csv", "form,fold,segment,mean_diff,d90,d95");
for (const k of FOLDS) {
  const A = buildA(AFT_EX(k)), B = buildB(AFT_EX(k));
  built[k] = { A, B };
  say(`- ${k} 年を抜いた回：(A) 境 ${A.maps.map((m) => `${Math.round(m.lo * 100)}〜${Math.round(m.hi * 100)}%`).join("・")}（決める数 ${A.nums}）。(B) 全体の境 ${Math.round(B.map.lo * 100)}〜${Math.round(B.map.hi * 100)}%、高さ ${B.c.map(f3).join("・")}（決める数 ${B.nums}）。`);
  for (const [form, conv] of [["A", A.conv], ["B", B.conv]] as ["A" | "B", Conv][]) for (let s = 0; s < NSEG; s++) { const d = diffs((h) => SEG(h) === s, k, conv); res[form].push({ k, s, ...d }); csv("wz_ab.csv", [form, k, segName(s), f3(d.md), f3(d.d90), f3(d.d95)].join(",")); }
}
say("\n抜いた年の換算した分布 − 前の分布（3 回の平均。（ ）は 3 回の幅）：");
say("| 区切り | (A) 平均の差 | (A) 90%／95% の差 | (B) 平均の差 | (B) 90%／95% の差 |\n|---|---|---|---|---|");
const avg = (xs: number[]) => xs.reduce((a, x) => a + x, 0) / xs.length;
const rng = (xs: number[]) => `${sg(Math.min(...xs))}〜${sg(Math.max(...xs))}`;
for (let s = 0; s < NSEG; s++) {
  const a = res.A.filter((r) => r.s === s), b = res.B.filter((r) => r.s === s);
  say(`| ${segName(s)} | ${sg(avg(a.map((r) => r.md)))}（${rng(a.map((r) => r.md))}） | ${sg(avg(a.map((r) => r.d90)))}／${sg(avg(a.map((r) => r.d95)))} | ${sg(avg(b.map((r) => r.md)))}（${rng(b.map((r) => r.md))}） | ${sg(avg(b.map((r) => r.d90)))}／${sg(avg(b.map((r) => r.d95)))} |`);
}
// 物差し：前の各年 − 残りの 2 年（同じ区切り）
say("\n物差し（前の各年 − 残りの 2 年、区切りごとの最大の大きさ）：" + Array.from({ length: NSEG }, (_, s) => {
  const ys = [2020, 2021, 2022].map((y) => { const a = bHist((h) => h.y === y && SEG(h) === s), b = bHist((h) => BEF(h) && h.y !== y && SEG(h) === s); return [meanH(a) - meanH(b), cq(a, 0.9) - cq(b, 0.9), cq(a, 0.95) - cq(b, 0.95)]; });
  return `${segName(s)} ${[0, 1, 2].map((i) => Math.max(...ys.map((r) => Math.abs(r[i]))).toFixed(2)).join("／")}`;
}).join("、"));
// 決まり
const meanOk = (f: "A" | "B") => Array.from({ length: NSEG }, (_, s) => Math.abs(avg(res[f].filter((r) => r.s === s).map((r) => r.md)))).every((x) => x <= 0.05);
const Sv = (f: "A" | "B") => avg(res[f].map((r) => Math.max(Math.abs(r.d90), Math.abs(r.d95))));
let pick: "A" | "B";
if (meanOk("A") && meanOk("B")) pick = Sv("A") < Sv("B") - 0.05 ? "A" : "B";
else if (meanOk("A") !== meanOk("B")) pick = meanOk("A") ? "A" : "B";
else { const mx = (f: "A" | "B") => Math.max(...Array.from({ length: NSEG }, (_, s) => Math.abs(avg(res[f].filter((r) => r.s === s).map((r) => r.md))))); pick = mx("A") < mx("B") ? "A" : "B"; }
say(`\n決まり（結果の前に書いたもの）：平均の差（3 回の平均）がどの区切りでも ±0.05 以内 → (A) ${meanOk("A") ? "はい" : "いいえ"}・(B) ${meanOk("B") ? "はい" : "いいえ"}。S（90・95% の差の大きい方の平均）→ (A) ${f3(Sv("A"))}・(B) ${f3(Sv("B"))} m/s。S の差が 0.05 未満なら決める数の少ない (B)。→ **(${pick})**`);

// ================= 4. 画面の時間帯で確かめる
say("\n## 4. 画面の時間帯で確かめる（選んだ (" + pick + ") を毎時に当て、日ごとの時間帯の平均をとる。区切りを作るのには使っていない）");
const BANDS = [...dayParts("2024-06-01", "47893").map((p) => ({ id: p.id as string, label: p.label as string })), { id: "rest", label: "残りの夜（参考）" }];
const dayMeans = (f: (h: H) => boolean, conv: Conv) => { const m = new Map<string, number[]>(); for (const h of valid) { if (!f(h)) continue; (m.get(h.d) ?? m.set(h.d, []).get(h.d)!).push(conv(h)); } return [...m.values()].map((xs) => avg(xs)); };
const raw: Conv = (h) => h.v!;
// 比べ：全部の時間で一つの対応表（12/3 9:4x の (a)）
const single = (fa: (h: H) => boolean) => { const m = buildMap(table(BEF, fa, REPS)); return ((h: H) => m.g(h.v!)) as Conv; };
say("| 時間帯 | 形 | 平均の差（3 回） | 90% の差 | 95% の差 | 物差し 平均／90%／95% |\n|---|---|---|---|---|---|");
csv("wz_bands.csv", "band,form,fold,mean_diff,d90,d95");
const singles = Object.fromEntries(FOLDS.map((k) => [k, single(AFT_EX(k))]));
for (const b of BANDS) {
  const ref = dayMeans((h) => BEF(h) && h.band === b.id, raw);
  const yd = [2020, 2021, 2022].map((y) => { const a = dayMeans((h) => h.y === y && h.band === b.id, raw), o = dayMeans((h) => BEF(h) && h.y !== y && h.band === b.id, raw); return [avg(a) - avg(o), pct(a, 0.9) - pct(o, 0.9), pct(a, 0.95) - pct(o, 0.95)]; });
  const ym = [0, 1, 2].map((i) => Math.max(...yd.map((r) => Math.abs(r[i]))).toFixed(2)).join("／");
  for (const [fn, get] of [[`(${pick}) 選んだ形`, (k: number) => built[k][pick].conv], ["全部の時間で一つの表（参考）", (k: number) => singles[k]]] as [string, (k: number) => Conv][]) {
    const ds = FOLDS.map((k) => { const c = dayMeans((h) => h.y === k && h.band === b.id, get(k)); const d = [avg(c) - avg(ref), pct(c, 0.9) - pct(ref, 0.9), pct(c, 0.95) - pct(ref, 0.95)]; csv("wz_bands.csv", [b.id, fn, k, ...d.map(f3)].join(",")); return d; });
    say(`| ${b.label} | ${fn} | ${sg(avg(ds.map((d) => d[0])))}（${rng(ds.map((d) => d[0]))}） | ${sg(avg(ds.map((d) => d[1])))} | ${sg(avg(ds.map((d) => d[2])))} | ${ym} |`);
  }
}

writeFileSync(join(out, "wz_report.md"), L.join("\n") + "\n");
for (const [n, ls] of Object.entries(csvs)) { writeFileSync(join(out, n), ls.join("\n") + "\n"); console.log(`CSV-BEGIN ${n}\n${ls.join("\n")}\nCSV-END ${n}`); }
