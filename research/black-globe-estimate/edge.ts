// wpe-22 続き（#725、12/3 16:31 の 1〜5）：端と中心の確かめ。見方の決まりは「端と中心の確かめ.md」（結果の前に書いた）。
// 入力：analyze.ts --dump の毎時の誤差（評価の期間・調整の期間。一時ファイル）、冬の材料 wint-*.json、wconv.json。
// 出力は集計だけ（誤差の統計と、材料の分布）。黒球温度の値は出さない。
import { readdirSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";
const arg = (k: string, d: string) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const out = arg("out", "research/black-globe-estimate/out"), wdir = arg("winter", "research/black-globe-estimate/wdata");
const REPS = Number(arg("boot", "1000"));
mkdirSync(out, { recursive: true });
type D = { date: string; n: number; ta: number | null; rh: number | null; ws: number | null; rad: number | null; alt: number; e: number };
const EVAL = (JSON.parse(readFileSync(arg("eval", "/tmp/dump_eval.json"), "utf8")) as D[]);
const ADJ = (JSON.parse(readFileSync(arg("adj", "/tmp/dump_adj.json"), "utf8")) as D[]).filter((r) => !r.date.startsWith("2017-04") && !r.date.startsWith("2017-05"));
const L: string[] = []; const say = (s = "") => (L.push(s), console.log(s));
const csvs: Record<string, string[]> = {}; const csv = (n: string, l: string) => (csvs[n] ??= []).push(l);
let seed = 20261203;
const rnd = () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const pct = (xs: number[], p: number) => { const s = [...xs].sort((a, b) => a - b); const r = p * (s.length - 1), i = Math.floor(r); return i + 1 < s.length ? s[i] + (r - i) * (s[i + 1] - s[i]) : s[i]; };
const sg = (x: number, d = 2) => (x >= 0 ? "+" : "−") + Math.abs(x).toFixed(d);
const f2 = (x: number) => x.toFixed(2);

type V = { id: string; name: string; get: (r: D) => number | null; dayOnly: boolean; unit: number; unitName: string };
const VARS: V[] = [
  { id: "ta", name: "気温", get: (r) => r.ta, dayOnly: false, unit: 1, unitName: "K/℃" },
  { id: "rad", name: "全天日射", get: (r) => r.rad, dayOnly: true, unit: 100, unitName: "K/(100 W/m²)" },
  { id: "alt", name: "太陽の高さ", get: (r) => r.alt, dayOnly: true, unit: 10, unitName: "K/(10°)" },
  { id: "ws", name: "風速（換算後）", get: (r) => r.ws, dayOnly: false, unit: 1, unitName: "K/(m/s)" },
  { id: "rh", name: "湿度", get: (r) => r.rh, dayOnly: false, unit: 10, unitName: "K/(10%)" },
];
const isDay = (r: D) => r.alt > 0;
const SETS = (v: V): [string, (r: D) => boolean][] => (v.dayOnly ? [["昼", isDay]] : [["全部", () => true], ["昼", isDay], ["夜", (r) => !isDay(r)]]);
const BINS: [string, number, number][] = [["0〜1%", 0, 0.01], ["0〜5%", 0, 0.05], ...Array.from({ length: 10 }, (_, i) => [`${i * 10}〜${i * 10 + 10}%`, i / 10, i / 10 + 0.1] as [string, number, number]), ["95〜100%", 0.95, 1], ["99〜100%", 0.99, 1], ["中心 40〜60%", 0.4, 0.6]];

/** 日を単位に並べ直して、いくつかの組の MAE・偏りの幅を一度に出す（日ごとの足し合わせを先に作る）。fit があれば、組ごとの傾き（誤差 ÷ 材料）も。 */
function bootGroups(rs: D[], groups: ((r: D) => boolean)[], extra?: { x: (r: D) => number; sets: ((r: D) => boolean)[] }) {
  const G = groups.length, S = extra?.sets.length ?? 0;
  const byDay = new Map<string, Float64Array>();
  for (const r of rs) {
    let a = byDay.get(r.date); if (!a) { a = new Float64Array(G * 3 + S * 5); byDay.set(r.date, a); }
    for (let g = 0; g < G; g++) if (groups[g](r)) { a[g * 3]++; a[g * 3 + 1] += Math.abs(r.e); a[g * 3 + 2] += r.e; }
    for (let k = 0; k < S; k++) if (extra!.sets[k](r)) { const x = extra!.x(r), o = G * 3 + k * 5; a[o]++; a[o + 1] += x; a[o + 2] += r.e; a[o + 3] += x * x; a[o + 4] += x * r.e; }
  }
  const days = [...byDay.values()];
  const sumOf = (pick: (i: number) => Float64Array) => { const t = new Float64Array(G * 3 + S * 5); for (let i = 0; i < days.length; i++) { const a = pick(i); for (let j = 0; j < t.length; j++) t[j] += a[j]; } return t; };
  const slope = (t: Float64Array, k: number) => { const o = G * 3 + k * 5, n = t[o]; if (n < 10) return NaN; const sxx = t[o + 3] - (t[o + 1] * t[o + 1]) / n, sxy = t[o + 4] - (t[o + 1] * t[o + 2]) / n; return sxx > 0 ? sxy / sxx : NaN; };
  const p0 = sumOf((i) => days[i]);
  const dm: number[][] = groups.map(() => []), db: number[][] = groups.map(() => []), dx: number[][] = Array.from({ length: S }, () => []);
  for (let k = 0; k < REPS; k++) {
    const t = sumOf(() => days[Math.floor(rnd() * days.length)]);
    for (let g = 0; g < G; g++) if (t[g * 3] > 0) { dm[g].push(t[g * 3 + 1] / t[g * 3]); db[g].push(t[g * 3 + 2] / t[g * 3]); }
    for (let q = 0; q < S; q++) dx[q].push(slope(t, q));
  }
  const ok = (a: number[]) => a.filter(Number.isFinite);
  return {
    groups: groups.map((_, g) => ({ n: p0[g * 3], mae: p0[g * 3 + 1] / p0[g * 3], bias: p0[g * 3 + 2] / p0[g * 3], maeLo: pct(ok(dm[g]), 0.025), maeHi: pct(ok(dm[g]), 0.975), bLo: pct(ok(db[g]), 0.025), bHi: pct(ok(db[g]), 0.975) })),
    extra: dx, slopes: Array.from({ length: S }, (_, q) => slope(p0, q)),
  };
}

type EdgeRes = Record<string, { verdict: string; slopes: { lo: number[]; mid: number[]; hi: number[] }; end: Record<string, string> }>;
function part1and2(rs: D[], label: string): EdgeRes {
  const res: EdgeRes = {};
  say(`\n## ${label}：1. 材料ごとの、端と中心（(B)、MAE／偏り K、（ ）は偏りの 95% の幅）`);
  for (const v of VARS) for (const [sname, sf] of SETS(v)) {
    const sub = rs.filter((r) => sf(r) && v.get(r) != null);
    const xs = sub.map((r) => v.get(r)!).sort((a, b) => a - b);
    // 値の順で区切る（同じ値はどちらかに寄る）：順位で切る
    const order = [...sub].sort((a, b) => v.get(a)! - v.get(b)!), rank = new Map<D, number>(); order.forEach((r, i) => rank.set(r, i / order.length));
    const inBin = (lo: number, hi: number) => (r: D) => { const q = rank.get(r); return q != null && q >= lo && q < hi; };
    const edgeVal = (p: number) => pct(xs, p);
    // 傾き（3 つの区切り）
    const thirds = [inBin(0, 0.3), inBin(0.3, 0.7), inBin(0.7, 1)];
    const B = bootGroups(sub, BINS.map(([, lo, hi]) => inBin(lo, hi)), { x: (r) => v.get(r)! / v.unit, sets: [...thirds, () => true] });
    const g = B.groups, center = g[g.length - 1];
    say(`\n### ${v.name}（${sname}、${sub.length} 時刻。区切りの値：1% ${f2(edgeVal(0.01))}、5% ${f2(edgeVal(0.05))}、10% ${f2(edgeVal(0.1))}、40% ${f2(edgeVal(0.4))}、60% ${f2(edgeVal(0.6))}、90% ${f2(edgeVal(0.9))}、95% ${f2(edgeVal(0.95))}、99% ${f2(edgeVal(0.99))}）`);
    say(`| 区切り | 点 | MAE（95%） | 偏り（95%） | 決まり |\n|---|---|---|---|---|`);
    const verdicts: string[] = [];
    const endJ: Record<string, string> = {};
    BINS.forEach(([bn], i) => {
      const x = g[i];
      csv("edge_bins.csv", [label, v.id, sname, bn, x.n, f2(x.mae), f2(x.maeLo), f2(x.maeHi), f2(x.bias), f2(x.bLo), f2(x.bHi)].join(","));
      const judged = ["0〜5%", "0〜10%", "90〜100%", "95〜100%"].includes(bn);
      let j = "";
      if (judged) {
        const okM = x.mae <= center.mae + 0.5, okB = x.bLo >= -1 && x.bHi <= 1;
        j = okM && okB ? "同じ" : `ずれる（${!okM ? `MAE ${sg(x.mae - center.mae)}` : ""}${!okM && !okB ? "、" : ""}${!okB ? `偏り ${x.bias >= 0 ? "高め" : "低め"}` : ""}）`;
        endJ[bn] = j;
        if (!(okM && okB)) verdicts.push(`${bn} ${j}`);
      }
      say(`| ${bn} | ${x.n} | ${f2(x.mae)}（${f2(x.maeLo)}〜${f2(x.maeHi)}） | ${sg(x.bias)}（${sg(x.bLo)}〜${sg(x.bHi)}） | ${j} |`);
    });
    // 傾き
    const pts = B.slopes.slice(0, 3);
    const ex = B.extra; // [lo, mid, hi, all]
    const dlo = ex[0].map((x, i) => x - ex[1][i]), dhi = ex[2].map((x, i) => x - ex[1][i]);
    const strong = (end: number, dd: number[]) => { const lo = pct(dd.filter(Number.isFinite), 0.025), hi = pct(dd.filter(Number.isFinite), 0.975); return (lo > 0 || hi < 0) && Math.abs(end) > Math.abs(pts[1]) ? `強まる（${end > 0 ? "上へ行くほど高め" : "上へ行くほど低め"}の傾き）` : "強まらない"; };
    const ci = (a: number[]) => `${sg(pct(a.filter(Number.isFinite), 0.025))}〜${sg(pct(a.filter(Number.isFinite), 0.975))}`;
    say(`- 2. 傾き（${v.unitName}）：下の側 ${sg(pts[0])}（${ci(ex[0])}）、中 ${sg(pts[1])}（${ci(ex[1])}）、上の側 ${sg(pts[2])}（${ci(ex[2])}）、全体 ${sg(B.slopes[3])}。下の端：${strong(pts[0], dlo)}、上の端：${strong(pts[2], dhi)}。`);
    csv("edge_slopes.csv", [label, v.id, sname, ...[0, 1, 2].flatMap((i) => [f2(pts[i]), f2(pct(ex[i].filter(Number.isFinite), 0.025)), f2(pct(ex[i].filter(Number.isFinite), 0.975))]), strong(pts[0], dlo), strong(pts[2], dhi)].join(","));
    say(`- 1. 決まり：${verdicts.length ? verdicts.join("、") : "**端でも同じ**（10%・5% の両端）"}`);
    res[`${v.id}|${sname}`] = { verdict: verdicts.join("、"), slopes: { lo: [pct(ex[0].filter(Number.isFinite), 0.025), pct(ex[0].filter(Number.isFinite), 0.975)], mid: [], hi: [pct(ex[2].filter(Number.isFinite), 0.025), pct(ex[2].filter(Number.isFinite), 0.975)] }, end: endJ };
  }
  return res;
}
function part3(rs: D[], label: string) {
  say(`\n## ${label}：3. 端どうしが重なる所`);
  const q = (xs: number[], p: number) => pct(xs, p);
  const day = rs.filter(isDay), night = rs.filter((r) => !isDay(r));
  const taAll = rs.map((r) => r.ta!).filter((x) => x != null);
  const c4 = q(taAll, 0.4), c6 = q(taAll, 0.6);
  const center = bootGroups(rs, [(r) => r.ta != null && r.ta >= c4 && r.ta <= c6]).groups[0];
  say(`中心（全部の時刻の気温 40〜60%）：${center.n} 点、MAE ${f2(center.mae)}、偏り ${sg(center.bias)}`);
  say("| 隅 | 広さ | 点 | MAE（95%） | 偏り（95%） | 決まり |\n|---|---|---|---|---|---|");
  for (const w of [0.2, 0.3]) {
    const corners: [string, D[], (r: D) => boolean][] = [];
    const dTa = day.map((r) => r.ta!), dAlt = day.map((r) => r.alt), dWs = day.map((r) => r.ws!), dRad = day.map((r) => r.rad!), nTa = night.map((r) => r.ta!), nWs = night.map((r) => r.ws!);
    const t = { dTa: q(dTa, w), dAlt: q(dAlt, w), dWs: q(dWs, 1 - w), nTa: q(nTa, w), nWs: q(nWs, 1 - w), sTa: q(dTa, 1 - w), sRad: q(dRad, 1 - w), sWs: q(dWs, w) };
    corners.push(["冬に近い隅（昼）：気温 低・太陽 低・風 強", day, (r) => r.ta! <= t.dTa && r.alt <= t.dAlt && r.ws! >= t.dWs]);
    corners.push(["冬に近い隅（夜）：気温 低・風 強", night, (r) => r.ta! <= t.nTa && r.ws! >= t.nWs]);
    corners.push(["夏の盛りの隅（昼）：気温 高・日射 強・風 弱", day, (r) => r.ta! >= t.sTa && r.rad! >= t.sRad && r.ws! <= t.sWs]);
    for (const [name, set, f] of corners) {
      const x = bootGroups(set, [f]).groups[0];
      const okM = x.mae <= center.mae + 0.5, okB = x.bLo >= -1 && x.bHi <= 1;
      csv("edge_corners.csv", [label, name, w, x.n, f2(x.mae), f2(x.bias), f2(x.bLo), f2(x.bHi)].join(","));
      say(`| ${name} | ${w * 100}% | ${x.n} | ${x.n ? `${f2(x.mae)}（${f2(x.maeLo)}〜${f2(x.maeHi)}）` : "—"} | ${x.n ? `${sg(x.bias)}（${sg(x.bLo)}〜${sg(x.bHi)}）` : "—"} | ${x.n < 30 ? "点が 30 未満" : okM && okB ? "同じ" : `ずれる（${!okM ? `MAE ${sg(x.mae - center.mae)}` : ""}${!okM && !okB ? "、" : ""}${!okB ? `偏り ${x.bias >= 0 ? "高め" : "低め"}` : ""}）`} |`);
    }
  }
}

say("# 端と中心の確かめ（wpe-22、#725 12/3 16:31 の 1〜5）");
say(`- 評価の期間：${EVAL.length} 時刻（2023〜2025 年 4〜10 月）。調整の期間：${ADJ.length} 時刻（2017 年 6〜10 月と 2020〜2022 年）。(B)・実測の日射、主の評価と同じ決まり。95% の幅は日を単位に ${REPS} 回。`);
const rE = part1and2(EVAL, "評価の期間");
part3(EVAL, "評価の期間");
const rA = part1and2(ADJ, "調整の期間");
part3(ADJ, "調整の期間");

// ---- 4. 比べ
say("\n## 4. 調整の期間と評価の期間で、同じ形か");
say("| 材料（組） | 端の判定 評価 | 端の判定 調整 | 1 が同じ | 上の側の傾きの幅 評価／調整 | 下の側の傾きの幅 評価／調整 | 2 が重なる |\n|---|---|---|---|---|---|---|");
const ov = (a: number[], b: number[]) => a[0] <= b[1] && b[0] <= a[1];
for (const k of Object.keys(rE)) {
  const e = rE[k], a = rA[k]; if (!a) continue;
  const same1 = ["0〜5%", "0〜10%", "90〜100%", "95〜100%"].every((b) => (e.end[b] ?? "").slice(0, 3) === (a.end[b] ?? "").slice(0, 3) && (e.end[b]?.includes("高め") ?? false) === (a.end[b]?.includes("高め") ?? false));
  const same2 = ov(e.slopes.hi, a.slopes.hi) && ov(e.slopes.lo, a.slopes.lo);
  const [vid, sname] = k.split("|"); const vn = VARS.find((v) => v.id === vid)!.name;
  say(`| ${vn}（${sname}） | ${e.verdict || "同じ"} | ${a.verdict || "同じ"} | ${same1 ? "はい" : "いいえ"} | ${sg(e.slopes.hi[0])}〜${sg(e.slopes.hi[1])}／${sg(a.slopes.hi[0])}〜${sg(a.slopes.hi[1])} | ${sg(e.slopes.lo[0])}〜${sg(e.slopes.lo[1])}／${sg(a.slopes.lo[0])}〜${sg(a.slopes.lo[1])} | ${same2 ? "はい" : "いいえ"} |`);
}

// ---- 5. 冬
say("\n## 5. 冬がどれだけ外にあるか");
const W = JSON.parse(readFileSync(arg("wconv", "research/black-globe-estimate/wconv.json"), "utf8")) as { from: string; rLo: number; rHi: number; c: number[]; knots: [number, number][] };
const kn = W.knots, gconv = (x: number) => { if (x <= kn[0][0]) return x / W.rLo; if (x >= kn[kn.length - 1][0]) return x / W.rHi; let i = 1; while (kn[i][0] < x) i++; const t = (x - kn[i - 1][0]) / (kn[i][0] - kn[i - 1][0]); return kn[i - 1][1] + t * (kn[i][1] - kn[i - 1][1]); };
const seg = (n: number) => (n >= 8 && n <= 10 ? 0 : n >= 11 && n <= 21 ? 1 : 2);
type WR = { date: string; n: number; ta: number | null; rh: number | null; ws: number | null; radMeas: number | null; alt: number };
const WIN: D[] = [];
let wfail = 0;
for (const f of readdirSync(wdir).filter((f) => /^wint-\d{4}\.json$/.test(f))) {
  const j = JSON.parse(readFileSync(join(wdir, f), "utf8")) as { rows: WR[]; failed: string[] };
  wfail += j.failed.length;
  for (const r of j.rows) WIN.push({ date: r.date, n: r.n, ta: r.ta, rh: r.rh, ws: r.ws == null ? null : r.date >= W.from ? W.c[seg(r.n)] * gconv(r.ws) : r.ws, rad: r.radMeas, alt: r.alt, e: 0 });
}
say(`- 冬の材料：${WIN.length} 時刻（2017〜2025 年の 1・2・12 月、取れなかった日 ${wfail}）。2023-03-02 より後の風は wconv.json で換算（冬では確かめていない換算）。`);
say("| 材料（組） | 評価の範囲（最小〜最大） | 冬で下の外 | 冬で上の外 | 1〜99% の範囲 | 冬で 1% より下 | 冬で 99% より上 |\n|---|---|---|---|---|---|---|");
csv("edge_winter.csv", "var,set,eval_min,eval_max,winter_below,winter_above,eval_p1,eval_p99,winter_below_p1,winter_above_p99");
for (const v of VARS) for (const [sname, sf] of (v.dayOnly ? [["昼", isDay]] : [["全部", () => true], ["昼", isDay], ["夜", (r: D) => !isDay(r)]]) as [string, (r: D) => boolean][]) {
  const ev = EVAL.filter(sf).map(v.get).filter((x): x is number => x != null), wv = WIN.filter(sf).map(v.get).filter((x): x is number => x != null);
  const mn = Math.min(...ev), mx = Math.max(...ev), p1 = pct(ev, 0.01), p99 = pct(ev, 0.99);
  const fr = (f: (x: number) => boolean) => (100 * wv.filter(f).length) / wv.length;
  csv("edge_winter.csv", [v.id, sname, f2(mn), f2(mx), fr((x) => x < mn).toFixed(1), fr((x) => x > mx).toFixed(1), f2(p1), f2(p99), fr((x) => x < p1).toFixed(1), fr((x) => x > p99).toFixed(1)].join(","));
  say(`| ${v.name}（${sname}） | ${f2(mn)}〜${f2(mx)} | ${fr((x) => x < mn).toFixed(1)}% | ${fr((x) => x > mx).toFixed(1)}% | ${f2(p1)}〜${f2(p99)} | ${fr((x) => x < p1).toFixed(1)}% | ${fr((x) => x > p99).toFixed(1)}% |`);
}
// 重なり
const cellDay = (r: D) => (r.ta == null || r.ws == null ? null : `${Math.floor(r.ta / 2)}|${Math.floor(r.alt / 10)}|${Math.floor(r.ws)}`);
const cellNight = (r: D) => (r.ta == null || r.ws == null || r.rh == null ? null : `${Math.floor(r.ta / 2)}|${Math.floor(r.ws)}|${Math.floor(r.rh / 10)}`);
for (const [nm, f, cell] of [["昼（気温 2℃ × 太陽の高さ 10° × 風速 1 m/s）", isDay, cellDay], ["夜（気温 2℃ × 風速 1 m/s × 湿度 10%）", (r: D) => !isDay(r), cellNight]] as [string, (r: D) => boolean, (r: D) => string | null][]) {
  const cnt = new Map<string, number>(); for (const r of EVAL) if (f(r)) { const c = cell(r); if (c) cnt.set(c, (cnt.get(c) ?? 0) + 1); }
  const ws = WIN.filter(f).map(cell).filter((c): c is string => c != null);
  const out0 = ws.filter((c) => !cnt.has(c)).length, outFew = ws.filter((c) => (cnt.get(c) ?? 0) < 5).length;
  say(`- 重なり ${nm}：冬の ${ws.length} 時刻のうち、評価の期間に 1 つも無います目 ${((100 * out0) / ws.length).toFixed(1)}%、5 つ未満のます目 **${((100 * outFew) / ws.length).toFixed(1)}%**。`);
  csv("edge_winter.csv", [`overlap`, nm, "", "", "", "", "", "", ((100 * out0) / ws.length).toFixed(1), ((100 * outFew) / ws.length).toFixed(1)].join(","));
}

writeFileSync(join(out, "edge_report.md"), L.join("\n") + "\n");
for (const [n, ls] of Object.entries(csvs)) { writeFileSync(join(out, n), ls.join("\n") + "\n"); console.log(`CSV-BEGIN ${n}\n${ls.join("\n")}\nCSV-END ${n}`); }
