// 第3層：組み合わせ（外部レビュー 12/1 ER-08、第2回 R2-07・09、第3回 R3-09・10、2026-12-02）。
// 汎用の実行の仕組みは作らない（③）：組み合わせは1つずつ関数で書き、使う演算の名前（uses）を持つ。依存の図にも出る。
//
// recipe.wetCool@4（第4回 R3-09・10 継続）：同じ地点・同じ期間で、雨が降り出して（増えて）、その雨の降っている時間に、
//   気温の下がりと湿度の上がりが共に起きた。時間の関係は「共起（cooccurs）」：実際に雨が降っていた区間（前後 lag 時間まで）・
//   気温の下がりの区間・湿度の上がりの区間の3つに、共通の時間がある。同じ雨の出来事に別々に重なるだけ（during）では足りない。
//   雨の増加も、その雨の区間の始まりの前後 win 時間で見る（期間全体の前後の差ではない）。
//   v3（#697）は、雨の出来事の外形（短い切れ目を含む）に、気温・湿度がそれぞれ重なれば成り立ち、雨の増加は期間全体で見ていた。
// 以下は v3 の説明（材料と答えの3値・入力の検証は v4 も同じ。入力は地点・期間・観測と予報の別を必須にした）。
// recipe.wetCool@3：同じ地点・同じ期間で、雨が増え、気温が下がり、湿度が上がった。しかも、それが同じ時間に起きた。
//   材料：3つの系列に、共通の特徴量の演算（series.features）と時間の格子（shared/wpe/grid.ts）を当てる。
//     雨   … 期間の前後の差（rise）と、雨の出来事ごとの区間（第3回 R3-09：最初の雨〜最後の雨を1つの区間にしない）
//     気温 … ちょうど win 時間で tempDrop 以上下がった、すべての候補区間（いちばん大きな下がりだけを選ばない：R3-09）
//     湿度 … ちょうど win 時間で humRise 以上上がった、すべての候補区間
//   時間の整合：ある雨の出来事に、気温の下がりの候補と湿度の上がりの候補が、どちらも重なる（前後 lag 時間まで）こと。
//   答えは3つ（条件ごとも3値、AND は3値の論理）：
//     成り立つ・成り立たない・判定できない。材料のデータが足りない、または候補が見つからないが欠測がある（欠けた時間に候補が
//     あったかもしれない）ときは「判定できない」。
//   入力の検証（R3-10）：引数の変数の取り違え・地点・期間・観測と予報の別・受け取った時点（asOf）がそろっているか、
//     レシピのパラメータ（共通の checkParams）。
//   v2（#695）は最初の雨〜最後の雨を1つの区間にし、いちばん大きな変化だけを見ていた。数（rainRise・tempDrop・humRise・lag・win）は仮。
import { bandMismatch } from "./bands";
import { gridOf, isoOf, MS_H } from "./grid";
import { checkParams, type Param, opName, run, usable } from "./op";
import { changesOf, runsOf, seriesFeatures } from "./ops/features";
import { and3, PATTERN_USES } from "./patterns";
import { RAIN_COOL } from "./rainCool";
import type { CombinedOutcome, Finding, Series } from "./types";

export interface Recipe {
  id: string;
  version: number;
  label: string;
  /** 使う演算の名前（"series.features@2"）。登録に無い名前は試験で落とす。 */
  uses: readonly string[];
  /** 定義を借りる研究済みのパターンの名前（"temp.fallSharp@2"）。資産の依存に入る（M1a、中間審査 MI-12・14）。 */
  patterns?: readonly string[];
  /** 定義と計算を置いたファイル（リポジトリの相対パス）。無ければ shared/wpe/recipes.ts。影響の範囲と、宣言した依存の照合をファイルごとに（MI-14）。 */
  file?: string;
  params: Record<string, Param>;
}

export const recipeName = (r: Pick<Recipe, "id" | "version">) => `${r.id}@${r.version}`;

export const WET_COOL: Recipe = {
  id: "recipe.wetCool",
  version: 4,
  label: "雨が降り出した時間に、気温が下がり、湿度が上がった（3つに共通の時間がある）",
  uses: [opName(seriesFeatures)],
  params: {
    rainRise: { value: 1, unit: "mm", basis: "雨の区間の始まりの後 win 時間の雨が、前 win 時間よりこれ以上多い（仮）", min: 0 },
    tempDrop: { value: 2, unit: "℃", basis: "win 時間で気温がこれ以上下がった区間を候補に（仮）", min: 0 },
    humRise: { value: 10, unit: "%", basis: "win 時間で湿度がこれ以上上がった区間を候補に（仮）", min: 0 },
    lag: { value: 1, unit: "時間", basis: "雨の区間の前後に、これだけずれても同じ時間とみなす（仮）", min: 0 },
    win: { value: 3, unit: "時間", basis: "変化を見る幅（刻みの倍数だけ）", min: 1 },
  },
};

export const RECIPES: readonly Recipe[] = [WET_COOL, RAIN_COOL];

/** 組み合わせが使う演算すべて（パターンの分も。依存の図）。 */
export const RECIPE_USES = [...new Set([...RECIPES.flatMap((r) => r.uses), ...PATTERN_USES])];

type Key = "rainRise" | "tempDrop" | "humRise" | "lag" | "win";
type Span = { start: string; end: string };
type MsSpan = { start: number; end: number };

/**
 * 入力の検証（R3-10、第4回で必須に）：変数・地点・期間・観測と予報の別・受け取った時点。合わなければ投げる（呼ぶ側の誤り）。
 * 「3つとも書いていない」は「そろっている」ではない：地点・期間・観測と予報の別は必須。予報（fc）なら受け取った時点（asOf）も必須。
 */
export function checkWetCoolInput(rain: Series, temp: Series, humidity: Series): void {
  const want: [Series, string, string][] = [
    [rain, "hour.rain", "rain"],
    [temp, "hour.temp", "temp"],
    [humidity, "hour.humidity", "humidity"],
  ];
  for (const [s, v, name] of want) if (s.var !== v) throw new Error(`recipe.wetCool：${name} に ${v} の系列を渡す（${s.var} が来た）`);
  const all = [rain, temp, humidity];
  const required = (f: (s: Series) => string | undefined, what: string) => {
    const xs = all.map(f);
    if (xs.some((x) => !x)) throw new Error(`recipe.wetCool：${what}が無い系列がある（必須）`);
    if (new Set(xs).size > 1) throw new Error(`recipe.wetCool：3つの系列の${what}がそろっていない（${[...new Set(xs)].join("・")}）`);
  };
  required((s) => s.where, "地点");
  required((s) => (s.frame ? `${s.frame.from}〜${s.frame.to}` : undefined), "対象の期間");
  required((s) => s.origin, "観測・予報の別");
  if (rain.origin === "fc") required((s) => s.asOf?.cutoff, "受け取った時点（asOf。予報では必須）");
  else if (new Set(all.map((s) => s.asOf?.cutoff)).size > 1) throw new Error("recipe.wetCool：3つの系列の受け取った時点（asOf）がそろっていない");
  // 区切りで切った系列なら、同じ区切り・同じ基準だけ（時刻基準と太陽基準を混ぜない：11/30、Phase 2・V15-2-02）
  const band = bandMismatch(all);
  if (band) throw new Error(`recipe.wetCool：${band}`);
}

const inter = (a: MsSpan, b: MsSpan): MsSpan | null => {
  const s = Math.max(a.start, b.start);
  const e = Math.min(a.end, b.end);
  return s < e ? { start: s, end: e } : null;
};

/** 雨・気温・湿度の系列（同じ地点・同じ期間）から、recipe.wetCool を出す。 */
export function runWetCool(rain: Series, temp: Series, humidity: Series, over: Partial<Record<Key, number>> = {}): CombinedOutcome {
  checkWetCoolInput(rain, temp, humidity);
  checkParams(WET_COOL, over);
  const p = Object.fromEntries(Object.entries(WET_COOL.params).map(([k, v]) => [k, over[k as Key] ?? v.value])) as Record<Key, number>;
  const steps = [
    ["rain", run(seriesFeatures, rain, { at: 0.5, above: 1, win: p.win })],
    ["temp", run(seriesFeatures, temp, { win: p.win })],
    ["humidity", run(seriesFeatures, humidity, { win: p.win })],
  ] as const;
  const short = steps.find(([, o]) => "short" in o);
  if (short) {
    const o = short[1] as Extract<(typeof steps)[number][1], { short: unknown }>;
    return { state: "unknown", part: short[0], short: o.short, excluded: o.excluded };
  }
  const parts = Object.fromEntries(steps.map(([n, o]) => [n, (o as { finding: Finding }).finding])) as Record<"rain" | "temp" | "humidity", Finding>;

  const gr = gridOf(rain, usable(rain, seriesFeatures).points);
  const k = Math.round(p.win / gr.stepH);
  const cands = (s: Series, sign: 1 | -1, need: number): { list: MsSpan[]; missing: boolean } => {
    const g = gridOf(s, usable(s, seriesFeatures).points);
    return { list: changesOf(g, k).filter((c) => sign * c.d >= need).map((c) => ({ start: c.start, end: c.end })), missing: g.missingH > 0 };
  };
  const drops = cands(temp, -1, p.tempDrop);
  const rises = cands(humidity, 1, p.humRise);
  // 実際に雨が降っていた区間（欠測・降らない時間をはさまない）。出来事の外形ではない（第4回 反例A）。
  const runs = runsOf(gr, 0.5, true);
  const lagMs = p.lag * MS_H;

  // 区間ごとに：雨の増加（始まりの前後 win 時間）と、3つの共通の時間（共起）。どちらも3値。
  const perRun = runs.map((r) => {
    const before = gr.slots.slice(Math.max(0, r.i0 - k), r.i0);
    const after = gr.slots.slice(r.i0, r.i0 + k);
    const known = before.length === k && after.length === k && [...before, ...after].every((x) => x.v !== null);
    const sum = (xs: typeof before) => xs.reduce((a, x) => a + (x.v ?? 0), 0);
    const inc = known ? sum(after) - sum(before) : null;
    const increased: boolean | null = inc === null ? null : inc >= p.rainRise;
    const wide = { start: r.start - lagMs, end: r.end + lagMs };
    let common: MsSpan | null = null;
    let pair: [MsSpan, MsSpan] | null = null;
    for (const t of drops.list) {
      const rt = inter(wide, t);
      if (!rt) continue;
      for (const h of rises.list) {
        const all3 = inter(rt, h);
        if (all3) {
          common = all3;
          pair = [t, h];
          break;
        }
      }
      if (common) break;
    }
    const cooccur: boolean | null = common ? true : drops.missing || rises.missing ? null : false;
    return { r, inc, increased, cooccur, common, pair, ok: and3([increased, cooccur]) };
  });
  const rainMissing = gr.missingH > 0;
  const hit = perRun.find((x) => x.ok === true);
  // 降水に欠測があれば、確かめた雨の区間がどれも成り立たなくても「成り立たない」とは言わない。
  // 欠測の時間に、別の雨の区間（そこで起きた複合の現象）があるかもしれないため（外部レビュー第4回の承認の条件、R4-T08）。
  const overall: boolean | null = hit ? true : perRun.some((x) => x.ok === null) || rainMissing ? null : false;
  const best = hit ?? perRun.find((x) => x.ok === null) ?? perRun[0];
  const span = (x: MsSpan): Span => ({ start: isoOf(x.start), end: isoOf(x.end) });
  const reasons = [
    { what: "雨が降っていた区間がある", actual: runs.length, need: "1 つ以上", ok: runs.length ? true : rainMissing ? null : false },
    { what: "欠測の時間に、ほかの雨の区間が無い", actual: gr.missingH, need: "降水の欠測が 0 時間", ok: rainMissing ? null : true },
    { what: `雨が増えた（その区間の始まりの後 ${p.win} 時間 − 前 ${p.win} 時間）`, actual: best?.inc ?? null, need: `${p.rainRise} mm 以上`, ok: best ? best.increased : null },
    { what: `気温が下がった区間（${p.win}時間で ${p.tempDrop}℃ 以上）`, actual: drops.list.length, need: "1 つ以上", ok: drops.list.length ? true : drops.missing ? null : false },
    { what: `湿度が上がった区間（${p.win}時間で ${p.humRise}% 以上）`, actual: rises.list.length, need: "1 つ以上", ok: rises.list.length ? true : rises.missing ? null : false },
    { what: "雨の降っている時間（前後の幅を含む）・気温の下がり・湿度の上がりに共通の時間がある（共起）", actual: perRun.filter((x) => x.cooccur).length, need: `前後 ${p.lag} 時間まで`, ok: best ? best.cooccur : runs.length ? false : null },
  ];
  const spans: Record<string, Span> =
    hit && hit.common && hit.pair ? { rain: span(hit.r), temp: span(hit.pair[0]), humidity: span(hit.pair[1]), common: span(hit.common) } : {};
  const combined = {
    recipe: recipeName(WET_COOL),
    claim: { match: overall === true ? 1 : overall === false ? 0 : -1, rainRuns: runs.length, tempDrops: drops.list.length, humRises: rises.list.length },
    reasons,
    spans,
    events: parts.rain.events ?? [],
    candidates: { rainRuns: runs.map(span), temp: drops.list.map(span), humidity: rises.list.map(span) },
    parts,
    params: { ...p },
  };
  if (overall === null) return { state: "unknown", part: "時間の関係", short: { have: 0, need: 0, of: "欠測のため確かめられない条件がある" }, excluded: [], combined };
  return { state: overall ? "match" : "no", combined };
}
