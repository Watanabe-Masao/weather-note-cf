// wpe-29 Phase 3（V15-3-03）：気温と風の型の、研究の中だけの計算（評価の決まり v3、research/wpe-phase3/評価の決まり.md）。
// 通信しない。shared/wpe は書き換えない（評価の決まり 2章・7章のレビュー）。採ったら main に移すときに、同じ入力で同じ判定になるかを照合する。
//
// 時間の扱い（3-1、P3-10）：時刻は「その日の n 時（1〜24）」で、値はその時刻の観測（気温は瞬間、風は前10分）。
//   全期間を1本の毎時の並びにし、変化は「終わりの時刻」の日に帰属させる。始まりが前日（0時＝前日の 24時）でもよい。
//   前日の値は変化の計算にだけ借りる（カバレッジ・不明の割合は、終わりの時刻の日で数える）。
// 品質（3-2、K7、P3-11）：元の文字に ) ] # × /// のある値は使わない（欠測と同じ）。風向は元の文字から角度にする（windOf は印を消すので使わない）。

export type Dir = number | "calm" | null;

/** 1時刻の観測（品質で落とした後）。 */
export interface Obs {
  date: string; // その日（JST）
  n: number; // 1〜24
  temp: number | null;
  wind: number | null;
  dir: Dir;
  sun: number | null;
  rain: number | null;
}

const SECTORS = ["北北東", "北東", "東北東", "東", "東南東", "南東", "南南東", "南", "南南西", "南西", "西南西", "西", "西北西", "北西", "北北西", "北"];

/** 元の文字に品質の印（準正常・資料不足・疑問値・欠測・記録なし）があるか。 */
export const flagged = (raw: string | undefined | null) => raw == null || /[)\]#×]|\/\/\/|^\s*$|^--$/u.test(raw);

/** 数の値：元の文字に印があれば使わない。 */
export function numOf(raw: string | undefined | null): number | null {
  if (flagged(raw)) return null;
  const v = parseFloat(raw!);
  return Number.isFinite(v) ? v : null;
}

/** 風向：元の文字から。印があれば null、静穏は "calm"（0° にしない）、16方位は角度。 */
export function dirOf(raw: string | undefined | null): Dir {
  if (raw == null) return null;
  const t = raw.trim();
  if (t === "静穏") return "calm";
  if (flagged(t)) return null;
  const i = SECTORS.indexOf(t);
  return i >= 0 ? ((i + 1) % 16) * 22.5 : null;
}

/**
 * 表の1行（元の文字）から観測へ。雨・日照の "--" は「現象なし」（0）、日照の空欄は夜の空欄（0）とアプリと同じに読む
 * （worker/src/jma-tables.ts の ZERO_WHEN_DASH・NIGHT_BLANK）。そのほかの印は numOf・dirOf のとおり使わない。
 */
export function obsOf(date: string, n: number, raw: Record<string, string | null> | undefined): Obs {
  const r = raw ?? {};
  const zero = (v: string | null | undefined, blank: boolean) => (v != null && (v.trim() === "--" || (blank && v.trim() === "")) ? 0 : numOf(v));
  return { date, n, temp: numOf(r.temp), wind: numOf(r.wind), dir: dirOf(r.direction), sun: zero(r.sun, true), rain: zero(r.rain, false) };
}

/** 円周の上の差（0〜180°）。 */
export function circDiff(a: number, b: number): number {
  const x = ((a % 360) + 360) % 360;
  const y = ((b % 360) + 360) % 360;
  const d = Math.abs(x - y);
  return Math.min(d, 360 - d);
}

/** 風向のまとまり R（0〜1、丸めない）。角度の並びだけから。 */
export function resultant(deg: number[]): number {
  if (!deg.length) return 0;
  let sx = 0;
  let sy = 0;
  for (const d of deg) (sx += Math.sin((d * Math.PI) / 180)), (sy += Math.cos((d * Math.PI) / 180));
  return Math.sqrt(sx * sx + sy * sy) / deg.length;
}

export type Tri = true | false | null;

/** 日ごとの3値をまとめる：1つでも成り立てば成り立つ。成り立つ組が無く、決められない組があれば不明。それ以外は成り立たない。 */
function tri(states: Tri[]): Tri {
  if (states.some((s) => s === true)) return true;
  if (states.some((s) => s === null)) return null;
  return false;
}

/** 期間の並びの中で、終わりが i の、幅 w の組の始まり（i − w）。並びは1時間ごと・抜けなし（欠測は値 null）を前提にする。 */
const pairs = (obs: Obs[], w: number) => obs.map((_, i) => (i - w >= 0 ? ([i - w, i] as const) : null));

/** 終わりの時刻を選ぶ（K5 の朝・夕、時刻の分布）。選ばない組は数えない。 */
export type Keep = (b: Obs) => boolean;

/** 日ごとに、終わりがその日の組の状態を集める。 */
function byDay(obs: Obs[], w: number, state: (a: Obs, b: Obs, ia: number, ib: number) => Tri, days?: Set<string>, keep?: Keep): Map<string, Tri> {
  const acc = new Map<string, Tri[]>();
  pairs(obs, w).forEach((p, i) => {
    const b = obs[i];
    if (days && !days.has(b.date)) return;
    if (keep && !keep(b)) return;
    const list = acc.get(b.date) ?? (acc.set(b.date, []), acc.get(b.date)!);
    if (!p) return void list.push(null); // 期間の先頭：前の値が無い
    list.push(state(obs[p[0]], b, p[0], p[1]));
  });
  return new Map([...acc].map(([d, l]) => [d, tri(l)]));
}

// ---- いつもの変化（2-4、P3-02） -------------------------------------------------------------

export const K9 = 30;

/** いつもの変化の表のかぎ：月・終わりの時刻・幅。 */
export const baseKey = (date: string, n: number, w: number) => `${date.slice(5, 7)}-${n}-${w}`;

export interface Baseline {
  years: number[];
  table: Map<string, number | null>;
}

/** 中央値（数が偶数なら真ん中の2つの平均）。 */
export const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

/**
 * 調整の期間だけから、月・時刻・幅ごとの変化の中央値を作る。`allowed` に無い年の値が混ざっていたら断る（評価の期間で作り直さない：T16）。
 * 数が K9 に満たないかぎは null（推し量らない）。`value` で気温の変化・風向の差を選ぶ。
 */
export function buildBaseline(obs: Obs[], ws: number[], allowed: number[], value: (a: Obs, b: Obs) => number | null): Baseline {
  const years = new Set(obs.map((o) => Number(o.date.slice(0, 4))));
  for (const y of years) if (!allowed.includes(y)) throw new Error(`いつもの変化は調整の期間だけで作る（${y} は許されていない）`);
  const bucket = new Map<string, number[]>();
  for (const w of ws)
    pairs(obs, w).forEach((p, i) => {
      if (!p) return;
      const v = value(obs[p[0]], obs[i]);
      if (v == null) return;
      const k = baseKey(obs[i].date, obs[i].n, w);
      (bucket.get(k) ?? (bucket.set(k, []), bucket.get(k)!)).push(v);
    });
  const table = new Map<string, number | null>();
  for (const [k, v] of bucket) table.set(k, v.length >= K9 ? median(v) : null);
  return { years: [...years].sort(), table };
}

/** 0.1℃・0.01℃ の刻みに丸める（WPE Phase 3 レビュー R3-18：10.1 − 6.6 が 3.4999… になって「3.5 以上」を外さないように。観測の刻みどおりに判定する）。 */
export const round1 = (x: number) => Math.round(x * 10) / 10;
export const round2 = (x: number) => Math.round(x * 100) / 100;

/** 気温の変化（0.1℃ に丸める。版 2、12/5 レビュー R3-18）。 */
export const tempChange = (a: Obs, b: Obs) => (a.temp == null || b.temp == null ? null : round1(b.temp - a.temp));

// ---- 気温（2-1、P3-01） -----------------------------------------------------------------

export type TempDef = "A" | "B" | "D";
export interface TempParams {
  def: TempDef;
  dir: "drop" | "rise";
  w: number;
  X: number; // 実際の変化の大きさ（A・D）
  Y: number; // いつもの変化からのずれ（B・D）
}

/** 気温の急な下がり・上がりを日ごとに。 */
export function tempType(obs: Obs[], p: TempParams, base?: Baseline, days?: Set<string>, keep?: Keep): Map<string, Tri> {
  const s = p.dir === "drop" ? -1 : 1;
  return byDay(
    obs,
    p.w,
    (a, b) => {
      const dT = tempChange(a, b);
      if (dT == null) return null;
      const phys = s * dT >= p.X;
      if (p.def === "A") return phys;
      const m = base?.table.get(baseKey(b.date, b.n, p.w));
      if (m == null) return null; // いつもの変化が無い：推し量らない
      const dev = round2(s * (dT - m)) >= p.Y; // いつもの値は 0.05℃ の刻み（中央値）なので 0.01℃ に丸める
      return p.def === "B" ? dev : phys && dev;
    },
    days,
    keep,
  );
}

// ---- 風の急な強まり（2-2、P3-03） -----------------------------------------------------------

export interface SurgeParams {
  w: number;
  X: number;
  Y: number;
}

/** 同じ組で「上がり ≥ X」かつ「上がったあと ≥ Y」。組ごとに調べる（いちばん大きな上がりの1組だけを見ない）。 */
export function surgeType(obs: Obs[], p: SurgeParams, days?: Set<string>, keep?: Keep): Map<string, Tri> {
  return byDay(obs, p.w, (a, b) => (a.wind == null || b.wind == null ? null : b.wind - a.wind >= p.X && b.wind >= p.Y), days, keep);
}

// ---- 風向の変化（2-3、P3-04・P3-16） --------------------------------------------------------

export type ShiftDef = "SA" | "SB" | "SD";
export interface ShiftParams {
  def: ShiftDef;
  w: number;
  theta: number;
  V: number;
  n?: number; // S-D：前後の観測の数
  r?: number; // S-D：前後のまとまり
  dev?: number; // S-B：いつもの差からのずれ
}

/** 1組の向きの比べ（3値）。欠測→null、静穏・弱い風→false（比べない・変化なし）、それ以外は差を返す。 */
function pairDiff(a: Obs, b: Obs, V: number): number | false | null {
  if (a.dir == null || b.dir == null || a.wind == null || b.wind == null) return null;
  if (a.dir === "calm" || b.dir === "calm") return false;
  if (a.wind < V || b.wind < V) return false;
  return circDiff(a.dir, b.dir);
}

export const dirChange = (V: number) => (a: Obs, b: Obs) => {
  const d = pairDiff(a, b, V);
  return typeof d === "number" ? d : null;
};

/** 前（または後）の n 回が同じ向きにまとまっているか。足りなければ null。 */
function steady(obs: Obs[], from: number, to: number, V: number, r: number): Tri {
  if (from < 0 || to >= obs.length) return null;
  const deg: number[] = [];
  for (let i = from; i <= to; i++) {
    const o = obs[i];
    if (o.dir == null || o.wind == null) return null;
    if (o.dir === "calm" || o.wind < V) return false;
    deg.push(o.dir);
  }
  return resultant(deg) >= r;
}

export function shiftType(obs: Obs[], p: ShiftParams, base?: Baseline, days?: Set<string>, keep?: Keep): Map<string, Tri> {
  return byDay(
    obs,
    p.w,
    (a, b, ia, ib) => {
      const d = pairDiff(a, b, p.V);
      if (d === null || d === false) return d;
      if (d < p.theta) return false;
      if (p.def === "SA") return true;
      if (p.def === "SB") {
        const m = base?.table.get(baseKey(b.date, b.n, p.w));
        if (m == null) return null;
        return d - m >= (p.dev ?? 0);
      }
      const n = p.n ?? 2;
      const before = steady(obs, ia - n + 1, ia, p.V, p.r ?? 0.8);
      const after = steady(obs, ib, ib + n - 1, p.V, p.r ?? 0.8);
      if (before === false || after === false) return false;
      if (before === null || after === null) return null;
      return true;
    },
    days,
    keep,
  );
}

// ---- 取ってよい期間（6-3、T15） ------------------------------------------------------------

/** 要素ごとの調整の期間（評価の決まり 7章）。これより後は、承認の印が無ければ取らない。 */
export const TUNING_LAST_YEAR = { temp: 2022, wind: 2020 } as const;

/** その年のその要素を、取って（見て）よいか。 */
export function mayFetch(element: "temp" | "wind", year: number, approved: boolean): boolean {
  return year <= TUNING_LAST_YEAR[element] || approved;
}

/** 評価の期間の終わり（7章）。風は第1段（移設の前）だけ：移設の日 2023-03-02 と第2段（2023-03-03〜）は、別の承認まで使わない。 */
export const EVAL_LAST = { temp: "2025-12-31", wind: "2023-03-01" } as const;

/** 風の第2段（移設のあと、7-2）。移設の日 2023-03-02 は第1段にも第2段にも入れない。 */
export const STAGE2 = { from: "2023-03-03", to: "2025-12-31" } as const;

/**
 * その日のその要素の値を、使って（保存して）よいか。調整の期間はいつでも。評価の期間は承認の印があり、終わりより前のときだけ。
 * 風の第2段は、第2段の承認の印（approved-stage2.txt）があるときだけ。
 */
export function mayUse(element: "temp" | "wind", date: string, approved: boolean, stage2 = false): boolean {
  if (Number(date.slice(0, 4)) <= TUNING_LAST_YEAR[element]) return true;
  if (element === "wind" && stage2 && date >= STAGE2.from && date <= STAGE2.to) return true;
  return approved && date <= EVAL_LAST[element];
}

// ---- 候補の選び方（6-1 の 5、v3 H4） ---------------------------------------------------------

/** 単純さの順（小さいほど単純）：A・S-A・強まり ＜ D・S-D。B・S-B は比べるだけで採らない（選ぶ前に外す）。 */
export const SIMPLE: Record<string, number> = { A: 0, SA: 0, surge: 0, D: 1, SD: 1 };

/** 候補の並び（6-1 の 5）：単純さ → まとまりの差（k1Block）が小さい → 成り立つ日が多い → 名前の順。表もこの順に並べる。 */
export function byPick<T extends { id: string; def: string; k1Block: number; T: number }>(a: T, b: T): number {
  return (SIMPLE[a.def] ?? 9) - (SIMPLE[b.def] ?? 9) || a.k1Block - b.k1Block || b.T - a.T || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

/** 1〜4 を満たした候補から、いちばん単純なものを（byPick の先頭）。無ければ null（採用なし）。 */
export function pick<T extends { id: string; def: string; k1Block: number; T: number }>(passing: T[]): T | null {
  const ok = passing.filter((r) => r.def in SIMPLE && Number.isFinite(r.k1Block));
  ok.sort(byPick);
  return ok[0] ?? null;
}

/**
 * K1 の見込み（v3 H4）：評価の期間と同じ長さ L の続いた年のまとまりごとに、まとまりの割合と**残りの年**の割合の差（相対）の最大。
 * まとまりを含む全体と比べると、差が (1 − L/N) 倍に縮んで甘くなる（v3 のレビュー）。`rateOf` は年の並びの割合。
 */
export function k1Block(years: number[], L: number, rateOf: (ys: number[]) => number): number {
  let worst = 0;
  for (let i = 0; i + L <= years.length; i++) {
    const block = years.slice(i, i + L);
    const rest = years.filter((y) => !block.includes(y));
    const r = rateOf(rest);
    worst = Math.max(worst, r ? Math.abs(rateOf(block) - r) / r : Infinity);
  }
  return worst;
}

/** K2（v3 H1）：値が4つ以上の次元だけ。端を選んだら不合格。前後1段の、値あたりの変わり方が、段ごとの中央値の2倍以内か。 */
export function k2Dim(vals: number[], rates: number[], j: number): { pass: boolean; edge: boolean; near: number[]; med: number } | null {
  if (vals.length < 4) return null; // K2 で見ない次元
  const per = rates.slice(1).map((r, i) => Math.abs(r - rates[i]) / (vals[i + 1] - vals[i]));
  const med = median(per);
  if (j <= 0 || j >= vals.length - 1) return { pass: false, edge: true, near: [], med };
  const near = [per[j - 1], per[j]];
  return { pass: near.every((x) => x <= 2 * med + 1e-12), edge: false, near, med };
}
