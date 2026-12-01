// 組み合わせ（外部レビュー 12/1 ER-08：最小の複合 Finding）。登録した演算の結果を合わせて、1つのことを言う。
// 汎用の実行の仕組みは作らない（③）：組み合わせは1つずつ関数で書き、使う演算の名前（uses）を持つ。依存の図にも出る。
//
// recipe.wetCool：窓（ふつう6時間）の中で、雨が増え、気温が下がり、湿度が上がった（寒気や前線の通過で見られる組み合わせ）。
//   材料：降り方の型（rain.pattern の rise）・窓の始めと終わりの差（hour.change：気温・湿度）。
//   3つとも満たせば match＝1。どれかの材料が足りなければ、その材料の名前と足りないわけを返す（推定で埋めない）。
//   数（rainRise・tempDrop・humRise）は仮。高知の観測で確かめる。
import { type Param, opName, run } from "./op";
import { hourChange } from "./ops/change";
import { rainPattern } from "./ops/rain";
import type { CombinedOutcome, Finding, Series } from "./types";

export interface Recipe {
  id: string;
  version: number;
  label: string;
  /** 使う演算の名前（"rain.pattern@1"）。登録に無い名前は試験で落とす。 */
  uses: readonly string[];
  params: Record<string, Param>;
}

export const recipeName = (r: Pick<Recipe, "id" | "version">) => `${r.id}@${r.version}`;

export const WET_COOL: Recipe = {
  id: "recipe.wetCool",
  version: 1,
  label: "雨が増え、気温が下がり、湿度が上がった",
  uses: [opName(rainPattern), opName(hourChange)],
  params: {
    rainRise: { value: 1, unit: "mm", basis: "窓の後ろ半分の雨が前半分よりこれ以上多い（仮）" },
    tempDrop: { value: 2, unit: "℃", basis: "始めと終わり（各3時間の平均）の気温の下がり（仮）" },
    humRise: { value: 10, unit: "%", basis: "始めと終わり（各3時間の平均）の湿度の上がり（仮）" },
  },
};

export const RECIPES: readonly Recipe[] = [WET_COOL];

/** 雨・気温・湿度の系列（同じ窓、続いた時刻）から、recipe.wetCool を出す。 */
export function runWetCool(rain: Series, temp: Series, humidity: Series, over: Partial<Record<"rainRise" | "tempDrop" | "humRise", number>> = {}): CombinedOutcome {
  const p = Object.fromEntries(Object.entries(WET_COOL.params).map(([k, v]) => [k, over[k as keyof typeof over] ?? v.value])) as Record<"rainRise" | "tempDrop" | "humRise", number>;
  const parts: Record<string, Finding> = {};
  const steps = [
    ["rain", run(rainPattern, rain, { expected: rain.points.length })],
    ["temp", run(hourChange, temp)],
    ["humidity", run(hourChange, humidity)],
  ] as const;
  for (const [name, o] of steps) {
    if ("short" in o) return { short: o.short, part: name, excluded: o.excluded };
    parts[name] = o.finding;
  }
  const rise = Number(parts.rain.claim.rise);
  const dT = Number(parts.temp.claim.delta);
  const dH = Number(parts.humidity.claim.delta);
  const rainUp = rise >= p.rainRise;
  const cooler = -dT >= p.tempDrop;
  const moister = dH >= p.humRise;
  return {
    combined: {
      recipe: recipeName(WET_COOL),
      claim: { match: rainUp && cooler && moister ? 1 : 0, rainUp: rainUp ? 1 : 0, cooler: cooler ? 1 : 0, moister: moister ? 1 : 0, rise, dT, dH },
      parts,
      params: { ...p },
    },
  };
}
