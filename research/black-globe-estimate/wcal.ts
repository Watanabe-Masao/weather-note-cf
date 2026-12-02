// wpe-22 続き（#725、12/3 2:47 のメインの差し替え）：風の高さの換算（2023-03-02 の移設 15.5 m → 58.8 m）が、統計的にどれぐらい確かか。
// 黒球温度の値は使わない（風速だけ）。評価の期間の黒球温度も読まない。
//   --meta：アメダス地点情報履歴（amdmaster.index4）と、高知県の地点の一覧（etrn の選び方の頁）から、対照の候補を並べる。
//   --fetch --station s:47893|a:<etrn の番号> --chunk Y：Y-03-01〜(Y+1)-02 末の時別の表（気象庁の過去の気象データ。アプリと同じ読み方）の風速・風向。
//   --era5：Open-Meteo の過去の天気の API（ERA5・ERA5-Land、高知の格子）の 10 m の風。
//   --analyze：1〜4 の集計と、5 で使う風の倍率（scales.txt）。
// 出典：気象庁ホームページ（過去の気象データ、地点情報履歴）、Open-Meteo（CC BY 4.0、ERA5 は Copernicus Climate Change Service）。
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import stations from "../../shared/stations.json";
import type { Station } from "../../shared/types";
import { solarAltitude, stationLatLon } from "../../shared/sunTimes";
import { parseTable, tableUrl } from "../../worker/src/jma-tables";

const arg = (k: string, d: string) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const has = (k: string) => process.argv.includes(`--${k}`);
const out = arg("out", "research/black-globe-estimate/out");
const dataDir = arg("data", "research/black-globe-estimate/wdata");
mkdirSync(out, { recursive: true });
mkdirSync(dataDir, { recursive: true });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const kochi = (stations as Station[]).find((s) => s.blockNo === "47893")!;
const ll = stationLatLon("47893")!;
const UA = { headers: { "user-agent": "weather-note-cf research (GitHub Actions, wpe-22)" } };
async function get(url: string, tries = 3): Promise<string | null> {
  for (let k = 0; k < tries; k++) {
    try { const r = await fetch(url, { ...UA, signal: AbortSignal.timeout(30_000) }); if (r.ok) { const t = await r.text(); await sleep(1000); return t; } } catch { /* もう一度 */ }
    await sleep(5000);
  }
  return null;
}
const DIRS = ["北", "北北東", "北東", "東北東", "東", "東南東", "南東", "南南東", "南", "南南西", "南西", "西南西", "西", "西北西", "北西", "北北西"];
const SECT = ["北", "北東", "東", "南東", "南", "南西", "西", "北西"];

// ---------------- meta
if (has("meta")) {
  const buf = new Uint8Array(await (await fetch("https://www.data.jma.go.jp/stats/data/mdrr/chiten/meta/amdmaster.index4", UA)).arrayBuffer());
  let txt = new TextDecoder("utf-8").decode(buf);
  if (txt.includes("�")) txt = new TextDecoder("shift_jis").decode(buf);
  const lines = txt.split(/\r?\n/).filter((l) => /^74\d{3},/.test(l));
  console.log(`META-BEGIN amdmaster 74xxx（${lines.length} 行）`);
  for (const l of lines) console.log(l);
  console.log("META-END");
  const pref = await get("https://www.data.jma.go.jp/obd/stats/etrn/select/prefecture.php?prec_no=74&block_no=&year=&month=&day=&view=");
  const pts = [...(pref ?? "").matchAll(/viewPoint\(([^)]*)\)/g)].map((m) => m[1].split(",").map((x) => x.trim().replace(/^'|'$/g, "")));
  const seen = new Set<string>();
  console.log("POINTS-BEGIN kind,block,name,lat,lon,dist_km,args");
  const rows: [number, string][] = [];
  for (const p of pts) {
    const key = p[0] + p[1]; if (seen.has(key)) continue; seen.add(key);
    const lat = +p[4] + +p[5] / 60, lon = +p[6] + +p[7] / 60;
    const dx = (lon - ll.lon) * 111.3 * Math.cos((ll.lat * Math.PI) / 180), dy = (lat - ll.lat) * 111.1;
    const dist = Math.hypot(dx, dy);
    rows.push([dist, [p[0], p[1], p[2], lat.toFixed(4), lon.toFixed(4), dist.toFixed(1), p.slice(8).join(" ")].join(",")]);
  }
  for (const [, r] of rows.sort((a, b) => a[0] - b[0])) console.log(r);
  console.log("POINTS-END");
}

// ---------------- fetch（時別の表）
type Hr = [string, number, number | null, string | null]; // 日付, 時(1〜24), 風速, 風向
if (has("fetch")) {
  const spec = arg("station", "s:47893"), chunk = Number(arg("chunk", "2020"));
  const [kind, block] = spec.split(":");
  const url = (y: number, m: number, d: number) => kind === "s"
    ? tableUrl({ ...kochi, blockNo: block } as Station, y, m, d)
    : `https://www.data.jma.go.jp/obd/stats/etrn/view/hourly_a1.php?prec_no=74&block_no=${block}&year=${y}&month=${m}&day=${d}&view=`;
  const rows: Hr[] = [];
  let failed = 0, shown = false;
  const end = Date.parse(`${chunk + 1}-03-01T00:00:00Z`);
  for (let t = Date.parse(`${chunk}-03-01T00:00:00Z`); t < end; t += 86_400_000) {
    const day = new Date(t).toISOString().slice(0, 10);
    const [y, m, d] = day.split("-").map(Number);
    const html = await get(url(y, m, d));
    if (!html) { failed++; continue; }
    try {
      for (const r of parseTable(html, true)) {
        const ok = r.quality.wind === "normal";
        rows.push([day, r.n, ok ? (r.wind as number) : null, (r.direction as string | null) ?? null]);
        if (!shown) { console.log(`見本 ${spec} ${day} ${r.n}時：風速 raw=${r.raw.wind} 風向 raw=${r.raw.direction}`); shown = true; }
      }
    } catch (e) { failed++; console.log(`読めず ${day}: ${(e as Error).message}`); }
  }
  const name = `wc-${kind}${block}-${chunk}.json`;
  writeFileSync(join(dataDir, name), JSON.stringify({ station: spec, chunk, failed, rows }));
  console.log(`${name}: ${rows.length} 時刻、取れなかった日 ${failed}、風速あり ${rows.filter((r) => r[2] != null).length}`);
}

// ---------------- ERA5（Open-Meteo）
if (has("era5")) {
  for (const model of ["era5", "era5_land"]) {
    const u = `https://archive-api.open-meteo.com/v1/archive?latitude=${ll.lat.toFixed(4)}&longitude=${ll.lon.toFixed(4)}&start_date=2020-03-01&end_date=2026-02-28&hourly=wind_speed_10m,wind_direction_10m&wind_speed_unit=ms&timezone=Asia%2FTokyo&models=${model}`;
    const t = await get(u);
    if (!t) { console.log(`${model}: 取れず`); continue; }
    const j = JSON.parse(t) as { latitude: number; longitude: number; elevation: number; hourly: { time: string[]; wind_speed_10m: (number | null)[]; wind_direction_10m: (number | null)[] } };
    const rows: Hr[] = [];
    j.hourly.time.forEach((tm, i) => {
      let day = tm.slice(0, 10), n = Number(tm.slice(11, 13));
      if (n === 0) { day = new Date(Date.parse(`${day}T00:00:00Z`) - 86_400_000).toISOString().slice(0, 10); n = 24; }
      const dg = j.hourly.wind_direction_10m[i];
      rows.push([day, n, j.hourly.wind_speed_10m[i], dg == null ? null : DIRS[Math.round(dg / 22.5) % 16]]);
    });
    writeFileSync(join(dataDir, `wc-${model}.json`), JSON.stringify({ station: model, grid: [j.latitude, j.longitude, j.elevation], rows }));
    console.log(`${model}: 格子 ${j.latitude},${j.longitude}（標高 ${j.elevation} m）、${rows.length} 時刻`);
  }
}

// ---------------- analyze
if (has("analyze")) {
  const L: string[] = [];
  const say = (s = "") => (L.push(s), console.log(s));
  const csvs: Record<string, string[]> = {};
  const csv = (name: string, line: string) => (csvs[name] ??= []).push(line);
  const B = Number(arg("boot", "1000"));
  // 系列を読む
  const series: Record<string, Map<string, { ws: number | null; dir: string | null }>> = {};
  for (const f of readdirSync(dataDir).filter((f) => /^wc-.*\.json$/.test(f))) {
    const j = JSON.parse(readFileSync(join(dataDir, f), "utf8")) as { station: string; rows: Hr[] };
    const key = j.station;
    const m = (series[key] ??= new Map());
    for (const [d, n, ws, dir] of j.rows) m.set(`${d}|${n}`, { ws, dir });
  }
  const K = series["s:47893"];
  if (!K) throw new Error("高知の時別の風が無い");
  const controls = Object.keys(series).filter((k) => k !== "s:47893" && [...series[k].values()].some((v) => v.ws != null)).sort();
  const NAMES: Record<string, string> = { "a:1249": "後免", "a:1476": "南国日章", era5: "ERA5" };
  // 時刻の表
  type H = { key: string; d: string; n: number; m: number; chunk: number; per: "B" | "A" | null; lit: boolean };
  const litOf = (d: string, n: number) => { for (let x = (n - 1) * 60 + 2.5; x < n * 60; x += 5) if (solarAltitude(d, x, ll.lat, ll.lon) > 0) return true; return false; };
  const hours: H[] = [];
  for (let t = Date.parse("2020-03-01T00:00:00Z"); t < Date.parse("2026-03-01T00:00:00Z"); t += 86_400_000) {
    const d = new Date(t).toISOString().slice(0, 10), y = +d.slice(0, 4), m = +d.slice(5, 7);
    const chunk = m >= 3 ? y : y - 1;
    const per = d <= "2023-02-28" ? "B" : d >= "2023-03-03" ? "A" : null;
    for (let n = 1; n <= 24; n++) hours.push({ key: `${d}|${n}`, d, n, m, chunk, per, lit: litOf(d, n) });
  }
  const ws = (s: string) => (h: H) => series[s].get(h.key)?.ws ?? null;
  const kws = ws("s:47893");
  const dirIdx = (s: string) => (h: H) => { const v = series[s].get(h.key)?.dir; const i = v ? DIRS.indexOf(v) : -1; return i < 0 ? null : Math.round(i / 2) % 8; };
  // 乱数（再現できるように種を固定）
  let seed = 20261203;
  const rnd = () => { seed |= 0; seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const pct = (xs: number[], p: number) => { const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.max(0, Math.round(p * (s.length - 1))))]; };
  const MONTHS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
  /** 月をそろえた比（後 ÷ 前）。系列ごとに Σ_月 後の月平均 ÷ Σ_月 前の月平均。日（または block 日のまとまり）を単位に、期間×月の中で並べ直す。 */
  function boot(hs: H[], getters: ((h: H) => number | null)[], combine: (R: number[]) => number, opt: { block?: number; months?: number[]; reps?: number } = {}) {
    const months = opt.months ?? MONTHS, G = getters.length, reps = opt.reps ?? B;
    const cells = new Map<string, Map<string, { s: number[]; c: number[] }>>();
    for (const h of hs) {
      if (!h.per || !months.includes(h.m)) continue;
      const vs = getters.map((g) => g(h));
      if (vs.every((v) => v == null)) continue;
      const ck = `${h.per}${h.m}`, cell = cells.get(ck) ?? new Map(); cells.set(ck, cell);
      const day = cell.get(h.d) ?? { s: Array(G).fill(0), c: Array(G).fill(0) }; cell.set(h.d, day);
      vs.forEach((v, g) => { if (v != null) { day.s[g] += v; day.c[g]++; } });
    }
    const blocks = new Map<string, { s: number[]; c: number[] }[]>();
    for (const [ck, cell] of cells) {
      const days = [...cell.keys()].sort(), bs: { s: number[]; c: number[] }[] = [], k = opt.block ?? 1;
      for (let i = 0; i < days.length; i += k) { const b = { s: Array(G).fill(0), c: Array(G).fill(0) }; for (const d of days.slice(i, i + k)) { const x = cell.get(d)!; for (let g = 0; g < G; g++) { b.s[g] += x.s[g]; b.c[g] += x.c[g]; } } bs.push(b); }
      blocks.set(ck, bs);
    }
    const useM = months.filter((m) => blocks.has(`B${m}`) && blocks.has(`A${m}`));
    const est = (pick: (ck: string) => { s: number[]; c: number[] }[]) => {
      const R: number[] = [];
      for (let g = 0; g < G; g++) {
        let a = 0, b = 0, okM = 0;
        for (const m of useM) {
          const sum = (bs: { s: number[]; c: number[] }[]) => { let s = 0, c = 0; for (const x of bs) { s += x.s[g]; c += x.c[g]; } return c ? s / c : NaN; };
          const ma = sum(pick(`A${m}`)), mb = sum(pick(`B${m}`));
          if (Number.isFinite(ma) && Number.isFinite(mb)) { a += ma; b += mb; okM++; }
        }
        R.push(okM ? a / b : NaN);
      }
      return combine(R);
    };
    const point = est((ck) => blocks.get(ck)!);
    const draws: number[] = [];
    for (let r = 0; r < reps; r++) draws.push(est((ck) => { const bs = blocks.get(ck)!; return bs.map(() => bs[Math.floor(rnd() * bs.length)]); }));
    const ok = draws.filter(Number.isFinite);
    return { est: point, lo: pct(ok, 0.025), hi: pct(ok, 0.975), months: useM.length, n: hs.filter((h) => h.per).length };
  }
  const H2 = Math.log(58.8 / 15.5);
  const f3 = (x: number) => x.toFixed(3), f2 = (x: number) => x.toFixed(2);
  const ci = (r: { est: number; lo: number; hi: number }) => `${f3(r.est)}（${f3(r.lo)}〜${f3(r.hi)}）`;
  const alpha = (r: { est: number; lo: number; hi: number }) => `${f3(Math.log(r.est) / H2)}（${f3(Math.log(r.lo) / H2)}〜${f3(Math.log(r.hi) / H2)}）`;
  const id = (R: number[]) => R[0];

  say("# 風の高さの換算の確かめ（wpe-22、#725 12/3 2:47 の 1〜5）");
  say(`- 前：2020-03-01〜2023-02-28（15.5 m）、後：2023-03-03〜2026-02-28（58.8 m）。移設の 3/1・3/2 は除いた。`);
  say(`- 高知の時別の表（毎正時の前 10 分間の平均風速、品質の印がない値だけ）。比は「同じ月どうし」：Σ_月 後の月平均 ÷ Σ_月 前の月平均（12 か月を同じ重み）。`);
  say(`- 95% の幅は、期間×月の中で日を単位に並べ直す（${B} 回、種は固定）。べき指数 α ＝ ln(比) ÷ ln(58.8/15.5)＝ln(比)÷${f3(H2)}。`);
  say(`- 対照：${controls.map((c) => NAMES[c] ?? c).join("、") || "なし"}（a:1249 後免・a:1476 南国日章はアメダス、era5 は Open-Meteo の ERA5）`);
  for (const c of controls) { const n = [...series[c].values()].filter((v) => v.ws != null).length; say(`  - ${c}：風速のある時刻 ${n}`); }
  const nK = hours.filter((h) => h.per && kws(h) != null).length;
  say(`- 高知の風速のある時刻：${nK}（前 ${hours.filter((h) => h.per === "B" && kws(h) != null).length}、後 ${hours.filter((h) => h.per === "A" && kws(h) != null).length}）`);

  // ---- 1. 割合と幅
  say("\n## 1. 換算の割合と、その幅");
  const R1 = boot(hours, [kws], id);
  const R1w = boot(hours, [kws], id, { block: 7 });
  const geo = (() => { const rs = MONTHS.map((m) => boot(hours.filter((h) => h.m === m), [kws], id, { reps: 1 }).est); return Math.exp(rs.reduce((a, x) => a + Math.log(x), 0) / rs.length); })();
  say(`- 比（後 ÷ 前）：**${ci(R1)}**、べき指数 α：**${alpha(R1)}**`);
  say(`- 参考：7 日のまとまりで並べ直すと ${ci(R1w)}（日どうしのつながりを残した幅）。月ごとの比の幾何平均 ${f3(geo)}。`);
  csv("wcal_ratio.csv", "group,n_hours,ratio,lo,hi,alpha,alpha_lo,alpha_hi");
  const row = (g: string, r: ReturnType<typeof boot>) => csv("wcal_ratio.csv", [g, r.n, f3(r.est), f3(r.lo), f3(r.hi), f3(Math.log(r.est) / H2), f3(Math.log(r.lo) / H2), f3(Math.log(r.hi) / H2)].join(","));
  row("全体（日）", R1); row("全体（7日）", R1w);

  // ---- 2. 割合が一定か
  say("\n## 2. 割合が一定か（比と 95% の幅。全体の比が幅の外なら ✕）");
  const mark = (r: { lo: number; hi: number }) => (R1.est < r.lo || R1.est > r.hi ? "✕" : "");
  const sub = (label: string, hs: H[], opt: { months?: number[] } = {}) => { const r = boot(hs, [kws], id, opt); row(label, r); return `| ${label} | ${hs.filter((h) => h.per && kws(h) != null && (!opt.months || opt.months.includes(h.m))).length} | ${ci(r)} | ${f3(Math.log(r.est) / H2)} | ${mark(r)} |`; };
  say("\n### 月");
  say("| 組 | 時刻 | 比（95%） | α | |\n|---|---|---|---|---|");
  for (const m of MONTHS) say(sub(`${m}月`, hours.filter((h) => h.m === m)));
  say("\n### 季節・昼夜");
  say("| 組 | 時刻 | 比（95%） | α | |\n|---|---|---|---|---|");
  for (const [nm, ms] of [["冬（12〜2月）", [12, 1, 2]], ["春（3〜5月）", [3, 4, 5]], ["夏（6〜8月）", [6, 7, 8]], ["秋（9〜11月）", [9, 10, 11]], ["4〜10月（黒球のある月）", [4, 5, 6, 7, 8, 9, 10]]] as [string, number[]][]) say(sub(nm, hours, { months: ms }));
  say(sub("昼", hours.filter((h) => h.lit)));
  say(sub("夜", hours.filter((h) => !h.lit)));
  const dn = boot(hours, [(h) => (h.lit ? null : kws(h)), (h) => (h.lit ? kws(h) : null)], (R) => R[0] / R[1]);
  say(`- 夜の比 ÷ 昼の比：${ci(dn)}（1 が幅の中なら、昼夜で同じ倍率と見てよい）`);

  say("\n### 風速の強さ（分位ごとの比：後の分位 ÷ 前の分位。期間×月の中で日を並べ直す、500 回）");
  const PS = [0.1, 0.25, 0.5, 0.75, 0.9, 0.95, 0.99];
  const byCell = (per: "A" | "B") => { const m = new Map<string, number[][]>(); for (const h of hours) { if (h.per !== per) continue; const v = kws(h); if (v == null) continue; const ck = String(h.m); const days = m.get(ck) ?? []; m.set(ck, days); const last = days[days.length - 1]; if (last && (last as unknown as { d?: string }).d === h.d) last.push(v); else { const a = [v] as number[] & { d?: string }; a.d = h.d; days.push(a); } } return m; };
  const cA = byCell("A"), cB = byCell("B");
  const flat = (m: Map<string, number[][]>, re: boolean) => { const o: number[] = []; for (const days of m.values()) for (let i = 0; i < days.length; i++) o.push(...days[re ? Math.floor(rnd() * days.length) : i]); return o; };
  const qa0 = flat(cA, false), qb0 = flat(cB, false);
  const qd: number[][] = PS.map(() => []);
  for (let r = 0; r < 500; r++) { const a = flat(cA, true), b = flat(cB, true); PS.forEach((p, i) => qd[i].push(pct(a, p) / pct(b, p))); }
  say("| 分位 | 前 m/s | 後 m/s | 比（95%） | |\n|---|---|---|---|---|");
  csv("wcal_quantile.csv", "p,before,after,ratio,lo,hi");
  PS.forEach((p, i) => { const r = { est: pct(qa0, p) / pct(qb0, p), lo: pct(qd[i], 0.025), hi: pct(qd[i], 0.975) }; csv("wcal_quantile.csv", [p, pct(qb0, p), pct(qa0, p), f3(r.est), f3(r.lo), f3(r.hi)].join(",")); say(`| ${p * 100}% | ${pct(qb0, p).toFixed(1)} | ${pct(qa0, p).toFixed(1)} | ${ci(r)} | ${mark(r)} |`); });
  {
    const ps = Array.from({ length: 19 }, (_, i) => (i + 1) * 0.05), xb = ps.map((p) => pct(qb0, p)), ya = ps.map((p) => pct(qa0, p));
    const mx = xb.reduce((a, x) => a + x, 0) / xb.length, my = ya.reduce((a, x) => a + x, 0) / ya.length;
    const b = xb.reduce((a, x, i) => a + (x - mx) * (ya[i] - my), 0) / xb.reduce((a, x) => a + (x - mx) ** 2, 0), a0 = my - b * mx;
    say(`- 分位どうしの直線（5〜95%）：後 ≒ ${f3(b)} × 前 ${a0 >= 0 ? "+" : "−"} ${f3(Math.abs(a0))} m/s（一定の倍率なら切片は 0）。風速の値は 0.1 m/s 刻みなので、分位の幅は粗い。`);
  }
  const calm = (per: "A" | "B", th: number) => { const xs = hours.filter((h) => h.per === per).map(kws).filter((v): v is number => v != null); return xs.filter((v) => v <= th).length / xs.length; };
  say(`- 静穏（≤0.2 m/s）の割合：前 ${(calm("B", 0.2) * 100).toFixed(1)}% → 後 ${(calm("A", 0.2) * 100).toFixed(1)}%。≤0.5 m/s：前 ${(calm("B", 0.5) * 100).toFixed(1)}% → 後 ${(calm("A", 0.5) * 100).toFixed(1)}%。`);

  // 対照の強さ・風向で分ける（移設に左右されない物差しで分ける）
  const ref = controls.find((c) => c.startsWith("a:")) ?? controls.find((c) => c === "era5") ?? controls[0];
  if (ref) {
    const rws = ws(ref), rdir = dirIdx(ref);
    const refAll = hours.filter((h) => h.per && rws(h) != null && kws(h) != null).map((h) => rws(h)!);
    const cuts = [0.2, 0.4, 0.6, 0.8].map((p) => pct(refAll, p));
    say(`\n### 対照（${ref}）の風の強さで分けた、高知の比（5 等分、境 ${cuts.map((x) => x.toFixed(1)).join("・")} m/s）`);
    say("| 組 | 時刻 | 比（95%） | α | |\n|---|---|---|---|---|");
    for (let i = 0; i < 5; i++) say(sub(`対照の風 ${i + 1}/5`, hours.filter((h) => { const v = rws(h); return v != null && (i === 0 || v > cuts[i - 1]) && (i === 4 || v <= cuts[i]); })));
    say(`\n### 風向（8 方位）で分けた比`);
    say(`対照（${ref}）の風向で分けた方を主に見る（高知の風向は移設で変わりうるため）。静穏は除く。`);
    say("| 組 | 時刻 | 比（95%） | α | |\n|---|---|---|---|---|");
    for (let s = 0; s < 8; s++) say(sub(`対照の風向 ${SECT[s]}`, hours.filter((h) => rdir(h) === s)));
  }
  say("\n高知自身の風向で分けた比（参考）と、風向の割合の変わり方：");
  say("| 風向 | 前の割合 | 後の割合 | 比（95%） | |\n|---|---|---|---|---|");
  const kdir = dirIdx("s:47893");
  const share = (per: "A" | "B", s: number) => { const xs = hours.filter((h) => h.per === per && series["s:47893"].get(h.key)?.dir != null); return xs.filter((h) => kdir(h) === s).length / xs.length; };
  for (let s = 0; s < 8; s++) { const r = boot(hours.filter((h) => kdir(h) === s), [kws], id); row(`高知の風向 ${SECT[s]}`, r); say(`| ${SECT[s]} | ${(share("B", s) * 100).toFixed(1)}% | ${(share("A", s) * 100).toFixed(1)}% | ${ci(r)} | ${mark(r)} |`); }

  // ---- 3. 差の差
  say("\n## 3. 気候の年ごとの違いとの切り分け（差の差）");
  say("高知と対照の両方に値がある時刻だけを使う。差の差 ＝（高知の後 ÷ 前）÷（対照の後 ÷ 前）。日を単位に、両方を同じ日で並べ直す。");
  say("| 対照 | 時刻 | 高知の比 | 対照の比 | 差の差（移設の分）| α |\n|---|---|---|---|---|---|");
  csv("wcal_did.csv", "control,group,n_hours,kochi,control_ratio,did,lo,hi,alpha");
  const did: Record<string, ReturnType<typeof boot>> = {};
  for (const c of controls) {
    const cw = ws(c);
    const pk = (h: H) => (cw(h) != null ? kws(h) : null), pc = (h: H) => (kws(h) != null ? cw(h) : null);
    for (const [g, hs] of [["全体", hours], ["昼", hours.filter((h) => h.lit)], ["夜", hours.filter((h) => !h.lit)], ["4〜10月", hours.filter((h) => h.m >= 4 && h.m <= 10)]] as [string, H[]][]) {
      const rk = boot(hs, [pk], id, { reps: 1 }).est, rc = boot(hs, [pc], id, { reps: 1 }).est;
      const r = boot(hs, [pk, pc], (R) => R[0] / R[1]);
      if (g === "全体") did[c] = r;
      const n = hs.filter((h) => h.per && pk(h) != null).length;
      csv("wcal_did.csv", [c, g, n, f3(rk), f3(rc), f3(r.est), f3(r.lo), f3(r.hi), f3(Math.log(r.est) / H2)].join(","));
      say(`| ${c} ${g} | ${n} | ${f3(rk)} | ${f3(rc)} | ${ci(r)} | ${alpha(r)} |`);
    }
  }
  say("\n年ごと（3 月〜翌 2 月）の「高知 ÷ 対照」（両方に値がある時刻の平均の比）。前の 3 年・後の 3 年の中のばらつきと、前後の段差を比べる：");
  say(`| 年 | 高知の平均 | ${controls.map((c) => `${c} の平均 | 高知÷${c}`).join(" | ")} |`);
  say(`|---|---|${controls.map(() => "---|---").join("|")}|`);
  csv("wcal_annual.csv", `chunk,kochi_mean,${controls.map((c) => `${c}_mean,kochi_over_${c}`).join(",")}`);
  for (let y = 2020; y <= 2025; y++) {
    const hs = hours.filter((h) => h.chunk === y && kws(h) != null);
    const mk = hs.reduce((a, h) => a + kws(h)!, 0) / hs.length;
    const cells = controls.map((c) => { const cw = ws(c), p = hs.filter((h) => cw(h) != null); const a = p.reduce((s, h) => s + kws(h)!, 0) / p.length, b = p.reduce((s, h) => s + cw(h)!, 0) / p.length; return [b, a / b]; });
    csv("wcal_annual.csv", [y, f3(mk), ...cells.flatMap(([b, r]) => [f3(b), f3(r)])].join(","));
    say(`| ${y}-03〜${y + 1}-02 | ${f2(mk)} | ${cells.map(([b, r]) => `${f2(b)} | ${f3(r)}`).join(" | ")} |`);
  }
  say("\n月ごとの差の差（対照ごと）：");
  say(`| 月 | ${controls.join(" | ")} |\n|---|${controls.map(() => "---").join("|")}|`);
  for (const m of MONTHS) say(`| ${m}月 | ${controls.map((c) => { const cw = ws(c); const hs = hours.filter((h) => h.m === m); return ci(boot(hs, [(h) => (cw(h) != null ? kws(h) : null), (h) => (kws(h) != null ? cw(h) : null)], (R) => R[0] / R[1], { reps: 300 })); }).join(" | ")} |`);

  // ---- 4. 当てはめの確かめ
  say("\n## 4. 当てはめの確かめ（後の 1 年目で割合を決め、2・3 年目に当てる）");
  const yr1 = boot(hours.filter((h) => h.per === "B" || h.chunk === 2023), [kws], id);
  say(`- 1 年目（2023-03〜2024-02）と前の 3 年で決めた比：${ci(yr1)}`);
  const dist = (xs: number[]) => ({ mean: xs.reduce((a, x) => a + x, 0) / xs.length, q: [0.1, 0.25, 0.5, 0.75, 0.9].map((p) => pct(xs, p)) });
  const vals = (f: (h: H) => boolean) => hours.filter((h) => f(h) && kws(h) != null).map((h) => kws(h)!);
  const before = dist(vals((h) => h.per === "B"));
  say(`- 前（3 年）の分布：平均 ${f2(before.mean)}、分位 10/25/50/75/90% ＝ ${before.q.map((x) => x.toFixed(1)).join("／")} m/s`);
  say("| 年 | そのまま：平均の差 | 換算：平均の差 | 換算：分位の差（10/25/50/75/90%） |\n|---|---|---|---|");
  csv("wcal_holdout.csv", "year,raw_mean_diff,conv_mean_diff,conv_q10,conv_q25,conv_q50,conv_q75,conv_q90");
  for (const y of [2024, 2025]) {
    const raw = vals((h) => h.chunk === y), conv = dist(raw.map((v) => v / yr1.est)), rd = dist(raw);
    const qd2 = conv.q.map((x, i) => x - before.q[i]);
    csv("wcal_holdout.csv", [y, f3(rd.mean - before.mean), f3(conv.mean - before.mean), ...qd2.map(f3)].join(","));
    say(`| ${y}-03〜${y + 1}-02 | ${(rd.mean - before.mean >= 0 ? "+" : "") + f2(rd.mean - before.mean)} | ${(conv.mean - before.mean >= 0 ? "+" : "") + f2(conv.mean - before.mean)} | ${qd2.map((x) => (x >= 0 ? "+" : "") + x.toFixed(2)).join("／")} |`);
  }
  say("\n物差し（移設のない年どうしのばらつき）：前の各年を、残りの 2 年と比べた平均の差・分位の差");
  say("| 年 | 平均の差 | 分位の差（10/25/50/75/90%） |\n|---|---|---|");
  for (const y of [2020, 2021, 2022]) {
    const a = dist(vals((h) => h.chunk === y)), b = dist(vals((h) => h.per === "B" && h.chunk !== y));
    say(`| ${y}-03〜${y + 1}-02 | ${(a.mean - b.mean >= 0 ? "+" : "") + f2(a.mean - b.mean)} | ${a.q.map((x, i) => x - b.q[i]).map((x) => (x >= 0 ? "+" : "") + x.toFixed(2)).join("／")} |`);
  }
  if (controls.length) {
    say("\n同じ年の対照の平均（前の 3 年の平均との差）：");
    for (const c of controls) { const cw = ws(c); const mb = (f: (h: H) => boolean) => { const xs = hours.filter((h) => f(h) && cw(h) != null).map((h) => cw(h)!); return xs.reduce((a, x) => a + x, 0) / xs.length; }; const b = mb((h) => h.per === "B"); say(`- ${c}：${[2023, 2024, 2025].map((y) => `${y} ${(mb((h) => h.chunk === y) - b >= 0 ? "+" : "") + f2(mb((h) => h.chunk === y) - b)}`).join("、")} m/s`); }
  }

  // ---- 5 で使う倍率
  const lines = [`R ${R1.est} ${R1.lo} ${R1.hi}`];
  for (const [c, r] of Object.entries(did)) lines.push(`DID_${c.replace(/[^a-z0-9]/gi, "")} ${r.est} ${r.lo} ${r.hi}`);
  writeFileSync(join(out, "scales.txt"), lines.join("\n") + "\n");
  say("\n## 5 で使う倍率（調整の期間の風にかける）");
  say(`- 本当の比が幅の下の端・上の端のとき、比 ${f3(R1.est)} で換算した風は、15.5 m 相当の × (端 ÷ ${f3(R1.est)}) になる：下の端 ×${f3(R1.lo / R1.est)}、上の端 ×${f3(R1.hi / R1.est)}。換算しないときは ×${f3(R1.est)}。`);
  for (const [c, r] of Object.entries(did)) say(`- 差の差（${c}）の幅で見ると：×${f3(r.lo / R1.est)}〜×${f3(r.hi / R1.est)}（比 ${f3(R1.est)} で換算したとき）`);

  writeFileSync(join(out, "wcal_report.md"), L.join("\n") + "\n");
  for (const [n, ls] of Object.entries(csvs)) { writeFileSync(join(out, n), ls.join("\n") + "\n"); console.log(`CSV-BEGIN ${n}\n${ls.join("\n")}\nCSV-END ${n}`); }
}
