// wpe-22 続き（#725、12/3 12:5x の 6）：夜の測りの異常を外す境の案。調整の期間（2020〜2022）の品質 4 の夜の「黒球温度 − 気温」の分布だけから決める。
// 2017 年は境を決めるのに使わず、当てたらどうなるかだけを見る。リポジトリには集計だけを置く（黒球温度の値は置かない）。
import { readdirSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
const arg = (k: string, d: string) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const dataDir = arg("data", "research/black-globe-estimate/data"), out = arg("out", "research/black-globe-estimate/out");
mkdirSync(out, { recursive: true });
type R = { q?: number | null; date: string; n: number; tg: number | null; ta: number | null; alt: number };
const rows = readdirSync(dataDir).filter((f) => /^bg-\d{4}\.json$/.test(f)).flatMap((f) => (JSON.parse(readFileSync(join(dataDir, f), "utf8")) as { rows: R[] }).rows);
const night = rows.filter((r) => r.q === 4 && r.alt <= 0 && r.tg != null && r.ta != null).map((r) => ({ y: +r.date.slice(0, 4), m: +r.date.slice(5, 7), d: r.date, x: r.tg! - r.ta! }));
const L: string[] = []; const say = (s = "") => (L.push(s), console.log(s));
const pct = (xs: number[], p: number) => { const s = [...xs].sort((a, b) => a - b); const r = p * (s.length - 1), i = Math.floor(r); return i + 1 < s.length ? s[i] + (r - i) * (s[i + 1] - s[i]) : s[i]; };
const f2 = (x: number) => (x >= 0 ? "+" : "−") + Math.abs(x).toFixed(2);
const base = night.filter((r) => r.y >= 2020 && r.y <= 2022).map((r) => r.x);
say("# 夜の測りの異常を外す境の案（wpe-22、#725 12/3 12:5x の 6）");
say(`- 材料：2020〜2022 年 4〜10 月の品質 4 の夜（太陽の高さ ≤0、analyze.ts の「夜」と同じ）の「黒球温度 − 気温」、${base.length} 時刻。2017 年は当てるだけ。`);
say("\n## 分布（K）");
const PS = [0.001, 0.005, 0.01, 0.05, 0.25, 0.5, 0.75, 0.95, 0.99, 0.995, 0.999];
say(`| ${PS.map((p) => `${p * 100}%`).join(" | ")} |\n|${PS.map(() => "---").join("|")}|\n| ${PS.map((p) => f2(pct(base, p))).join(" | ")} |`);
say(`- 最小 ${f2(Math.min(...base))}、最大 ${f2(Math.max(...base))}。`);
say("\n月ごと（2020〜2022）：");
say("| 月 | 時刻 | 25% | 50% | 75% | 99% |\n|---|---|---|---|---|---|");
for (let m = 4; m <= 10; m++) { const xs = night.filter((r) => r.y >= 2020 && r.y <= 2022 && r.m === m).map((r) => r.x); if (xs.length) say(`| ${m}月 | ${xs.length} | ${f2(pct(xs, 0.25))} | ${f2(pct(xs, 0.5))} | ${f2(pct(xs, 0.75))} | ${f2(pct(xs, 0.99))} |`); }
const q1 = pct(base, 0.25), q3 = pct(base, 0.75), iqr = q3 - q1, med = pct(base, 0.5);
const mad = 1.4826 * pct(base.map((x) => Math.abs(x - med)), 0.5);
const C: [string, number, number][] = [
  ["(i) 四分位の外へ 3 × 四分位範囲（Tukey の遠い外れ）", q1 - 3 * iqr, q3 + 3 * iqr],
  ["(ii) 真ん中 ± 5 × MAD（正規なら ±5σ）", med - 5 * mad, med + 5 * mad],
  ["(iii) 0.1%〜99.9% の分位", pct(base, 0.001), pct(base, 0.999)],
];
say(`\n## 境の候補（四分位 ${f2(q1)}〜${f2(q3)}、範囲 ${iqr.toFixed(2)}、真ん中 ${f2(med)}、MAD×1.4826 ${mad.toFixed(2)}）`);
say("| 決め方 | 下の境 | 上の境 | 外れる時刻 2020／2021／2022 | 外れる日（3 時刻以上） | 2017 年 5 月（品質 4、64 時刻）| 2017 年 6〜10 月 |\n|---|---|---|---|---|---|---|");
for (const [n, lo, hi] of C) {
  const out = (r: { x: number }) => r.x < lo || r.x > hi;
  const yc = [2020, 2021, 2022].map((y) => night.filter((r) => r.y === y && out(r)).length);
  const days = new Map<string, number>(); for (const r of night) if (r.y >= 2020 && r.y <= 2022 && out(r)) days.set(r.d, (days.get(r.d) ?? 0) + 1);
  const s5 = night.filter((r) => r.y === 2017 && r.m === 5), s6 = night.filter((r) => r.y === 2017 && r.m >= 6);
  say(`| ${n} | ${f2(lo)} | ${f2(hi)} | ${yc.join("／")}（${((100 * yc.reduce((a, x) => a + x, 0)) / base.length).toFixed(2)}%） | ${[...days.values()].filter((c) => c >= 3).length} | ${s5.filter(out).length}／${s5.length} | ${s6.filter(out).length}／${s6.length} |`);
}
writeFileSync(join(out, "nq_report.md"), L.join("\n") + "\n");
