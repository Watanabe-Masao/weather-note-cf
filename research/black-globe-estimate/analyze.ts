// wpe-22 続き：黒球温度の推定の式を、調整の期間（2018〜2022）で決め（--adjust）、評価の期間（2023〜2025）で1回だけ照らす（--eval）。
// 式：(A) 環境省の回帰式 2.7（0.17 の前の符号 ＋・− の両方）、(B) Liljegren ほか 2008（PyWBGT の移植の形。直径 0.15 m、風＝気象台の風×k）、
// (C) 経験の式 ΔTg = a·S_g + b·√WS + c。材料の日射は (a) 気象台の実測、(b) sunshineRadiation（日照から推し量る）。
// 決まり：式の候補と評価の決まり（案）.md（12/2 承認）。値はリポジトリに置かない（集計だけ）。
import { readdirSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const arg = (k: string, d: string) => {
  const i = process.argv.indexOf(`--${k}`);
  return i > 0 ? process.argv[i + 1] : d;
};
const EVAL = process.argv.includes("--eval");
// --sens：12/3 の差し替え 5（風の換算の幅の効き方）。調整の期間だけを読み、params.json の数（k・照り返し）のまま、風に --wscale をかけて流す。数は決め直さない。
const SENS = process.argv.includes("--sens"), WSCALE = Number(process.argv.includes("--wscale") ? process.argv[process.argv.indexOf("--wscale") + 1] : "1");
const FIXED = EVAL || SENS;
const dataDir = arg("data", "research/black-globe-estimate/data");
const out = arg("out", "research/black-globe-estimate/out");
const paramsFile = arg("params", "research/black-globe-estimate/params.json");
mkdirSync(out, { recursive: true });

type R = { q?: number | null; date: string; n: number; tg: number | null; ta: number | null; rh: number | null; p: number | null; ws: number | null; sun: number | null; radMeas: number | null; radEst: number | null; cosz: number; lit: number; alt: number };
const files = readdirSync(dataDir).filter((f) => /^bg-\d{4}\.json$/.test(f));
const years = files.map((f) => Number(f.slice(3, 7))).filter((y) => y >= Number(arg("from-year", "0"))).sort();
if (!EVAL && years.some((y) => y >= 2023)) throw new Error("評価の期間のデータがある。調整では読まない");
// 12/3 17:25：2026 年 4〜10 月の比べ（--y2026）は 2026 年だけを読む。それ以外の --eval は評価の期間だけ。
const Y2026 = process.argv.includes("--y2026");
if (EVAL && !Y2026 && years.some((y) => y < 2023 || y > 2025)) throw new Error("--eval では評価の期間だけを読む");
if (EVAL && Y2026 && years.some((y) => y !== 2026)) throw new Error("--y2026 では 2026 年だけを読む");
const all: R[] = files.filter((f) => Number(f.slice(3, 7)) >= Number(arg("from-year", "0"))).flatMap((f) => (JSON.parse(readFileSync(join(dataDir, f), "utf8")) as { rows: R[] }).rows);
// 12/3 13:21 の確定：2023-03-02 より後の風を 15.5 m 相当に換算する（wconv.json、(B) 全体の分位の対応表＋区切りごとの高さ）。--wconv none で換算なし（参考）。
const PJ = FIXED ? (JSON.parse(readFileSync(paramsFile, "utf8")) as { q4?: boolean; wconv?: string; night?: { lo: number; hi: number; N: number } }) : {};
const WCONV = arg("wconv", PJ.wconv ?? "none");
const convNote: string[] = [];
if (EVAL && WCONV !== "none") {
  const W = JSON.parse(readFileSync(join(paramsFile, "..", WCONV), "utf8")) as { from: string; rLo: number; rHi: number; c: number[]; knots: [number, number][] };
  const kn = W.knots, g = (x: number) => { if (x <= kn[0][0]) return x / W.rLo; if (x >= kn[kn.length - 1][0]) return x / W.rHi; let i = 1; while (kn[i][0] < x) i++; const t = (x - kn[i - 1][0]) / (kn[i][0] - kn[i - 1][0]); return kn[i - 1][1] + t * (kn[i][1] - kn[i - 1][1]); };
  const seg = (n: number) => (n >= 8 && n <= 10 ? 0 : n >= 11 && n <= 21 ? 1 : 2);
  let c = 0, sb = 0, sa = 0;
  for (const r of all) if (r.ws != null && r.date >= W.from) { const v = r.ws; r.ws = W.c[seg(r.n)] * g(v); sb += v; sa += r.ws; c++; }
  convNote.push(`風の換算（${WCONV}）：${c} 時刻、平均 ${(sb / c).toFixed(2)} → ${(sa / c).toFixed(2)} m/s`);
}
if (WSCALE !== 1) { if (!SENS && !EVAL) throw new Error("--wscale は --sens か --eval（参考）だけ"); for (const r of all) if (r.ws != null) r.ws *= WSCALE; convNote.push(`風にさらに ×${WSCALE}（参考）`); }
const Q4 = FIXED ? PJ.q4 === true : process.argv.includes("--q4");
// 12/3 13:21 の確定：夜の測りの異常。品質 4 の夜（太陽の高さ ≤0）の「黒球温度 − 気温」が [lo, hi] の外の時刻は外す。外の時刻がその日の夜に N 時間以上ある日は、昼も含めて丸ごと外す。
let allx = all;
if (FIXED && PJ.night) {
  const { lo, hi, N } = PJ.night;
  const isOut = (r: R) => (!Q4 || r.q === 4) && r.alt <= 0 && r.tg != null && r.ta != null && (r.tg - r.ta < lo || r.tg - r.ta > hi);
  const per = new Map<string, number>(); for (const r of all) if (isOut(r)) per.set(r.date, (per.get(r.date) ?? 0) + 1);
  const days = new Set([...per].filter(([, n]) => n >= N).map(([d]) => d));
  allx = all.filter((r) => !isOut(r) && !days.has(r.date));
  const dropped = all.filter((r) => days.has(r.date) && (!Q4 || r.q === 4) && r.tg != null).length;
  convNote.push(`夜の測りの異常（境 ${lo}〜+${hi} K、日を丸ごと外す N ＝ ${N}）：外の夜の時刻 ${[...per.values()].reduce((a, x) => a + x, 0)}（年ごと ${years.map((y) => `${y} ${[...per].filter(([d]) => d.startsWith(String(y))).reduce((a, [, n]) => a + n, 0)}`).join("・")}）、丸ごと外した日 ${days.size}（${[...days].sort().join("・") || "なし"}）、その日の品質 4 の時刻 ${dropped}`);
}
const ok = allx.filter((r) => (!Q4 || r.q === 4) && r.tg != null && r.ta != null && r.ws != null && r.rh != null && r.radMeas != null);

// ---- 式
const SIGMA = 5.6696e-8, MAIR = 28.97, MH2O = 18.015, RGAS = 8314.34, CP = 1003.5;
const RAIR = RGAS / MAIR, PR = CP / (CP + 1.25 * RAIR);
// 地面の照り返し：12/3 の調べ（diag.ts）で 0.45 → 0.2 に決め直す案（観測露場の芝・アプリの SolarCal と同じ）。--asfc で指定。
const PRE = FIXED ? (JSON.parse(readFileSync(paramsFile, "utf8")) as { asfc?: number; kmax?: number }) : {};
const D = 0.15, EG = 0.95, AG = 0.05, ASFC = PRE.asfc ?? Number(arg("asfc", "0.45"));
const KMAX = PRE.kmax ?? Number(arg("kmax", "1.5")), FROM = Number(arg("from-year", "0"));
const ASFC_MU = process.argv.includes("--asfc-mu");
const visc = (T: number) => (0.0000026693 * Math.sqrt(28.97 * T)) / (13.082689 * (1.2945 - T / 1141.176470588));
const tcond = (T: number) => (CP + 1.25 * RAIR) * visc(T);
const esat = (T: number, ps: number) => (T > 273.15 ? 611.21 * Math.exp((17.502 * (T - 273.15)) / (T - 32.18)) * (1.0007 + 3.46e-6 * ps / 100) : 611.15 * Math.exp((22.452 * (T - 273.15)) / (T - 0.6)) * (1.0003 + 4.18e-6 * ps / 100));
const emisAtm = (T: number, rh: number, ps: number) => 0.575 * Math.pow(rh * 0.01 * esat(T, ps) * 0.01, 0.143);
const hSphere = (T: number, ps: number, u: number) => {
  const rho = ps / (RAIR * T);
  const re = (u * rho * D) / visc(T);
  return ((2 + 0.6 * Math.sqrt(re) * Math.pow(PR, 0.3333)) * tcond(T)) / D;
};
/** 直達の割合（Liljegren：S* = S / (1367 cos θ / d²)、上限 0.85。f = exp(3 − 1.34 S* − 1.65/S*)、0〜0.9）。 */
const fdirOf = (sr: number, cosz: number, date: string) => {
  if (cosz <= Math.cos((89.5 * Math.PI) / 180) || sr <= 0) return 0;
  const doy = (Date.parse(`${date}T00:00:00Z`) - Date.parse(`${date.slice(0, 4)}-01-01T00:00:00Z`)) / 86_400_000;
  const g = ((357.528 + 0.9856003 * (doy + 365.25 * (Number(date.slice(0, 4)) - 2000))) % 360) * (Math.PI / 180);
  const d = 1.00014 - 0.01671 * Math.cos(g) - 0.00014 * Math.cos(2 * g);
  const s = Math.min(sr / ((1367 * cosz) / (d * d)), 0.85);
  return Math.max(0, Math.min(0.9, Math.exp(3 - 1.34 * s - 1.65 / s)));
};
function liljegren(r: R, sr: number, k: number): number {
  const T = r.ta! + 273.15, ps = (r.p ?? 1013.25) * 100, u = Math.max(k * r.ws!, 0.13);
  const f = fdirOf(sr, r.cosz, r.date);
  // 12/3 17:25：候補式 R3（--asfc-mu）は、照り返しを太陽の高さで変える（Briegleb ほか 1986 の形、α₀ ＝ 0.2、d ＝ 0.4）。
  const asf = ASFC_MU ? (0.2 * 1.4) / (1 + 0.8 * Math.max(r.cosz, 0)) : ASFC;
  const c0 = 0.5 * (1 + emisAtm(T, r.rh!, ps)) * T ** 4 + (sr * (1 - AG) * (1 + (r.cosz > 0 ? 0.5 / r.cosz - 1 : 0) * f + asf)) / (2 * EG * SIGMA);
  const fn = (x: number) => c0 - (hSphere(0.5 * (T + x), ps, u) / (EG * SIGMA)) * (x - T) - x ** 4;
  let a = T - 50, b = T + 90;
  for (let i = 0; i < 60; i++) {
    const m = 0.5 * (a + b);
    fn(m) > 0 ? (a = m) : (b = m);
  }
  return 0.5 * (a + b) - 273.15;
}
const moe = (r: R, sr: number, sign: number) => r.ta! + sign * 0.17 + 0.029 * sr - 0.48 * Math.sqrt(r.ws!) - 1.27e-5 * sr * sr;
const sg = (r: R, sr: number) => {
  if (sr <= 0) return 0;
  const f = fdirOf(sr, r.cosz, r.date);
  const sinh = Math.max(Math.sin((Math.max(r.alt, 0) * Math.PI) / 180), 0.1);
  return sr * (1 - f + f / (2 * sinh));
};
type Rad = "radMeas" | "radEst";
const srOf = (r: R, rad: Rad) => r[rad];

// ---- 組
const q = (xs: number[], p: number) => [...xs].sort((a, b) => a - b)[Math.floor(p * (xs.length - 1))];
let params: { q4?: boolean; asfc?: number; kmax?: number; fromYear?: number; s3: number; s4: number; B: Record<Rad, { k: number }>; C: Record<Rad, { a: number; b: number; c: number }>; chosen?: string } = FIXED
  ? JSON.parse(readFileSync(paramsFile, "utf8"))
  : { asfc: ASFC, kmax: KMAX, fromYear: FROM, q4: Q4, s3: +q(ok.map((r) => r.ta!), 0.2).toFixed(1), s4: +q(ok.map((r) => r.ws!), 0.8).toFixed(1), B: {} as never, C: {} as never };
const groups: [string, (r: R) => boolean][] = [
  ["全体", () => true],
  ["昼（太陽の高さ >0°）", (r) => r.alt > 0],
  ["夜", (r) => r.alt <= 0],
  ["晴れの昼（日照 ≥0.8）", (r) => r.alt > 0 && (r.sun ?? 0) >= 0.8],
  ["曇りの昼（日照 0）", (r) => r.alt > 0 && (r.sun ?? 0) === 0],
  ["太陽の高さ 0〜15°", (r) => r.alt > 0 && r.alt < 15],
  ["太陽の高さ 15〜34°", (r) => r.alt >= 15 && r.alt < 34],
  ["太陽の高さ 34° 以上", (r) => r.alt >= 34],
  ["風 <2", (r) => r.ws! < 2],
  ["風 2〜4", (r) => r.ws! >= 2 && r.ws! < 4],
  ["風 ≥4", (r) => r.ws! >= 4],
  ["S1 太陽の低い昼（0〜34°）", (r) => r.alt > 0 && r.alt < 34],
  ["S2 4月と10月", (r) => ["04", "10"].includes(r.date.slice(5, 7))],
  [`S3 寒めの時間（気温 ≤${params.s3}℃）`, (r) => r.ta! <= params.s3],
  [`S4 風の強い時間（風 ≥${params.s4} m/s）`, (r) => r.ws! >= params.s4],
  ...years.map((y) => [`年 ${y}`, (r: R) => r.date.startsWith(String(y))] as [string, (r: R) => boolean]),
];
const stats = (rs: R[], est: (r: R) => number | null) => {
  const e = rs.map((r) => { const v = est(r); return v === null || !Number.isFinite(v) ? null : v - r.tg!; }).filter((x): x is number => x !== null);
  if (!e.length) return { n: 0, mae: NaN, bias: NaN, rmse: NaN };
  return { n: e.length, mae: e.reduce((a, x) => a + Math.abs(x), 0) / e.length, bias: e.reduce((a, x) => a + x, 0) / e.length, rmse: Math.sqrt(e.reduce((a, x) => a + x * x, 0) / e.length) };
};

// ---- 調整：B の k、C の a・b・c を決める（材料ごと）
const L: string[] = [];
const say = (s = "") => (L.push(s), console.log(s));
if (ASFC_MU) convNote.push("候補式 R3：照り返しを太陽の高さで変える（α ＝ 0.28 ÷ (1 ＋ 0.8 cos 天頂角)）");
say(`# wpe-22 続き：黒球温度の推定（${EVAL ? "評価" : SENS ? `調整の期間の感度（風 ×${WSCALE}、数は params.json のまま）` : "調整"}の期間 ${years.join("・")}）`);
for (const x of convNote) say(`- ${x}`);
say(`- 時間：${all.length}、黒球と材料（実測の日射）がそろう ${ok.length}${Q4 ? "（品質コード 4 の時刻だけ）" : ""}。地面の照り返し ${ASFC}、k の上限 ${KMAX}`);
const okEst = (rad: Rad) => ok.filter((r) => r[rad] != null);
if (!FIXED) {
  for (const rad of ["radMeas", "radEst"] as Rad[]) {
    const rs = okEst(rad);
    let best = { k: 0, mae: Infinity };
    const scan: string[] = [];
    for (let k = 0.2; k <= KMAX + 0.0001; k += 0.05) {
      const m = stats(rs, (r) => liljegren(r, srOf(r, rad)!, k)).mae;
      scan.push(`${k.toFixed(2)}→${m.toFixed(2)}`);
      if (m < best.mae) best = { k: +k.toFixed(2), mae: m };
    }
    params.B[rad] = { k: best.k };
    say(`- (B) k の走査（${rad}、全体の MAE）：${scan.join("、")} → k ＝ ${best.k}`);
    // C：最小二乗（ΔTg = a·Sg + b·√WS + c）
    const X = rs.map((r) => [sg(r, srOf(r, rad)!), Math.sqrt(r.ws!), 1]);
    const y = rs.map((r) => r.tg! - r.ta!);
    const XtX = [0, 1, 2].map((i) => [0, 1, 2].map((j) => X.reduce((s, x) => s + x[i] * x[j], 0)));
    const Xty = [0, 1, 2].map((i) => X.reduce((s, x, n) => s + x[i] * y[n], 0));
    const solve = (A: number[][], b: number[]) => {
      const M = A.map((row, i) => [...row, b[i]]);
      for (let i = 0; i < 3; i++) {
        const p = M[i][i];
        for (let j = i; j < 4; j++) M[i][j] /= p;
        for (let r = 0; r < 3; r++) if (r !== i) { const f = M[r][i]; for (let j = i; j < 4; j++) M[r][j] -= f * M[i][j]; }
      }
      return M.map((r) => r[3]);
    };
    const [a, b, c] = solve(XtX, Xty);
    params.C[rad] = { a: +a.toFixed(5), b: +b.toFixed(4), c: +c.toFixed(4) };
    say(`- (C) 当てはめ（${rad}）：a ＝ ${a.toFixed(5)}、b ＝ ${b.toFixed(4)}、c ＝ ${c.toFixed(4)}`);
  }
  say(`- 冬に似た組の境（調整の期間で決めた）：S3 気温 ≤${params.s3}℃（下から 20%）、S4 風 ≥${params.s4} m/s（上から 20%）`);
}
const models = (rad: Rad): [string, (r: R) => number | null][] => [
  ["(A+) 環境省 +0.17", (r) => (srOf(r, rad) == null ? null : moe(r, srOf(r, rad)!, +1))],
  ["(A−) 環境省 −0.17", (r) => (srOf(r, rad) == null ? null : moe(r, srOf(r, rad)!, -1))],
  [`(B) Liljegren k=${params.B[rad].k}`, (r) => (srOf(r, rad) == null ? null : liljegren(r, srOf(r, rad)!, params.B[rad].k))],
  [`(C) 経験の式`, (r) => (srOf(r, rad) == null ? null : r.ta! + params.C[rad].a * sg(r, srOf(r, rad)!) + params.C[rad].b * Math.sqrt(r.ws!) + params.C[rad].c)],
];
// 12/3 16:31：端と中心の確かめ用に、(B)・実測の日射の毎時の誤差を書き出す（--dump、一時ファイル。リポジトリには置かない）。
if (FIXED && process.argv.includes("--dump")) {
  const est = models("radMeas")[2][1];
  // 式の中での効き方（12/3 16:35 の 6）：材料を少し動かしたときの推定の動き（差分）。日射 +100 W/m²、風 +0.5 m/s（→ 1 m/s あたり）、太陽の高さ +5°（cos 天頂角を合わせて動かす。→ 10° あたり）、湿度 +10%、気温 +1℃（「黒球 − 気温」の動き）。
  const kB = params.B.radMeas.k, L0 = (r: R) => liljegren(r, r.radMeas!, kB);
  const rows = okEst("radMeas").map((r) => {
    const v = est(r); if (v == null) return null;
    const b = L0(r), D = Math.PI / 180;
    const sRad = r.alt > 0 && r.cosz > 0 ? L0({ ...r, radMeas: r.radMeas! + 100 }) - b : null;
    const sWs = (liljegren({ ...r, ws: r.ws! + 0.5 }, r.radMeas!, kB) - b) * 2;
    const sAlt = r.alt > 0 && r.cosz > 0 ? (liljegren({ ...r, cosz: Math.min(1, Math.sin(Math.asin(Math.min(1, r.cosz)) + 5 * D)), alt: r.alt + 5 }, r.radMeas!, kB) - b) * 2 : null;
    const sRh = liljegren({ ...r, rh: Math.min(100, r.rh! + 10) }, r.radMeas!, kB) - b;
    const sTa = liljegren({ ...r, ta: r.ta! + 1 }, r.radMeas!, kB) - b - 1;
    return { date: r.date, n: r.n, ta: r.ta, rh: r.rh, ws: r.ws, rad: r.radMeas, alt: r.alt, cosz: r.cosz, sun: r.sun, e: v - r.tg!, dg: r.tg! - r.ta!, m: v - r.ta!, sRad, sWs, sAlt, sRh, sTa };
  }).filter((x) => x != null);
  writeFileSync(arg("dump", "/tmp/dump.json"), JSON.stringify(rows));
  console.log(`DUMP ${rows.length} 時刻 → ${arg("dump", "")}`);
}
const csv: string[] = ["rad,model,group,n,mae,bias,rmse"];
const table: Record<string, Record<string, ReturnType<typeof stats>>> = {};
for (const rad of ["radMeas", "radEst"] as Rad[]) {
  say(`\n## 材料 ${rad === "radMeas" ? "(a) 実測の日射" : "(b) 推し量りの日射（sunshineRadiation、参考）"}（MAE／偏り、K。（ ）は時間の数）`);
  const ms = models(rad);
  say(`| 組 | ${ms.map((m) => m[0]).join(" | ")} |`);
  say(`|---|${ms.map(() => "---").join("|")}|`);
  for (const [g, f] of groups) {
    const rs = okEst(rad).filter(f);
    const cells = ms.map(([name, est]) => {
      const s = stats(rs, est);
      (table[`${rad}|${name.split(" ")[0]}`] ??= {})[g] = s;
      csv.push([rad, name, g, s.n, s.mae.toFixed(3), s.bias.toFixed(3), s.rmse.toFixed(3)].join(","));
      return `${s.mae.toFixed(2)}／${s.bias >= 0 ? "+" : ""}${s.bias.toFixed(2)}`;
    });
    say(`| ${g}（${rs.length}） | ${cells.join(" | ")} |`);
  }
}
const winter = (key: string) => groups.filter(([g]) => /^S[1-4]/.test(g)).map(([g]) => table[key][g].mae);
if (!FIXED) {
  const wB = winter("radMeas|(B)"), wC = winter("radMeas|(C)");
  const mB = wB.reduce((a, x) => a + x, 0) / wB.length, mC = wC.reduce((a, x) => a + x, 0) / wC.length;
  params.chosen = mC < mB - 0.2 ? "C" : "B";
  say(`\n## 式を選ぶ（調整の期間、材料 (a)、S1〜S4 の MAE の平均）：(B) ${mB.toFixed(2)} K、(C) ${mC.toFixed(2)} K → **${params.chosen}**（差が 0.2 K 未満なら決める数の少ない B）`);
  writeFileSync(join(out, "params.json"), JSON.stringify(params, null, 2));
  console.log("PARAMS-BEGIN\n" + JSON.stringify(params, null, 2) + "\nPARAMS-END");
} else {
  if (SENS) say("\n（感度の確かめ：調整の期間の数。評価ではない）");
  const ch = params.chosen!;
  const T = table[`radMeas|(${ch})`], Ap = table["radMeas|(A+)"], Am = table["radMeas|(A−)"];
  const g = (name: string) => groups.find(([x]) => x.startsWith(name))![0];
  const line = (name: string, mae: number, bias: number, t = T) => { const s = t[g(name)]; return { ok: s.mae <= mae && Math.abs(s.bias) <= bias, s }; };
  const G1 = line("全体", 1.5, 0.5), G2 = line("晴れの昼", 2.5, 1.0), G4 = line("夜", 1.0, 0.5);
  const G3 = ["S1", "S2", "S3", "S4"].map((name) => ({ name, ...line(name, 2.0, 1.0) }));
  const G5 = ["全体", "S1"].map((s) => { const a = Math.min(Ap[g(s)].mae, Am[g(s)].mae); return { s, ok: T[g(s)].mae < a, me: T[g(s)].mae, a }; });
  say(`\n## 合格の判定（選んだ式 (${ch})、材料 (a)）`);
  say(`- G1 全体 MAE ≤1.5・偏り ≤0.5：${G1.s.mae.toFixed(2)}／${G1.s.bias.toFixed(2)} → ${G1.ok ? "合格" : "不合格"}`);
  say(`- G2 晴れの昼 MAE ≤2.5・偏り ≤1.0：${G2.s.mae.toFixed(2)}／${G2.s.bias.toFixed(2)} → ${G2.ok ? "合格" : "不合格"}`);
  for (const x of G3) say(`- G3 ${x.name} MAE ≤2.0・偏り ≤1.0：${x.s.mae.toFixed(2)}／${x.s.bias.toFixed(2)} → ${x.ok ? "合格" : "不合格"}`);
  say(`- G4 夜 MAE ≤1.0・偏り ≤0.5：${G4.s.mae.toFixed(2)}／${G4.s.bias.toFixed(2)} → ${G4.ok ? "合格" : "不合格"}`);
  for (const x of G5) say(`- G5 ${x.s}：選んだ式 ${x.me.toFixed(2)} < 環境省の式（符号の良い方）${x.a.toFixed(2)} → ${x.ok ? "合格" : "不合格"}`);
  const Te = table[`radEst|(${ch})`];
  const rel = (name: string, mae: number) => `${Te[g(name)].mae.toFixed(2)}（線 ${(mae * 1.5).toFixed(2)}）`;
  say(`- 参考（材料 (b)、線を 1.5 倍）：全体 ${rel("全体", 1.5)}、晴れの昼 ${rel("晴れの昼", 2.5)}、S1〜S4 ${["S1", "S2", "S3", "S4"].map((s) => rel(s, 2.0)).join("・")}、夜 ${rel("夜", 1.0)}`);
  const all5 = [G1.ok, G2.ok, ...G3.map((x) => x.ok), G4.ok, ...G5.map((x) => x.ok)];
  say(`\n## まとめ：${all5.every(Boolean) ? "合格" : "不合格"}（${all5.filter(Boolean).length}/${all5.length} の線を満たす）`);
}
writeFileSync(join(out, "metrics.csv"), csv.join("\n") + "\n");
console.log("CSV-BEGIN metrics.csv\n" + csv.join("\n") + "\nCSV-END metrics.csv");
writeFileSync(join(out, "report.md"), L.join("\n") + "\n");
