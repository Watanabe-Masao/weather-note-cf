// 予報が外れやすい型（shared/forecastTypes.ts、FS-05、2026-11-24 に固定）：条件と、保存した電文からの材料の作り方。
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { bigMiss, FORECAST_TYPES, type LeadForecast, leadLookup, matchedTypes, TYPES_FROZEN_AT } from "../shared/forecastTypes";
import { ensureForecastSchema } from "../worker/src/forecastArchive";
import { forecastHistory } from "../worker/src/forecastHistory";
import { parseForecasts } from "../worker/src/forecastParse";
import { d1 } from "./d1";

/** 表の形の材料：table[t][L] */
const lookup = (table: Record<string, Record<number, LeadForecast>>) => (t: string, L: number) => table[t]?.[L];
const type = (id: string) => FORECAST_TYPES.find((x) => x.id === id)!;

describe("型の定義（固定）", () => {
  it("is fixed on 2026-11-24 with unique ids, and each says what JMA's forecast it reads", () => {
    expect(TYPES_FROZEN_AT).toBe("2026-11-24");
    expect(new Set(FORECAST_TYPES.map((x) => x.id)).size).toBe(FORECAST_TYPES.length);
    for (const x of FORECAST_TYPES) expect(x.expected.ci[0]).toBeGreaterThan(1);
  });

  it("A: the day before, the minimum raised by 2℃ or more since 7 days before", () => {
    const steps = (vals: number[]) => Object.fromEntries(vals.map((v, i) => [i + 1, { min: v }])); // 1日前…7日前
    expect(type("A-min-raised-L1").match("2026-12-01", 1, lookup({ "2026-12-01": steps([6, 5, 5, 4, 4, 4, 4]) }))).toBe(true);
    expect(type("A-min-raised-L1").match("2026-12-01", 1, lookup({ "2026-12-01": steps([5, 5, 5, 4, 4, 4, 4]) }))).toBe(false);
    // 7日前までそろわなければ判定しない
    expect(type("A-min-raised-L1").match("2026-12-01", 1, lookup({ "2026-12-01": steps([6, 5, 5, 4]) }))).toBe(false);
  });

  it("B: rain chance 50% or more 2–3 days before; only 50–60% 4–7 days before", () => {
    const f = (pop: number) => lookup({ "2026-12-01": { 2: { pop }, 5: { pop } } });
    expect(type("B-max-rain-L2-3").match("2026-12-01", 2, f(70))).toBe(true);
    expect(type("B-max-rain-L4-7").match("2026-12-01", 5, f(70))).toBe(false);
    expect(type("B-max-rain-L4-7").match("2026-12-01", 5, f(60))).toBe(true);
  });

  it("G: summer, cloudy, 30–40%; E: turning months, a drop of 2–3℃ from the day before; C: moved 2–3℃ from the issue before", () => {
    const g = lookup({ "2027-07-10": { 3: { pop: 40, wx: "くもり" } }, "2026-12-10": { 3: { pop: 40, wx: "くもり" } } });
    expect(type("G-rain-summer-cloudy-L2-3").match("2027-07-10", 3, g)).toBe(true);
    expect(type("G-rain-summer-cloudy-L2-3").match("2026-12-10", 3, g)).toBe(false);
    // 同じ日（11/24）に出た予報：11/29 の最低 5、11/28 の最低 8 → 3℃下がる
    const e = lookup({ "2026-11-29": { 5: { min: 5 } }, "2026-11-28": { 4: { min: 8 } } });
    expect(type("E-min-turning-drop-L4-7").match("2026-11-29", 5, e)).toBe(true);
    const c = (a: number) => lookup({ "2026-12-01": Object.fromEntries([3, 4, 5, 6, 7].map((l) => [l, { max: l === 3 ? a : 15 }])) });
    expect(type("C-max-moved-L2-3").match("2026-12-01", 3, c(18))).toBe(true);
    expect(type("C-max-moved-L2-3").match("2026-12-01", 3, c(19))).toBe(false); // 4℃は「2〜3℃」でない
  });

  it("calls a miss big at more than 2℃, and a rain miss when below 50% and 1mm or more fell", () => {
    expect(bigMiss("min", { min: 6 }, { min: 3.9 })).toBe(true);
    expect(bigMiss("min", { min: 6 }, { min: 4 })).toBe(false);
    expect(bigMiss("rainMiss", { pop: 40 }, { rainMm: 1.5 })).toBe(true);
    expect(bigMiss("rainMiss", { pop: 60 }, { rainMm: 3 })).toBeNull();
  });
});

describe("材料：保存した電文から", () => {
  const fixture = (name: string) => readFileSync(new URL(`./fixtures/forecast/${name}`, import.meta.url), "utf8");
  it("reads the latest issue of the day before for each target day and lead", async () => {
    const db = d1();
    await ensureForecastSchema(db);
    const keep = (id: string, kind: string, xml: string) =>
      db.raw
        .prepare("INSERT INTO forecast_telegrams (id, kind, office, url, issued_at, fetched_at, hash, xml) VALUES (?, ?, '390000', 'u', ?, '2026-11-17T02:00:00Z', 'h', ?)")
        .run(id, kind, /<ReportDateTime>([^<]+)</.exec(xml)?.[1] ?? null, xml);
    keep("d17", "VPFD51", fixture("vpfd51-390000-1700.xml"));
    keep("d05", "VPFD51", fixture("vpfd51-390000-0500.xml"));
    keep("d11", "VPFD51", fixture("vpfd51-390000-1100.xml"));
    keep("w11", "VPFW50", fixture("vpfw50-390000-1100.xml"));
    await parseForecasts(db, 50);
    const r = await forecastHistory(db, "47893", "2026-11-19");
    if (!r.supported) throw new Error("supported");
    const fc = leadLookup(r, "2026-11-17T12:00:00+09:00");
    // 11/19 の 2日前（11/17 に出た）：気温は週間の 11時、天気は府県の 11時、降水確率は週間
    const f = fc("2026-11-19", 2)!;
    expect(f.max).toBe(16);
    expect(f.min).toBe(8);
    expect(f.pop).toBe(30);
    expect(["晴", "くもり", "雨", "雪"]).toContain(f.wx);
    // 型の当てはまりは、そろう材料だけで判定する（7日前の発表が無いので動きの型は当てはまらない）
    expect(matchedTypes("2026-11-19", fc).every((m) => !m.type.id.startsWith("C-") && !m.type.id.startsWith("A-"))).toBe(true);
  });
});

describe("影の運用：毎日の判定と答え合わせ（worker/src/forecastTypeWatch.ts）", () => {
  const fixture = (name: string) => readFileSync(new URL(`./fixtures/forecast/${name}`, import.meta.url), "utf8");
  it("judges the issues of a day for the next 7 days (matched or not), then checks them against JMA's daily table", async () => {
    const { checkTypes, claimForecastTypeRun, ensureForecastTypeSchema, judgeTypes } = await import("../worker/src/forecastTypeWatch");
    const db = d1();
    await ensureForecastSchema(db);
    await ensureForecastTypeSchema(db);
    const keep = (id: string, kind: string, xml: string) =>
      db.raw
        .prepare("INSERT INTO forecast_telegrams (id, kind, office, url, issued_at, fetched_at, hash, xml) VALUES (?, ?, '390000', 'u', ?, '2026-11-17T02:00:00Z', 'h', ?)")
        .run(id, kind, /<ReportDateTime>([^<]+)</.exec(xml)?.[1] ?? null, xml);
    keep("d05", "VPFD51", fixture("vpfd51-390000-0500.xml"));
    keep("d11", "VPFD51", fixture("vpfd51-390000-1100.xml"));
    keep("w11", "VPFW50", fixture("vpfw50-390000-1100.xml"));
    await parseForecasts(db, 50);
    const now = Date.parse("2026-11-18T02:30:00+09:00");
    // 2時台に1回だけ引き受ける（前の日 11/17 の分）
    expect(await claimForecastTypeRun(db, now)).toBe("2026-11-17");
    expect(await claimForecastTypeRun(db, now)).toBeNull();
    expect(await claimForecastTypeRun(db, Date.parse("2026-11-18T05:00:00+09:00"))).toBeNull();
    const n = await judgeTypes(db, "2026-11-17", now);
    expect(n).toBeGreaterThan(0);
    const rows = db.raw.prepare("SELECT target, lead, type_id, matched FROM forecast_type_log ORDER BY target, lead, type_id").all() as { target: string; lead: number; type_id: string; matched: number }[];
    expect(rows.every((r) => r.target === addDays("2026-11-17", r.lead))).toBe(true);
    expect(rows.every((r) => r.matched === 0 || r.matched === 1)).toBe(true);
    // 答え合わせ：2日以上前になった対象日だけ。表に無い日は次の日に回す。
    const read = async () => ({ rows: [{ date: "2026-11-18", n: 18, type: "actual" as const, provider: "JMA", raw: {}, quality: {}, max: 13, min: 9, rain: 4.5 }], source: "x" });
    const checked = await checkTypes(db, "2026-11-20", now, read);
    expect(checked).toBe(rows.filter((r) => r.target === "2026-11-18").length);
    const done = db.raw.prepare("SELECT observed, big_miss FROM forecast_type_log WHERE target = '2026-11-18'").all() as { observed: string; big_miss: number | null }[];
    expect(done.every((r) => JSON.parse(r.observed).max === 13)).toBe(true);
    const later = db.raw.prepare("SELECT count(*) AS n FROM forecast_type_log WHERE target > '2026-11-18' AND checked_at IS NOT NULL").get() as { n: number };
    expect(later.n).toBe(0);
  });

  describe("資料不足（気象庁の表の「]」、DS-10）の観測は答え合わせに使わない（fc-5、12/15）", () => {
    const G = "G-rain-summer-cloudy-L2-3"; // 雨の見逃し（降水確率 50% 未満で 1mm 以上）
    const B = "B-max-rain-L2-3"; // 最高の大外れ（2℃ より大きいずれ）
    const setup = async (days: string[]) => {
      const { ensureForecastTypeSchema } = await import("../worker/src/forecastTypeWatch");
      const db = d1();
      await ensureForecastTypeSchema(db);
      const add = db.raw.prepare(
        "INSERT INTO forecast_type_log (station, target, lead, type_id, matched, forecast, judged_at) VALUES ('47893', ?, 2, ?, 1, ?, '2026-11-01T00:00:00Z')",
      );
      for (const t of days) {
        add.run(t, G, JSON.stringify({ pop: 30, max: 15 }));
        add.run(t, B, JSON.stringify({ pop: 30, max: 15 }));
      }
      return db;
    };
    type Q = "normal" | "insufficient";
    const row = (date: string, v: { max: number; min: number; rain: number }, quality: Record<string, Q> = {}) => ({
      date,
      n: Number(date.slice(8)),
      type: "actual" as const,
      provider: "JMA",
      raw: {},
      quality: { max: "normal" as Q, min: "normal" as Q, rain: "normal" as Q, ...quality },
      ...v,
    });
    const result = (db: ReturnType<typeof d1>, t: string) =>
      Object.fromEntries(
        (db.raw.prepare("SELECT type_id, observed, big_miss, checked_at FROM forecast_type_log WHERE target = ?").all(t) as {
          type_id: string;
          observed: string | null;
          big_miss: number | null;
          checked_at: string | null;
        }[]).map((r) => [r.type_id, { observed: r.observed ? JSON.parse(r.observed) : null, bigMiss: r.big_miss, checked: r.checked_at != null }]),
      );
    const now = Date.parse("2026-11-20T02:30:00+09:00");

    it("降水確率 30%・資料不足の 3mm の日は、雨の大外れに数えない（決められない＝null）。資料不足でない 3mm の日は今までどおり大外れ", async () => {
      const { checkTypes } = await import("../worker/src/forecastTypeWatch");
      const db = await setup(["2026-11-15", "2026-11-16"]);
      const read = async () => ({
        rows: [
          row("2026-11-15", { max: 15, min: 9, rain: 3 }, { rain: "insufficient" }),
          row("2026-11-16", { max: 15, min: 9, rain: 3 }),
        ],
        source: "x",
      });
      expect(await checkTypes(db, "2026-11-20", now, read)).toBe(4);
      const ins = result(db, "2026-11-15");
      expect(ins[G]).toEqual({ observed: { max: 15, min: 9, rainMm: null, insufficient: ["rainMm"] }, bigMiss: null, checked: true });
      const normal = result(db, "2026-11-16");
      expect(normal[G]).toEqual({ observed: { max: 15, min: 9, rainMm: 3 }, bigMiss: 1, checked: true });
    });

    it("最高だけが資料不足の日は、雨の型は答え合わせし、最高の型は決められない", async () => {
      const { checkTypes } = await import("../worker/src/forecastTypeWatch");
      const db = await setup(["2026-11-15"]);
      // 最高は予報 15℃ に対して 20℃（資料不足でなければ大外れ）。雨は 3mm（降水確率 30% なので大外れ）
      const read = async () => ({ rows: [row("2026-11-15", { max: 20, min: 9, rain: 3 }, { max: "insufficient" })], source: "x" });
      await checkTypes(db, "2026-11-20", now, read);
      const r = result(db, "2026-11-15");
      expect(r[G].bigMiss).toBe(1);
      expect(r[B]).toEqual({ observed: { max: null, min: 9, rainMm: 3, insufficient: ["max"] }, bigMiss: null, checked: true });
    });

    it("全部の項目が資料不足の日も表には出ているので、「まだ表に無い」として残し続けない（決められないで答え合わせ済み）", async () => {
      const { checkTypes } = await import("../worker/src/forecastTypeWatch");
      const db = await setup(["2026-11-15", "2026-11-16"]);
      const all = { max: "insufficient", min: "insufficient", rain: "insufficient" } as const;
      // 11/16 は表に無い（次の日に回す）
      const read = async () => ({ rows: [row("2026-11-15", { max: 20, min: 9, rain: 3 }, all)], source: "x" });
      expect(await checkTypes(db, "2026-11-20", now, read)).toBe(2);
      const r = result(db, "2026-11-15");
      expect([r[G].bigMiss, r[B].bigMiss, r[G].checked, r[B].checked]).toEqual([null, null, true, true]);
      expect(r[G].observed).toEqual({ max: null, min: null, rainMm: null, insufficient: ["max", "min", "rainMm"] });
      expect(Object.values(result(db, "2026-11-16")).every((x) => !x.checked)).toBe(true);
    });
  });

  it("事例の照らし合わせ（#494）：発表の一覧・選んだ発表・記録した値が、判定と同じ選び方でそろう", async () => {
    const { ensureForecastTypeSchema, forecastTypeCases, judgeTypes } = await import("../worker/src/forecastTypeWatch");
    const db = d1();
    await ensureForecastSchema(db);
    await ensureForecastTypeSchema(db);
    const keep = (id: string, kind: string, xml: string) =>
      db.raw
        .prepare("INSERT INTO forecast_telegrams (id, kind, office, url, issued_at, fetched_at, hash, xml) VALUES (?, ?, '390000', 'u', ?, '2026-11-17T02:00:00Z', 'h', ?)")
        .run(id, kind, /<ReportDateTime>([^<]+)</.exec(xml)?.[1] ?? null, xml);
    keep("d05", "VPFD51", fixture("vpfd51-390000-0500.xml"));
    keep("d11", "VPFD51", fixture("vpfd51-390000-1100.xml"));
    keep("w11", "VPFW50", fixture("vpfw50-390000-1100.xml"));
    await parseForecasts(db, 50);
    await judgeTypes(db, "2026-11-17", Date.parse("2026-11-18T02:30:00+09:00"));
    const r = await forecastTypeCases(db, "2026-11-18", "2026-11-19");
    if ("error" in r) throw new Error(r.error);
    expect(r.cases).toHaveLength(14);
    const c = r.cases.find((x) => x.target === "2026-11-19" && x.lead === 2)!;
    expect(c.explain.day).toBe("2026-11-17");
    // 11/17 に出た 3 つの発表がすべて並び、選んだ発表は使えるものの中にある
    expect(c.explain.candidates.map((x) => x.kind).sort()).toEqual(["VPFD51", "VPFD51", "VPFW50"]);
    const ids = c.explain.candidates.filter((x) => x.unusable == null).map((x) => x.issueId);
    expect(ids).toContain(c.explain.chosen.max);
    expect(c.explain.forecast).toMatchObject({ max: 16, min: 8, pop: 30 });
    // 影の運用で記録した値と、今の電文から選び直した値が同じ
    expect(c.logged).toEqual(c.explain.forecast);
    expect(c.types.length).toBeGreaterThan(0);
    // 「全部コピー」の文字：対象日ごとに、何日前・選んだ発表・記録と同じか・発表の一覧
    const { casesFullText } = await import("../src/account/typeCasesText");
    const text = casesFullText(r);
    expect(text).toContain("■ 11/19");
    expect(text).toContain("2日前（11/17発表）最高 16・最低 8");
    expect(text).toContain("記録と同じ");
    expect(text).toMatch(/- \d\d:\d\d (府県|週間)（1）/);
    expect(text).toContain("影の運用の記録なし");
    // 範囲の誤りと長すぎる範囲
    expect(await forecastTypeCases(db, "2026-11-19", "2026-11-18")).toHaveProperty("error");
    expect(await forecastTypeCases(db, "2026-11-01", "2026-11-30")).toHaveProperty("error");
  });
});

const addDays = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

describe("影の運用の集計：倍率の分母は「ふだん」＝答え合わせできた全部の件（2026-11-25 渡辺さん、FS-08 と同じ）", () => {
  const row = (target: string, matched: boolean, miss: boolean | null, lead = 1) => ({
    target,
    lead,
    type_id: "A-min-raised-L1",
    matched: matched ? 1 : 0,
    forecast: JSON.stringify({ min: 5 }),
    observed: miss == null ? null : JSON.stringify({ min: miss ? 2 : 5 }),
    big_miss: miss == null ? null : miss ? 1 : 0,
  });
  const day = (i: number) => addDays("2026-01-01", i);
  it("倍率＝当てはまった件の大外れの割合 ÷ 全部の件の大外れの割合（当てはまらない件だけで割らない）", async () => {
    const { summarizeType } = await import("../worker/src/forecastTypeWatch");
    // 当てはまった 10 件中 4 件が大外れ、当てはまらない 30 件中 3 件：全部 40 件中 7 件
    const rows = [
      ...Array.from({ length: 10 }, (_, i) => row(day(i), true, i < 4)),
      ...Array.from({ length: 30 }, (_, i) => row(day(10 + i), false, i < 3)),
    ];
    const s = summarizeType(type("A-min-raised-L1"), rows);
    expect(s.base).toEqual({ n: 40, miss: 7 });
    expect(s.outRule).toEqual({ n: 30, miss: 3 });
    expect(s.ratio).toBeCloseTo(0.4 / (7 / 40), 6); // 2.29（当てはまらない件で割ると 4.0）
  });
  it("合格の「20日」は、答え合わせできた当てはまった対象日（重なりなし）で数える", async () => {
    const { summarizeType } = await import("../worker/src/forecastTypeWatch");
    const rows = [
      ...Array.from({ length: 15 }, (_, i) => row(day(i), true, false)),
      // 同じ対象日の別の何日前（重ならないように1日として数える）
      ...Array.from({ length: 15 }, (_, i) => row(day(i), true, false, 2)),
      // 答え合わせ前の当てはまり：数えない
      ...Array.from({ length: 10 }, (_, i) => row(day(30 + i), true, null)),
    ];
    const s = summarizeType(type("A-min-raised-L1"), rows);
    expect(s.matchedDays).toBe(15);
    expect(s.matched).toBe(40);
    expect(s.status).toBe("checking");
  });
  it("雨の見逃しの型は、降水確率 50% 以上の件をふだんに入れない（答え合わせで big_miss が付かない）", () => {
    expect(bigMiss("rainMiss", { pop: 60 }, { rainMm: 5 })).toBeNull();
    expect(bigMiss("rainMiss", { pop: 40 }, { rainMm: 5 })).toBe(true);
  });
});

describe("画面に出す候補（11/25、FS-08 の結果）", () => {
  it("E と C（4〜6日前）は様子を見る型に（条件は変えない）、W もそのまま。画面に出すのは候補で合格した型だけ", async () => {
    const { shownOnScreen } = await import("../shared/forecastTypes");
    expect(FORECAST_TYPES.filter((t) => t.stage === "watch").map((t) => t.id).sort()).toEqual(["C-max-moved-L4-6", "E-min-turning-drop-L4-7", "W-max-autumn-falling-L1-3"]);
    expect(FORECAST_TYPES.filter((t) => t.stage === "candidate").map((t) => t.id).sort()).toEqual(
      ["A-min-raised-L1", "B-max-rain-L2-3", "B-max-rain-L4-7", "C-max-moved-L2-3", "G-rain-summer-cloudy-L2-3", "G-rain-summer-cloudy-L4-7"].sort(),
    );
    expect(shownOnScreen({ stage: "candidate", status: "pass" })).toBe(true);
    expect(shownOnScreen({ stage: "watch", status: "pass" })).toBe(false);
    expect(shownOnScreen({ stage: "candidate", status: "notYet" })).toBe(false);
  });
});
