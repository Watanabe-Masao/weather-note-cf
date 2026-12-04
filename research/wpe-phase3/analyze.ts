// wpe-29 Phase 3：調整の期間で、気温と風の型の候補を走査し、K1〜K9 の数を出す（評価の決まり v3：H1〜H6 の直し）。
// 入力：fetch.ts の kochi-<年>.json。出力：report.md と candidates.csv（成果物。リポジトリには結果の文書だけを書く）。
// 評価の期間の値は読まない：気温は 2022 年まで、風は 2020 年まで（mayFetch と同じ線。ファイルにあっても使わない）。
//
// 決まりで足りないところは、この研究での読み方として下に書き、結果の文書にも書く：
//  - K5 の晴れて穏やかな日は、日最大風速が要るので、風を見てよい 2016〜2020 年から選ぶ（気温の型も同じ日で見る。承認の対象）。
//  - 日較差・日最大風速・日照時間・日最大瞬間風速は、日別の表の値（毎時の値からは作らない。レビュー 12/5 の 2）。
//  - K1 の見込みは、評価の期間と同じ長さ（気温3年・風2年）の続いた年のまとまりの割合と、調整の期間全体の割合の差も出す（レビュー 12/5 の 3）。
//  - K2 の「段」は X・Y・θ・V・n・r。win は閾値の段ではない（X の意味が win で変わる）ので、K2 の次元にしない。
//  - K1 は評価の期間の基準。ここでは「見込み」として、1年ずつ外した年の割合と、残りの年の割合の差を出す（±30% に入る年の数）。
import { readdirSync, readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { dayEdges } from "../../shared/dayParts";
import { hoursOf } from "../../shared/timeBands";
import {
  type Baseline,
  buildBaseline,
  median,
  dirChange,
  flagged,
  type Keep,
  numOf,
  pick,
  type Obs,
  obsOf,
  resultant,
  type ShiftParams,
  shiftType,
  type SurgeParams,
  surgeType,
  tempChange,
  type TempParams,
  tempType,
  type Tri,
  TUNING_LAST_YEAR,
} from "./lib";

const arg = (k: string, d: string) => {
  const i = process.argv.indexOf(`--${k}`);
  return i > 0 ? process.argv[i + 1] : d;
};
const dataDir = arg("data", "research/wpe-phase3/data");
const outDir = arg("out", "research/wpe-phase3/out");
mkdirSync(outDir, { recursive: true });

// ---- 読み込み ----------------------------------------------------------------------------
type Raw = Record<string, string | null>;
interface File {
  year: number;
  hourly: Record<string, { n: number; raw: Raw }[] | null>;
  daily?: Record<string, Record<string, string | null>>;
}
const files = readdirSync(dataDir)
  .filter((f) => /^kochi-\d{4}\.json$/.test(f))
  .map((f) => JSON.parse(readFileSync(join(dataDir, f), "utf-8")) as File)
  .sort((a, b) => a.year - b.year);
const rowsOf = new Map<string, { n: number; raw: Raw }[] | null>();
const dailyOf = new Map<string, Record<string, string | null>>();
for (const f of files)
  for (const [d, rows] of Object.entries(f.hourly)) {
    const own = Number(d.slice(0, 4)) === f.year;
    if (own || !rowsOf.has(d)) rowsOf.set(d, rows); // 前の年の 12/31 は、その年のファイルが無いときだけ
  }
for (const f of files) for (const [d, g] of Object.entries(f.daily ?? {})) dailyOf.set(d, g);
/** 日別の表の値（印があれば使わない。日照の "--" は 0）。要素の見てよい年を越えたら null。 */
const dayVal = (d: string, k: string) => {
  const y = Number(d.slice(0, 4));
  if ((k === "windMax" || k === "gust") && y > TUNING_LAST_YEAR.wind) return null;
  if (y > TUNING_LAST_YEAR.temp) return null;
  const v = dailyOf.get(d)?.[k];
  return k === "sun" && v?.trim() === "--" ? 0 : numOf(v);
};

const addDay = (d: string, k: number) => new Date(Date.parse(`${d}T00:00:00Z`) + k * 86_400_000).toISOString().slice(0, 10);
const allDates = [...rowsOf.keys()].sort();
const dates: string[] = [];
for (let d = allDates[0]; d <= allDates[allDates.length - 1]; d = addDay(d, 1)) dates.push(d);

// 要素ごとに、見てよい年を越えた値は捨てる（ファイルに入っていても）。
const limitTemp = TUNING_LAST_YEAR.temp;
const limitWind = TUNING_LAST_YEAR.wind;
const obs: Obs[] = dates.flatMap((date) => {
  const rows = rowsOf.get(date);
  const y = Number(date.slice(0, 4));
  return Array.from({ length: 24 }, (_, i) => {
    const raw = rows?.find((r) => r.n === i + 1)?.raw;
    const o = obsOf(date, i + 1, raw);
    if (y > limitTemp) (o.temp = null), (o.sun = null), (o.rain = null);
    if (y > limitWind) (o.wind = null), (o.dir = null);
    return o;
  });
});
const yearOf = (d: string) => Number(d.slice(0, 4));
const tempYears = [...new Set(dates.map(yearOf))].filter((y) => y >= 2016 && y <= limitTemp);
const windYears = tempYears.filter((y) => y <= limitWind);
const daysIn = (ys: number[]) => new Set(dates.filter((d) => ys.includes(yearOf(d))));
const tempDays = daysIn(tempYears);
const windDays = daysIn(windYears);

// ---- 品質の印の内訳（4章の5） ---------------------------------------------------------------
function marks(key: string, ys: number[]) {
  const c: Record<string, number> = { 正常: 0, "--（現象なし）": 0, ")": 0, "]": 0, "#": 0, "×": 0, "///": 0, 空欄: 0, 取れなかった日: 0 };
  for (const d of dates) {
    if (!ys.includes(yearOf(d))) continue;
    const rows = rowsOf.get(d);
    if (!rows) {
      c.取れなかった日++;
      continue;
    }
    for (const r of rows) {
      const v = r.raw[key];
      if (v == null || v.trim() === "") c.空欄++;
      else if (v.trim() === "--") c["--（現象なし）"]++;
      else if (v.includes("///")) c["///"]++;
      else if (v.includes("×")) c["×"]++;
      else if (v.includes("#")) c["#"]++;
      else if (v.includes("]")) c["]"]++;
      else if (v.includes(")")) c[")"]++;
      else if (!flagged(v)) c.正常++;
    }
  }
  return c;
}

// ---- 候補 -----------------------------------------------------------------------------------
type Cand =
  | { kind: "temp"; p: TempParams }
  | { kind: "surge"; p: SurgeParams }
  | { kind: "shift"; p: ShiftParams };
const TEMP_X: Record<number, number[]> = { 1: [1.5, 2, 2.5, 3], 2: [2, 2.5, 3, 3.5, 4], 3: [2, 3, 4, 5] };
const TEMP_Y = [1, 1.5, 2, 2.5, 3];
const cands: Cand[] = [];
for (const dir of ["drop", "rise"] as const)
  for (const w of [1, 2, 3]) {
    for (const X of TEMP_X[w]) cands.push({ kind: "temp", p: { def: "A", dir, w, X, Y: 0 } });
    for (const Y of TEMP_Y) cands.push({ kind: "temp", p: { def: "B", dir, w, X: 0, Y } });
    for (const X of TEMP_X[w]) for (const Y of TEMP_Y) cands.push({ kind: "temp", p: { def: "D", dir, w, X, Y } });
  }
const SURGE_Y = [4, 5, 6, 7, 8, 10];
for (const X of [2, 3, 4, 5]) for (const Y of SURGE_Y) cands.push({ kind: "surge", p: { w: 1, X, Y } });
const THETA = [67.5, 90, 112.5, 135];
const V = [1, 1.5, 2, 2.5, 3];
const R_ = [0.6, 0.7, 0.8, 0.9, 0.95];
for (const w of [1, 2, 3])
  for (const theta of THETA)
    for (const v of V) {
      cands.push({ kind: "shift", p: { def: "SA", w, theta, V: v } });
      cands.push({ kind: "shift", p: { def: "SB", w, theta, V: v, dev: 0 } });
      for (const r of R_) cands.push({ kind: "shift", p: { def: "SD", w, theta, V: v, n: 2, r } }); // v3 H1：n は 2 に固定
    }

const typeOf = (c: Cand) => (c.kind === "temp" ? `temp.${c.p.dir}` : c.kind === "surge" ? "wind.surge" : "wind.shift");
const defOf = (c: Cand) => (c.kind === "temp" ? c.p.def : c.kind === "surge" ? "surge" : c.p.def);
const idOf = (c: Cand) =>
  c.kind === "temp"
    ? `${typeOf(c)}/${c.p.def}/w${c.p.w}` + (c.p.def !== "B" ? `/X${c.p.X}` : "") + (c.p.def !== "A" ? `/Y${c.p.Y}` : "")
    : c.kind === "surge"
      ? `wind.surge/w${c.p.w}/X${c.p.X}/Y${c.p.Y}`
      : `wind.shift/${c.p.def}/w${c.p.w}/θ${c.p.theta}/V${c.p.V}` + (c.p.def === "SD" ? `/n${c.p.n}/r${c.p.r}` : "");
const usesBase = (c: Cand) => (c.kind === "temp" && c.p.def !== "A") || (c.kind === "shift" && c.p.def === "SB");
const daysFor = (c: Cand) => (c.kind === "temp" ? tempDays : windDays);
const yearsFor = (c: Cand) => (c.kind === "temp" ? tempYears : windYears);

// ---- いつもの変化（2-4）：調整の期間だけ。1年ずつ外した表も -----------------------------------
const tuningSlice = (last: number) => obs.filter((o) => yearOf(o.date) >= 2016 && yearOf(o.date) <= last);
const dirV = (v: number) => dirChange(v);
function baseFor(c: Cand, without?: number): Baseline | undefined {
  if (!usesBase(c)) return undefined;
  const key = `${c.kind}/${c.kind === "shift" ? c.p.V : ""}/${c.p.w}/${without ?? ""}`;
  const hit = baseCache.get(key);
  if (hit) return hit;
  const ys = yearsFor(c);
  const value = c.kind === "temp" ? tempChange : dirV((c.p as ShiftParams).V);
  const keepYear = (a: Obs, b: Obs) => (without != null && (yearOf(a.date) === without || yearOf(b.date) === without) ? null : value(a, b));
  const b = buildBaseline(tuningSlice(Math.max(...ys)), [c.p.w], ys, keepYear);
  baseCache.set(key, b);
  return b;
}
const baseCache = new Map<string, Baseline>();

function run(c: Cand, base: Baseline | undefined, days: Set<string>, keep?: Keep): Map<string, Tri> {
  if (c.kind === "temp") return tempType(obs, c.p, base, days, keep);
  if (c.kind === "surge") return surgeType(obs, c.p, days, keep);
  return shiftType(obs, c.p, base, days, keep);
}

// ---- 日ごとの物差し --------------------------------------------------------------------------
const byDate = new Map<string, Obs[]>();
for (const o of obs) (byDate.get(o.date) ?? (byDate.set(o.date, []), byDate.get(o.date)!)).push(o);
const prevTail = (d: string, w: number) => (byDate.get(addDay(d, -1)) ?? []).slice(24 - w);

/** 判定に要る観測がそろった日（前日の最後の w 時刻も）。 */
function complete(c: Cand, d: string): boolean {
  const hs = [...prevTail(d, c.p.w), ...(byDate.get(d) ?? [])];
  if (hs.length !== 24 + c.p.w) return false;
  if (c.kind === "temp") return hs.every((o) => o.temp != null);
  if (c.kind === "surge") return hs.every((o) => o.wind != null);
  return hs.every((o) => o.wind != null && o.dir != null);
}

/** K6 の今ある指標（日）。気温は日較差、強まりは日最大風速、風向は R（低いほど「まとまっていない」＝上位にあたる）。 */
const range = (d: string) => {
  const hi = dayVal(d, "max");
  const lo = dayVal(d, "min");
  return hi == null || lo == null ? null : hi - lo;
};
const maxWind = (d: string) => dayVal(d, "windMax");
const dayR = (d: string) => {
  const hs = byDate.get(d) ?? [];
  if (hs.some((o) => o.dir == null)) return null;
  const deg = hs.flatMap((o) => (typeof o.dir === "number" ? [o.dir] : []));
  return deg.length < 6 ? null : -resultant(deg); // 符号を変えて「大きいほど上位」にそろえる
};
function top10(days: Set<string>, f: (d: string) => number | null): Set<string> {
  const v = [...days].flatMap((d) => {
    const x = f(d);
    return x == null ? [] : [[d, x] as const];
  });
  v.sort((a, b) => b[1] - a[1]);
  return new Set(v.slice(0, Math.ceil(v.length * 0.1)).map(([d]) => d));
}
const topTemp = top10(tempDays, range);
const topWind = top10(windDays, maxWind);
const topR = top10(windDays, dayR);
const topOf = (c: Cand) => (c.kind === "temp" ? topTemp : c.kind === "surge" ? topWind : topR);

// ---- K5：晴れて穏やかな日（型の結果を使わずに選ぶ） --------------------------------------------
const sunTotal = (d: string) => dayVal(d, "sun");
const calmDays = (() => {
  const byMonth = new Map<string, number[]>();
  for (const d of windDays) {
    const s = sunTotal(d);
    if (s != null) (byMonth.get(d.slice(5, 7)) ?? (byMonth.set(d.slice(5, 7), []), byMonth.get(d.slice(5, 7))!)).push(s);
  }
  const q3 = new Map([...byMonth].map(([m, v]) => [m, [...v].sort((a, b) => a - b)[Math.floor(v.length * 0.75)]]));
  return new Set(
    [...windDays].filter((d) => {
      const hs = byDate.get(d) ?? [];
      const s = sunTotal(d);
      if (s == null || s < q3.get(d.slice(5, 7))!) return false;
      const mw = maxWind(d);
      if (mw == null || hs.some((o) => o.rain == null)) return false;
      return hs.every((o) => o.rain! < 0.5) && mw < 5;
    }),
  );
})();
const station = "47893";
const morning: Keep = (b) => {
  const e = dayEdges(b.date, station);
  return hoursOf({ from: e.rise, to: e.rise + 240 }).includes(b.n);
};
const evening: Keep = (b) => {
  const e = dayEdges(b.date, station);
  return hoursOf({ from: e.set - 180, to: e.set + 180 }).includes(b.n);
};

// ---- 1つの候補の数 ---------------------------------------------------------------------------
interface Row {
  id: string;
  type: string;
  def: string;
  c: Cand;
  T: number;
  F: number;
  N: number;
  rate: number;
  unknownAll: number;
  unknownComplete: number;
  years: Record<number, number>;
  k1Years: number; // 1年ずつ外した年の割合が、残りの年の割合の ±30% に入った年の数
  k1Max: number; // その差の最大（相対）
  k1Block: number; // 評価の期間と同じ長さの続いた年のまとまりの割合と、全体の割合の差の最大（相対）
  loyoMax: number | null; // 外した年で作った表と、全部で作った表の、その年の割合の差の最大（相対）
  k5Morning: number;
  k5Evening: number;
  k5All: number; // 参考：晴れて穏やかな日の全部の時刻
  k6: number;
  trueDays: Set<string>;
  k2?: string;
  k2pass?: boolean;
}
const rate = (m: Map<string, Tri>, only?: Set<string>) => {
  let t = 0;
  let f = 0;
  for (const [d, s] of m) {
    if (only && !only.has(d)) continue;
    if (s === true) t++;
    else if (s === false) f++;
  }
  return { t, f, r: t + f ? t / (t + f) : NaN };
};

function measure(c: Cand): Row {
  const days = daysFor(c);
  const base = baseFor(c);
  const m = run(c, base, days);
  let T = 0;
  let F = 0;
  let N = 0;
  let cn = 0;
  let cu = 0;
  const trueDays = new Set<string>();
  for (const [d, s] of m) {
    if (s === true) T++, trueDays.add(d);
    else if (s === false) F++;
    else N++;
    if (complete(c, d)) (cn++, s === null && cu++);
  }
  const ys = yearsFor(c);
  const years: Record<number, number> = {};
  let loyoMax: number | null = null;
  const yearMaps = new Map<number, Map<string, Tri>>();
  for (const y of ys) {
    const only = daysIn([y]);
    if (usesBase(c)) {
      const my = run(c, baseFor(c, y), only);
      yearMaps.set(y, my);
      const a = rate(my).r;
      const b = rate(m, only).r;
      const rel = b ? Math.abs(a - b) / b : NaN;
      if (Number.isFinite(rel)) loyoMax = Math.max(loyoMax ?? 0, rel);
      years[y] = a;
    } else years[y] = rate(m, only).r;
  }
  let k1Years = 0;
  let k1Max = 0;
  for (const y of ys) {
    const rest = ys.filter((x) => x !== y);
    const r = rate(m, daysIn(rest)).r;
    const rel = r ? Math.abs(years[y] - r) / r : Infinity;
    if (rel <= 0.3) k1Years++;
    k1Max = Math.max(k1Max, rel);
  }
  const L = c.kind === "temp" ? 3 : 2;
  const whole = rate(m).r;
  let k1Block = 0;
  for (let i = 0; i + L <= ys.length; i++) {
    const r = rate(m, daysIn(ys.slice(i, i + L))).r;
    k1Block = Math.max(k1Block, whole ? Math.abs(r - whole) / whole : Infinity);
  }
  const k5 = (keep?: Keep) => rate(run(c, base, calmDays, keep)).r;
  const top = topOf(c);
  return {
    id: idOf(c),
    type: typeOf(c),
    def: defOf(c),
    c,
    T,
    F,
    N,
    rate: T + F ? T / (T + F) : NaN,
    unknownAll: (N / (T + F + N)) || 0,
    unknownComplete: cn ? cu / cn : NaN,
    years,
    k1Years,
    k1Max,
    k1Block,
    loyoMax,
    k5Morning: k5(morning),
    k5Evening: k5(evening),
    k5All: k5(),
    k6: T ? [...trueDays].filter((d) => top.has(d)).length / T : NaN,
    trueDays,
  };
}

const t0 = Date.now();
const rows = cands.map(measure);
console.log(`候補 ${rows.length}、${((Date.now() - t0) / 1000).toFixed(0)} 秒`);

// ---- K2：前後1段 -----------------------------------------------------------------------------
// v3 H1：K2 で見る次元は、走査する値が4つ以上あるものだけ。
const dimsOf = (c: Cand): [string, number[]][] => dimsAll(c).filter(([, vals]) => vals.length >= 4);
const dimsAll = (c: Cand): [string, number[]][] => {
  if (c.kind === "temp") return [...(c.p.def !== "B" ? [["X", TEMP_X[c.p.w]] as [string, number[]]] : []), ...(c.p.def !== "A" ? [["Y", TEMP_Y] as [string, number[]]] : [])];
  if (c.kind === "surge") return [["X", [2, 3, 4, 5]], ["Y", SURGE_Y]];
  return [["theta", THETA], ["V", V], ...(c.p.def === "SD" ? ([["r", R_]] as [string, number[]][]) : [])];
};
const index = new Map(rows.map((r) => [r.id, r]));
const jaccard = (a: Set<string>, b: Set<string>) => {
  const u = new Set([...a, ...b]).size;
  return u ? [...a].filter((x) => b.has(x)).length / u : 1;
};
for (const r of rows) {
  const notes: string[] = [];
  let pass = true;
  for (const [dim, vals] of dimsOf(r.c)) {
    const series = vals.map((v) => index.get(idOf({ ...r.c, p: { ...r.c.p, [dim]: v } } as Cand))!);
    const per = series.slice(1).map((s, i) => Math.abs(s.rate - series[i].rate) / (vals[i + 1] - vals[i]));
    const med = median(per);
    const j = vals.indexOf((r.c.p as unknown as Record<string, number>)[dim]);
    if (j === 0 || j === vals.length - 1) {
      pass = false;
      notes.push(`${dim}:端`);
      continue;
    }
    const near = [per[j - 1], per[j]];
    const ok = near.every((x) => x <= 2 * med + 1e-12);
    if (!ok) pass = false;
    const jac = [jaccard(series[j - 1].trueDays, r.trueDays), jaccard(r.trueDays, series[j + 1].trueDays)];
    notes.push(`${dim}:${ok ? "可" : "否"}(${near.map((x) => (x / (med || 1e-12)).toFixed(1)).join("・")}倍, 重なり ${jac.map((x) => (x * 100).toFixed(0)).join("・")}%)`);
  }
  r.k2 = notes.join(" ");
  r.k2pass = pass;
}

// ---- 合否と並び -------------------------------------------------------------------------------
const pct = (x: number) => (Number.isFinite(x) ? `${(x * 100).toFixed(1)}%` : "—");
const k5ok = (r: Row) => r.type === "wind.surge" || r.k5All <= 0.1; // v3 H3：全部の時刻
const checks = (r: Row) => ({
  意味: !(r.def === "B" || r.def === "SB"), // B・S-B は比べるだけ（単独では採らない）
  K3: r.unknownComplete <= 0.05,
  K4: r.T >= 30 && r.rate > 0,
  K5: k5ok(r),
  K2: !!r.k2pass,
  K1見込み: r.k1Block <= 0.3, // v3 H4：評価の期間と同じ長さのまとまり
  K6: r.k6 <= 0.5,
});
const simple = (r: Row) => ({ A: 0, surge: 0, SA: 0, D: 1, SD: 1, B: 2, SB: 2 })[r.def] ?? 9;
const types = ["temp.drop", "temp.rise", "wind.surge", "wind.shift"];

const lines: string[] = [];
lines.push("# WPE Phase 3 調整の期間の結果（自動で作った表）", "");
lines.push(`- 気温：${tempYears[0]}〜${tempYears[tempYears.length - 1]}（${tempDays.size} 日）、風：${windYears[0]}〜${windYears[windYears.length - 1]}（${windDays.size} 日）`);
lines.push(`- 晴れて穏やかな日（K5）：${calmDays.size} 日（${windYears[0]}〜${windYears[windYears.length - 1]} から選んだ）`);
lines.push(`- 候補 ${rows.length}。評価の決まり v3。合否は 意味・K3・K4・K5（全部の時刻）・K2（値が4つ以上の次元）・K1 の見込み（まとまり ±30%）・K6`, "");
lines.push("", "## 選んだ候補（6-1、v3：1〜4 を満たす中でいちばん単純なもの、同じ単純さならまとまりの差が小さいもの）", "");
for (const t of ["temp.drop", "temp.rise", "wind.surge", "wind.shift"]) {
  const p = pick(rows.filter((r) => r.type === t && Object.values(checks(r)).every(Boolean)));
  lines.push(`- ${t}：${p ? `**${p.id}**（成り立つ日 ${p.T}、割合 ${pct(p.rate)}、まとまり ${pct(p.k1Block)}、K5 全部の時刻 ${pct(p.k5All)}、K6 ${pct(p.k6)}）` : "**今回は採用なし**"}`);
}
lines.push("");
lines.push("## 品質の印（調整の期間、時刻の数）", "");
lines.push("| 要素 | " + Object.keys(marks("temp", tempYears)).join(" | ") + " |", "|---|" + "---|".repeat(9));
for (const [k, ys] of [["temp", tempYears], ["wind", windYears], ["direction", windYears], ["sun", tempYears], ["rain", tempYears]] as const)
  lines.push(`| ${k} | ${Object.values(marks(k, [...ys])).join(" | ")} |`);
lines.push("");
lines.push("## いつもの変化の表（全部の年で作った表）", "");
for (const [label, c] of [
  ["気温 w1", cands.find((c) => c.kind === "temp" && c.p.def === "D" && c.p.w === 1)!],
  ["気温 w2", cands.find((c) => c.kind === "temp" && c.p.def === "D" && c.p.w === 2)!],
  ["気温 w3", cands.find((c) => c.kind === "temp" && c.p.def === "D" && c.p.w === 3)!],
  ...V.map((v) => [`風向 w1 V${v}`, cands.find((c) => c.kind === "shift" && c.p.def === "SB" && c.p.w === 1 && c.p.V === v)!] as const),
] as const) {
  const b = baseFor(c)!;
  const vals = [...b.table.values()];
  lines.push(`- ${label}：かぎ ${vals.length}、数が足りない（K9）${vals.filter((v) => v == null).length}、中央値が 0 ${vals.filter((v) => v === 0).length}`);
}
lines.push("");

for (const t of types) {
  const rs = rows.filter((r) => r.type === t);
  const passing = rs.filter((r) => Object.values(checks(r)).every(Boolean)).sort((a, b) => a.k1Block - b.k1Block || simple(a) - simple(b));
  lines.push(`## ${t}（候補 ${rs.length}、全部を満たす ${passing.length}）`, "");
  const head = "| 候補 | 成り立つ日 | 割合 | 不明（全部／そろった日） | 年ごと | K1 見込み：まとまり（最大）／1年ずつ（±30% の年／最大） | 1年外した表の差 | K5 朝／夕（参考：全部の時刻） | K6 | K2 |";
  lines.push(head, "|---|---|---|---|---|---|---|---|---|---|");
  const show = (r: Row) =>
    `| ${r.id} | ${r.T} | ${pct(r.rate)} | ${pct(r.unknownAll)}／${pct(r.unknownComplete)} | ${Object.values(r.years).map((x) => pct(x)).join(" ")} | ${pct(r.k1Block)}／${r.k1Years}/${Object.keys(r.years).length}・${pct(r.k1Max)} | ${r.loyoMax == null ? "—" : pct(r.loyoMax)} | ${pct(r.k5Morning)}／${pct(r.k5Evening)}（${pct(r.k5All)}） | ${pct(r.k6)} | ${r.k2} |`;
  for (const r of passing) lines.push(show(r));
  lines.push("");
  // 合格の無い定義も見えるように、定義ごとに満たさない基準の数を
  const fail: Record<string, Record<string, number>> = {};
  for (const r of rs) for (const [k, ok] of Object.entries(checks(r))) if (!ok) ((fail[r.def] ??= {})[k] = (fail[r.def][k] ?? 0) + 1);
  lines.push("満たさない基準の数（定義ごと）：" + Object.entries(fail).map(([d, f]) => `${d}（${Object.entries(f).map(([k, n]) => `${k} ${n}`).join("・")}）`).join("、"), "");
}

// ---- 参考：外の物差し（日最大瞬間風速の階級ごとの、急な強まりの割合）・月の境目・時刻の分布 ------------
lines.push("## 参考：日最大瞬間風速の階級ごとの、風の急な強まりの割合（合格の条件にしない）", "");
const cls = (g: number) => (g < 10 ? "<10" : g < 15 ? "10-15" : g < 20 ? "15-20" : "≥20");
lines.push("| 候補 | <10 | 10-15 | 15-20 | ≥20 |", "|---|---|---|---|---|");
for (const r of rows.filter((r) => r.type === "wind.surge")) {
  const m = run(r.c, undefined, windDays);
  const acc: Record<string, [number, number]> = { "<10": [0, 0], "10-15": [0, 0], "15-20": [0, 0], "≥20": [0, 0] };
  for (const [d, s] of m) {
    const g = dayVal(d, "gust");
    if (g == null || s == null) continue;
    acc[cls(g)][1]++;
    if (s) acc[cls(g)][0]++;
  }
  lines.push(`| ${r.id} | ${Object.values(acc).map(([a, b]) => `${pct(b ? a / b : NaN)}（${b}）`).join(" | ")} |`);
}
lines.push("");
lines.push("## 参考：月の境目（全部を満たす候補。いつもの変化を使わない A・S-A も比べる相手として並べる）：月の最後の3日と次の月の最初の3日の割合", "");
for (const r of rows.filter((r) => Object.values(checks(r)).every(Boolean))) {
  const m = run(r.c, baseFor(r.c), daysFor(r.c));
  const last = new Set([...daysFor(r.c)].filter((d) => addDay(d, 3).slice(5, 7) !== d.slice(5, 7)));
  const first = new Set([...daysFor(r.c)].filter((d) => Number(d.slice(8, 10)) <= 3));
  lines.push(`- ${r.id}：最後の3日 ${pct(rate(m, last).r)}、最初の3日 ${pct(rate(m, first).r)}`);
}
lines.push("");
lines.push("## 参考：時刻の分布（型ごとに、全部を満たす候補のうち K1 見込みがいちばんよいもの）：成り立った組の終わりの時刻", "");
for (const t of types) {
  for (const best of rows.filter((r) => r.type === t && Object.values(checks(r)).every(Boolean)).sort((a, b) => a.k1Block - b.k1Block || simple(a) - simple(b)).slice(0, 3)) {
  const per = Array.from({ length: 24 }, (_, i) => rate(run(best.c, baseFor(best.c), daysFor(best.c), (b) => b.n === i + 1)).r);
  lines.push(`- ${best.id}：` + per.map((x, i) => `${i + 1}時 ${pct(x)}`).join("、"));
  }
}
lines.push("");

writeFileSync(join(outDir, "report.md"), lines.join("\n"));
const csvHead = "id,type,def,T,F,N,rate,unknownAll,unknownComplete,k1Years,k1Max,k1Block,loyoMax,k5Morning,k5Evening,k5All,k6,k2pass,k2," + tempYears.map((y) => `y${y}`).join(",");
writeFileSync(
  join(outDir, "candidates.csv"),
  [csvHead, ...rows.map((r) => [r.id, r.type, r.def, r.T, r.F, r.N, r.rate, r.unknownAll, r.unknownComplete, r.k1Years, r.k1Max, r.k1Block, r.loyoMax ?? "", r.k5Morning, r.k5Evening, r.k5All, r.k6, r.k2pass, `"${r.k2}"`, ...tempYears.map((y) => r.years[y] ?? "")].join(","))].join("\n"),
);
console.log(lines.slice(0, 40).join("\n"));
