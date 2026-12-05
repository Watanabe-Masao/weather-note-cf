// wpe-29 Phase 3：評価の期間を一度だけ数える（評価の決まり v3 の 6-2 で固定したものだけ。`固定するもの.md`）。
// 12/5 渡辺さん承認（Q158）。承認の印 research/wpe-phase3/approved-eval.txt が無ければ止まる。
// 気温：評価 2023-01-01〜2025-12-31。風：第1段の評価 2021-01-01〜2023-03-01（移設の日と第2段は使わない：lib の mayUse）。
// いつもの変化の表は、調整の期間（気温 2016〜2022）だけで作ったものを使い、評価の期間の値で作り直さない（buildBaseline が断る）。
// 候補を選び直さない：数えるのは固定した3つだけ（ほかの候補は評価の期間で数えない）。
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { buildBaseline, EVAL_LAST, mayUse, STAGE2, numOf, type Obs, obsOf, resultant, shiftType, tempChange, tempType, type Tri } from "./lib";

const arg = (k: string, d: string) => {
  const i = process.argv.indexOf(`--${k}`);
  return i > 0 ? process.argv[i + 1] : d;
};
if (!existsSync("research/wpe-phase3/approved-eval.txt")) throw new Error("承認の印（approved-eval.txt）が無いので、評価の期間は数えない");
// --stage 2：風の第2段（移設のあと、7-2）。第1段で固定した風向の変化をそのまま当てる。印 approved-stage2.txt が要る。
const stage = Number(arg("stage", "1"));
const stage2 = stage === 2;
if (stage2 && !existsSync("research/wpe-phase3/approved-stage2.txt")) throw new Error("第2段の承認の印（approved-stage2.txt）が無いので、移設のあとは数えない");
const dataDir = arg("data", "research/wpe-phase3/data");
const outDir = arg("out", "research/wpe-phase3/out");
mkdirSync(outDir, { recursive: true });

// ---- 固定したもの（固定するもの.md と同じ。変えるときは版を上げる） ------------------------------------
const FIXED = [
  { type: "temp.drop", kind: "temp" as const, p: { def: "A" as const, dir: "drop" as const, w: 2, X: 3.5, Y: 0 }, tune: { years: [2016, 2017, 2018, 2019, 2020, 2021, 2022] }, evalFrom: "2023-01-01" as string, evalTo: EVAL_LAST.temp as string },
  { type: "temp.rise", kind: "temp" as const, p: { def: "D" as const, dir: "rise" as const, w: 1, X: 2, Y: 2 }, tune: { years: [2016, 2017, 2018, 2019, 2020, 2021, 2022] }, evalFrom: "2023-01-01" as string, evalTo: EVAL_LAST.temp as string },
  { type: "wind.shift", kind: "shift" as const, p: { def: "SA" as const, w: 3, theta: 112.5, V: 2.5 }, tune: { years: [2016, 2017, 2018, 2019, 2020] }, evalFrom: "2021-01-01" as string, evalTo: EVAL_LAST.wind as string },
].flatMap((c) => (!stage2 ? [c] : c.kind === "shift" ? [{ ...c, evalFrom: STAGE2.from as string, evalTo: STAGE2.to as string }] : []));

// ---- 読み込み（日ごとに mayUse で、使ってよい値だけ） ----------------------------------------------------
type Raw = Record<string, string | null>;
interface File {
  year: number;
  hourly: Record<string, { n: number; raw: Raw }[] | null>;
  daily?: Record<string, Raw>;
}
const files = readdirSync(dataDir)
  .filter((f) => /^kochi-\d{4}\.json$/.test(f))
  .map((f) => JSON.parse(readFileSync(join(dataDir, f), "utf-8")) as File)
  .sort((a, b) => a.year - b.year);
const rowsOf = new Map<string, { n: number; raw: Raw }[] | null>();
const dailyOf = new Map<string, Raw>();
for (const f of files) {
  for (const [d, rows] of Object.entries(f.hourly)) if (Number(d.slice(0, 4)) === f.year || !rowsOf.has(d)) rowsOf.set(d, rows);
  for (const [d, v] of Object.entries(f.daily ?? {})) dailyOf.set(d, v);
}
const addDay = (d: string, k: number) => new Date(Date.parse(`${d}T00:00:00Z`) + k * 86_400_000).toISOString().slice(0, 10);
const all = [...rowsOf.keys()].sort();
const dates: string[] = [];
for (let d = all[0]; d <= all[all.length - 1]; d = addDay(d, 1)) dates.push(d);
const obs: Obs[] = dates.flatMap((date) => {
  const rows = rowsOf.get(date);
  return Array.from({ length: 24 }, (_, i) => {
    const o = obsOf(date, i + 1, rows?.find((r) => r.n === i + 1)?.raw);
    if (!mayUse("temp", date, true, stage2)) (o.temp = null), (o.sun = null), (o.rain = null);
    if (!mayUse("wind", date, true, stage2)) (o.wind = null), (o.dir = null);
    return o;
  });
});
const byDate = new Map<string, Obs[]>();
for (const o of obs) (byDate.get(o.date) ?? (byDate.set(o.date, []), byDate.get(o.date)!)).push(o);
const yearOf = (d: string) => Number(d.slice(0, 4));
const between = (a: string, b: string) => new Set(dates.filter((d) => d >= a && d <= b));
const dayVal = (d: string, k: string) => numOf(dailyOf.get(d)?.[k]);

// いつもの変化（気温、調整の期間だけ。T16 の守り）
const tuneTemp = obs.filter((o) => yearOf(o.date) >= 2016 && yearOf(o.date) <= 2022);
const baseOf = (w: number) => buildBaseline(tuneTemp, [w], [2016, 2017, 2018, 2019, 2020, 2021, 2022], tempChange);

const pct = (x: number) => (Number.isFinite(x) ? `${(x * 100).toFixed(1)}%` : "—");
const count = (m: Map<string, Tri>, only?: Set<string>) => {
  let t = 0;
  let f = 0;
  let n = 0;
  for (const [d, s] of m) {
    if (only && !only.has(d)) continue;
    if (s === true) t++;
    else if (s === false) f++;
    else n++;
  }
  return { t, f, n, r: t + f ? t / (t + f) : NaN };
};

const lines: string[] = [stage2 ? "# WPE Phase 3 風の第2段（移設のあと）の結果（一度だけ。自動で作った表）" : "# WPE Phase 3 評価の期間の結果（一度だけ。自動で作った表）", ""];
lines.push("| 型 | 候補 | 調整：成り立つ日／割合 | 評価：成り立つ日／割合 | K1（評価÷調整−1） | K4 | K3（そろった日の不明） | K6（評価の期間） | 評価の年ごと |", "|---|---|---|---|---|---|---|---|---|");
const detail: string[] = [];
for (const c of FIXED) {
  const tuneDays = new Set(dates.filter((d) => c.tune.years.includes(yearOf(d))));
  const evalDays = between(c.evalFrom, c.evalTo);
  const run = (days: Set<string>, keep?: (b: Obs) => boolean) =>
    c.kind === "temp" ? tempType(obs, c.p, c.p.def === "D" ? baseOf(c.p.w) : undefined, days, keep) : shiftType(obs, c.p, undefined, days, keep);
  const mt = run(tuneDays);
  const me = run(evalDays);
  const t = count(mt);
  const e = count(me);
  const k1 = t.r ? e.r / t.r - 1 : NaN;
  const k4 = t.t >= 30 && e.t >= 30 && e.r > 0;
  // K3：判定に要る観測（前日の最後の w 時刻も）がそろった日のうちの不明
  const need = (o: Obs) => (c.kind === "temp" ? o.temp != null : o.wind != null && o.dir != null);
  let comp = 0;
  let unk = 0;
  for (const [d, s] of me) {
    const hs = [...(byDate.get(addDay(d, -1)) ?? []).slice(24 - c.p.w), ...(byDate.get(d) ?? [])];
    if (hs.length === 24 + c.p.w && hs.every(need)) (comp++, s === null && unk++);
  }
  // K6：評価の期間の中での上位 10%（気温は日較差、風向は R の下位 10%）
  const ind = (d: string): number | null => {
    if (c.kind === "temp") {
      const hi = dayVal(d, "max");
      const lo = dayVal(d, "min");
      return hi == null || lo == null || !mayUse("temp", d, true, stage2) ? null : hi - lo;
    }
    const hs = byDate.get(d) ?? [];
    if (hs.some((o) => o.dir == null)) return null;
    const deg = hs.flatMap((o) => (typeof o.dir === "number" ? [o.dir] : []));
    return deg.length < 6 ? null : -resultant(deg);
  };
  const v = [...evalDays].flatMap((d) => {
    const x = ind(d);
    return x == null ? [] : [[d, x] as const];
  });
  v.sort((a, b) => b[1] - a[1]);
  const top = new Set(v.slice(0, Math.ceil(v.length * 0.1)).map(([d]) => d));
  const trueDays = [...me].filter(([, s]) => s === true).map(([d]) => d);
  const k6 = trueDays.length ? trueDays.filter((d) => top.has(d)).length / trueDays.length : NaN;
  const ys = [...new Set([...evalDays].map(yearOf))];
  const perYear = ys.map((y) => `${y} ${pct(count(me, new Set([...evalDays].filter((d) => yearOf(d) === y))).r)}`).join("・");
  const id = `${c.type}/${c.p.def}/w${c.p.w}` + ("theta" in c.p ? `/θ${c.p.theta}/V${c.p.V}` : `/X${c.p.X}` + (c.p.def === "D" ? `/Y${c.p.Y}` : ""));
  lines.push(
    `| ${c.type} | ${id} | ${t.t}／${pct(t.r)} | ${e.t}／${pct(e.r)} | ${Number.isFinite(k1) ? `${k1 >= 0 ? "+" : ""}${(k1 * 100).toFixed(1)}%` : "—"}（${!k4 ? "保留（K4）" : Math.abs(k1) <= 0.3 ? "可" : "否"}） | ${k4 ? "可" : "保留"} | ${pct(comp ? unk / comp : NaN)}（${comp ? (unk / comp <= 0.05 ? "可" : "否") : "—"}） | ${pct(k6)}（${k6 <= 0.5 ? "可" : "否"}） | ${perYear} |`,
  );
  const hours = Array.from({ length: 24 }, (_, i) => pct(count(run(evalDays, (b) => b.n === i + 1)).r));
  const months = Array.from({ length: 12 }, (_, i) => {
    const mm = String(i + 1).padStart(2, "0");
    const only = new Set([...evalDays].filter((d) => d.slice(5, 7) === mm));
    const x = count(me, only);
    return `${i + 1}月 ${x.t}/${x.t + x.f}`;
  });
  detail.push(`### ${id}`, "", `- 評価の期間：${c.evalFrom}〜${c.evalTo}（${evalDays.size} 日、判定できない ${e.n} 日）`, `- 時刻の分布（評価）：${hours.map((x, i) => `${i + 1}時 ${x}`).join("、")}`, `- 月ごと（成り立つ日／判定できた日）：${months.join("、")}`, "");
}
lines.push("", "- K1 は評価の期間の割合が調整の期間の割合の ±30% に入るか。K4 は調整・評価のどちらかで成り立つ日が 30 日未満なら K1 を保留。K5・K2 は調整の期間だけで見る基準（評価の期間では数えない）。", "", ...detail);
writeFileSync(join(outDir, stage2 ? "stage2.md" : "evaluation.md"), lines.join("\n"));
console.log("=====EVAL=====\n" + lines.join("\n") + "\n=====END=====");
