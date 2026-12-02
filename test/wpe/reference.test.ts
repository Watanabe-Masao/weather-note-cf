// 比べる基準（Reference）の定義と結果（外部レビュー 12/1 ER-10・第2回 R2-10、段階4）。
//   定義は shared/wpe/reference.ts に1つだけ。計算（shared/recent.ts）は定義から読み、結果に定義の名前と、採用しなかった年のわけを残す。
//   定義の中身か、決まった材料での結果が変わったのに版が同じなら落ちる（test/wpe/ref-golden.json。npm run wpe-map で記録）。
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { parseNormalsPage } from "../../shared/normals";
import { RECENT_DIGITS, RECENT_MIN_YEARS, RECENT_REF, RECENT_WEIGHTS, RECENT_WEIGHTS_TEXT, type RecentRow, recentCompare, yearsBack } from "../../shared/recent";
import { EXCLUDE, REF_NORMALS, REF_RECENT5, REFERENCES, referenceName } from "../../shared/wpe/reference";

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
/** 定義ごとの、記録する物（定義の中身と、決まった材料での結果）。 */
const goldenNow = (): Record<string, string> => ({
  [referenceName(REF_RECENT5)]: JSON.stringify({ def: REF_RECENT5, result: fixedResult() }),
  [referenceName(REF_NORMALS)]: JSON.stringify({ def: REF_NORMALS }),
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
    expect(RECENT_REF).toBe("ref.recent5@1");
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
    expect(c.ref).toBe("ref.recent5@1");
    const why = (key: "temp" | "rain" | "sun") => c[key].ref.years.map((y) => y.why ?? "採用");
    expect(why("temp")).toEqual(["採用", "採用", "採用", EXCLUDE.forecast, EXCLUDE.noRow]);
    expect(why("sun")).toEqual(["採用", EXCLUDE.insufficient, "採用", EXCLUDE.forecast, EXCLUDE.noRow]);
    const t = c.temp.ref;
    expect(t).toMatchObject({ ref: "ref.recent5@1", key: "temp", days: DAYS, sw: 4 + 4 + 3 });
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
});
