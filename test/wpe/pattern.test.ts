// パターン解析の縦断実証（外部レビュー 12/1 ER-08、第2回 R2-07・08・09、承認とマージ判断の注意 2026-12-02）。
//   第1層 共通の特徴量（series.features）→ 第2層 パターン（版のある定義、同時に成り立つ、3つの答え）→ 第3層 組み合わせ（時間の整合）。
// データはすべて作った物。合成データで分けられることは、実際の気象での妥当性の証明ではない（条件6）。高知の実データは段階5。
import { describe, expect, it } from "vitest";
import { run } from "../../shared/wpe/op";
import { seriesFeatures } from "../../shared/wpe/ops/features";
import { judge, PATTERNS, patternsOf, type PatternResult } from "../../shared/wpe/patterns";
import { runWetCool } from "../../shared/wpe/recipes";
import type { Series, Val } from "../../shared/wpe/types";

/** 続いた時刻（start から1時間ごと）。日付をまたげる。 */
const times = (n: number, start = "2026-12-02T00:00") => Array.from({ length: n }, (_, i) => new Date(Date.parse(`${start}:00Z`) + i * 3_600_000).toISOString().slice(0, 16));
const ser = (varId: string, key: string, unit: string, vals: (number | null)[], start?: string, src: (i: number) => string = () => "JMA"): Series => ({
  var: varId,
  key,
  unit,
  grain: "1h",
  points: times(vals.length, start).map((t, i) => ({ t, val: (vals[i] === null ? { none: "absent" } : { v: vals[i], unit, q: "normal", src: src(i) }) as Val })),
});
const rain = (at: Record<number, number>, n = 24, start?: string) => ser("hour.rain", "rain", "mm", Array.from({ length: n }, (_, i) => at[i] ?? 0), start);
const states = (rs: PatternResult[]) => Object.fromEntries(rs.map((r) => [r.pattern.split("@")[0], r.state]));
const feat = (s: Series, over: Record<string, number> = {}) => {
  const o = run(seriesFeatures, s, over);
  if (!("finding" in o)) throw new Error("足りない");
  return o.finding.claim;
};

/** 同じ 12mm の4つの形。 */
const SHAPES = {
  burst: rain({ 10: 8, 11: 3, 12: 1 }),
  steady: rain(Object.fromEntries(Array.from({ length: 12 }, (_, i) => [6 + i, 1]))),
  intermittent: rain({ 2: 2, 3: 2, 10: 2, 11: 2, 18: 2, 19: 2 }),
  intensifying: rain({ 8: 0.5, 9: 0.5, 10: 1, 11: 1, 12: 1.5, 13: 2, 14: 2.5, 15: 3 }),
};

describe("第1層：共通の特徴量（降水専用ではない）", () => {
  it("同じ 12mm の4つの形の特徴量（続きの長さは実際の時間）", () => {
    expect(feat(SHAPES.burst)).toMatchObject({ total: 12, events: 1, longest: 3, peak: 8, peakAt: "2026-12-02T10:00", concentration: 1, start: "2026-12-02T10:00", end: "2026-12-02T13:00" });
    expect(feat(SHAPES.steady)).toMatchObject({ total: 12, events: 1, longest: 12, hitHours: 12, concentration: 0.25, build: 0 });
    expect(feat(SHAPES.intermittent)).toMatchObject({ total: 12, events: 3, longest: 2, hitHours: 6 });
    expect(feat(SHAPES.intensifying)).toMatchObject({ total: 12, events: 1, longest: 8, peak: 3, concentration: 0.63, build: 0.5 });
  });

  it("同じ演算で、高湿の持続・強い風の持続も出る（承認の注意②）", () => {
    const hum = ser("hour.humidity", "humidity", "%", [70, 75, 85, 91, 93, 95, 96, 96, 95, 94, 92, 91, 88, 80, 75, 70, 70, 70, 70, 70, 70, 70, 70, 70]);
    expect(feat(hum, { at: 90, above: 1, gap: 1 })).toMatchObject({ events: 1, longest: 9, start: "2026-12-02T03:00", end: "2026-12-02T12:00", maxRise: 21, maxRiseStart: "2026-12-02T00:00" });
    expect(states(patternsOf(hum))["humidity.highPersist"]).toBe("match");
    const wind = ser("hour.wind", "wind", "m/s", [3, 4, 6, 9, 11, 12, 13, 11, 8, 6, ...Array(14).fill(4)]);
    expect(feat(wind, { at: 10, above: 1, gap: 1 })).toMatchObject({ events: 1, longest: 4, peak: 13 });
    expect(states(patternsOf(wind))["wind.strongPersist"]).toBe("match");
    // 区間積算でない変数には、合計・集中度を出さない（意味が無い）
    expect(feat(hum, { at: 90 })).not.toHaveProperty("concentration");
  });
});

describe("第2層：パターン（版のある定義・同時に成り立つ・3つの答え・理由）", () => {
  it("同じ 12mm の4つは、それぞれの型が成り立つ。合計だけでは分けられない", () => {
    expect(states(patternsOf(SHAPES.burst))).toMatchObject({ "rain.burst": "match", "rain.intermittent": "no", "rain.steady": "no" });
    expect(states(patternsOf(SHAPES.steady))).toMatchObject({ "rain.steady": "match", "rain.burst": "no", "rain.intensifying": "no" });
    expect(states(patternsOf(SHAPES.intermittent))).toMatchObject({ "rain.intermittent": "match", "rain.steady": "no" });
    expect(states(patternsOf(SHAPES.intensifying))).toMatchObject({ "rain.intensifying": "match", "rain.burst": "no" });
  });

  it("成り立った理由と、成り立たなかった理由を条件ごとに残す", () => {
    const r = patternsOf(SHAPES.steady).find((x) => x.pattern === "rain.burst@1")!;
    expect(r.reasons).toEqual([
      { feature: "total", cmp: ">=", value: 0.5, actual: 12, ok: true },
      { feature: "concentration", cmp: ">=", value: 0.7, actual: 0.25, ok: false },
    ]);
    expect(r.features?.op).toBe("series.features@1");
  });

  it("閾値は演算の中に無く、版のある定義にある（定義を変えれば判定が変わる。演算の版は変わらない）", () => {
    const def = PATTERNS.find((d) => d.id === "rain.steady")!;
    const f = run(seriesFeatures, SHAPES.intensifying, def.features);
    if (!("finding" in f)) throw new Error("足りない");
    expect(judge(def, f.finding).state).toBe("match"); // 8時間 ≥ 6時間
    const longer = { ...def, version: 2, all: [{ ...def.all[0], value: 10 }] };
    expect(judge(longer, f.finding)).toMatchObject({ pattern: "rain.steady@2", state: "no" });
  });
});

describe("反証試験（第2回 5.3 の 10 個）", () => {
  it("1 全時間 0mm：イベントなし（判定できないではなく、見つからない）", () => {
    const rs = patternsOf(rain({}));
    expect(rs.every((r) => r.state === "no")).toBe(true);
    expect(rs[0].features?.claim).toMatchObject({ events: 0, total: 0, longest: 0 });
    expect(rs[0].features?.claim).not.toHaveProperty("concentration");
  });

  it("2 全時間欠測：判定できない（データ不足のわけを持つ）", () => {
    const rs = patternsOf(ser("hour.rain", "rain", "mm", Array(24).fill(null)));
    expect(rs.every((r) => r.state === "unknown" && r.short?.have === 0)).toBe(true);
  });

  it("3 降水の途中に欠測：無降水と誤認しない（まとまりは分けない。実際の長さは欠測もはさんだ時間）", () => {
    const s = ser("hour.rain", "rain", "mm", [0, 2, 2, null, null, 2, 2, 0, ...Array(16).fill(0)]);
    const c = feat(s, { cover: 0.8 });
    expect(c).toMatchObject({ events: 1, hitHours: 4, start: "2026-12-02T01:00", end: "2026-12-02T07:00" });
    // 欠測を 0mm と見なしていたら、2時間の切れ目で… gap 3 なので同じ1つ。gap 2 なら、0mm と誤れば2つに分かれる
    expect(feat(s, { cover: 0.8, gap: 2 })).toMatchObject({ events: 1 });
  });

  it("4 観測の間隔：続きの長さは点の数ではなく時刻で数える（時刻の抜けた系列も、抜けた時間を足さない）", () => {
    const pts = ser("hour.rain", "rain", "mm", [1, 1, 1, 1]);
    const gap: Series = { ...pts, points: [pts.points[0], pts.points[1], { ...pts.points[2], t: "2026-12-02T05:00" }, { ...pts.points[3], t: "2026-12-02T06:00" }] };
    // 0・1時と 5・6時：3時間（2〜4時）の値が無い＝続きは2つ（間に降らない時間が無いので gap では分けない……が、時刻の抜けは値の無い時間）
    expect(feat(gap, { cover: 0.5 })).toMatchObject({ span: 7, covered: 4 });
    // 足りない割合は、点の数でなく時間で見る（7時間のうち4時間）
    expect(run(seriesFeatures, gap)).toMatchObject({ finding: { claim: { span: 7 } } });
  });

  it("5 1時間だけ強い雨：集中度を正しく出し、一時集中が成り立つ", () => {
    const s = rain({ 9: 0.5, 10: 15, 11: 0.5 });
    expect(feat(s)).toMatchObject({ total: 16, peak: 15, concentration: 1 });
    expect(states(patternsOf(s))["rain.burst"]).toBe("match");
  });

  it("6 持続しながら強まる雨：持続と強まりが同時に成り立つ", () => {
    const s = rain(Object.fromEntries(Array.from({ length: 10 }, (_, i) => [6 + i, 0.5 + i * 0.5])));
    const st = states(patternsOf(s));
    expect(st["rain.steady"]).toBe("match");
    expect(st["rain.intensifying"]).toBe("match");
  });

  it("7 日付をまたぐ降水：不必要にイベントを分断しない", () => {
    const s = rain({ 20: 1, 21: 1, 22: 1, 23: 1, 24: 1, 25: 1, 26: 1 }, 30, "2026-12-01T00:00");
    expect(feat(s)).toMatchObject({ events: 1, longest: 7, start: "2026-12-01T20:00", end: "2026-12-02T03:00" });
  });

  it("8 観測と予報の混在：根拠に出どころが残り、系列の観測・予報の別は持たない（混ざると書かない）", () => {
    const s = ser("hour.rain", "rain", "mm", Array.from({ length: 24 }, (_, i) => (i >= 10 && i < 16 ? 2 : 0)), undefined, (i) => (i < 12 ? "JMA" : "Open-Meteo"));
    const o = run(seriesFeatures, s);
    expect("finding" in o).toBe(true);
    if (!("finding" in o)) return;
    expect(new Set(o.finding.evidence.map((e) => e.src))).toEqual(new Set(["JMA", "Open-Meteo"]));
    expect(o.finding.var).toEqual({ id: "hour.rain" });
    // 取得元を書くと、値の出どころがその取得元と合わなければ断る（第3回 R3-02）。観測だけの系列なら取得元と観測の別を残す
    expect(() => run(seriesFeatures, { ...s, origin: "obs", source: "jma.hourly" })).toThrow(/出どころ/);
    const jmaOnly = ser("hour.rain", "rain", "mm", Array.from({ length: 24 }, (_, i) => (i >= 10 && i < 16 ? 2 : 0)));
    const obs = run(seriesFeatures, { ...jmaOnly, origin: "obs", source: "jma.hourly" });
    expect("finding" in obs && obs.finding.var).toEqual({ id: "hour.rain", source: { id: "jma.hourly", spec: 1 }, origin: "obs" });
  });

  const rain6 = (xs: number[], start?: string) => ser("hour.rain", "rain", "mm", xs, start);
  const temp = (xs: (number | null)[]) => ser("hour.temp", "temp", "℃", xs);
  const hum = (xs: (number | null)[]) => ser("hour.humidity", "humidity", "%", xs);

  it("9 複合分析で湿度だけ欠測：成り立たないではなく、判定できない", () => {
    const o = runWetCool(rain6([0, 0, 0, 0, 1, 2, 3, 3]), temp([15, 15, 15, 15, 13, 12, 12, 12]), hum(Array(8).fill(null)));
    expect(o).toMatchObject({ state: "unknown", part: "humidity", short: { have: 0 } });
  });

  it("10 気温の下がりと雨の時間が違う：同時と誤認しない（3つとも起きていても成り立たない）", () => {
    // 気温は 0〜3時に下がり、雨は 8〜11時。湿度の上がりは雨と同じ時間
    const r = rain6([0, 0, 0, 0, 0, 0, 0, 0, 1, 2, 3, 3]);
    const t = temp([16, 15, 14, 12, 12, 12, 12, 12, 12, 12, 12, 12]);
    const h = hum([60, 60, 60, 60, 60, 60, 60, 60, 70, 80, 88, 90]);
    const o = runWetCool(r, t, h);
    expect(o.state).toBe("no");
    if (o.state === "unknown") return;
    const why = Object.fromEntries(o.combined.reasons.map((x) => [x.what, x.ok]));
    expect(why).toMatchObject({ "気温が下がった（3時間でいちばん大きな下がり）": true, "気温の下がりが雨の時間と重なる": false, "湿度の上がりが雨の時間と重なる": true });
    expect(o.combined.spans).toMatchObject({ rain: { start: "2026-12-02T08:00", end: "2026-12-02T12:00" }, temp: { start: "2026-12-02T00:00", end: "2026-12-02T03:00" } });
  });
});

describe("第3層：組み合わせ（recipe.wetCool@2）", () => {
  const r = ser("hour.rain", "rain", "mm", [0, 0, 0, 0, 1, 2, 3, 3]);
  const t = ser("hour.temp", "temp", "℃", [15, 15, 15, 15, 13.5, 12.5, 12, 12]);
  const h = ser("hour.humidity", "humidity", "%", [60, 61, 62, 64, 75, 85, 90, 91]);

  it("同じ時間に3つが起きれば成り立つ。区間・理由・根拠の Finding を持ち、JSON で往復できる", () => {
    const o = runWetCool(r, t, h);
    expect(o.state).toBe("match");
    if (o.state === "unknown") return;
    expect(o.combined.recipe).toBe("recipe.wetCool@2");
    expect(o.combined.claim).toMatchObject({ match: 1, rise: 2.25, tempFall: 3, humRise: 26 });
    expect(o.combined.reasons.every((x) => x.ok)).toBe(true);
    expect(Object.keys(o.combined.spans)).toEqual(["rain", "temp", "humidity"]);
    expect(o.combined.parts.temp.op).toBe("series.features@1");
    expect(JSON.parse(JSON.stringify(o))).toEqual(o);
  });

  it("どれか1つが足りなければ成り立たない（どれが足りないかを残す）", () => {
    const flat = ser("hour.temp", "temp", "℃", [15, 15, 15, 15, 14.8, 14.6, 14.5, 14.5]);
    const o = runWetCool(r, flat, h);
    expect(o.state).toBe("no");
    if (o.state === "unknown") return;
    expect(o.combined.reasons.filter((x) => !x.ok).map((x) => x.what)).toEqual(["気温が下がった（3時間でいちばん大きな下がり）"]);
  });
});
