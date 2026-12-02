// wpe-17 段階5：評価の期間の結果を、調整の期間と、評価の決まり（C1〜C4）に照らす。
// analyze.ts の出力（調整：--adjust のフォルダ、評価：--eval のフォルダ）の CSV だけを読む。定義は main の PATTERNS（版は report に出す）。
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { PATTERNS } from "../../shared/wpe/patterns";

const arg = (k: string) => {
  const i = process.argv.indexOf(`--${k}`);
  if (i < 0) throw new Error(`--${k} が要る`);
  return process.argv[i + 1];
};
const A = arg("adjust"), E = arg("eval"), OUT = arg("out");
const read = (d: string, f: string) => {
  const [h, ...rows] = readFileSync(join(d, f), "utf8").trim().split("\n").map((l) => l.split(","));
  return rows.map((r) => Object.fromEntries(h.map((k, i) => [k, r[i]])));
};
const TYPES = ["burst", "steady", "intermittent", "intensifying"];
const L: string[] = [];
const say = (s = "") => L.push(s);
const pct = (x: number) => `${(100 * x).toFixed(1)}%`;
say("# wpe-17 段階5 評価の結果（C1〜C4）");
say(`- 定義：${PATTERNS.filter((d) => d.var === "hour.rain").map((d) => `${d.id}@${d.version}`).join("、")}`);

// C1・C1'
const ra = read(A, "rates.csv"), re = read(E, "rates.csv");
const allA = ra.find((r) => r.group === "全体")!, allE = re.find((r) => r.group === "全体")!;
const yrA = ra.filter((r) => r.group === "年"), yrE = re.filter((r) => r.group === "年");
say("\n## C1（評価の3年をまとめた割合が、調整の ±30%）と C1'（参考：年ごとが調整の7年の幅の中）");
say("| 型 | 調整 | 評価 | 比 | C1 | 調整の年の幅 | 評価の年ごと | C1'（参考） |");
say("|---|---|---|---|---|---|---|---|");
const verdict: Record<string, boolean> = {};
let c1all = true;
for (const t of TYPES) {
  const a = +allA[`${t}_match`] / +allA.rain_days, e = +allE[`${t}_match`] / +allE.rain_days;
  const ok = Math.abs(e / a - 1) <= 0.3;
  c1all &&= ok;
  const ys = yrA.map((r) => +r[`${t}_match`] / +r.rain_days);
  const lo = Math.min(...ys), hi = Math.max(...ys);
  const ye = yrE.map((r) => ({ y: r.key, v: +r[`${t}_match`] / +r.rain_days }));
  say(`| ${t} | ${pct(a)}（${allA[`${t}_match`]}/${allA.rain_days}） | ${pct(e)}（${allE[`${t}_match`]}/${allE.rain_days}） | ${(e / a).toFixed(2)} | ${ok ? "合格" : "不合格"} | ${pct(lo)}〜${pct(hi)} | ${ye.map((x) => `${x.y} ${pct(x.v)}`).join("・")} | ${ye.filter((x) => x.v >= lo && x.v <= hi).length}/${ye.length} が幅の中 |`);
}
verdict.C1 = c1all;

// C2（評価の期間の感度）
say("\n## C2（評価の期間で、仮の値の前後の変わりが段ごとの変わりの中央値の 2倍以内）");
const se = read(E, "sensitivity.csv");
const GR = [["gap", "intermittent", 3], ["conc", "burst", 0.7], ["steady", "steady", 6], ["late", "intensifying", 0.4]] as const;
let c2all = true;
for (const [k, t, b] of GR) {
  const rows = se.filter((r) => r.param === k);
  const rates = rows.map((r) => +r[`${t}_match`] / +r.rain_days);
  const steps = rates.slice(1).map((x, i) => Math.abs(x - rates[i]));
  const med = [...steps].sort((p, q) => p - q)[Math.floor(steps.length / 2)];
  const bi = rows.findIndex((r) => +r.value === b);
  const around = [steps[bi - 1], steps[bi]].filter((x) => x !== undefined);
  const ratios = around.map((x) => (med ? x / med : 0));
  const ok = ratios.every((x) => x <= 2);
  c2all &&= ok;
  say(`- ${k}（${t}）：割合 ${rates.map(pct).join("・")}。前後 ÷ 中央値 ${ratios.map((x) => x.toFixed(2)).join("・")} → ${ok ? "合格" : "不合格"}`);
}
verdict.C2 = c2all;

// C3（自動の期間、切れ目 3時間）
say("\n## C3（天気概況との一致。評価の期間は全部が自動）");
const ce = read(E, "c3.csv").filter((r) => +r.gap === 3);
const n = (k: string) => ce.reduce((s, r) => s + +r[k], 0);
const tk2 = n("tokidoki2_intermittent_match") / n("tokidoki2_units"), ic = n("ichiji_intermittent_no") / n("ichiji_units"), tk = n("tokidoki_intermittent_match") / n("tokidoki_units");
const c3a = tk2 >= 0.6, c3b = ic >= 0.8;
say(`- 時々雨（0.5mm 以上が2時間以上）で断続：${n("tokidoki2_intermittent_match")}/${n("tokidoki2_units")}（${pct(tk2)}）→ ${c3a ? "合格" : "不合格"}（≥60%）`);
say(`- 一時雨で断続でない：${n("ichiji_intermittent_no")}/${n("ichiji_units")}（${pct(ic)}）→ ${c3b ? "合格" : "不合格"}（≥80%）`);
say(`- 参考（決め直す前の数え方）：時々雨（全部）で断続 ${n("tokidoki_intermittent_match")}/${n("tokidoki_units")}（${pct(tk)}）`);
verdict.C3 = c3a && c3b;

// C4
say("\n## C4（カバレッジを満たすのに不明 ≤5%）");
let c4all = true;
for (const t of TYPES) {
  const u = +allE[`${t}_unknown_cov_ok`] / +allE.rain_days;
  c4all &&= u <= 0.05;
  say(`- ${t}：${allE[`${t}_unknown_cov_ok`]}/${allE.rain_days}（${pct(u)}）、不明の全部 ${allE[`${t}_unknown`]}`);
}
verdict.C4 = c4all;
say(`\n## まとめ：${Object.entries(verdict).map(([k, v]) => `${k} ${v ? "合格" : "不合格"}`).join("・")}`);
writeFileSync(join(OUT, "verdict.md"), L.join("\n") + "\n");
console.log(L.join("\n"));
