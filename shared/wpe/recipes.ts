// 第3層：組み合わせ（外部レビュー 12/1 ER-08、第2回 R2-07・09、第3回 R3-09・10、2026-12-02）。
// 汎用の実行の仕組みは作らない（③）：組み合わせは1つずつ関数で書き、使う演算の名前（uses）を持つ。依存の図にも出る。
//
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
import { gridOf, isoOf, MS_H } from "./grid";
import { checkParams, type Param, opName, run, usable } from "./op";
import { changesOf, seriesFeatures } from "./ops/features";
import { and3, PATTERN_USES } from "./patterns";
import type { CombinedOutcome, EventSpan, Finding, Series } from "./types";

export interface Recipe {
  id: string;
  version: number;
  label: string;
  /** 使う演算の名前（"series.features@2"）。登録に無い名前は試験で落とす。 */
  uses: readonly string[];
  params: Record<string, Param>;
}

export const recipeName = (r: Pick<Recipe, "id" | "version">) => `${r.id}@${r.version}`;

export const WET_COOL: Recipe = {
  id: "recipe.wetCool",
  version: 3,
  label: "雨が増え、気温が下がり、湿度が上がった（同じ時間に）",
  uses: [opName(seriesFeatures)],
  params: {
    rainRise: { value: 1, unit: "mm", basis: "期間の後ろ半分の1時間あたりの雨が、前半分よりこれ以上多い（仮）", min: 0 },
    tempDrop: { value: 2, unit: "℃", basis: "win 時間で気温がこれ以上下がった区間を候補に（仮）", min: 0 },
    humRise: { value: 10, unit: "%", basis: "win 時間で湿度がこれ以上上がった区間を候補に（仮）", min: 0 },
    lag: { value: 1, unit: "時間", basis: "雨の出来事の前後に、これだけずれても同じ時間とみなす（仮）", min: 0 },
    win: { value: 3, unit: "時間", basis: "変化を見る幅（刻みの倍数だけ）", min: 1 },
  },
};

export const RECIPES: readonly Recipe[] = [WET_COOL];

/** 組み合わせが使う演算すべて（パターンの分も。依存の図）。 */
export const RECIPE_USES = [...new Set([...RECIPES.flatMap((r) => r.uses), ...PATTERN_USES])];

type Key = "rainRise" | "tempDrop" | "humRise" | "lag" | "win";
type Span = { start: string; end: string };
const ms = (t: string) => Date.parse(`${t.slice(0, 16)}:00Z`);

/** 入力の検証（R3-10）：変数・地点・期間・観測と予報の別・受け取った時点。合わなければ投げる（呼ぶ側の誤り）。 */
export function checkWetCoolInput(rain: Series, temp: Series, humidity: Series): void {
  const want: [Series, string, string][] = [
    [rain, "hour.rain", "rain"],
    [temp, "hour.temp", "temp"],
    [humidity, "hour.humidity", "humidity"],
  ];
  for (const [s, v, name] of want) if (s.var !== v) throw new Error(`recipe.wetCool：${name} に ${v} の系列を渡す（${s.var} が来た）`);
  const all = [rain, temp, humidity];
  const same = (f: (s: Series) => string | undefined, what: string) => {
    const xs = new Set(all.map(f));
    if (xs.size > 1) throw new Error(`recipe.wetCool：3つの系列の${what}がそろっていない（${[...xs].map((x) => x ?? "（無し）").join("・")}）`);
  };
  same((s) => s.where, "地点");
  same((s) => (s.frame ? `${s.frame.from}〜${s.frame.to}` : undefined), "対象の期間");
  same((s) => s.origin, "観測・予報の別");
  same((s) => s.asOf?.cutoff, "受け取った時点（asOf）");
}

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

  // 候補区間（ちょうど win 時間の変化、閾値を超えるものすべて）
  const cands = (s: Series, sign: 1 | -1, need: number): { list: Span[]; missing: boolean } => {
    const g = gridOf(s, usable(s, seriesFeatures).points);
    const list = changesOf(g, Math.round(p.win / g.stepH))
      .filter((c) => sign * c.d >= need)
      .map((c) => ({ start: isoOf(c.start), end: isoOf(c.end) }));
    return { list, missing: g.missingH > 0 };
  };
  const drops = cands(temp, -1, p.tempDrop);
  const rises = cands(humidity, 1, p.humRise);
  const events: EventSpan[] = parts.rain.events ?? [];
  const rainMissing = typeof parts.rain.claim.missingH === "number" && parts.rain.claim.missingH > 0;
  const overlaps = (a: Span, b: Span) => ms(a.start) - p.lag * MS_H < ms(b.end) && ms(b.start) < ms(a.end) + p.lag * MS_H;

  // 雨の出来事ごとに、重なる気温の候補・湿度の候補を探す（時間が合う組み合わせ：R3-09）
  const hits = events.map((e) => ({ e, t: drops.list.find((c) => overlaps(e, c)), h: rises.list.find((c) => overlaps(e, c)) }));
  const both = hits.find((x) => x.t && x.h);
  const rise = typeof parts.rain.claim.rise === "number" ? parts.rain.claim.rise : null;

  const three = (found: boolean, missing: boolean): boolean | null => (found ? true : missing ? null : false);
  const reasons = [
    { what: "雨が増えた（期間の前後の差）", actual: rise, need: `${p.rainRise} mm 以上`, ok: rise === null ? null : rise >= p.rainRise },
    { what: `気温が下がった（${p.win}時間で ${p.tempDrop}℃ 以上の区間がある）`, actual: drops.list.length, need: "1 つ以上", ok: three(drops.list.length > 0, drops.missing) },
    { what: `湿度が上がった（${p.win}時間で ${p.humRise}% 以上の区間がある）`, actual: rises.list.length, need: "1 つ以上", ok: three(rises.list.length > 0, rises.missing) },
    {
      what: "同じ雨の出来事に、気温の下がりと湿度の上がりが重なる",
      actual: hits.filter((x) => x.t && x.h).length,
      need: `前後 ${p.lag} 時間まで`,
      ok: three(!!both, rainMissing || drops.missing || rises.missing),
    },
  ];
  const r = and3(reasons.map((x) => x.ok));
  const spans: Record<string, Span> = both ? { rain: { start: both.e.start, end: both.e.end }, temp: both.t!, humidity: both.h! } : {};
  if (r === null) return { state: "unknown", part: "時間の整合", short: { have: 0, need: 0, of: "欠測のため候補を確かめられない" }, excluded: [], combined: { recipe: recipeName(WET_COOL), claim: { match: -1 }, reasons, spans, events, candidates: { temp: drops.list, humidity: rises.list }, parts, params: { ...p } } };
  return {
    state: r ? "match" : "no",
    combined: {
      recipe: recipeName(WET_COOL),
      claim: { match: r ? 1 : 0, rainEvents: events.length, tempDrops: drops.list.length, humRises: rises.list.length, ...(rise !== null ? { rise } : {}) },
      reasons,
      spans,
      events,
      candidates: { temp: drops.list, humidity: rises.list },
      parts,
      params: { ...p },
    },
  };
}
