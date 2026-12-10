// 比べる基準（Reference）の定義と結果（外部レビュー 12/1 ER-10・第2回 R2-10、段階4）。
//   定義は shared/wpe/reference.ts に1つだけ。計算（shared/recent.ts）は定義から読み、結果に定義の名前と、採用しなかった年のわけを残す。
//   定義の中身か、決まった材料での結果が変わったのに版が同じなら落ちる（test/wpe/ref-golden.json。npm run wpe-map で記録）。
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseNormalsPage } from "../../shared/normals";
import { judgeDay, RECENT_DIGITS, RECENT_MIN_YEARS, RECENT_REF, RECENT_WEIGHTS, RECENT_WEIGHTS_TEXT, type RecentRow, recentCompare, yearsBack } from "../../shared/recent";
import { byHourFor, meanByHour, medianByHour, AVERAGE_WINDOWS } from "../../src/hourAverage";
import { run } from "../../shared/wpe/op";
import { hourMean } from "../../shared/wpe/ops/hour";
import { EXCLUDE, REF_NORMALS, REF_RECENT5, REF_SAME_HOUR, type ReferenceDef, referenceProblems, REFERENCES, referenceName } from "../../shared/wpe/reference";

const GOLDEN = join(__dirname, "ref-golden.json");

type Day = { temp?: number | null; rain?: number | null; sun?: number | null; ins?: string[]; forecast?: boolean };
const rowsOf = (days: Record<string, Day | null>) => (d: string): RecentRow | null | undefined => {
  if (!(d in days)) return undefined;
  const x = days[d];
  if (!x) return null;
  return { type: x.forecast ? "forecast" : "actual", quality: Object.fromEntries((x.ins ?? []).map((k) => [k, "insufficient"])), temp: x.temp ?? null, rain: x.rain ?? null, sun: x.sun ?? null };
};
function world(days: string[], base: (k: number) => Day, over: Record<string, Day | null> = {}) {
  const out: Record<string, Day | null> = {};
  for (const d of days) for (let k = 0; k <= 5; k++) out[yearsBack(d, k)] = base(k);
  return { ...out, ...over };
}

/** 決まった材料：11/1〜11/3、年ごとに値を変える。2年前は資料不足の日、4年前は予報の日がある（気温だけ）、5年前は雨の行が無い。 */
const DAYS = ["2026-11-01", "2026-11-02", "2026-11-03"];
const FIXED = world(DAYS, (k) => ({ temp: 15 - k * 0.3, rain: 3 + k, sun: 6 - k * 0.5 }), {
  "2024-11-02": { temp: 14.4, rain: 5, sun: 5, ins: ["sun"] },
  "2022-11-03": { temp: 13.8, rain: 7, sun: 4, forecast: true },
  "2021-11-01": null,
});
const fixedResult = () => recentCompare(DAYS, "2026-11-10", rowsOf(FIXED))!;
/** ある時刻の、n 日分の値（12時の気温）。 */
const sameHourSeries = (n: number) => ({
  var: "hour.temp",
  key: "temp",
  unit: "℃",
  grain: "1h" as const,
  points: Array.from({ length: n }, (_, i) => ({ t: String(i), val: { v: 12 + i * 0.4, unit: "℃", q: "normal" as const, src: "JMA" } })),
});
/** 定義ごとの、記録する物（定義の中身と、決まった材料での結果）。 */
const goldenNow = (): Record<string, string> => ({
  [referenceName(REF_RECENT5)]: JSON.stringify({ def: REF_RECENT5, result: fixedResult() }),
  [referenceName(REF_NORMALS)]: JSON.stringify({ def: REF_NORMALS }),
  // 同じ時刻の手前の日々：7日の窓で、値のある日が 3・4 日のとき（足りない・足りる）
  [referenceName(REF_SAME_HOUR)]: JSON.stringify({ def: REF_SAME_HOUR, result: [3, 4].map((n) => run(hourMean, sameHourSeries(n), { expected: 7 })) }),
});

describe("比べる基準の定義と結果（ER-10）", () => {
  if (process.env.WPE_MAP_WRITE)
    it("記録を書き直す（同じ版で中身が変わったら、版を上げてから）", () => {
      const old = existsSync(GOLDEN) ? (JSON.parse(readFileSync(GOLDEN, "utf8")) as Record<string, string>) : {};
      const now = goldenNow();
      for (const [k, v] of Object.entries(now)) if (old[k] !== undefined && old[k] !== v) throw new Error(`${k}：中身が記録と違う。版を上げる`);
      writeFileSync(GOLDEN, `${JSON.stringify(now, null, 2)}\n`);
    });

  it("定義の中身か、決まった材料での結果が変わったら、版を上げる（記録と同じ）", () => {
    const old = JSON.parse(readFileSync(GOLDEN, "utf8")) as Record<string, string>;
    for (const [k, v] of Object.entries(goldenNow())) expect(v, `${k}：記録と違う。定義か結果が変わったなら版を上げて npm run wpe-map`).toBe(old[k]);
  });

  it("定義は1つだけ：ここ5年の計算は定義から読む（重み・年の数・桁・まとめ方）", () => {
    expect(RECENT_WEIGHTS).toBe(REF_RECENT5.weights);
    expect(RECENT_WEIGHTS_TEXT).toBe("去年 4・2年前 4・3年前 3・4年前 2・5年前 2");
    expect(RECENT_MIN_YEARS).toBe(REF_RECENT5.minYears);
    expect(RECENT_DIGITS).toEqual({ temp: 1, rain: 0, sun: 0 });
    expect(RECENT_REF).toBe("ref.recent5@3");
    // shared/recent.ts に重みの数字を直に書いていない
    expect(readFileSync("shared/recent.ts", "utf8")).not.toMatch(/\[\s*4\s*,\s*4\s*,\s*3\s*,\s*2\s*,\s*2\s*\]/);
  });

  it("定義どうしの整合：id は重ならず、計算のコードは実在し、動く期間は重みの数と年の数が合う", () => {
    expect(new Set(REFERENCES.map((r) => r.id)).size).toBe(REFERENCES.length);
    for (const r of REFERENCES) {
      expect(existsSync(r.code), r.code).toBe(true);
      expect(r.rules.length, r.id).toBeGreaterThan(0);
      if (r.period.kind === "rolling") {
        expect(r.weights?.length, r.id).toBe(r.period.years);
        expect(r.minYears! <= r.period.years, r.id).toBe(true);
      } else expect(r.weights, r.id).toBeUndefined();
    }
  });

  it("結果は使った定義の名前を持ち、採用しなかった年にわけを残す", () => {
    const c = fixedResult();
    expect(c.ref).toBe("ref.recent5@3");
    const why = (key: "temp" | "rain" | "sun") => c[key].ref.years.map((y) => y.why ?? "採用");
    expect(why("temp")).toEqual(["採用", "採用", "採用", EXCLUDE.forecast, EXCLUDE.noRow]);
    expect(why("sun")).toEqual(["採用", EXCLUDE.insufficient, "採用", EXCLUDE.forecast, EXCLUDE.noRow]);
    const t = c.temp.ref;
    expect(t).toMatchObject({ ref: "ref.recent5@3", key: "temp", days: DAYS, sw: 4 + 4 + 3 });
    expect(t.v).toBeCloseTo((4 * 14.7 + 4 * 14.4 + 3 * 14.1) / 11, 9);
    // 結果は JSON で往復できる
    expect(JSON.parse(JSON.stringify(c))).toEqual(c);
  });

  it("採用した年が足りなければ、値を出さず、そのわけを残す", () => {
    const w = world(DAYS, () => ({ temp: 10, rain: 1, sun: 1 }), Object.fromEntries(["2025", "2024", "2023"].map((y) => [`${y}-11-02`, { temp: 10, rain: 1, sun: 1, ins: ["rain"] }])));
    const r = recentCompare(DAYS, "2026-11-10", rowsOf(w))!.rain.ref;
    expect(r).toMatchObject({ v: null, lo: null, hi: null, sw: 0, why: EXCLUDE.tooFew });
    expect(r.years.filter((y) => y.why === EXCLUDE.insufficient)).toHaveLength(3);
  });

  it("平年値：読んだページの統計期間が、定義の期間と同じ（気象庁が平年値を更新したら、ここで止まる）", () => {
    const page = (period: string) =>
      `<table class="data2_s"><tr class="mtx"><th scope="col">要素</th><th scope="col">降水量(mm)</th><th scope="col">平均気温(℃)</th><th scope="col">最高気温(℃)</th><th scope="col">最低気温(℃)</th><th scope="col">日照時間(時間)</th></tr>
<tr class="mtx"><td>統計期間</td>${"<td>P</td>".repeat(5).replaceAll("P", period)}</tr>
${Array.from({ length: 30 }, (_, i) => `<tr class="mtx"><td>${i + 1}日</td>${"<td>1.0</td>".repeat(5)}</tr>`).join("\n")}</table>`;
    const want = REF_NORMALS.period.kind === "fixed" ? `${REF_NORMALS.period.from}〜${REF_NORMALS.period.to}` : "";
    expect(parseNormalsPage(page("1991～2020"), 11).period).toBe(want);
    expect(parseNormalsPage(page("2001～2030"), 11).period).not.toBe(want);
  });

  describe("第5回の反証（R5-T03〜T05）：定義が計算を本当に決めているか・観測実績だけを採るか", () => {
    const with_ = (over: Partial<ReferenceDef>, sel: Partial<NonNullable<ReferenceDef["selection"]>> = {}): ReferenceDef => ({ ...REF_RECENT5, ...over, selection: { ...REF_RECENT5.selection!, ...sel } });

    it("R5-T03 期間の年の数と重みの数が合わない・最低の年の数が期間を超える・まとめ方が年ごとの値に使えない：計算の前に断る", () => {
      expect(referenceProblems(REF_RECENT5)).toEqual([]);
      expect(referenceProblems(REF_NORMALS)).toEqual([]);
      const bad1 = with_({ period: { kind: "rolling", years: 6 } });
      expect(referenceProblems(bad1)).toEqual(["ref.recent5：重みの数 5 が期間の年の数 6 と違う"]);
      expect(() => recentCompare(DAYS, "2026-11-10", rowsOf(FIXED), bad1)).toThrow(/重みの数 5 が期間の年の数 6 と違う/);
      expect(referenceProblems(with_({ minYears: 6 }))).toEqual(["ref.recent5：最低の年の数 6 が 1〜5 に無い"]);
      expect(referenceProblems(with_({ items: { ...REF_RECENT5.items, temp: { agg: "day", digits: 1 } } }))).toEqual(["ref.recent5：temp のまとめ方 day は、年ごとの値に使えない（mean か sum）"]);
      // 期間を3年・重み3つにすれば、3年だけで計算する（期間の年の数が計算を決める）
      const three = with_({ period: { kind: "rolling", years: 3 }, weights: [1, 1, 1], minYears: 2 });
      expect(recentCompare(DAYS, "2026-11-10", rowsOf(FIXED), three)!.temp.ref.years.map((y) => y.k)).toEqual([1, 2, 3]);
    });

    it("R5-T04 採用の条件を変えると、計算の動きも変わる（言葉だけの条件でない）", () => {
      const days = ["2024-02-28", "2024-02-29", "2024-03-01"];
      const w = world(days, () => ({ temp: 5, rain: 1, sun: 1 }));
      // @3（暦の決まり 段 3）：とびの無い日々は 2/29 も入れる（今日は外す）。"exclude"（@2 まで）なら 2/29 を外す
      expect(recentCompare(days, "2024-03-01", rowsOf(w))!.days).toEqual(["2024-02-28", "2024-02-29"]);
      expect(recentCompare(days, "2024-03-01", rowsOf(w), with_({}, { leapDay: "exclude" }))!.days).toEqual(["2024-02-28"]);
      expect(recentCompare(days, "2024-03-01", rowsOf(w), with_({}, { completedDaysOnly: false }))!.days).toEqual(["2024-02-28", "2024-02-29", "2024-03-01"]);
      // 資料不足を採る定義にすれば、資料不足の年も採る
      expect(fixedResult().sun.ref.years[1].why).toBe(EXCLUDE.insufficient);
      expect(recentCompare(DAYS, "2026-11-10", rowsOf(FIXED), with_({}, { insufficient: "include" }))!.sun.ref.years[1].why).toBeUndefined();
      // 予報も採る（そんな定義は登録しないが、条件が計算を決めていることの確かめ）
      const acceptForecast = with_({}, { accept: { ...REF_RECENT5.selection!.accept, types: ["actual", "forecast"] } });
      expect(recentCompare(DAYS, "2026-11-10", rowsOf(FIXED), acceptForecast)!.temp.ref.years[3].why).toBeUndefined();
    });

    it("R5-T05 予報・推定・モデル・種別不明・予報で補った欄の値は採らない（観測実績だけ）", () => {
      const base = { quality: {}, temp: 10, rain: 1, sun: 1 };
      const why = (row: RecentRow) => {
        const j = judgeDay(row, "temp");
        return "why" in j ? j.why : j.v;
      };
      expect(why({ ...base, type: "actual", provider: "JMA" })).toBe(10);
      expect(why({ ...base, type: "actual", provider: "JMA-amedas" })).toBe(10);
      expect(why({ ...base, type: "actual", provider: "JMA-recent" })).toBe(10);
      expect(why({ ...base, type: "forecast", provider: "Open-Meteo" })).toBe(EXCLUDE.forecast);
      expect(why({ ...base, type: "actual", provider: "estimate" })).toBe(EXCLUDE.notObserved); // 推定
      expect(why({ ...base, type: "actual", provider: "Open-Meteo" })).toBe(EXCLUDE.notObserved); // モデル
      expect(why({ ...base, type: "interpolated", provider: "JMA" })).toBe(EXCLUDE.notObserved); // 補間など、決めていない種別
      expect(why({ ...base })).toBe(EXCLUDE.unknownType); // 種別が無い
      expect(why({ ...base, type: "actual", provider: "JMA", origin: { temp: "forecast" } })).toBe(EXCLUDE.lent); // 欄を予報で補った
      expect(why({ ...base, type: "actual", provider: "JMA", origin: { temp: "amedas", solar: "forecast" } })).toBe(10); // ほかの欄の補いは関係ない
      // 互換の決まり：出どころの書いていない実績の行は採る（作る所はどれも provider を書く）。決まりを exclude にすれば採らない
      expect(why({ ...base, type: "actual" })).toBe(10);
      const strict = with_({}, { accept: { ...REF_RECENT5.selection!.accept, noProvider: "exclude" } });
      expect(judgeDay({ ...base, type: "actual" }, "temp", strict)).toEqual({ why: EXCLUDE.unknownType });
      // 比べの中でも：推定の値の年は採らず、わけを残す
      const w = world(DAYS, () => ({ temp: 10, rain: 1, sun: 1 }));
      const rows = (d: string): RecentRow | null | undefined => {
        const r = rowsOf(w)(d);
        return r && d.startsWith("2025-") ? { ...r, provider: "estimate" } : r;
      };
      expect(recentCompare(DAYS, "2026-11-10", rows)!.temp.ref.years[0]).toMatchObject({ k: 1, v: null, why: EXCLUDE.notObserved });
    });
  });

  describe("同じ時刻の手前の日々（ref.sameHourBefore、Phase 2・V15-2-03）：12時の比べが定義から読む", () => {
    it("定義の整合：窓は小さい順、時刻ごとの条件、既定のまとめ方。画面の窓と同じ物", () => {
      expect(referenceProblems(REF_SAME_HOUR)).toEqual([]);
      expect(AVERAGE_WINDOWS).toBe(REF_SAME_HOUR.period.kind === "daysBefore" ? REF_SAME_HOUR.period.windows : null);
      expect(referenceProblems({ ...REF_SAME_HOUR, period: { kind: "daysBefore", windows: [14, 7] } })).toEqual(["ref.sameHourBefore：窓の日数は 1 以上の整数を小さい順に"]);
      expect(referenceProblems({ ...REF_SAME_HOUR, perHour: undefined })).toEqual(["ref.sameHourBefore：時刻ごとの条件（perHour）が無いか、範囲の外"]);
      expect(referenceProblems({ ...REF_SAME_HOUR, items: { "*": { agg: "sum", digits: 1 } } })).toEqual(["ref.sameHourBefore：* のまとめ方 sum は、時刻ごとの値に使えない（mean か median）"]);
    });
    it("足りる日数は定義の条件どおり（窓の半分以上かつ2日以上）：7日なら4日、30日なら15日、1日でも2日", () => {
      const need = (expected: number, n: number) => {
        const o = run(hourMean, sameHourSeries(n), { expected });
        return "short" in o ? o.short.need : 0;
      };
      expect([need(7, 3), need(30, 14), need(1, 1)]).toEqual([4, 15, 2]);
      expect("finding" in run(hourMean, sameHourSeries(4), { expected: 7 })).toBe(true);
    });
    it("まとめ方は定義から：視程は中央値、ほかは平均", () => {
      expect(byHourFor("visibility")).toBe(medianByHour);
      expect(byHourFor("temp")).toBe(meanByHour);
      // 画面に「視程なら中央値」を直に書いていない
      expect(readFileSync("src/ui/HourCompare.tsx", "utf8")).not.toMatch(/=== "visibility" \? medianByHour/);
    });
  });
});
