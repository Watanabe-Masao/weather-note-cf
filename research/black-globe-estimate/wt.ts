// wpe-22 続き（#725、12/3 9:42 のメインの追記 7）：換算をアプリの時間帯（shared/dayParts.ts の 朝・昼前・昼過ぎ・夕方・夜のはじめ）ごとに確かめる。
// 黒球温度は使わない（風速だけ）。1 時間の値の入れ方は shared/timeBands.ts の hoursOf（from < n×60 ≤ to）。
// 換算は毎時の風に当ててから、日ごとの時間帯の平均をとる（アプリの時間帯の値は毎時の平均）。
import { readdirSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { dayParts } from "../../shared/dayParts";
import { hoursOf } from "../../shared/timeBands";

const arg = (k: string, d: string) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const dataDir = arg("data", "research/black-globe-estimate/wdata"), out = arg("out", "research/black-globe-estimate/out");
const REPS = Number(arg("boot", "300"));
mkdirSync(out, { recursive: true });
type Hr = [string, number, number | null, string | null];
const K = new Map<string, number>();
for (const f of readdirSync(dataDir).filter((f) => /^wc-s47893-.*\.json$/.test(f))) for (const [d, n, ws] of (JSON.parse(readFileSync(join(dataDir, f), "utf8")) as { rows: Hr[] }).rows) if (ws != null) K.set(`${d}|${n}`, ws);
const L: string[] = [];
const say = (s = "") => (L.push(s), console.log(s));
const csvs: Record<string, string[]> = {};
const csv = (n: string, l: string) => (csvs[n] ??= []).push(l);
let seed = 20261203;
const rnd = () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const f2 = (x: number) => x.toFixed(2), f3 = (x: number) => x.toFixed(3), sg = (x: number) => (x >= 0 ? "+" : "−") + Math.abs(x).toFixed(2);

// ---- 時間帯ごとの時刻（4〜10 月）
const BANDS = [...dayParts("2024-06-01", "47893").map((p) => ({ id: p.id as string, label: p.label as string })), { id: "rest", label: "残りの夜（参考）" }];
type H = { key: string; d: string; y: number; m: number; band: string };
const hours: H[] = [];
for (let y = 2020; y <= 2025; y++) for (let t = Date.parse(`${y}-04-01T00:00:00Z`); t <= Date.parse(`${y}-10-31T00:00:00Z`); t += 86_400_000) {
  const d = new Date(t).toISOString().slice(0, 10);
  const parts = dayParts(d, "47893"), of = new Map<number, string>();
  for (const p of parts) for (const n of hoursOf(p)) of.set(n, p.id);
  for (let n = 1; n <= 24; n++) hours.push({ key: `${d}|${n}`, d, y, m: +d.slice(5, 7), band: of.get(n) ?? "rest" });
}
const NB = 400, bin = (v: number) => Math.min(NB - 1, Math.max(0, Math.round(v * 10)));
function dayHists(f: (h: H) => boolean) {
  const cells = new Map<number, Map<string, Int32Array>>();
  for (const h of hours) { if (!f(h)) continue; const v = K.get(h.key); if (v == null) continue; const c = cells.get(h.m) ?? new Map(); cells.set(h.m, c); const a = c.get(h.d) ?? new Int32Array(NB); c.set(h.d, a); a[bin(v)]++; }
  return [...cells.values()].map((c) => [...c.values()]);
}
const sumH = (cells: Int32Array[][], boot: boolean) => { const t = new Float64Array(NB); for (const days of cells) for (let i = 0; i < days.length; i++) { const a = days[boot ? Math.floor(rnd() * days.length) : i]; for (let b = 0; b < NB; b++) t[b] += a[b]; } return t; };
function cq(h: Float64Array, p: number) { const n = h.reduce((a, x) => a + x, 0), r = p * n; let c = 0; for (let b = 0; b < NB; b++) { if (h[b] > 0 && c + h[b] >= r) { const f = (r - c) / h[b]; return (b === 0 ? 0 : b / 10 - 0.05) + (b === 0 ? 0.05 : 0.1) * f; } c += h[b]; } return (NB - 1) / 10; }
const meanH = (h: Float64Array) => { let s = 0, n = 0; for (let b = 0; b < NB; b++) { s += (h[b] * b) / 10; n += h[b]; } return s / n; };
const nH = (h: Float64Array) => h.reduce((a, x) => a + x, 0);
const pct = (xs: number[], p: number) => { const s = [...xs].sort((a, b) => a - b); const r = p * (s.length - 1), i = Math.floor(r); return i + 1 < s.length ? s[i] + (r - i) * (s[i + 1] - s[i]) : s[i]; };
const P1 = Array.from({ length: 99 }, (_, i) => (i + 1) / 100);
const BEFORE = (h: H) => h.y <= 2022, AFTER = (h: H) => h.y >= 2023;

// 分位の対応表（wq.ts と同じ決まり：弱い端 前の分位 ≥0.5 m/s の最初、強い端 幅の広さ ≤10% の最後）
function table(fb: (h: H) => boolean, fa: (h: H) => boolean, reps: number) {
  const cb = dayHists(fb), ca = dayHists(fa), hb = sumH(cb, false), ha = sumH(ca, false);
  const dr: number[][] = P1.map(() => []);
  for (let r = 0; r < reps; r++) { const b = sumH(cb, true), a = sumH(ca, true); P1.forEach((p, i) => dr[i].push(cq(a, p) / cq(b, p))); }
  const rows = P1.map((p, i) => ({ p, b: cq(hb, p), a: cq(ha, p), r: cq(ha, p) / cq(hb, p), lo: pct(dr[i], 0.025), hi: pct(dr[i], 0.975) }));
  return { hb, ha, rows };
}
function bounds(rows: ReturnType<typeof table>["rows"]) {
  const lo = rows.find((x) => x.b >= 0.5)?.p ?? 0.01;
  const hi = [...rows].reverse().find((x) => (x.hi - x.lo) / x.r <= 0.1 && x.p > lo)?.p ?? lo;
  return { lo, hi };
}
function buildMap(hb: Float64Array, ha: Float64Array, lo: number, hi: number) {
  const xs: number[] = [], ys: number[] = [];
  for (const p of P1) { if (p < lo - 1e-9 || p > hi + 1e-9) continue; const x = cq(ha, p), y = cq(hb, p); if (xs.length && x <= xs[xs.length - 1]) continue; xs.push(x); ys.push(y); }
  const rLo = xs[0] / ys[0], rHi = xs[xs.length - 1] / ys[ys.length - 1];
  return { g: (x: number) => { if (x <= xs[0]) return x / rLo; if (x >= xs[xs.length - 1]) return x / rHi; let i = 1; while (xs[i] < x) i++; const t = (x - xs[i - 1]) / (xs[i] - xs[i - 1]); return ys[i - 1] + t * (ys[i] - ys[i - 1]); }, rLo, rHi, n: xs.length };
}
const monthRatio = (fb: (h: H) => boolean, fa: (h: H) => boolean) => { let A = 0, B = 0; for (let m = 4; m <= 10; m++) { const mm = (f: (h: H) => boolean) => { const xs = hours.filter((h) => h.m === m && f(h) && K.has(h.key)); return xs.reduce((p, h) => p + K.get(h.key)!, 0) / xs.length; }; A += mm(fa); B += mm(fb); } return A / B; };
/** 日ごとの時間帯の平均（毎時に g を当ててから平均）。 */
const dayMeans = (f: (h: H) => boolean, g: (x: number) => number) => { const m = new Map<string, number[]>(); for (const h of hours) { if (!f(h)) continue; const v = K.get(h.key); if (v == null) continue; (m.get(h.d) ?? m.set(h.d, []).get(h.d)!).push(g(v)); } return [...m.values()].map((xs) => xs.reduce((a, x) => a + x, 0) / xs.length); };
const mean = (xs: number[]) => xs.reduce((a, x) => a + x, 0) / xs.length;
const id = (x: number) => x;

say("# アプリの時間帯で確かめる（wpe-22、#725 12/3 9:42 の追記 7）");
say("- 時間帯：`shared/dayParts.ts`（朝・昼前・昼過ぎ・夕方・夜のはじめ。太陽で決まる）。1 時間の値は `hoursOf`（from < n×60 ≤ to）。どの帯にも入らない時刻は「残りの夜（参考）」。");
say("- 前：2020〜2022 年の 4〜10 月。後：2023〜2025 年の 4〜10 月。分位は連続にした分位（wq.ts と同じ）。幅は期間×月の中で日を単位に並べ直す（" + REPS + " 回）。");

// ---- 7-1 時間帯ごとの倍率
say("\n## 7-1. 時間帯ごとの分位の倍率（後 ÷ 前）");
say("| 時間帯 | 時刻 前／後 | 平均の比 | 10% | 50% | 90% | 95% |\n|---|---|---|---|---|---|---|");
csv("wt_band_quantile.csv", "band,n_before,n_after,mean_ratio,p,before,after,ratio,lo,hi");
const full: Record<string, ReturnType<typeof table>> = {};
for (const b of BANDS) {
  const T = (full[b.id] = table((h) => BEFORE(h) && h.band === b.id, (h) => AFTER(h) && h.band === b.id, REPS));
  const mr = monthRatio((h) => BEFORE(h) && h.band === b.id, (h) => AFTER(h) && h.band === b.id);
  const cell = (p: number) => { const x = T.rows.find((r) => Math.abs(r.p - p) < 1e-9)!; csv("wt_band_quantile.csv", [b.id, nH(T.hb), nH(T.ha), f3(mr), p, f3(x.b), f3(x.a), f3(x.r), f3(x.lo), f3(x.hi)].join(",")); return `${f3(x.r)}（${f3(x.lo)}〜${f3(x.hi)}）`; };
  say(`| ${b.label} | ${nH(T.hb)}／${nH(T.ha)} | ${f3(mr)} | ${[0.1, 0.5, 0.9, 0.95].map(cell).join(" | ")} |`);
}
const ALL = table(BEFORE, AFTER, 1);
say(`| 全部の時刻 | ${nH(ALL.hb)}／${nH(ALL.ha)} | ${f3(monthRatio(BEFORE, AFTER))} | ${[0.1, 0.5, 0.9, 0.95].map((p) => f3(ALL.rows.find((r) => Math.abs(r.p - p) < 1e-9)!.r)).join(" | ")} |`);

// ---- 7-2 全部の時間で作った換算を時間帯ごとに当てる（1 年目で作り、2・3 年目で確かめる）
say("\n## 7-2. 全部の時間で作った換算を、時間帯ごとに当てる（2023 年 4〜10 月で作り、2024・2025 年に当てる）");
say("日ごとの時間帯の平均（毎時を換算してから平均）の分布を、前の 3 年の同じ時間帯と比べる。差＝換算した − 前（m/s）。");
const T1 = table(BEFORE, (h) => h.y === 2023, 300), B1 = bounds(T1.rows);
const mapA = buildMap(T1.hb, T1.ha, B1.lo, B1.hi), rB = monthRatio(BEFORE, (h) => h.y === 2023);
say(`- (a) 全部の時間の分位の対応表：境 ${Math.round(B1.lo * 100)}%〜${Math.round(B1.hi * 100)}%（両端の倍率 ${f3(mapA.rLo)}・${f3(mapA.rHi)}）。(b) 一つの割合 ${f3(rB)}。`);
say("| 時間帯 | 形 | 2024 平均／90%／95% の差 | 2025 平均／90%／95% の差 | 物差し（前の年どうし、最大の大きさ） 平均／90%／95% | 決まり |\n|---|---|---|---|---|---|");
csv("wt_band_holdout.csv", "band,form,year,mean_diff,d90,d95");
const verdict: Record<string, Record<string, boolean>> = {};
const yard: Record<string, number[]> = {};
for (const b of BANDS) {
  const ref = dayMeans((h) => BEFORE(h) && h.band === b.id, id);
  const y3 = [2020, 2021, 2022].map((y) => { const a = dayMeans((h) => h.y === y && h.band === b.id, id), o = dayMeans((h) => BEFORE(h) && h.y !== y && h.band === b.id, id); return [mean(a) - mean(o), pct(a, 0.9) - pct(o, 0.9), pct(a, 0.95) - pct(o, 0.95)]; });
  const ym = [0, 1, 2].map((i) => Math.max(...y3.map((r) => Math.abs(r[i]))));
  yard[b.id] = ym;
  // 時間帯ごとの対応表（分けた場合）：1 年目のその時間帯だけで作る
  const Tb = table((h) => BEFORE(h) && h.band === b.id, (h) => h.y === 2023 && h.band === b.id, 200), Bb = bounds(Tb.rows), mapT = buildMap(Tb.hb, Tb.ha, Bb.lo, Bb.hi);
  const forms: [string, (x: number) => number][] = [["なし", id], ["(a) 全部の時間", mapA.g], ["(b) 全部の時間", (x) => x / rB], [`(a) その時間帯だけ（境 ${Math.round(Bb.lo * 100)}〜${Math.round(Bb.hi * 100)}%、節 ${mapT.n}）`, mapT.g]];
  for (const [fn, g] of forms) {
    const ds = [2024, 2025].map((y) => { const c = dayMeans((h) => h.y === y && h.band === b.id, g); const d = [mean(c) - mean(ref), pct(c, 0.9) - pct(ref, 0.9), pct(c, 0.95) - pct(ref, 0.95)]; csv("wt_band_holdout.csv", [b.id, fn, y, ...d.map(f3)].join(",")); return d; });
    // 決まり（結果の前に書いたもの）：両方の年で |平均の差| ≤0.05、|90%・95% の差| ≤ max(0.10, その時間帯の物差しの最大)
    const ok = ds.every((d) => Math.abs(d[0]) <= Math.max(0.05, 2 * ym[0]) && Math.abs(d[1]) <= Math.max(0.1, 2 * ym[1]) && Math.abs(d[2]) <= Math.max(0.1, 2 * ym[2]));
    (verdict[b.id] ??= {})[fn.slice(0, 12)] = ok;
    say(`| ${b.label} | ${fn} | ${ds[0].map(sg).join("／")} | ${ds[1].map(sg).join("／")} | ${ym.map((x) => x.toFixed(2)).join("／")} | ${fn === "なし" ? "" : ok ? "足りる" : "足りない"} |`);
  }
}
say("\n決まり（結果の前に書いたもの）：両方の年で、日ごとの時間帯の平均の |平均の差| ≤ max(0.05, 物差しの平均の最大 ×2)、|90%・95% の差| ≤ max(0.10, 物差しの最大 ×2)（m/s）。分けないと足りない＝全部の時間の (a) が足りない時間帯で、その時間帯だけの (a) が足りて、しかもその時間帯の 50% か 90% の倍率の 95% の幅が全部の時刻の倍率を外す（作り物の一定倍率のデータでは、この 3 つ目がないと誤って「足りない」と出ることがあったため）。");
const sum = (k: string) => BANDS.filter((b) => b.id !== "rest").map((b) => `${b.label} ${verdict[b.id][k] ? "足りる" : "足りない"}`).join("、");
say(`- (a) 全部の時間：${sum("(a) 全部の時間".slice(0, 12))}`);
say(`- (b) 全部の時間：${sum("(b) 全部の時間".slice(0, 12))}`);
const own = (bid: string) => Object.entries(verdict[bid]).find(([k]) => k.startsWith("(a) その時間帯"))?.[1];
const differs = (bid: string) => [0.5, 0.9].some((p) => { const x = full[bid].rows.find((r) => Math.abs(r.p - p) < 1e-9)!, a = ALL.rows.find((r) => Math.abs(r.p - p) < 1e-9)!; return a.r < x.lo || a.r > x.hi; });
for (const b of BANDS) say(`  - ${b.label}：50%・90% の倍率の幅が全部の時刻の倍率を${differs(b.id) ? "外す" : "含む"}`);
const need = BANDS.filter((b) => b.id !== "rest" && !verdict[b.id]["(a) 全部の時間".slice(0, 12)] && own(b.id) && differs(b.id));
say(`- 分けないと足りない時間帯：${need.length ? need.map((b) => b.label).join("、") : "なし"}`);

writeFileSync(join(out, "wt_report.md"), L.join("\n") + "\n");
for (const [n, ls] of Object.entries(csvs)) { writeFileSync(join(out, n), ls.join("\n") + "\n"); console.log(`CSV-BEGIN ${n}\n${ls.join("\n")}\nCSV-END ${n}`); }
