// 予報がこの先動きそうかの、毎日の判定の記録と答え合わせ（worker/src/records/forecastMove.ts・moveRecord.ts、12/25）。
// 気象庁の予報は実物の電文（11/17 の週間予報と 11/16 の府県天気予報）の日付をずらして使い、モデルと実測は作った値。判定の線の試験は forecast-move.test.ts。
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { addDays } from "../shared/dates";
import { FORECAST_MODELS } from "../shared/forecastModels";
import type { WeatherRow } from "../shared/types";
import { savePageDays } from "../worker/src/dailyRecent";
import { ensureForecastSchema } from "../worker/src/forecastArchive";
import { parseForecasts } from "../worker/src/forecastParse";
import { modelSource } from "../worker/src/modelForecasts";
import { observedLookup } from "../worker/src/moveRecord";
import { runForecastMoves } from "../worker/src/records/forecastMove";
import { recordSkyHistory, validAtOf } from "../worker/src/skyHistory";
import { d1 } from "./d1";

type TestDb = ReturnType<typeof d1>;
const D = "2026-11-17";
const at = (day: string, jst: string) => Date.parse(`${day}T${jst}:00+09:00`);
const NEXT = addDays(D, 1);

/** 電文の日付を days 日ずらして入れる。 */
async function telegram(db: TestDb, file: string, kind: string, days: number) {
  await ensureForecastSchema(db);
  const xml = readFileSync(new URL(`./fixtures/forecast/${file}`, import.meta.url), "utf8").replace(/2026-11-\d\d/g, (d) => addDays(d, days));
  const issued = /<ReportDateTime>([^<]+)</.exec(xml)?.[1] ?? null;
  db.raw
    .prepare("INSERT INTO forecast_telegrams (id, kind, office, url, issued_at, fetched_at, hash, xml) VALUES (?, ?, '390000', 'u', ?, ?, 'h', ?)")
    .run(`${kind}${days}`, kind, issued, new Date(Date.parse(issued ?? "")).toISOString(), xml);
  await parseForecasts(db, 50);
}
const WEEK = "vpfw50-390000-1100.xml";

/** 最高 max・最低 min の 24 時間。 */
const hoursOf = (day: string, max: number, min: number) => Array.from({ length: 24 }, (_, i) => ({ item: "temp" as const, validAt: validAtOf(day, i + 1), value: i === 13 ? max : i === 5 ? min : (max + min) / 2 }));
/** モデルごとのくせ（実測より高めに出す分）。引けば、どのモデルも同じ値になる。 */
const HABIT = { jma_gsm: 1, ecmwf_ifs025: -2, gfs_global: 3, icon_global: 0.5 };

/** 実測は毎日 最高 10・最低 0（D だけ最高 40：くせは D の前の日までで見るので、混ざれば分かる）。モデルは D までの days 日、5 日先と 3 日先に「実測＋くせ」を言い、D の分だけ last の値を言う。 */
async function past(db: TestDb, days: number, last = { 5: [17, 4], 3: [13, 6.5] } as Record<5 | 3, [number, number]>, jst = "18:00") {
  const rows = Array.from({ length: 70 }, (_, i) => ({ date: addDays(D, -i), n: 1, type: "actual", provider: "JMA", raw: {}, quality: {}, max: i === 0 ? 40 : 10, min: 0 }) as unknown as WeatherRow);
  await savePageDays(db, "47893", rows, new Date(at(D, "09:00")).toISOString());
  for (let i = 0; i < days; i++)
    for (const m of FORECAST_MODELS) {
      const day = addDays(D, -i);
      const values = ([5, 3] as const).flatMap((L) => {
        const [max, min] = i === 0 ? last[L] : [10, 0];
        return hoursOf(addDays(day, L), max + HABIT[m], min + HABIT[m]);
      });
      await recordSkyHistory(db, { station: "47893", source: modelSource(m), via: "cron", receivedAt: new Date(at(day, jst)).toISOString(), values, range: { from: validAtOf(day, 1), to: validAtOf(addDays(day, 6), 24) } });
    }
}
interface Logged {
  issued: string;
  target: string;
  lead: number;
  item: string;
  status: string;
  level: string | null;
  day_before: number | null;
  moved_by: number | null;
  moved: number | null;
  checked_at: string | null;
}
const log = (db: TestDb) =>
  (db.raw.prepare("SELECT issued, target, lead, item, status, level, missing, clues, facts, grounds, day_before, moved_by, moved, checked_at FROM forecast_move_log ORDER BY issued, lead DESC, item").all() as (Logged & Record<"missing" | "clues" | "facts" | "grounds", string | null>)[]).map((r) => ({
    ...r,
    missing: JSON.parse(r.missing ?? "null"),
    clues: JSON.parse(r.clues ?? "null"),
    facts: JSON.parse(r.facts ?? "null"),
    grounds: JSON.parse(r.grounds ?? "null"),
  }));

describe("動きそうかの記録：判定", () => {
  it("前の日に出た予報の 5 日先・3 日先の最高・最低を、手がかりを数えて残す", async () => {
    const db = d1();
    await telegram(db, WEEK, "VPFW50", 0);
    await telegram(db, WEEK, "VPFW50", -1);
    await past(db, 70);
    expect(await runForecastMoves(db, at(NEXT, "02:00"))).toEqual({ issued: D, judged: 4, checked: 0 });
    const rows = log(db);
    expect(rows.map((r) => [r.issued, r.target, r.lead, r.item, r.status, r.level])).toEqual([
      [D, "2026-11-22", 5, "max", "ok", "many"], // 真ん中 17 と気象庁 15、前の日の発表 17 → 15
      [D, "2026-11-22", 5, "min", "ok", "none"], // 真ん中 4 と気象庁 4、前の日の発表 5 → 4
      [D, "2026-11-20", 3, "max", "ok", "none"],
      [D, "2026-11-20", 3, "min", "ok", "some"], // 真ん中 6.5 と気象庁 5
    ]);
    expect(rows[0].clues).toEqual([
      { id: "models", on: true, gap: 2, side: "higher" },
      { id: "issue", on: true, step: -2 },
      { id: "rain", on: false, pop: 20 },
    ]);
    expect(rows[0].facts).toEqual({
      issue: 15,
      before: 17,
      pop: 20,
      models: { jma_gsm: { value: 18, bias: 1 }, ecmwf_ifs025: { value: 15, bias: -2 }, gfs_global: { value: 20, bias: 3 }, icon_global: { value: 17.5, bias: 0.5 } },
    });
    expect(rows[0].grounds).toEqual({ "move.clue.models": 1, "move.clue.issue": 1, "move.clue.rain": 1 });
    expect(rows.every((r) => r.checked_at === null && r.moved === null)).toBe(true);
  });

  it("2 時より前は動かず、抜けても同じ日の次の起動で残し、1 日 1 回だけ", async () => {
    const db = d1();
    await telegram(db, WEEK, "VPFW50", 0);
    expect(await runForecastMoves(db, at(NEXT, "01:55"))).toBeNull();
    expect((await runForecastMoves(db, at(NEXT, "09:20")))?.judged).toBe(4);
    expect(await runForecastMoves(db, at(NEXT, "09:25"))).toBeNull();
    expect(log(db)).toHaveLength(4);
  });

  it("材料が欠けた日も、わけつきで残す（くせに 40 日足りない・モデルの回が無い・前の日の発表が無い・予報が無い）", async () => {
    const few = d1();
    await telegram(few, WEEK, "VPFW50", 0);
    await telegram(few, WEEK, "VPFW50", -1);
    // 5 日前のくせは、5 日前に受け取った回が実測とそろうまでかかる：D の前の日までで 44 回受け取ると 39 日分
    await past(few, 45);
    await runForecastMoves(few, at(NEXT, "02:00"));
    expect(log(few).map((r) => [r.lead, r.status, r.missing])).toEqual([[5, "unknown", ["bias"]], [5, "unknown", ["bias"]], [3, "ok", null], [3, "ok", null]]);

    const none = d1();
    await telegram(none, WEEK, "VPFW50", 0);
    await runForecastMoves(none, at(NEXT, "02:00"));
    expect(log(none).map((r) => r.missing)).toEqual(Array(4).fill(["before", "models"]));

    const empty = d1();
    await ensureForecastSchema(empty);
    await parseForecasts(empty, 50); // 表だけ作る
    await runForecastMoves(empty, at(NEXT, "02:00"));
    expect(log(empty).map((r) => r.missing)).toEqual([["issue", "before", "pop", "models"], ["issue", "before", "models"], ["issue", "before", "pop", "models"], ["issue", "before", "models"]]);
  });

  it("次の日になってから受け取ったモデルの予報は使わない", async () => {
    const db = d1();
    await telegram(db, WEEK, "VPFW50", 0);
    await telegram(db, WEEK, "VPFW50", -1);
    await past(db, 70);
    db.raw.prepare("DELETE FROM sky_forecast_values WHERE source = 'open-meteo-gfs_global' AND fetched_at >= ?").run(new Date(at(D, "00:00")).toISOString());
    await recordSkyHistory(db, { station: "47893", source: "open-meteo-gfs_global", via: "cron", receivedAt: new Date(at(NEXT, "00:10")).toISOString(), values: hoursOf("2026-11-22", 20, 7), range: { from: validAtOf(NEXT, 1), to: validAtOf(addDays(NEXT, 6), 24) } });
    await runForecastMoves(db, at(NEXT, "02:00"));
    expect(log(db)[0]).toMatchObject({ lead: 5, item: "max", status: "unknown", missing: ["models"] });
  });

  it("同じ日に 2 回受け取っていたら、後の回だけを使う", async () => {
    const db = d1();
    await telegram(db, WEEK, "VPFW50", 0);
    await telegram(db, WEEK, "VPFW50", -1);
    await past(db, 70);
    await recordSkyHistory(db, { station: "47893", source: "open-meteo-jma_gsm", via: "cron", receivedAt: new Date(at(D, "18:30")).toISOString(), values: hoursOf("2026-11-22", 30, 7), range: { from: validAtOf(D, 1), to: validAtOf(addDays(D, 6), 24) } });
    await runForecastMoves(db, at(NEXT, "02:00"));
    expect((log(db)[0].facts as { models: object }).models).toMatchObject({ jma_gsm: { value: 30, bias: 1 } });
  });

  it("実測は、資料不足と 0 時の締めの前の値を使わない。表の値が上、無ければ速報", async () => {
    const db = d1();
    const row = (date: string, provider: string, max: number | null, q?: string) => ({ date, n: 1, type: "actual", provider, raw: {}, quality: q ? { max: q } : {}, max, min: 1 }) as unknown as WeatherRow;
    await savePageDays(db, "47893", [row("2026-11-01", "JMA", 20), row("2026-11-01", "JMA-recent", 21), row("2026-11-02", "JMA", 20, "insufficient"), row("2026-11-03", "JMA", null), row("2026-11-03", "JMA-recent", 22), row("2026-11-04", "JMA-recent", 23, "partial")], "2026-11-05T00:00:00Z");
    const o = await observedLookup(db, "2026-11-01", "2026-11-05");
    expect(["2026-11-01", "2026-11-02", "2026-11-03", "2026-11-04", "2026-11-05"].map((d) => o(d, "max"))).toEqual([20, null, 22, null, null]);
  });
});

describe("動きそうかの記録：答え合わせ", () => {
  it("対象日の前の日の発表がそろったら、そこまでの動きを同じ行に足す", async () => {
    const db = d1();
    await telegram(db, WEEK, "VPFW50", 0);
    await runForecastMoves(db, at(NEXT, "02:00"));
    // 11/22 の前の日（11/21）の 17 時の発表
    await telegram(db, "vpfd51-390000-1700.xml", "VPFD51", 5);
    expect((await runForecastMoves(db, at("2026-11-21", "02:00")))?.checked).toBe(0);
    expect((await runForecastMoves(db, at("2026-11-22", "02:00")))?.checked).toBe(2);
    const first = log(db).filter((r) => r.issued === D);
    const got = first.map((r) => [r.target, r.item, (r.facts as { issue: number }).issue, r.day_before, r.moved_by, r.moved]);
    expect(got).toEqual([
      ["2026-11-22", "max", 15, 21, 6, 1],
      ["2026-11-22", "min", 4, 12, 8, 1],
      ["2026-11-20", "max", 13, null, null, null], // 11/19 の発表が無い：空のまま
      ["2026-11-20", "min", 5, null, null, null],
    ]);
  });

  it("前の日の発表が後から届けば、6 日のうちなら足す。答え合わせのあとは変えない", async () => {
    const db = d1();
    await telegram(db, WEEK, "VPFW50", 0);
    await runForecastMoves(db, at(NEXT, "02:00"));
    await runForecastMoves(db, at("2026-11-22", "02:00"));
    await telegram(db, "vpfd51-390000-1700.xml", "VPFD51", 5);
    expect((await runForecastMoves(db, at("2026-11-28", "02:00")))?.checked).toBe(2);
    const before = log(db).filter((r) => r.issued === D);
    expect((await runForecastMoves(db, at("2026-11-29", "02:00")))?.checked).toBe(0);
    expect(log(db).filter((r) => r.issued === D)).toEqual(before);
  });
});
