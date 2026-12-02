// 第3層：組み合わせ（外部レビュー 12/1 ER-08、第2回 R2-07・09、承認の注意③、マージ判断の注意 2026-12-02）。
// 汎用の実行の仕組みは作らない（③）：組み合わせは1つずつ関数で書き、使う演算の名前（uses）を持つ。依存の図にも出る。
//
// recipe.wetCool@2：窓の中で、雨が増え、気温が下がり、湿度が上がった。しかも、その3つが同じ時間に起きた（寒気や前線の通過で見られる組み合わせ）。
//   材料：3つの系列に、同じ共通の特徴量の演算（series.features）を当てる。
//     雨   … 窓の前後の差（rise：後ろ半分と前半分の、1時間あたりの平均の差）と、雨の続きの区間（start〜end）
//     気温 … win 時間のいちばん大きな下がり（maxFall）と、その区間
//     湿度 … win 時間のいちばん大きな上がり（maxRise）と、その区間
//   時間の整合（R2-09）：気温の下がりと湿度の上がりの区間が、雨の区間と重なる（前後 lag 時間まで）こと。重ならなければ、
//     3つが起きていても「成り立たない」（同時に起きたと見なさない）。
//   答えは3つ：成り立つ（match）・成り立たない（no）・判定できない（unknown：どれかの材料のデータが足りない）。
//   条件ごとに、成り立った・成り立たなかった理由を残す。区間（始まり・終わり）も残す（先行・遅行・包含を後で足せるように）。
//   v1（#690）は窓の両端の差だけで、時刻のずれを見ていなかった。数（rainRise・tempDrop・humRise・lag）は仮。
import { type Param, opName, run } from "./op";
import { seriesFeatures } from "./ops/features";
import { PATTERN_USES } from "./patterns";
import type { CombinedOutcome, Finding, Series } from "./types";

export interface Recipe {
  id: string;
  version: number;
  label: string;
  /** 使う演算の名前（"series.features@1"）。登録に無い名前は試験で落とす。 */
  uses: readonly string[];
  params: Record<string, Param>;
}

export const recipeName = (r: Pick<Recipe, "id" | "version">) => `${r.id}@${r.version}`;

export const WET_COOL: Recipe = {
  id: "recipe.wetCool",
  version: 2,
  label: "雨が増え、気温が下がり、湿度が上がった（同じ時間に）",
  uses: [opName(seriesFeatures)],
  params: {
    rainRise: { value: 1, unit: "mm", basis: "窓の後ろ半分の1時間あたりの雨が、前半分よりこれ以上多い（仮）", min: 0 },
    tempDrop: { value: 2, unit: "℃", basis: "win 時間（3時間）でいちばん大きな気温の下がり（仮）", min: 0 },
    humRise: { value: 10, unit: "%", basis: "win 時間（3時間）でいちばん大きな湿度の上がり（仮）", min: 0 },
    lag: { value: 1, unit: "時間", basis: "雨の区間の前後に、これだけずれても同じ時間とみなす（仮）", min: 0 },
  },
};

export const RECIPES: readonly Recipe[] = [WET_COOL];

/** 組み合わせが使う演算すべて（パターンの分も。依存の図）。 */
export const RECIPE_USES = [...new Set([...RECIPES.flatMap((r) => r.uses), ...PATTERN_USES])];

const HOUR = 3_600_000;
const ms = (t: string) => Date.parse(`${t.slice(0, 16)}:00Z`);

type Key = "rainRise" | "tempDrop" | "humRise" | "lag";

/** 雨・気温・湿度の系列（同じ窓、続いた時刻）から、recipe.wetCool を出す。 */
export function runWetCool(rain: Series, temp: Series, humidity: Series, over: Partial<Record<Key, number>> = {}): CombinedOutcome {
  const p = Object.fromEntries(Object.entries(WET_COOL.params).map(([k, v]) => [k, over[k as Key] ?? v.value])) as Record<Key, number>;
  const parts: Record<string, Finding> = {};
  const steps = [
    ["rain", run(seriesFeatures, rain, { at: 0.5, above: 1 })],
    ["temp", run(seriesFeatures, temp)],
    ["humidity", run(seriesFeatures, humidity)],
  ] as const;
  const shorts = steps.filter(([, o]) => "short" in o);
  if (shorts.length) {
    const [name, o] = shorts[0];
    // 判定できない（データ不足）：「成り立たない」とは言わない。
    return { state: "unknown", part: name, short: (o as Extract<typeof o, { short: unknown }>).short, excluded: (o as Extract<typeof o, { short: unknown }>).excluded };
  }
  for (const [name, o] of steps) parts[name] = (o as Extract<typeof o, { finding: Finding }>).finding;

  const c = (name: string, k: string) => {
    const x = parts[name].claim[k];
    return typeof x === "number" ? x : null;
  };
  const str = (name: string, k: string) => {
    const x = parts[name].claim[k];
    return typeof x === "string" ? x : null;
  };
  const rise = c("rain", "rise");
  const fall = c("temp", "maxFall");
  const up = c("humidity", "maxRise");
  const rainSpan = str("rain", "start") && str("rain", "end") ? { start: str("rain", "start")!, end: str("rain", "end")! } : null;
  const tempSpan = str("temp", "maxFallStart") ? { start: str("temp", "maxFallStart")!, end: str("temp", "maxFallEnd")! } : null;
  const humSpan = str("humidity", "maxRiseStart") ? { start: str("humidity", "maxRiseStart")!, end: str("humidity", "maxRiseEnd")! } : null;
  const overlaps = (a: { start: string; end: string } | null, b: { start: string; end: string } | null) =>
    !!a && !!b && ms(a.start) - p.lag * HOUR <= ms(b.end) && ms(b.start) <= ms(a.end) + p.lag * HOUR;

  const reasons = [
    { what: "雨が増えた（窓の前後の差）", actual: rise, need: `${p.rainRise} mm 以上`, ok: rise !== null && rise >= p.rainRise },
    { what: "気温が下がった（3時間でいちばん大きな下がり）", actual: fall, need: `${p.tempDrop} ℃ 以上`, ok: fall !== null && fall >= p.tempDrop },
    { what: "湿度が上がった（3時間でいちばん大きな上がり）", actual: up, need: `${p.humRise} % 以上`, ok: up !== null && up >= p.humRise },
    { what: "気温の下がりが雨の時間と重なる", actual: null, need: `前後 ${p.lag} 時間まで`, ok: overlaps(rainSpan, tempSpan) },
    { what: "湿度の上がりが雨の時間と重なる", actual: null, need: `前後 ${p.lag} 時間まで`, ok: overlaps(rainSpan, humSpan) },
  ];
  const ok = reasons.every((r) => r.ok);
  return {
    state: ok ? "match" : "no",
    combined: {
      recipe: recipeName(WET_COOL),
      claim: { match: ok ? 1 : 0, ...(rise !== null ? { rise } : {}), ...(fall !== null ? { tempFall: fall } : {}), ...(up !== null ? { humRise: up } : {}) },
      reasons,
      spans: { ...(rainSpan ? { rain: rainSpan } : {}), ...(tempSpan ? { temp: tempSpan } : {}), ...(humSpan ? { humidity: humSpan } : {}) },
      parts,
      params: { ...p },
    },
  };
}
