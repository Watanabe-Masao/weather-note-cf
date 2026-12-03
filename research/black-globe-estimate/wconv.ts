// wpe-22 続き（#725、12/3 13:21 の確定）：風の換算の表（wconv.json）を作る。
// 形：(B) 全体の分位の対応表（両端は 下 4%・上 95% で倍率を一定）＋区切りごとの高さ 1 つ。
// 区切り（時計の時刻、気象庁の n 時の値）：朝の移り目 n = 8〜10（7〜10 時）／海風の時間 n = 11〜21（10〜21 時）／夜 n = 22〜24・1〜7（21〜7 時）。
// 材料：高知の時別の表の風速（品質の印がない値）、4〜10 月。前 2020〜2022 年（15.5 m）、後 2023〜2025 年（58.8 m）。黒球温度は使わない。
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { join } from "node:path";
const arg = (k: string, d: string) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const dataDir = arg("data", "research/black-globe-estimate/wdata"), outFile = arg("out", "research/black-globe-estimate/wconv.json");
type Hr = [string, number, number | null, string | null];
const vals: { y: number; n: number; v: number }[] = [];
for (const f of readdirSync(dataDir).filter((f) => /^wc-s47893-.*\.json$/.test(f)))
  for (const [d, n, ws] of (JSON.parse(readFileSync(join(dataDir, f), "utf8")) as { rows: Hr[] }).rows) {
    const m = +d.slice(5, 7), y = +d.slice(0, 4);
    if (ws == null || m < 4 || m > 10 || y < 2020 || y > 2025) continue;
    vals.push({ y, n, v: ws });
  }
export const segOfN = (n: number) => (n >= 8 && n <= 10 ? 0 : n >= 11 && n <= 21 ? 1 : 2);
const NB = 400, bin = (v: number) => Math.min(NB - 1, Math.max(0, Math.round(v * 10)));
const histOf = (f: (x: { y: number; n: number }) => boolean) => { const h = new Float64Array(NB); for (const x of vals) if (f(x)) h[bin(x.v)]++; return h; };
function cq(h: Float64Array, p: number) { let n = 0; for (let b = 0; b < NB; b++) n += h[b]; const r = p * n; let c = 0; for (let b = 0; b < NB; b++) { if (h[b] > 0 && c + h[b] >= r) { const f = (r - c) / h[b]; return (b === 0 ? 0 : b / 10 - 0.05) + (b === 0 ? 0.05 : 0.1) * f; } c += h[b]; } return (NB - 1) / 10; }
const hb = histOf((x) => x.y <= 2022), ha = histOf((x) => x.y >= 2023);
const knots: [number, number][] = [];
for (let i = 4; i <= 95; i++) { const p = i / 100, x = cq(ha, p), y = cq(hb, p); if (knots.length && x <= knots[knots.length - 1][0]) continue; knots.push([+x.toFixed(4), +y.toFixed(4)]); }
const rLo = knots[0][0] / knots[0][1], rHi = knots[knots.length - 1][0] / knots[knots.length - 1][1];
const g = (x: number) => { if (x <= knots[0][0]) return x / rLo; if (x >= knots[knots.length - 1][0]) return x / rHi; let i = 1; while (knots[i][0] < x) i++; const t = (x - knots[i - 1][0]) / (knots[i][0] - knots[i - 1][0]); return knots[i - 1][1] + t * (knots[i][1] - knots[i - 1][1]); };
const c = [0, 1, 2].map((s) => { const b = vals.filter((x) => x.y <= 2022 && segOfN(x.n) === s), a = vals.filter((x) => x.y >= 2023 && segOfN(x.n) === s); return (b.reduce((p, x) => p + x.v, 0) / b.length) / (a.reduce((p, x) => p + g(x.v), 0) / a.length); });
const res = { note: "wpe-22 風の換算 (B)。2023-03-02 より後の毎時の風 x（58.8 m）→ c[区切り] × g(x)（15.5 m 相当）。g は knots の直線つなぎ、両端の外は rLo・rHi で割る。区切り：n=8〜10 → 0、n=11〜21 → 1、ほか → 2。", from: "2023-03-02", rLo: +rLo.toFixed(4), rHi: +rHi.toFixed(4), c: c.map((x) => +x.toFixed(4)), segNames: ["朝の移り目（7〜10時）", "海風の時間（10〜21時）", "夜（21〜7時）"], knots, nBefore: vals.filter((x) => x.y <= 2022).length, nAfter: vals.filter((x) => x.y >= 2023).length };
mkdirSync(dirname(outFile), { recursive: true });
writeFileSync(outFile, JSON.stringify(res, null, 1));
console.log("WCONV-BEGIN\n" + JSON.stringify(res) + "\nWCONV-END");
