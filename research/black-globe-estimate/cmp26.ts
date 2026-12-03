// wpe-22 続き（#725、12/3 17:25）：2026 年 4〜10 月で、今の式（C0）と候補式 R3 を同じ時刻で 1 回だけ比べる。
// 採用の条件は「式の手直し_試作と2026年の確かめの決まり.md」の A〜D（2026 年を開く前にコミット）。参考の 95% の幅は合否に使わない。
// 入力：analyze.ts --eval --dump の毎時の誤差（C0・R3、一時ファイル）と、両方の report.md（9 項目の合否）。出力は集計だけ。
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
const arg = (k: string, d: string) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const out = arg("out", "research/black-globe-estimate/out"); mkdirSync(out, { recursive: true });
const P = JSON.parse(readFileSync(arg("params", "research/black-globe-estimate/params.json"), "utf8")) as { s3: number; s4: number };
type D = { date: string; n: number; ta: number; rh: number; ws: number; rad: number; alt: number; sun: number | null; e: number; dg: number; m: number };
const c0 = JSON.parse(readFileSync(arg("c0", "/tmp/dump_c0.json"), "utf8")) as D[], r3 = JSON.parse(readFileSync(arg("r3", "/tmp/dump_r3.json"), "utf8")) as D[];
const k = (r: D) => `${r.date}|${r.n}`, m3 = new Map(r3.map((r) => [k(r), r]));
const rows = c0.filter((r) => m3.has(k(r))).map((r) => ({ ...r, e3: m3.get(k(r))!.e, m3: m3.get(k(r))!.m }));
if (rows.some((r) => !r.date.startsWith("2026"))) throw new Error("2026 年の時刻だけを比べる");
const L: string[] = []; const say = (s = "") => (L.push(s), console.log(s));
const csv: string[] = ["group,n,c0_mae,c0_bias,r3_mae,r3_bias,d_mae,d_mae_lo,d_mae_hi,d_absbias,d_absbias_lo,d_absbias_hi"];
type X = (typeof rows)[number];
const day = (r: X) => r.alt > 0;
const G: [string, (r: X) => boolean][] = [
  ["全体", () => true], ["晴れの昼（日照 ≥0.8）", (r) => day(r) && (r.sun ?? 0) >= 0.8], ["夜", (r) => !day(r)],
  ["S1 太陽の低い昼", (r) => day(r) && r.alt < 34], ["S2 4月と10月", (r) => ["04", "10"].includes(r.date.slice(5, 7))], [`S3 気温 ≤${P.s3}`, (r) => r.ta <= P.s3], [`S4 風 ≥${P.s4}`, (r) => r.ws >= P.s4],
  ["太陽の高さ ≥55°", (r) => day(r) && r.alt >= 55], ["曇りの昼（日照 0）", (r) => day(r) && (r.sun ?? 0) === 0], ["弱い風の昼（<0.7 m/s）", (r) => day(r) && r.ws < 0.7],
];
// 日を単位にした並べ直し（2,000 回、種は固定）。組ごと・日ごとの足し合わせを先に作る。
let seed = 20261203;
const rnd = () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const pct = (xs: number[], p: number) => { const s = xs.filter(Number.isFinite).sort((a, b) => a - b); if (!s.length) return NaN; const r = p * (s.length - 1), i = Math.floor(r); return i + 1 < s.length ? s[i] + (r - i) * (s[i + 1] - s[i]) : s[i]; };
const NG = G.length, byDay = new Map<string, Float64Array>();
for (const r of rows) { let a = byDay.get(r.date); if (!a) { a = new Float64Array(NG * 5); byDay.set(r.date, a); } G.forEach(([, f], g) => { if (f(r)) { const o = g * 5; a![o]++; a![o + 1] += Math.abs(r.e); a![o + 2] += r.e; a![o + 3] += Math.abs(r.e3); a![o + 4] += r.e3; } }); }
const days = [...byDay.values()];
const sums = (pick: () => Float64Array, n: number) => { const t = new Float64Array(NG * 5); for (let i = 0; i < n; i++) { const a = pick(); for (let j = 0; j < t.length; j++) t[j] += a[j]; } return t; };
const statOf = (t: Float64Array, g: number) => { const o = g * 5, n = t[o]; return { n, mae0: t[o + 1] / n, b0: t[o + 2] / n, mae3: t[o + 3] / n, b3: t[o + 4] / n }; };
let ii = 0; const P0 = sums(() => days[ii++], days.length);
const draws: { dm: number[]; db: number[] }[] = G.map(() => ({ dm: [], db: [] })), dJ: number[] = [];
for (let rep = 0; rep < 2000; rep++) {
  const t = sums(() => days[Math.floor(rnd() * days.length)], days.length);
  let j0 = 0, j3 = 0, nj = 0;
  G.forEach((_, g) => { const s = statOf(t, g); if (s.n > 0) { draws[g].dm.push(s.mae3 - s.mae0); draws[g].db.push(Math.abs(s.b3) - Math.abs(s.b0)); j0 += s.mae0; j3 += s.mae3; nj++; } });
  dJ.push((j3 - j0) / nj);
}
const sg = (x: number) => (x >= 0 ? "+" : "−") + Math.abs(x).toFixed(2), f3 = (x: number) => (x >= 0 ? "+" : "−") + Math.abs(x).toFixed(3);
say("# 2026 年 4〜10 月：今の式（C0）と候補式 R3 の比べ（1 回だけ）");
say(`- 同じ時刻：${rows.length}（2026 年、品質 4、夜の異常の決まり・風の換算は評価と同じ）。参考の 95% の幅は日を単位に 2,000 回（合否には使わない）。`);
say("\n| 組（時刻） | 今の式 MAE／偏り | R3 MAE／偏り | MAE の差 R3 − 今（95%） | 偏りの大きさの差（95%） |\n|---|---|---|---|---|");
const S = G.map((_, g) => statOf(P0, g));
G.forEach(([name], g) => {
  const s = S[g], dm = s.mae3 - s.mae0, db = Math.abs(s.b3) - Math.abs(s.b0);
  csv.push([name, s.n, s.mae0.toFixed(3), s.b0.toFixed(3), s.mae3.toFixed(3), s.b3.toFixed(3), dm.toFixed(3), pct(draws[g].dm, 0.025).toFixed(3), pct(draws[g].dm, 0.975).toFixed(3), db.toFixed(3), pct(draws[g].db, 0.025).toFixed(3), pct(draws[g].db, 0.975).toFixed(3)].join(","));
  say(`| ${name}（${s.n}） | ${s.mae0.toFixed(2)}／${sg(s.b0)} | ${s.mae3.toFixed(2)}／${sg(s.b3)} | ${f3(dm)}（${f3(pct(draws[g].dm, 0.025))}〜${f3(pct(draws[g].dm, 0.975))}） | ${f3(db)}（${f3(pct(draws[g].db, 0.025))}〜${f3(pct(draws[g].db, 0.975))}） |`);
});
const valid = S.filter((s) => s.n > 0), J0 = valid.reduce((a, s) => a + s.mae0, 0) / valid.length, J3 = valid.reduce((a, s) => a + s.mae3, 0) / valid.length;
// 風の効きのずれ（出すだけ）
const ols = (rs: X[], x: (r: X) => number, y: (r: X) => number) => { let n = 0, sx = 0, sy = 0, sxx = 0, sxy = 0; for (const r of rs) { const a = x(r), b = y(r); n++; sx += a; sy += b; sxx += a * a; sxy += a * b; } const vx = sxx - (sx * sx) / n; return vx > 1e-6 * n ? (sxy - (sx * sy) / n) / vx : NaN; };
const gap = (mf: (r: X) => number, f: (r: X) => boolean) => { const s = rows.filter((r) => day(r) && f(r)); return ols(s, (r) => r.ws, mf) - ols(s, (r) => r.ws, (r) => r.dg); };
say(`\n- J（10 の組の MAE の平均）：今の式 ${J0.toFixed(4)}、R3 ${J3.toFixed(4)}、差 ${(J3 - J0).toFixed(4)}（95% ${f3(pct(dJ, 0.025))}〜${f3(pct(dJ, 0.975))}）`);
say(`- 風の効きのずれ（式 − 実測、K/(m/s)）日射 <600・≥600：今の式 ${sg(gap((r) => r.m, (r) => r.rad < 600))}・${sg(gap((r) => r.m, (r) => r.rad >= 600))}、R3 ${sg(gap((r) => r.m3, (r) => r.rad < 600))}・${sg(gap((r) => r.m3, (r) => r.rad >= 600))}`);
// ---- 採用の条件 A〜D
const pass = (f: string) => { const t = readFileSync(f, "utf8"); const m = t.match(/## まとめ：(合格|不合格)（(\d+)\/(\d+) の線を満たす）/); return m ? { ok: m[1] === "合格", n: +m[2], of: +m[3] } : { ok: false, n: 0, of: 9 }; };
const pc0 = pass(arg("rep-c0", "/tmp/o_c0/report.md")), pr3 = pass(arg("rep-r3", "/tmp/o_r3/report.md"));
const hs = S[7], cl = S[1], al = S[0], ni = S[2];
const A = pr3.ok, B = Math.abs(hs.b0) - Math.abs(hs.b3) >= 0.3 && hs.mae3 < hs.mae0, C = J0 - J3 >= 0.01;
const D = al.mae3 - al.mae0 <= 0.02 && cl.mae3 - cl.mae0 <= 0.05 && Math.abs(cl.b3) <= 1.0 && ni.mae3 - ni.mae0 <= 0.02;
say("\n## 採用の条件（A〜D、2026 年を開く前にコミット）");
say(`- A 9 項目の合格：R3 ${pr3.n}/${pr3.of}（今の式 ${pc0.n}/${pc0.of}）→ ${A ? "満たす" : "満たさない"}`);
say(`- B 太陽の高さ ≥55°：偏りの大きさ ${Math.abs(hs.b0).toFixed(2)} → ${Math.abs(hs.b3).toFixed(2)}（${(Math.abs(hs.b0) - Math.abs(hs.b3)).toFixed(2)} K 小さい、線 0.3）、MAE ${hs.mae0.toFixed(2)} → ${hs.mae3.toFixed(2)} → ${B ? "満たす" : "満たさない"}`);
// 12/3 18:48：判定に使う数は、判定と同じ精度で出す（丸めて線をまたいで見えないように）。
say(`- C J：${J0.toFixed(4)} → ${J3.toFixed(4)}（${(J0 - J3).toFixed(4)} K 小さい、線 0.01。判定は丸める前の値）→ ${C ? "満たす" : "満たさない"}`);
say(`- D 悪くなる幅（判定は丸める前の値）：全体 ${f3(al.mae3 - al.mae0)}（線 +0.02）、晴れの昼 ${f3(cl.mae3 - cl.mae0)}（線 +0.05、偏り ${sg(cl.b3)}、線 ±1.0）、夜 ${f3(ni.mae3 - ni.mae0)}（線 +0.02）→ ${D ? "満たす" : "満たさない"}`);
say(`- 晴れの昼（参考）：今の式 MAE ${cl.mae0.toFixed(2)}・偏り ${sg(cl.b0)}、R3 MAE ${cl.mae3.toFixed(2)}・偏り ${sg(cl.b3)}`);
say(`\n## 採用：**${A && B && C && D ? "R3" : "今の式（C0）"}**（${[A, B, C, D].map((x, i) => `${"ABCD"[i]} ${x ? "○" : "×"}`).join("・")}）`);
writeFileSync(join(out, "cmp26_report.md"), L.join("\n") + "\n");
writeFileSync(join(out, "cmp26.csv"), csv.join("\n") + "\n");
console.log(`CSV-BEGIN cmp26.csv\n${csv.join("\n")}\nCSV-END cmp26.csv`);
