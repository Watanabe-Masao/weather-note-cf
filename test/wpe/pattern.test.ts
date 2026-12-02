// パターン解析（外部レビュー 12/1 ER-08、第2回 R2-07〜09、第3回 R3-03〜10・12、2026-12-02）。
//   時間の格子 → 第1層 共通の特徴量（series.features）→ 第2層 パターン（版のある定義・同時に成り立つ・条件ごとの3値）
//   → 第3層 組み合わせ（雨の出来事ごとに、気温・湿度の候補区間と時間を合わせる）。
// データはすべて作った物。合成データで分けられることは、実際の気象での妥当性の証明ではない（条件6）。高知の実データは段階5。
import { describe, expect, it } from "vitest";
import { run } from "../../shared/wpe/op";
import { seriesFeatures } from "../../shared/wpe/ops/features";
import { and3, judge, judgeOne, PATTERNS, patternsOf, type PatternResult } from "../../shared/wpe/patterns";
import { runWetCool } from "../../shared/wpe/recipes";
import type { Finding, Series, Val } from "../../shared/wpe/types";

const H = 3_600_000;
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 16);
/** n 時間の系列。時刻は区間の終わり（start の1時間後から）、対象の期間は [start, start+n)。null は欠測。 */
const ser = (varId: string, key: string, unit: string, vals: (number | null)[], start = "2026-12-02T00:00", src = "JMA"): Series => {
  const t0 = Date.parse(`${start}:00Z`);
  return {
    var: varId,
    key,
    unit,
    grain: "1h",
    frame: { from: start, to: iso(t0 + vals.length * H) },
    points: vals.map((v, i) => ({ t: iso(t0 + (i + 1) * H), val: (v === null ? { none: "absent" } : { v, unit, q: "normal", src }) as Val })),
  };
};
const rain = (at: Record<number, number | null>, n = 24, start?: string) => ser("hour.rain", "rain", "mm", Array.from({ length: n }, (_, i) => (i in at ? at[i] : 0)), start);
const states = (rs: PatternResult[]) => Object.fromEntries(rs.map((r) => [r.pattern.split("@")[0], r.state]));
const fin = (s: Series, over: Record<string, number> = {}): Finding => {
  const o = run(seriesFeatures, s, over);
  if (!("finding" in o)) throw new Error(`足りない ${JSON.stringify(o.short)}`);
  return o.finding;
};
const feat = (s: Series, over: Record<string, number> = {}) => fin(s, over).claim;

/** 同じ 12mm の4つの形（添字 i は i〜i+1 時の雨）。 */
const SHAPES = {
  burst: rain({ 9: 0.5, 10: 8, 11: 3, 12: 0.5 }), // 雨の時間 4（rain.burst@3 の下限）
  steady: rain(Object.fromEntries(Array.from({ length: 12 }, (_, i) => [6 + i, 1]))),
  intermittent: rain({ 2: 2, 3: 2, 10: 2, 11: 2, 18: 2, 19: 2 }),
  intensifying: rain({ 8: 0.5, 9: 0.5, 10: 1, 11: 1, 12: 1.5, 13: 2, 14: 2.5, 15: 3 }),
};

describe("第1層：共通の特徴量（時間の格子の上で）", () => {
  it("同じ 12mm の4つの形：出来事の区間は時刻の意味どおり（10〜11時の雨は 10:00〜11:00）", () => {
    expect(feat(SHAPES.burst)).toMatchObject({ total: 12, events: 1, longest: 4, hitH: 4, peak: 8, peakAt: "2026-12-02T11:00", start: "2026-12-02T09:00", end: "2026-12-02T13:00" });
    expect(feat(SHAPES.burst).concentration as number).toBeCloseTo(11.5 / 12, 10);
    expect(feat(SHAPES.steady)).toMatchObject({ total: 12, events: 1, longest: 12, hitH: 12, concentration: 0.25, lateShare: 0 });
    expect(feat(SHAPES.intermittent)).toMatchObject({ total: 12, events: 3, longest: 2, hitH: 6 });
    expect(feat(SHAPES.intensifying)).toMatchObject({ total: 12, events: 1, longest: 8, peak: 3, concentration: 7.5 / 12, lateShare: 0.5 });
  });

  it("同じ演算で、高湿・強い風も（瞬間・前10分の値は時間でなく回数で：R3-04）", () => {
    const hum = ser("hour.humidity", "humidity", "%", [70, 75, 85, 91, 93, 95, 96, 96, 95, 94, 92, 91, 88, 80, 75, 70, 70, 70, 70, 70, 70, 70, 70, 70]);
    const f = fin(hum, { at: 90, above: 1, gap: 1 });
    expect(f.claim).toMatchObject({ durationKind: "samples", events: 1, longestRuns: 9, maxRise: 21 });
    expect(f.claim).not.toHaveProperty("longest");
    expect(f.unknown?.longest).toBe("undefined");
    expect(states(patternsOf(hum))["humidity.highPersist"]).toBe("match");
    const wind = ser("hour.wind", "wind", "m/s", [3, 4, 6, 9, 11, 12, 13, 11, 8, 6, ...Array(14).fill(4)]);
    expect(feat(wind, { at: 10, above: 1, gap: 1 })).toMatchObject({ durationKind: "samples", longestRuns: 4, peak: 13 });
    expect(states(patternsOf(wind))["wind.strongPersist"]).toBe("match");
  });
});

describe("第2層：パターン（版のある定義・同時に成り立つ・条件ごとの3値）", () => {
  it("同じ 12mm の4つは、それぞれの型が成り立つ。合計だけでは分けられない", () => {
    expect(states(patternsOf(SHAPES.burst))).toMatchObject({ "rain.burst": "match", "rain.intermittent": "no", "rain.steady": "no" });
    expect(states(patternsOf(SHAPES.steady))).toMatchObject({ "rain.steady": "match", "rain.burst": "no", "rain.intensifying": "no" });
    expect(states(patternsOf(SHAPES.intermittent))).toMatchObject({ "rain.intermittent": "match", "rain.steady": "no" });
    expect(states(patternsOf(SHAPES.intensifying))).toMatchObject({ "rain.intensifying": "match", "rain.burst": "no" });
  });

  it("成り立った理由と、成り立たなかった理由を条件ごとに残す", () => {
    const r = patternsOf(SHAPES.steady).find((x) => x.pattern === "rain.burst@3")!;
    expect(r.reasons).toEqual([
      { feature: "totalObserved", cmp: ">=", value: 0.5, actual: 12, ok: true },
      { feature: "hitH", cmp: ">=", value: 4, actual: 12, ok: true },
      { feature: "concentration", cmp: ">=", value: 0.7, actual: 0.25, ok: false },
    ]);
  });

  it("閾値は版のある定義にある（定義を変えれば判定が変わる。演算の版は変わらない）", () => {
    const def = PATTERNS.find((d) => d.id === "rain.steady")!;
    const f = fin(SHAPES.intensifying, def.features);
    expect(judge(def, f).state).toBe("match");
    expect(judge({ ...def, version: 3, all: [{ ...def.all[0], value: 10 }] }, f)).toMatchObject({ pattern: "rain.steady@3", state: "no" });
  });

  it("3値の AND（第3回 R3-08 の表）", () => {
    expect(and3([true, true])).toBe(true);
    expect(and3([true, false])).toBe(false);
    expect(and3([true, null])).toBe(null);
    expect(and3([false, null])).toBe(false);
    expect(and3([null, null])).toBe(null);
  });
});

describe("反証試験（第2回 5.3 の 10 個）", () => {
  it("1 全時間 0mm：見つからない（判定できないではない）。集中度は定義されない", () => {
    const rs = patternsOf(rain({}));
    expect(rs.every((r) => r.state === "no")).toBe(true);
    expect(rs[0].features?.claim).toMatchObject({ events: 0, total: 0, longest: 0 });
    expect(rs[0].features?.unknown?.concentration).toBe("undefined");
  });

  it("2 全時間欠測：判定できない（データ不足のわけを持つ）", () => {
    const rs = patternsOf(ser("hour.rain", "rain", "mm", Array(24).fill(null)));
    expect(rs.every((r) => r.state === "unknown" && r.short?.have === 0)).toBe(true);
  });

  it("3 降水の途中に欠測：無降水と誤認しない（出来事は分けない）が、続けて降った時間は欠測で切れる", () => {
    const s = rain({ 1: 2, 2: 2, 3: null, 4: null, 5: 2, 6: 2 });
    const f = fin(s, { cover: 0.8, gap: 2 });
    expect(f.claim).toMatchObject({ events: 1, hitH: 4, longest: 2, longestSpanH: 6 });
    expect(f.events).toEqual([{ start: "2026-12-02T01:00", end: "2026-12-02T07:00", spanH: 6, hitH: 4, continuousH: 2, runs: 2, missingH: 2 }]);
  });

  it("5 1時間だけ強い雨：集中度を出し、一時集中が成り立つ（雨の時間が4時間あるとき）", () => {
    const s = rain({ 8: 0.5, 9: 0.5, 10: 15, 11: 0.5 });
    expect(feat(s)).toMatchObject({ total: 16.5, peak: 15, hitH: 4 });
    expect(feat(s).concentration as number).toBeCloseTo(16 / 16.5, 10);
    expect(states(patternsOf(s))["rain.burst"]).toBe("match");
  });

  it("5b 雨の時間の下限（rain.burst@3、段階5 #713）：3時間以下は集中度が見分けられないので一時集中にしない。4時間から判定する", () => {
    // 3時間に続けて降れば、集中度は量によらず 1。
    const three = rain({ 9: 0.5, 10: 15, 11: 0.5 });
    expect(feat(three)).toMatchObject({ hitH: 3, concentration: 1 });
    const r3 = patternsOf(three).find((x) => x.pattern === "rain.burst@3")!;
    expect(r3.state).toBe("no");
    expect(r3.reasons.find((x) => x.feature === "hitH")).toMatchObject({ actual: 3, ok: false });
    expect(states(patternsOf(rain({ 10: 0.5 })))["rain.burst"]).toBe("no"); // 1時間だけ 0.5mm の日
    expect(states(patternsOf(rain({ 8: 0.5, 9: 0.5, 10: 15, 11: 0.5 })))["rain.burst"]).toBe("match");
    // 欠測で雨の時間が下限（確かめた分）のとき：4 に届いていれば成立、届かなければ不明（集中度も欠測で不明）。
    const gap = rain({ 9: 1, 10: 1, 20: null });
    expect(patternsOf(gap).find((x) => x.pattern === "rain.burst@3")!.reasons.find((x) => x.feature === "hitH")).toMatchObject({ actual: 2, ok: null, why: "lower" });
  });

  it("6 持続しながら強まる雨：持続と強まりが同時に成り立つ", () => {
    const st = states(patternsOf(rain(Object.fromEntries(Array.from({ length: 10 }, (_, i) => [6 + i, 0.5 + i * 0.5])))));
    expect(st).toMatchObject({ "rain.steady": "match", "rain.intensifying": "match" });
  });

  it("7 日付をまたぐ降水：分断しない", () => {
    expect(feat(rain({ 20: 1, 21: 1, 22: 1, 23: 1, 24: 1, 25: 1, 26: 1 }, 30, "2026-12-01T00:00"))).toMatchObject({ events: 1, longest: 7, start: "2026-12-01T20:00", end: "2026-12-02T03:00" });
  });

  it("8 観測と予報の混在：根拠に出どころが残る。取得元を書くなら出どころが合わないと断る", () => {
    const s = ser("hour.rain", "rain", "mm", Array.from({ length: 24 }, (_, i) => (i >= 10 && i < 16 ? 2 : 0)));
    const mixed: Series = { ...s, points: s.points.map((p, i) => (i >= 12 ? { ...p, val: { ...(p.val as { v: number; unit: string; q: "normal"; src: string }), src: "Open-Meteo" } } : p)) };
    const f = fin(mixed);
    expect(new Set(f.evidence.map((e) => e.src))).toEqual(new Set(["JMA", "Open-Meteo"]));
    expect(f.var).toEqual({ id: "hour.rain" });
    expect(() => run(seriesFeatures, { ...mixed, source: "jma.hourly" })).toThrow(/出どころ/);
    expect(fin({ ...s, origin: "obs", source: "jma.hourly" }).var).toEqual({ id: "hour.rain", source: { id: "jma.hourly", spec: 1 }, origin: "obs" });
  });
});

describe("第3回の追加の反証試験（T05〜T14）", () => {
  it("T05 時刻が欠けた系列のカバレッジ 57.1%：既定の 90% では判定できない（点の数ではなく期間の時間で数える）", () => {
    const s = ser("hour.rain", "rain", "mm", [1, 1, 1, 1, 1, 1, 1]);
    const gap: Series = { ...s, points: [s.points[0], s.points[1], s.points[5], s.points[6]] };
    expect(run(seriesFeatures, gap)).toMatchObject({ short: { have: 4, need: 7, of: "時間（対象の期間のうち）" } });
    expect(feat(gap, { cover: 0.5 })).toMatchObject({ coverage: 4 / 7, missingH: 3 });
  });

  it("T06 対象の期間の先頭・末尾の欠測も数える（点が無くても期間にあるはずの時間）", () => {
    const s = ser("hour.rain", "rain", "mm", Array(24).fill(1));
    const cut: Series = { ...s, points: s.points.slice(2, 22) };
    expect(run(seriesFeatures, cut)).toMatchObject({ short: { have: 20, need: 22 } });
    expect(feat(cut, { cover: 0.8 })).toMatchObject({ coverage: 20 / 24, missingH: 4 });
  });

  it("T07 前1時間降水量の対象区間：12時の値は 11〜12時の雨", () => {
    const s = rain({ 11: 3 });
    expect(s.points[11].t).toBe("2026-12-02T12:00");
    expect(fin(s).events).toEqual([{ start: "2026-12-02T11:00", end: "2026-12-02T12:00", spanH: 1, hitH: 1, continuousH: 1, runs: 1, missingH: 0 }]);
    expect(() => run(seriesFeatures, { ...s, points: [...s.points, { t: "2026-12-03T01:00", val: { v: 0, unit: "mm", q: "normal", src: "JMA" } }] })).toThrow(/期間の外/);
  });

  it("T08 欠測をはさむ出来事：幅 6時間・確かめた雨 4時間・続けて降った 2時間（6時間の持続は不明）", () => {
    const s = rain({ 1: 2, 2: 2, 3: null, 4: null, 5: 2, 6: 2 });
    const r = patternsOf(s).find((x) => x.pattern === "rain.steady@2");
    expect(r).toMatchObject({ state: "unknown", reasons: [{ feature: "longest", actual: 2, ok: null, why: "lower" }] });
  });

  it("T09 短い無降水をはさむ雨：1つのまとまりだが、続けて降った時間はそこで切れる", () => {
    const s = rain({ 1: 1, 2: 1, 3: 1, 4: 0, 5: 1, 6: 1, 7: 1 });
    expect(feat(s)).toMatchObject({ events: 1, longestSpanH: 7, hitH: 6, longest: 3 });
    expect(states(patternsOf(s))["rain.steady"]).toBe("no");
  });

  it("T10 瞬間値と区間の値の持続の違い：同じ6回でも、降水は6時間、湿度は「6回続けて観測」", () => {
    const r = fin(rain({ 1: 1, 2: 1, 3: 1, 4: 1, 5: 1, 6: 1 }));
    const h = fin(ser("hour.humidity", "humidity", "%", [80, 95, 95, 95, 95, 95, 95, ...Array(17).fill(80)]), { at: 90 });
    expect(r.claim).toMatchObject({ durationKind: "interval", longest: 6, longestRuns: 6 });
    expect(h.claim).toMatchObject({ durationKind: "samples", longestRuns: 6 });
    expect(h.claim.longest).toBeUndefined();
  });

  it("T11 時刻が抜けた系列の3時間変化量：3点先ではなく、ちょうど3時間の区間だけ。幅が刻みの倍数でなければ断る", () => {
    const s = ser("hour.temp", "temp", "℃", [20, 20, 20, 20, 20, 20, 15, 15]);
    const gap: Series = { ...s, points: [s.points[0], s.points[1], s.points[2], s.points[6], s.points[7]] };
    const f = fin(gap, { cover: 0.5 });
    expect(f.claim.maxFall).toBeUndefined();
    expect(f.unknown?.maxFall).toBe("insufficient");
    expect(() => run(seriesFeatures, s, { win: 2.5 })).toThrow(/倍数/);
  });

  it("T12 欠測を含む積算・集中度：合計は確かめた分の下限、集中度は求められない（判定できない）", () => {
    const s = rain({ 5: 1, 6: 1, 7: null, 8: null, 10: 1 });
    const f = fin(s);
    expect(f.claim).toMatchObject({ totalObserved: 3 });
    expect(f.claim.total).toBeUndefined();
    expect(f.unknown).toMatchObject({ total: "insufficient", concentration: "insufficient" });
    expect(f.lower).toEqual(expect.arrayContaining(["totalObserved", "events", "longest"]));
    expect(states(patternsOf(s))["rain.burst"]).toBe("unknown");
  });

  it("T13 丸めの前後で判定が変わる境界：0.696 は 0.7 未満（丸めずに判定する）", () => {
    const s = rain({ 2: 1.52, 4: 1.52, 10: 4, 11: 2.96 }); // 雨の時間 4（下限で落ちないように）
    expect(feat(s).concentration as number).toBeCloseTo(0.696, 10);
    expect(states(patternsOf(s))["rain.burst"]).toBe("no");
  });

  it("T14 特徴量の単位の判定不能：雨はあるが集中度を欠測で求められない → 一時集中は不明（0mm の日は不成立）", () => {
    const f = fin(rain({ 5: 8, 6: 3, 20: null }));
    const def = PATTERNS.find((d) => d.id === "rain.burst")!;
    expect(judge(def, f).state).toBe("unknown");
    const conc = def.all.find((c) => c.feature === "concentration")!;
    expect(judgeOne(conc, f)).toMatchObject({ actual: null, ok: null, why: "insufficient" });
    expect(judgeOne(conc, fin(rain({})))).toMatchObject({ actual: null, ok: false, why: "undefined" });
  });
});

describe("第3層：組み合わせ（recipe.wetCool@4）と追加の反証試験（T15〜T18）", () => {
  // 組み合わせには地点と観測・予報の別が必須（第4回 R3-10 継続）
  const at = (s: Series): Series => ({ ...s, where: "47893", origin: "obs" });
  const r = (xs: (number | null)[]) => at(ser("hour.rain", "rain", "mm", xs));
  const t = (xs: (number | null)[]) => at(ser("hour.temp", "temp", "℃", xs));
  const h = (xs: (number | null)[]) => at(ser("hour.humidity", "humidity", "%", xs));
  const flat = (n: number, v: number) => Array(n).fill(v);

  it("同じ時間に3つが起きれば成り立つ。区間・候補・理由・根拠を持ち、JSON で往復できる", () => {
    const o = runWetCool(r([0, 0, 0, 0, 1, 2, 3, 3]), t([15, 15, 15, 15, 13.5, 12.5, 12, 12]), h([60, 61, 62, 64, 75, 85, 90, 91]));
    expect(o.state).toBe("match");
    if (o.state === "unknown") return;
    expect(o.combined.recipe).toBe("recipe.wetCool@4");
    expect(o.combined.reasons.every((x) => x.ok)).toBe(true);
    expect(o.combined.spans.rain).toEqual({ start: "2026-12-02T04:00", end: "2026-12-02T08:00" });
    expect(o.combined.spans.common).toBeDefined();
    expect(JSON.parse(JSON.stringify(o))).toEqual(o);
  });

  it("10（第2回）気温の下がりと雨の時間がずれる：同時と誤認しない", () => {
    expect(runWetCool(r([0, 0, 0, 0, 0, 0, 0, 0, 1, 2, 3, 3]), t([16, 15, 14, 12, 12, 12, 12, 12, 12, 12, 12, 12]), h([60, 60, 60, 60, 60, 60, 60, 60, 70, 80, 88, 90])).state).toBe("no");
  });

  it("9（第2回）湿度だけ欠測：判定できない", () => {
    expect(runWetCool(r([0, 0, 0, 0, 1, 2, 3, 3]), t([15, 15, 15, 15, 13, 12, 12, 12]), h(Array(8).fill(null)))).toMatchObject({ state: "unknown", part: "humidity" });
  });

  it("T15 離れた2つの雨の間の無降水に気温・湿度の変化があっても、成り立たない（出来事ごとに見る）", () => {
    // 雨：0〜2時と 14〜16時。気温・湿度の変化：6〜10時ごろ（どちらの雨からも 3 時間以上はなれている）
    const rv = [1, 1, ...Array(12).fill(0), 1, 1];
    const tv = [15, 15, 15, 15, 15, 15, 15, 14, 12.5, 12, 12, 12, 12, 12, 12, 12];
    const hv = [60, 60, 60, 60, 60, 60, 60, 70, 80, 85, 85, 85, 85, 85, 85, 85];
    const o = runWetCool(r(rv), t(tv), h(hv), { rainRise: 0 });
    expect(o.state).toBe("no");
    if (o.state === "unknown") return;
    expect(o.combined.events?.map((e) => [e.start, e.end])).toEqual([
      ["2026-12-02T00:00", "2026-12-02T02:00"],
      ["2026-12-02T14:00", "2026-12-02T16:00"],
    ]);
    // 最初の雨の始まり〜最後の雨の終わりを1つの区間にしていた v2 なら、間の変化と重なって成り立っていた
    expect(o.combined.candidates?.temp.length).toBeGreaterThan(0);
  });

  it("T16 いちばん大きな変化ではない区間で成り立つ（0〜3時の −5℃ は雨と重ならず、13〜16時の −3℃ が雨と重なる）", () => {
    const rainV = Array.from({ length: 18 }, (_, i) => (i >= 13 && i < 16 ? 2 : 0));
    const tempV = [20, 18, 16, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 15, 14, 13, 12, 12];
    const humV = [60, 60, 60, 60, 60, 60, 60, 60, 60, 60, 60, 60, 60, 60, 70, 80, 85, 85];
    const o = runWetCool(r(rainV), t(tempV), h(humV), { rainRise: 0 });
    expect(o.state).toBe("match");
    if (o.state === "unknown") return;
    expect(o.combined.candidates?.temp.length).toBeGreaterThan(1);
    expect(o.combined.spans.temp.start >= "2026-12-02T12:00").toBe(true);
  });

  it("T17 変数・地点・期間・観測と予報・受け取った時点の取り違えを断る", () => {
    const a = r(flat(8, 0));
    const b = t(flat(8, 15));
    const c = h(flat(8, 60));
    expect(() => runWetCool(b, a, c)).toThrow(/rain に hour.rain/);
    expect(() => runWetCool({ ...a, where: "47893" }, { ...b, where: "47891" }, { ...c, where: "47893" })).toThrow(/地点/);
    expect(() => runWetCool(a, b, at(ser("hour.humidity", "humidity", "%", flat(8, 60), "2026-12-01T00:00")))).toThrow(/期間/);
    expect(() => runWetCool({ ...a, origin: "obs" }, { ...b, origin: "fc" }, { ...c, origin: "obs" })).toThrow(/観測・予報/);
    expect(() => runWetCool({ ...a, asOf: { cutoff: "2026-12-02T05:00" } }, b, c)).toThrow(/asOf/);
    // 予報なら受け取った時点が必須
    const fc = (s: Series): Series => ({ ...s, origin: "fc" });
    expect(() => runWetCool(fc(a), fc(b), fc(c))).toThrow(/asOf/);
  });

  it("T18 レシピの不正なパラメータを断る（共通の checkParams）", () => {
    const a = r(flat(8, 0));
    const b = t(flat(8, 15));
    const c = h(flat(8, 60));
    expect(() => runWetCool(a, b, c, { tempDrop: Number.NaN })).toThrow(/有限/);
    expect(() => runWetCool(a, b, c, { lag: -1 })).toThrow(/以上/);
    expect(() => runWetCool(a, b, c, { nope: 1 } as never)).toThrow(/無い/);
  });
});

describe("第4回の追加の反証試験（R4-T01〜T07）", () => {
  const at = (s: Series): Series => ({ ...s, where: "47893", origin: "obs" });
  const r = (xs: (number | null)[]) => at(ser("hour.rain", "rain", "mm", xs));
  const t = (xs: (number | null)[]) => at(ser("hour.temp", "temp", "℃", xs));
  const h = (xs: (number | null)[]) => at(ser("hour.humidity", "humidity", "%", xs));

  it("R4-T01 欠測で前後半の差が逆転し得る：観測では後半が多くても、前後の差は推定で、厳密な判定は不明", () => {
    // 前半に1時間の欠測（そこに 24mm 降っていたら前半の方が多い）。観測だけなら後半に +1mm/h
    const xs: (number | null)[] = Array.from({ length: 24 }, (_, i) => (i === 3 ? null : i >= 12 ? 1 : 0));
    const f = fin(ser("hour.rain", "rain", "mm", xs));
    expect(f.claim.rise).toBe(1);
    expect(f.estimated).toEqual(expect.arrayContaining(["rise", "slope", "mean", "sd", "bias"]));
    expect(judgeOne({ feature: "rise", cmp: ">", value: 0, basis: "" }, f)).toMatchObject({ ok: null, why: "estimated" });
    // 欠測が無ければ確定で、判定できる
    const g = fin(ser("hour.rain", "rain", "mm", xs.map((x) => x ?? 0)));
    expect(g.estimated).toBeUndefined();
    expect(judgeOne({ feature: "rise", cmp: ">", value: 0, basis: "" }, g)).toMatchObject({ ok: true });
  });

  it("R4-T02 欠測を含む平均・傾き・最大変化量の状態：平均と傾きは推定、ピークと最大変化は下限（以上の向き）、以下の向きのピークは上限", () => {
    const xs = [10, 11, 12, null, 14, 15, 16, 17];
    const f = fin(ser("hour.temp", "temp", "℃", xs), { cover: 0.8 });
    expect(f.estimated).toEqual(expect.arrayContaining(["mean", "slope"]));
    expect(f.lower).toEqual(expect.arrayContaining(["peak", "maxRise", "maxFall"]));
    // 最大の上がり 3 以上：確かめた組で満たすので成立。5 以上：満たさないが欠けた組にあったかもしれないので不明
    expect(judgeOne({ feature: "maxRise", cmp: ">=", value: 3, basis: "" }, f).ok).toBe(true);
    expect(judgeOne({ feature: "maxRise", cmp: ">=", value: 5, basis: "" }, f)).toMatchObject({ ok: null, why: "lower" });
    const low = fin(ser("hour.temp", "temp", "℃", xs), { cover: 0.8, above: 0 });
    expect(low.upper).toContain("peak");
    expect(judgeOne({ feature: "peak", cmp: "<=", value: 10, basis: "" }, low).ok).toBe(true);
    expect(judgeOne({ feature: "peak", cmp: "<=", value: 5, basis: "" }, low)).toMatchObject({ ok: null, why: "upper" });
  });

  it("R4-T03 同じ雨の出来事の中の無降水の時間に、気温・湿度の変化が重なっても成り立たない（実際に降っていた区間で見る）", () => {
    // 雨：2〜4時と 6〜8時（間の 2 時間は 0mm。gap 3 より短いので1つの出来事。外形は 2〜8時）
    // 気温・湿度の変化（1時間の幅）：4〜5時（雨の止んでいる時間）。v3 は出来事の外形 2〜8時に重なって成り立っていた
    const rv = [0, 0, 1, 1, 0, 0, 1, 1, 0, 0];
    const tv = [15, 15, 15, 15, 12, 12, 12, 12, 12, 12];
    const hv = [60, 60, 60, 60, 80, 80, 80, 80, 80, 80];
    expect(fin(r(rv)).events).toHaveLength(1);
    const o = runWetCool(r(rv), t(tv), h(hv), { rainRise: 0, lag: 0, win: 1 });
    expect(o.state).toBe("no");
  });

  it("R4-T04 同じ雨の中で、気温の下がりと湿度の上がりが離れて起きた：3つに共通の時間が無いので成り立たない", () => {
    // 雨：2〜14時ずっと。気温の下がり：2〜5時。湿度の上がり：10〜13時
    const rv = [0, 0, ...Array(12).fill(1), 0, 0];
    const tv = [15, 15, 15, 14, 12.5, 12, 12, 12, 12, 12, 12, 12, 12, 12, 12, 12];
    const hv = [60, 60, 60, 60, 60, 60, 60, 60, 60, 60, 60, 70, 80, 85, 85, 85];
    const o = runWetCool(r(rv), t(tv), h(hv), { rainRise: 0, lag: 0 });
    expect(o.state).toBe("no");
    if (o.state === "unknown") return;
    expect(o.combined.reasons.find((x) => x.what.includes("共起"))?.ok).toBe(false);
  });

  it("R4-T05 雨の増加と、気温・湿度の変化が別の雨で起きた：雨の増加はその雨の区間の始まりで見るので成り立たない", () => {
    // 朝の雨（4〜6時、0.5mm：増加は小さい）に気温・湿度の変化。午後の強い雨（12〜15時、5mm：増加は大きい）には変化が無い
    const rv = [0, 0, 0, 0, 0.5, 0.5, 0, 0, 0, 0, 0, 0, 5, 5, 5, 0];
    const tv = [15, 15, 15, 15, 13, 12, 12, 12, 12, 12, 12, 12, 12, 12, 12, 12];
    const hv = [60, 60, 60, 60, 75, 85, 85, 85, 85, 85, 85, 85, 85, 85, 85, 85];
    const o = runWetCool(r(rv), t(tv), h(hv), { rainRise: 1.5 });
    expect(o.state).toBe("no");
    // 期間全体の前後の差なら、午後の雨で「雨が増えた」が成り立ってしまう
    expect(fin(ser("hour.rain", "rain", "mm", rv)).claim.rise as number).toBeGreaterThanOrEqual(1.5);
  });

  it("R4-T06 3つの系列すべてで地点・観測と予報の別が書かれていない：そろっているとは言えないので断る", () => {
    const plain = (v: string, k: string, u: string, xs: number[]) => ser(v, k, u, xs);
    expect(() => runWetCool(plain("hour.rain", "rain", "mm", [0, 0]), plain("hour.temp", "temp", "℃", [1, 1]), plain("hour.humidity", "humidity", "%", [50, 50]))).toThrow(/地点が無い/);
    const w = (s: Series): Series => ({ ...s, where: "47893" });
    expect(() => runWetCool(w(plain("hour.rain", "rain", "mm", [0, 0])), w(plain("hour.temp", "temp", "℃", [1, 1])), w(plain("hour.humidity", "humidity", "%", [50, 50])))).toThrow(/観測・予報の別が無い/);
  });

  it("R4-T07 対象の期間が集中度の窓より短い（2時間・10mm・win 3時間）：集中度を 0 にせず、求められないと返す", () => {
    const f = fin(ser("hour.rain", "rain", "mm", [4, 6]));
    expect(f.claim.totalObserved).toBe(10);
    expect(f.claim.concentration).toBeUndefined();
    expect(f.claim.peakWin).toBeUndefined();
    expect(f.unknown).toMatchObject({ concentration: "insufficient", peakWin: "insufficient" });
    // 雨の時間が2時間なので、集中度が出なくても一時集中は不成立（rain.burst@3 の下限。集中度の条件は不明のまま）。
    const short = patternsOf(ser("hour.rain", "rain", "mm", [4, 6])).find((x) => x.pattern === "rain.burst@3")!;
    expect(short.state).toBe("no");
    expect(short.reasons.find((x) => x.feature === "concentration")).toMatchObject({ ok: null, why: "insufficient" });
  });

  it("R4-T08 確かめた雨の区間では成り立たないが、降水の欠測の時間に別の複合の現象があり得る：成り立たないとせず不明", () => {
    // 朝の弱い雨（4〜6時）には気温・湿度の変化が無い。12〜14時は降水が欠測（24時間のうち2時間：量は足りる）で、その間に気温が下がり湿度が上がっている
    const rv = [0, 0, 0, 0, 0.5, 0.5, ...Array(6).fill(0), null, null, ...Array(10).fill(0)];
    const tv = [...Array(12).fill(15), 13, 12, ...Array(10).fill(12)];
    const hv = [...Array(12).fill(60), 75, 85, ...Array(10).fill(85)];
    const o = runWetCool(r(rv), t(tv), h(hv), { rainRise: 0.3 });
    expect(o.state).toBe("unknown");
    if (o.state !== "unknown") throw new Error("unknown のはず");
    expect(o.combined?.reasons.find((x) => x.what.startsWith("欠測の時間に"))).toMatchObject({ actual: 2, ok: null });
    expect(o.combined?.candidates?.rainRuns).toHaveLength(1);
    // 欠測が無く、そこが降っていなかったと確かめられれば「成り立たない」
    const o2 = runWetCool(r(rv.map((v) => v ?? 0)), t(tv), h(hv), { rainRise: 0.3 });
    expect(o2.state).toBe("no");
  });

  describe("欠測があるとき、量がそろっていることと判定を確定できることを分ける（12/2 渡辺さん、23/24 時間がそろった2例）", () => {
    it("断続：1, 0, 0, 欠測, 0, 0, 1 mm は、欠測が 1 mm ならまとまり1つ。2つ以上とは言えないので不明", () => {
      const vals = [...Array(8).fill(0), 1, 0, 0, null, 0, 0, 1, ...Array(9).fill(0)];
      const f = fin(ser("hour.rain", "rain", "mm", vals));
      expect(f.claim.coverage).toBeCloseTo(23 / 24);
      expect(f.claim.eventsObserved).toBe(2); // 欠測を降らなかったとみなせば2つ（参考）
      expect(f.claim.events).toBe(1); // 確かな下限
      expect(f.lower).toContain("events");
      const r = patternsOf(ser("hour.rain", "rain", "mm", vals)).find((x) => x.pattern === "rain.intermittent@3")!;
      expect(r).toMatchObject({ state: "unknown", reasons: [{ feature: "events", actual: 1, ok: null, why: "lower" }] });
      // 欠測の位置が離れていて、どの値でもまとまりがつながらないなら、2つと言える
      const far = [...Array(4).fill(0), 1, ...Array(8).fill(0), 1, ...Array(6).fill(0), null, 0, 0, 0];
      expect(states(patternsOf(ser("hour.rain", "rain", "mm", far)))["rain.intermittent"]).toBe("match");
      // 欠測が無ければ、もちろん2つ
      expect(states(patternsOf(ser("hour.rain", "rain", "mm", vals.map((v) => v ?? 0))))["rain.intermittent"]).toBe("match");
    });

    it("雨の増減：前半 0 mm×11＋欠測、後半 2 mm×12。確かめた差は +2 mm でも、欠測が 36 mm なら全体は −1 mm。差は参考で、期間全体は確定しない", () => {
      const vals = [...Array(11).fill(0), null, ...Array(12).fill(2)];
      const s = ser("hour.rain", "rain", "mm", vals);
      const f = fin(s);
      expect(f.claim.coverage).toBeCloseTo(23 / 24);
      expect(f.claim.rise).toBe(2); // 参考値として残る
      expect(f.estimated).toEqual(expect.arrayContaining(["rise", "slope", "mean"]));
      // 欠測が 36 mm だったら、前後の差は逆になる（推定にする理由）
      expect(fin(ser("hour.rain", "rain", "mm", vals.map((v) => v ?? 36))).claim.rise).toBe(-1);
      // 欠測は雨の出来事の始まりの隣：その値しだいで出来事が前に広がるので、後半優勢度も求められない
      expect(f.unknown?.lateShare).toBe("insufficient");
      const r = patternsOf(s).find((x) => x.pattern === "rain.intensifying@4")!;
      expect(r.state).toBe("unknown");
      expect(r.reasons.filter((x) => x.ok === null).map((x) => [x.feature, x.why])).toEqual([
        ["lateShare", "insufficient"],
        ["slope", "estimated"],
      ]);
    });
  });
});
