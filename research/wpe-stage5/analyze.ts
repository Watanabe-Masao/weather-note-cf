// wpe-17 段階5 PR 2：調整の期間（2016〜2022）で、雨の4型の割合・感度・天気概況との一致・不明の割合・強まりの候補を数える。
// 計算は main の shared/wpe（series.features・patternsOf）をそのまま呼ぶ。閾値を変えるときは PATTERNS の写しの数だけを変える
// （演算には手を入れない）。昼・夜は研究の中で対象の期間を切って渡す（評価の決まり 1章）。
// 評価の期間（2023〜）のデータは読まない（読んだら止まる）。
import { readdirSync, readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { PATTERNS, patternsOf, type PatternDef, type PatternResult } from "../../shared/wpe/patterns";
import type { Series, Val } from "../../shared/wpe/types";

const arg = (k: string, d: string) => {
  const i = process.argv.indexOf(`--${k}`);
  return i > 0 ? process.argv[i + 1] : d;
};
const dataDir = arg("data", "research/wpe-stage5/data");
const out = arg("out", "research/wpe-stage5/out");
mkdirSync(out, { recursive: true });

type Hour = { n: number; rain: number | null; q: Record<string, string>; raw?: { rain: string } };
type Year = { year: number; hourly: Record<string, Hour[] | null>; daily: Record<string, { rain: unknown; dayWeather: string | null; nightWeather: string | null }>; failed: string[]; failedMonths: string[] };
const years: Year[] = readdirSync(dataDir)
  .filter((f) => /^kochi-\d{4}\.json$/.test(f))
  .map((f) => JSON.parse(readFileSync(join(dataDir, f), "utf8")) as Year)
  .sort((a, b) => a.year - b.year);
if (years.some((y) => y.year >= 2023)) throw new Error("評価の期間のデータがある。読まない");
const hourly: Record<string, Hour[] | null> = Object.assign({}, ...years.map((y) => y.hourly));
const daily: Year["daily"] = Object.assign({}, ...years.map((y) => y.daily));
const failedDays = years.flatMap((y) => y.failed);

const H = 3_600_000;
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 16);
const dateOf = (ms: number) => new Date(ms).toISOString().slice(0, 10);
/** 区間の終わりの時刻の値：00:00 は前の日の 24時。 */
function rainAt(endMs: number): Val {
  const hh = new Date(endMs).getUTCHours();
  const date = hh === 0 ? dateOf(endMs - H) : dateOf(endMs);
  const n = hh === 0 ? 24 : hh;
  const r = hourly[date]?.find((x) => x.n === n);
  if (!r || r.rain === null || !Number.isFinite(r.rain)) return { none: "absent" } as Val;
  return { v: r.rain, unit: "mm", q: (r.q?.rain ?? "normal") as never, src: "JMA" } as Val;
}
/** [from, from + n 時間) の1時間の降水の系列。 */
function series(fromMs: number, n: number): Series {
  return {
    var: "hour.rain",
    key: "rain",
    unit: "mm",
    grain: "1h",
    where: "47893",
    origin: "obs",
    frame: { from: iso(fromMs), to: iso(fromMs + n * H) },
    points: Array.from({ length: n }, (_, i) => ({ t: iso(fromMs + (i + 1) * H), val: rainAt(fromMs + (i + 1) * H) })),
  };
}
const valsOf = (s: Series) => s.points.map((p) => ("v" in p.val ? (p.val as { v: number }).v : null));
const rainy = (s: Series) => valsOf(s).some((v) => v !== null && v >= 0.5);
const coverage = (s: Series) => valsOf(s).filter((v) => v !== null).length / s.points.length;

const RAIN_DEFS = PATTERNS.filter((d) => d.var === "hour.rain");
const short = (id: string) => id.split(".")[1].split("@")[0];
const TYPES = RAIN_DEFS.map((d) => short(d.id));
/** 閾値だけを変えた定義の写し（演算は同じ）。 */
function variant(change: { gap?: number; conc?: number; steady?: number; late?: number; burstTotal?: number; burstHit?: number }): PatternDef[] {
  return RAIN_DEFS.map((d) => ({
    ...d,
    features: { ...d.features, ...(change.gap !== undefined ? { gap: change.gap } : {}) },
    all: [
      ...(d.id === "rain.burst" && change.burstHit !== undefined ? [{ feature: "hitH", cmp: ">=" as const, value: change.burstHit, basis: "研究：一時集中の下限の候補（雨の時間）" }] : []),
      ...d.all.map((c) =>
      d.id === "rain.burst" && c.feature === "totalObserved" && change.burstTotal !== undefined
        ? { ...c, value: change.burstTotal }
        :
      c.feature === "concentration" && change.conc !== undefined
        ? { ...c, value: change.conc }
        : c.feature === "longest" && change.steady !== undefined
          ? { ...c, value: change.steady }
          : c.feature === "lateShare" && change.late !== undefined
            ? { ...c, value: change.late }
            : c,
    ),
    ],
  }));
}

// ---- 単位（日・昼・夜）を作る
const allDates = Object.keys(hourly).sort();
type Unit = { kind: "day" | "am" | "pm"; date: string; s: Series; gaikyo?: string | null };
const units: Unit[] = [];
for (const date of allDates) {
  const d0 = Date.parse(`${date}T00:00:00Z`);
  units.push({ kind: "day", date, s: series(d0, 24) });
  units.push({ kind: "am", date, s: series(d0 + 6 * H, 12), gaikyo: daily[date]?.dayWeather ?? null });
  const next = dateOf(d0 + 24 * H);
  if (hourly[next] !== undefined) units.push({ kind: "pm", date, s: series(d0 + 18 * H, 12), gaikyo: daily[date]?.nightWeather ?? null });
}
const days = units.filter((u) => u.kind === "day");
const rainDays = days.filter((u) => rainy(u.s));

type Res = Record<string, PatternResult>;
const judgeAll = (u: Unit, defs: PatternDef[]): Res => Object.fromEntries(patternsOf(u.s, defs).map((r) => [short(r.pattern), r]));
const base = new Map<Unit, Res>();
for (const u of units) if (rainy(u.s)) base.set(u, judgeAll(u, RAIN_DEFS));

const pct = (a: number, b: number) => (b ? ((100 * a) / b).toFixed(1) : "—");
const REPORT: string[] = [];
const say = (s = "") => REPORT.push(s);
const csv = (name: string, rows: (string | number)[][]) => {
  const text = rows.map((r) => r.join(",")).join("\n") + "\n";
  writeFileSync(join(out, name), text);
  console.log(`CSV-BEGIN ${name}\n${text}CSV-END ${name}`);
};

say(`# wpe-17 段階5 調整の期間（${years[0].year}〜${years[years.length - 1].year}）`);
say(`- 日：${days.length}（時別が取れなかった日 ${failedDays.length}）。雨のある日（0.5mm 以上の時間が1つ以上）：${rainDays.length}`);
say(`- 定義：${RAIN_DEFS.map((d) => `${d.id}@${d.version}`).join("、")}`);

// ---- 1. 型ごとの割合（日）
const season = (m: number) => (m >= 3 && m <= 5 ? "春" : m <= 8 && m >= 6 ? "夏" : m >= 9 && m <= 11 ? "秋" : "冬");
const tally = (us: Unit[], res: (u: Unit) => Res) => {
  const t: Record<string, { match: number; no: number; unknown: number; unknownCov: number }> = {};
  for (const ty of TYPES) t[ty] = { match: 0, no: 0, unknown: 0, unknownCov: 0 };
  for (const u of us) {
    const r = res(u);
    for (const ty of TYPES) {
      const st = r[ty].state;
      t[ty][st]++;
      if (st === "unknown" && coverage(u.s) >= 0.9) t[ty].unknownCov++;
    }
  }
  return t;
};
const groups: [string, (u: Unit) => string][] = [
  ["年", (u) => u.date.slice(0, 4)],
  ["季節", (u) => season(+u.date.slice(5, 7))],
  ["月", (u) => u.date.slice(5, 7)],
];
const rateRows: (string | number)[][] = [["group", "key", "rain_days", ...TYPES.flatMap((t) => [`${t}_match`, `${t}_no`, `${t}_unknown`, `${t}_unknown_cov_ok`])]];
const all = tally(rainDays, (u) => base.get(u)!);
rateRows.push(["全体", "all", rainDays.length, ...TYPES.flatMap((t) => [all[t].match, all[t].no, all[t].unknown, all[t].unknownCov])]);
say("\n## 1. 型ごとの割合（日、雨のある日のうち）");
say(`| 型 | 成り立つ | 成り立たない | 不明 | 割合（成り立つ） |`);
say("|---|---|---|---|---|");
for (const t of TYPES) say(`| ${t} | ${all[t].match} | ${all[t].no} | ${all[t].unknown} | ${pct(all[t].match, rainDays.length)}% |`);
for (const [g, key] of groups) {
  const keys = [...new Set(rainDays.map(key))].sort();
  say(`\n### ${g}ごと（成り立つ割合 %、分母は雨のある日）`);
  say(`| ${g} | 雨の日 | ${TYPES.join(" | ")} |`);
  say(`|---|---|${TYPES.map(() => "---").join("|")}|`);
  for (const k of keys) {
    const us = rainDays.filter((u) => key(u) === k);
    const t = tally(us, (u) => base.get(u)!);
    rateRows.push([g, k, us.length, ...TYPES.flatMap((ty) => [t[ty].match, t[ty].no, t[ty].unknown, t[ty].unknownCov])]);
    say(`| ${k} | ${us.length} | ${TYPES.map((ty) => pct(t[ty].match, us.length)).join(" | ")} |`);
  }
}
csv("rates.csv", rateRows);

// ---- 2. 感度（日）
const GRIDS: { name: string; type: string; key: "gap" | "conc" | "steady" | "late"; vals: number[]; base: number }[] = [
  { name: "切れ目 gap（時間）", type: "intermittent", key: "gap", vals: [1, 2, 3, 4, 6], base: 3 },
  { name: "集中度", type: "burst", key: "conc", vals: [0.5, 0.6, 0.7, 0.8, 0.9], base: 0.7 },
  { name: "持続（時間）", type: "steady", key: "steady", vals: [3, 4, 5, 6, 8, 12], base: 6 },
  { name: "後半優勢度", type: "intensifying", key: "late", vals: [0.2, 0.3, 0.4, 0.5, 0.6], base: 0.4 },
];
const sensRows: (string | number)[][] = [["param", "value", "rain_days", ...TYPES.map((t) => `${t}_match`), ...years.map((y) => `target_rate_${y.year}`)]];
say("\n## 2. 感度（日、ほかの閾値は仮の値のまま。割合は雨のある日のうちの成り立つ %）");
for (const g of GRIDS) {
  const rates: number[] = [];
  say(`\n### ${g.name}（見る型：${g.type}）`);
  say(`| 値 | ${TYPES.join(" | ")} | ${g.type} の年ごと |`);
  say(`|---|${TYPES.map(() => "---").join("|")}|---|`);
  for (const v of g.vals) {
    const defs = variant({ [g.key]: v });
    const res = new Map(rainDays.map((u) => [u, judgeAll(u, defs)]));
    const t = tally(rainDays, (u) => res.get(u)!);
    rates.push(t[g.type].match / rainDays.length);
    const perYear = years.map((y) => {
      const us = rainDays.filter((u) => u.date.startsWith(String(y.year)));
      return us.length ? (100 * us.filter((u) => res.get(u)![g.type].state === "match").length) / us.length : 0;
    });
    sensRows.push([g.key, v, rainDays.length, ...TYPES.map((ty) => t[ty].match), ...perYear.map((x) => x.toFixed(1))]);
    say(`| ${v}${v === g.base ? "（仮）" : ""} | ${TYPES.map((ty) => pct(t[ty].match, rainDays.length)).join(" | ")} | ${perYear.map((x) => x.toFixed(0)).join("・")} |`);
  }
  const steps = rates.slice(1).map((r, i) => Math.abs(r - rates[i]));
  const med = [...steps].sort((a, b) => a - b)[Math.floor(steps.length / 2)] ?? 0;
  const bi = g.vals.indexOf(g.base);
  const around = [steps[bi - 1], steps[bi]].filter((x) => x !== undefined) as number[];
  say(`- C2 の見方：段ごとの変わり（%）${steps.map((x) => (100 * x).toFixed(1)).join("・")}、中央値 ${(100 * med).toFixed(1)}。仮の値の前後 ${around.map((x) => (100 * x).toFixed(1)).join("・")} → 中央値の ${around.map((x) => (med ? (x / med).toFixed(2) : "—")).join("・")} 倍`);
}
csv("sensitivity.csv", sensRows);

// ---- 3. 不明（日）
say("\n## 3. 不明（雨のある日のうち）");
const whyCount: Record<string, Record<string, number>> = {};
for (const u of rainDays) {
  const r = base.get(u)!;
  for (const ty of TYPES) {
    if (r[ty].state !== "unknown") continue;
    const w = r[ty].short ? "カバレッジ不足" : r[ty].reasons.filter((x) => x.ok === null).map((x) => `${x.feature}:${x.why}`).join("+");
    (whyCount[ty] ??= {})[w] = (whyCount[ty][w] ?? 0) + 1;
  }
}
for (const ty of TYPES) say(`- ${ty}：不明 ${all[ty].unknown}（${pct(all[ty].unknown, rainDays.length)}%）、うちカバレッジを満たすのに不明 ${all[ty].unknownCov}（${pct(all[ty].unknownCov, rainDays.length)}%）。わけ：${JSON.stringify(whyCount[ty] ?? {})}`);

// ---- 4. 重なり（日）
say("\n## 4. 同じ日に成り立った型の組み合わせ");
const combo: Record<string, number> = {};
for (const u of rainDays) {
  const r = base.get(u)!;
  const k = TYPES.filter((t) => r[t].state === "match").join("+") || "（どれも成り立たない）";
  combo[k] = (combo[k] ?? 0) + 1;
}
for (const [k, n] of Object.entries(combo).sort((a, b) => b[1] - a[1])) say(`- ${k}：${n}（${pct(n, rainDays.length)}%）`);

// ---- 5. 天気概況との一致（昼・夜）
const AUTO = "2020-02-03";
const halfUnits = units.filter((u) => u.kind !== "day");
const cls = (g: string | null | undefined) => ({
  rain: !!g && /雨/.test(g),
  tokidoki: !!g && /時々(大)?雨/.test(g),
  ichiji: !!g && /一時(大)?雨/.test(g),
  basic: !!g && /^(大)?雨/.test(g),
});
say("\n## 5. 天気概況（昼・夜）との一致");
const c3Rows: (string | number)[][] = [["period", "gap", "tokidoki_units", "tokidoki_intermittent_match", "tokidoki_unknown", "tokidoki2_units", "tokidoki2_intermittent_match", "ichiji_units", "ichiji_intermittent_no", "ichiji_unknown", "basic_units", "basic_steady_match", "ichiji_burst_match"]];
const outliers: (string | number)[][] = [["kind", "date", "half", "gaikyo", "rain_hours"]];
for (const period of ["目視（〜2020-02-02）", "自動（2020-02-03〜）"]) {
  const inP = (u: Unit) => (period.startsWith("目視") ? u.date < AUTO : u.date >= AUTO);
  const us = halfUnits.filter(inP);
  const noG = us.filter((u) => !u.gaikyo).length;
  const rainNoAmount = us.filter((u) => cls(u.gaikyo).rain && !rainy(u.s)).length;
  const amountNoRainWord = us.filter((u) => rainy(u.s) && u.gaikyo && !cls(u.gaikyo).rain).length;
  say(`\n### ${period}：昼・夜 ${us.length}（概況なし ${noG}、概況に雨があるのに 0.5mm の時間が無い ${rainNoAmount}、0.5mm の時間があるのに概況に雨が無い ${amountNoRainWord}）`);
  say("| 切れ目 gap | 時々雨の数 | うち断続 | 不明 | 時々雨（0.5mm 以上が2時間以上）の数 | うち断続 | 一時雨の数 | うち断続でない | 不明 | 基本が雨の数 | うち持続 | 一時雨で一時集中 |");
  say("|---|---|---|---|---|---|---|---|---|---|---|---|");
  for (const gap of [1, 2, 3, 4, 6]) {
    const defs = variant({ gap });
    const judged = us.filter((u) => rainy(u.s) && u.gaikyo).map((u) => ({ u, c: cls(u.gaikyo), r: gap === 3 && base.has(u) ? base.get(u)! : judgeAll(u, defs) }));
    const tk = judged.filter((x) => x.c.tokidoki && !x.c.ichiji);
    const tk2 = tk.filter((x) => valsOf(x.u.s).filter((v) => v !== null && v >= 0.5).length >= 2);
    const ic = judged.filter((x) => x.c.ichiji && !x.c.tokidoki);
    const bs = judged.filter((x) => x.c.basic);
    const st = (xs: typeof judged, ty: string, s: string) => xs.filter((x) => x.r[ty].state === s).length;
    const row = [period, gap, tk.length, st(tk, "intermittent", "match"), st(tk, "intermittent", "unknown"), tk2.length, st(tk2, "intermittent", "match"), ic.length, st(ic, "intermittent", "no"), st(ic, "intermittent", "unknown"), bs.length, st(bs, "steady", "match"), st(ic, "burst", "match")];
    c3Rows.push(row);
    say(`| ${gap}${gap === 3 ? "（仮）" : ""} | ${tk.length} | ${st(tk, "intermittent", "match")}（${pct(st(tk, "intermittent", "match"), tk.length)}%） | ${st(tk, "intermittent", "unknown")} | ${tk2.length} | ${st(tk2, "intermittent", "match")}（${pct(st(tk2, "intermittent", "match"), tk2.length)}%） | ${ic.length} | ${st(ic, "intermittent", "no")}（${pct(st(ic, "intermittent", "no"), ic.length)}%） | ${st(ic, "intermittent", "unknown")} | ${bs.length} | ${st(bs, "steady", "match")}（${pct(st(bs, "steady", "match"), bs.length)}%） | ${st(ic, "burst", "match")}（${pct(st(ic, "burst", "match"), ic.length)}%） |`);
    if (gap === 3) {
      const fmt = (u: Unit) => valsOf(u.s).map((v) => (v === null ? "x" : v)).join(" ");
      for (const x of tk.filter((x) => x.r.intermittent.state === "no").slice(0, 12)) outliers.push(["時々雨で断続でない", x.u.date, x.u.kind === "am" ? "昼" : "夜", x.u.gaikyo ?? "", fmt(x.u)]);
      for (const x of tk2.filter((x) => x.r.intermittent.state === "no").slice(0, 12)) outliers.push(["時々雨（2時間以上）で断続でない", x.u.date, x.u.kind === "am" ? "昼" : "夜", x.u.gaikyo ?? "", fmt(x.u)]);
      for (const x of ic.filter((x) => x.r.intermittent.state === "match").slice(0, 12)) outliers.push(["一時雨で断続", x.u.date, x.u.kind === "am" ? "昼" : "夜", x.u.gaikyo ?? "", fmt(x.u)]);
    }
  }
}
csv("c3.csv", c3Rows);
csv("c3_outliers_gap3.csv", outliers);

// ---- 6. 強まりの候補（日、欠測の無い日、雨の範囲が3時間以上）
say("\n## 6. 強まりの候補（日。欠測の無い日で、最初〜最後の 0.5mm 以上の時間が3時間以上のもの）");
const candRows: (string | number)[][] = [["date", "n", "A_slope", "B_incshare", "C_peakpos", "D_spearman", "ii_centroid", "lateShare", "current_match"]];
const rank = (xs: number[]) => {
  const idx = xs.map((v, i) => ({ v, i })).sort((a, b) => a.v - b.v);
  const r = new Array(xs.length).fill(0);
  for (let i = 0; i < idx.length; ) {
    let j = i;
    while (j + 1 < idx.length && idx[j + 1].v === idx[i].v) j++;
    for (let k = i; k <= j; k++) r[idx[k].i] = (i + j) / 2;
    i = j + 1;
  }
  return r;
};
const corr = (a: number[], b: number[]) => {
  const ma = a.reduce((s, x) => s + x, 0) / a.length, mb = b.reduce((s, x) => s + x, 0) / b.length;
  const num = a.reduce((s, x, i) => s + (x - ma) * (b[i] - mb), 0);
  const den = Math.sqrt(a.reduce((s, x) => s + (x - ma) ** 2, 0) * b.reduce((s, x) => s + (x - mb) ** 2, 0));
  return den ? num / den : 0;
};
type Cand = { A: number; B: number | null; C: number; D: number; ii: number; late: number | null; cur: boolean };
const cands: Cand[] = [];
for (const u of rainDays) {
  const v = valsOf(u.s);
  if (v.some((x) => x === null)) continue;
  const xs = v as number[];
  const i0 = xs.findIndex((x) => x >= 0.5), i1 = xs.length - 1 - [...xs].reverse().findIndex((x) => x >= 0.5);
  const seg = xs.slice(i0, i1 + 1);
  const n = seg.length;
  if (n < 3) continue;
  const t = seg.map((_, i) => i);
  const mt = (n - 1) / 2, mv = seg.reduce((a, x) => a + x, 0) / n;
  const A = t.reduce((a, x, i) => a + (x - mt) * (seg[i] - mv), 0) / t.reduce((a, x) => a + (x - mt) ** 2, 0);
  let inc = 0, dec = 0;
  for (let i = 1; i < n; i++) seg[i] > seg[i - 1] ? inc++ : seg[i] < seg[i - 1] ? dec++ : 0;
  const B = inc + dec ? inc / (inc + dec) : null;
  const C = seg.indexOf(Math.max(...seg)) / (n - 1);
  const D = corr(rank(t), rank(seg));
  const tot = seg.reduce((a, x) => a + x, 0);
  const ii = seg.reduce((a, x, i) => a + (i + 0.5) * x, 0) / tot / n;
  const r = base.get(u)!.intensifying;
  const late = (r.features?.claim.lateShare as number | undefined) ?? null;
  const cur = r.state === "match";
  cands.push({ A, B, C, D, ii, late, cur });
  candRows.push([u.date, n, A.toFixed(3), B === null ? "" : B.toFixed(3), C.toFixed(3), D.toFixed(3), ii.toFixed(3), late === null ? "" : late.toFixed(3), cur ? 1 : 0]);
}
csv("intensifying_candidates.csv", candRows);
const q = (xs: number[], p: number) => { const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
say(`- 対象：${cands.length} 日（雨のある日 ${rainDays.length} のうち）`);
const rules: [string, (c: Cand) => boolean][] = [
  ["いまの定義（後半優勢度 ≥0.4 かつ 期間全体の傾き >0）", (c) => c.cur],
  ["A 出来事の中の傾き >0", (c) => c.A > 0],
  ["B 増えた区間の割合 ≥0.6（同じ値の組は数えない）", (c) => c.B !== null && c.B >= 0.6],
  ["C ピークの位置 ≥2/3（最初の最大）", (c) => c.C >= 2 / 3],
  ["D 順位相関 ≥0.5", (c) => c.D >= 0.5],
  ["(ii) 量の重心 ≥0.6", (c) => c.ii >= 0.6],
];
say("| 規則 | 成り立つ日 | 割合 | いまの定義と両方 | いまの定義と片方だけ |");
say("|---|---|---|---|---|");
for (const [name, f] of rules) {
  const m = cands.filter(f).length, both = cands.filter((c) => f(c) && c.cur).length, xor = cands.filter((c) => f(c) !== c.cur).length;
  say(`| ${name} | ${m} | ${pct(m, cands.length)}% | ${both} | ${xor} |`);
}
for (const [k, f] of [["A", (c: Cand) => c.A], ["C", (c: Cand) => c.C], ["D", (c: Cand) => c.D], ["(ii)", (c: Cand) => c.ii]] as const)
  say(`- ${k} の分布（10・25・50・75・90%）：${[0.1, 0.25, 0.5, 0.75, 0.9].map((p) => q(cands.map(f), p).toFixed(2)).join("・")}`);
const lates = cands.map((c) => c.late).filter((x): x is number => x !== null);
say(`- 後半優勢度（いま）の分布：${[0.1, 0.25, 0.5, 0.75, 0.9].map((p) => q(lates, p).toFixed(2)).join("・")}（${lates.length} 日）`);

// ---- 7. 一時集中の内訳（12/2 メイン：雨の時間の長さ・日の合計量ごと）
say("\n## 7. 一時集中の内訳（日、雨のある日）");
const hoursOfRain = (u: Unit) => valsOf(u.s).filter((v) => v !== null && v >= 0.5).length;
const totalOf = (u: Unit) => valsOf(u.s).reduce<number>((a, v) => a + (v ?? 0), 0);
const binH = (n: number) => (n >= 13 ? "13〜" : n >= 9 ? "9〜12" : n >= 6 ? "6〜8" : String(n));
const binT = (t: number) => (t < 1 ? "0.5" : t < 2 ? "1〜1.5" : t < 3 ? "2〜2.5" : t < 5 ? "3〜4.5" : t < 10 ? "5〜9.5" : t < 20 ? "10〜19.5" : t < 50 ? "20〜49.5" : "50〜");
const burstRows: (string | number)[][] = [["by", "bin", "rain_days", "burst_match", "steady_match", "intermittent_match", "intensifying_match"]];
for (const [by, f, order] of [["雨の時間（0.5mm 以上の時間の数）", (u: Unit) => binH(hoursOfRain(u)), ["1", "2", "3", "4", "5", "6〜8", "9〜12", "13〜"]], ["日の合計（mm）", (u: Unit) => binT(totalOf(u)), ["0.5", "1〜1.5", "2〜2.5", "3〜4.5", "5〜9.5", "10〜19.5", "20〜49.5", "50〜"]]] as const) {
  say(`\n### ${by}ごと`);
  say("| 区分 | 雨の日 | 一時集中 | 割合 | 持続 | 断続 | 強まり |");
  say("|---|---|---|---|---|---|---|");
  for (const k of order) {
    const us = rainDays.filter((u) => f(u) === k);
    const m = (ty: string) => us.filter((u) => base.get(u)![ty].state === "match").length;
    burstRows.push([by, k, us.length, m("burst"), m("steady"), m("intermittent"), m("intensifying")]);
    say(`| ${k} | ${us.length} | ${m("burst")} | ${pct(m("burst"), us.length)}% | ${m("steady")} | ${m("intermittent")} | ${m("intensifying")} |`);
  }
}
const shortDays = rainDays.filter((u) => hoursOfRain(u) <= 2);
say(`- 雨の時間が1〜2時間の日：${shortDays.length} 日、うち一時集中 ${shortDays.filter((u) => base.get(u)!.burst.state === "match").length}。一時集中 ${all.burst.match} 日のうち、雨の時間が1〜2時間の日は ${shortDays.filter((u) => base.get(u)!.burst.state === "match").length}（${pct(shortDays.filter((u) => base.get(u)!.burst.state === "match").length, all.burst.match)}%）`);
csv("burst_breakdown.csv", burstRows);

// ---- 8. 一時集中の下限の候補（定義の写しの条件だけを変える。演算は同じ）
say("\n## 8. 一時集中に下限を足したら（日）");
const lbRows: (string | number)[][] = [["lower", "value", "burst_match", "burst_unknown", "rate", ...[0.5, 0.6, 0.7, 0.8, 0.9].map((c) => `conc_${c}`), "c2_ratio_prev", "c2_ratio_next"]];
say("| 下限 | 一時集中 | 割合 | 不明 | 集中度 0.5・0.6・0.7・0.8・0.9 の割合 | C2（0.7 の前後 ÷ 中央値） |");
say("|---|---|---|---|---|---|");
for (const [name, key, vals] of [["日の合計 ≥（mm）", "burstTotal", [0.5, 1, 2, 3, 5, 10]], ["雨の時間 ≥（時間）", "burstHit", [1, 2, 3, 4]]] as const) {
  for (const v of vals) {
    const r = [0.5, 0.6, 0.7, 0.8, 0.9].map((c) => {
      const defs = variant({ [key]: v, conc: c });
      const res = rainDays.map((u) => judgeAll(u, defs).burst.state);
      return { m: res.filter((x) => x === "match").length, unk: res.filter((x) => x === "unknown").length };
    });
    const rates = r.map((x) => x.m / rainDays.length);
    const steps = rates.slice(1).map((x, i) => Math.abs(x - rates[i]));
    const med = [...steps].sort((a, b) => a - b)[Math.floor(steps.length / 2)];
    const ratio = [steps[1], steps[2]].map((x) => (med ? (x / med).toFixed(2) : "—"));
    lbRows.push([key, v, r[2].m, r[2].unk, (100 * rates[2]).toFixed(1), ...rates.map((x) => (100 * x).toFixed(1)), ...ratio]);
    say(`| ${name.replace("≥", "≥ " + v)} | ${r[2].m} | ${pct(r[2].m, rainDays.length)}% | ${r[2].unk} | ${rates.map((x) => (100 * x).toFixed(1)).join("・")} | ${ratio.join("・")} |`);
  }
}
csv("burst_lower_bound.csv", lbRows);

writeFileSync(join(out, "report.md"), REPORT.join("\n") + "\n");
console.log(REPORT.join("\n"));
