// パターン解析の縦断実証（外部レビュー 12/1 ER-08）：同じ総降水量 12mm の4つの型を、登録した演算で分けられること。
// そのあと、降水の増加・気温の低下・湿度の上昇の、最小の複合 Finding（recipe.wetCool）。データは作った物。
import { describe, expect, it } from "vitest";
import { run } from "../../shared/wpe/op";
import { hourChange } from "../../shared/wpe/ops/change";
import { rainPattern } from "../../shared/wpe/ops/rain";
import { RECIPES, recipeName, runWetCool } from "../../shared/wpe/recipes";
import { OPS } from "../../shared/wpe/registry";
import { opName } from "../../shared/wpe/op";
import type { Series, Val } from "../../shared/wpe/types";
import { unknownDeps } from "../../shared/wpe/map";

const hours = (n: number) => Array.from({ length: n }, (_, i) => `2026-12-02T${String(i).padStart(2, "0")}:00`);
const ser = (varId: string, key: string, unit: string, vals: (number | null)[]): Series => ({
  var: varId,
  key,
  unit,
  grain: "1h",
  points: hours(vals.length).map((t, i) => ({ t, val: (vals[i] === null ? { none: "absent" } : { v: vals[i], unit, q: "normal", src: "JMA" }) as Val })),
});
const rain = (at: Record<number, number>, n = 24) => ser("hour.rain", "rain", "mm", Array.from({ length: n }, (_, i) => at[i] ?? 0));

/** 4つの型。どれも合計 12mm。 */
const SHAPES = {
  burst: rain({ 10: 8, 11: 3, 12: 1 }), // 一時集中：3時間に 12mm
  steady: rain(Object.fromEntries(Array.from({ length: 12 }, (_, i) => [6 + i, 1]))), // 持続：12時間 1mm ずつ
  intermittent: rain({ 2: 2, 3: 2, 10: 2, 11: 2, 18: 2, 19: 2 }), // 断続：6時間あけて3回
  intensifying: rain({ 8: 0.5, 9: 0.5, 10: 1, 11: 1, 12: 1.5, 13: 2, 14: 2.5, 15: 3 }), // 強まり：8時間で強くなっていく
};

const claimOf = (s: Series) => {
  const o = run(rainPattern, s);
  if (!("finding" in o)) throw new Error("足りない");
  return o.finding.claim;
};

describe("同じ 12mm の4つの型（ER-08）", () => {
  it.each(Object.entries(SHAPES))("%s", (shape, s) => {
    const c = claimOf(s);
    expect(c.total).toBe(12);
    expect(c.shape).toBe(shape);
  });

  it("型を分ける数：まとまりの数・いちばん長い続き・集中・強まり", () => {
    expect(claimOf(SHAPES.burst)).toMatchObject({ events: 1, longest: 3, peak: 8, peakAt: "2026-12-02T10:00", concentration: 1 });
    expect(claimOf(SHAPES.steady)).toMatchObject({ events: 1, longest: 12, wetHours: 12, concentration: 0.25, build: 0 });
    expect(claimOf(SHAPES.intermittent)).toMatchObject({ events: 3, longest: 2, wetHours: 6 });
    expect(claimOf(SHAPES.intensifying)).toMatchObject({ events: 1, longest: 8, peak: 3, concentration: 0.63, build: 0.5 });
  });

  it("合計だけでは分けられない（4つとも 12mm）が、型は4つとも違う", () => {
    const cs = Object.values(SHAPES).map(claimOf);
    expect(new Set(cs.map((c) => c.total)).size).toBe(1);
    expect(new Set(cs.map((c) => c.shape)).size).toBe(4);
  });

  it("降らない日は none、値の無い時刻が多ければ足りない（推定で埋めない）", () => {
    expect(claimOf(rain({}))).toMatchObject({ shape: "none", total: 0, events: 0 });
    const holes = ser("hour.rain", "rain", "mm", Array.from({ length: 24 }, (_, i) => (i < 5 ? null : 0)));
    expect(run(rainPattern, holes)).toMatchObject({ short: { have: 19, need: 22, of: "時間" } });
  });

  it("値の無い時刻は、まとまりを分ける降らない時刻に数えない", () => {
    // 2mm・欠測3時間・2mm：降らない時刻は 0 なので、まとまりは1つ（欠測で切れて、いちばん長い続きは 1）
    const s = ser("hour.rain", "rain", "mm", [0, 2, null, null, 2, 0, ...Array(18).fill(0)]);
    expect(run(rainPattern, s, { cover: 0.8 })).toMatchObject({ finding: { claim: { events: 1, longest: 1 } } });
  });

  it("時別の気温を降り方の演算に渡すと断る（材料が違う：ER-02）", () => {
    expect(() => run(rainPattern, ser("hour.temp", "temp", "℃", Array(24).fill(10)))).toThrow();
  });
});

describe("最小の複合 Finding：雨が増え、気温が下がり、湿度が上がった（recipe.wetCool）", () => {
  const rain6 = (xs: number[]) => ser("hour.rain", "rain", "mm", xs);
  const temp = (xs: number[]) => ser("hour.temp", "temp", "℃", xs);
  const hum = (xs: number[]) => ser("hour.humidity", "humidity", "%", xs);

  it("3つとも満たせば match＝1、根拠は材料の Finding が持つ", () => {
    const o = runWetCool(rain6([0, 0, 0, 1, 2, 3]), temp([15, 15, 14.8, 13, 12.2, 12]), hum([60, 62, 64, 78, 85, 90]));
    expect("combined" in o).toBe(true);
    if (!("combined" in o)) return;
    expect(o.combined.recipe).toBe("recipe.wetCool@1");
    expect(o.combined.claim).toMatchObject({ match: 1, rise: 6, dT: -2.5, dH: 22.3 });
    expect(Object.keys(o.combined.parts)).toEqual(["rain", "temp", "humidity"]);
    expect(o.combined.parts.temp.op).toBe("hour.change@2");
    expect(o.combined.parts.rain.evidence).toHaveLength(6);
    expect(JSON.parse(JSON.stringify(o))).toEqual(o);
  });

  it("どれか1つ欠ければ match＝0（どれが欠けたかも残す）", () => {
    const o = runWetCool(rain6([0, 0, 0, 1, 2, 3]), temp([15, 15, 15, 14.5, 14.5, 14.5]), hum([60, 62, 64, 78, 85, 90]));
    expect("combined" in o && o.combined.claim).toMatchObject({ match: 0, rainUp: 1, cooler: 0, moister: 1 });
  });

  it("材料が足りなければ、その材料の名前と足りないわけ", () => {
    const o = runWetCool(rain6([0, 0, 0, 1, 2, 3]), temp([15, 15, 15, 14, 13, 12]), ser("hour.humidity", "humidity", "%", [null, null, null, 80, 85, 90]));
    expect(o).toMatchObject({ part: "humidity", short: { have: 0, need: 2 } });
  });

  it("窓の始めと終わりの差は表示の桁どうし（DS-08）", () => {
    const o = run(hourChange, temp([10.04, 10.04, 10.04, 10.16, 10.16, 10.16]));
    expect("finding" in o && o.finding.claim).toMatchObject({ first: 10, last: 10.2, delta: 0.2 });
  });

  it("組み合わせが使う演算は登録にある（依存の図にも出る）", () => {
    const names = new Set(OPS.map(opName));
    for (const r of RECIPES) for (const u of r.uses) expect(names.has(u), `${recipeName(r)} → ${u}`).toBe(true);
    expect(unknownDeps()).toEqual([]);
  });
});
