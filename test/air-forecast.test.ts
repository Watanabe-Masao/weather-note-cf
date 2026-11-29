// 空気質の予測（worker/src/airForecast.ts、2026-11-25）：1時間に1回まで（日付が変われば すぐ）、今日から5日分を取り、
// 値のある時刻・項目だけを書き換える（欠けた時間・項目は前の値を残す、0 は値）。取れた値が無ければ前の分を残す。
// 画面用の読み出し（今日と先の日は予測、過ぎた日は終わった日の値、それがまだ無い昨日は残した予測）。
import { describe, expect, it } from "vitest";
import { airForecastUrl, readAir, saveAirForecast } from "../worker/src/airForecast";
import { ensureAirSchema } from "../worker/src/airQuality";
import { d1 } from "./d1";

// 2026-11-25 10:20 JST
const NOW = Date.parse("2026-11-25T01:20:00Z");

function body(from: string, days: number, pm: (i: number) => number | null = () => 8) {
  const time: string[] = [];
  for (let d = 0; d < days; d++) for (let h = 0; h < 24; h++) time.push(`${new Date(Date.parse(from) + d * 86_400_000).toISOString().slice(0, 10)}T${String(h).padStart(2, "0")}:00`);
  const v = (f: (i: number) => number | null) => time.map((_, i) => f(i));
  return JSON.stringify({ hourly: { time, pm2_5: v(pm), pm10: v((i) => (pm(i) == null ? null : 12)), dust: v((i) => (pm(i) == null ? null : i % 24)), aerosol_optical_depth: v((i) => (pm(i) == null ? null : 0.1)) } });
}
const ok = (b: string) => ({ ok: true, status: 200, text: async () => b });

describe("空気質の予測：取得と置き換え", () => {
  it("asks for today and the next 4 days at Kochi", () => {
    expect(airForecastUrl(33.56, 133.53, "2026-11-25", "2026-11-29")).toBe(
      "https://air-quality-api.open-meteo.com/v1/air-quality?latitude=33.56&longitude=133.53&hourly=pm2_5,pm10,dust,aerosol_optical_depth&domains=cams_global&start_date=2026-11-25&end_date=2026-11-29&timezone=Asia%2FTokyo",
    );
  });
  it("updates the forecast once an hour at most, keeps no hour without values", async () => {
    const db = d1();
    const seen: string[] = [];
    // 5日目の後ろ半分はまだ計算に無い（null）
    const get = async (url: string) => (seen.push(url), ok(body("2026-11-25", 5, (i) => (i >= 108 ? null : 8))));
    expect(await saveAirForecast(db, NOW, get)).toEqual({ saved: 108, ok: true });
    expect(seen[0]).toContain("start_date=2026-11-25&end_date=2026-11-29");
    expect(await saveAirForecast(db, NOW + 600_000, get)).toMatchObject({ skipped: true });
    // 次の計算：値が変わる・先の時間が増える。
    expect(await saveAirForecast(db, NOW + 3_600_000, async () => ok(body("2026-11-25", 5, () => 20)))).toEqual({ saved: 120, ok: true });
    expect(db.raw.prepare("SELECT COUNT(*) AS n, MIN(pm2_5) AS lo FROM air_quality_forecast").get()).toEqual({ n: 120, lo: 20 });
  });
  it("keeps the last forecast when the new one has no value or fails, and logs it", async () => {
    const db = d1();
    await saveAirForecast(db, NOW, async () => ok(body("2026-11-25", 5)));
    expect(await saveAirForecast(db, NOW + 3_600_000, async () => ok(body("2026-11-25", 5, () => null)))).toEqual({ saved: 0, ok: false });
    expect(await saveAirForecast(db, NOW + 2 * 3_600_000, async () => ({ ok: false, status: 503, text: async () => "" }))).toEqual({ saved: 0, ok: false });
    expect(db.raw.prepare("SELECT COUNT(*) AS n FROM air_quality_forecast").get()).toEqual({ n: 120 });
    expect(db.raw.prepare("SELECT ok, error FROM air_forecast_fetch_log ORDER BY at DESC LIMIT 1").get()).toMatchObject({ ok: 0 });
  });
});

const PM = (db: ReturnType<typeof d1>, at: string) =>
  db.raw.prepare("SELECT pm2_5, pm10, dust, aod, fetched_at FROM air_quality_forecast WHERE valid_at = ?").get(at) as Record<string, number | string | null>;

describe("空気質の予測：欠けた時間・項目は前の値を残す（11/25 レビュー）", () => {
  it("an hour missing from the answer, or all its items null, keeps the last row; the log is a success", async () => {
    const db = d1();
    await saveAirForecast(db, NOW, async () => ok(body("2026-11-25", 5)));
    // 13時の4項目がすべて null
    expect(await saveAirForecast(db, NOW + 3_600_000, async () => ok(body("2026-11-25", 5, (i) => (i === 13 ? null : 20))))).toEqual({ saved: 119, ok: true });
    expect(db.raw.prepare("SELECT COUNT(*) AS n FROM air_quality_forecast").get()).toEqual({ n: 120 });
    expect(PM(db, "2026-11-25T13:00:00+09:00")).toMatchObject({ pm2_5: 8, fetched_at: new Date(NOW).toISOString() });
    expect(PM(db, "2026-11-25T14:00:00+09:00")).toMatchObject({ pm2_5: 20 });
    // 14時が応答から抜ける
    const j = JSON.parse(body("2026-11-25", 5, () => 30));
    for (const k of Object.keys(j.hourly)) j.hourly[k].splice(14, 1);
    expect(await saveAirForecast(db, NOW + 2 * 3_600_000, async () => ok(JSON.stringify(j)))).toEqual({ saved: 119, ok: true });
    expect(PM(db, "2026-11-25T14:00:00+09:00")).toMatchObject({ pm2_5: 20 });
    // 13時は3回目で新しくなり、前の取得の値のままなのは14時だけ
    expect((await readAir(db, "47893", "2026-11-25", "2026-11-25")).olderHours).toBe(1);
    expect(db.raw.prepare("SELECT ok FROM air_forecast_fetch_log ORDER BY at DESC LIMIT 1").get()).toEqual({ ok: 1 });
  });
  it("an item null for one hour keeps that item, the others update; 0 is a value", async () => {
    const db = d1();
    await saveAirForecast(db, NOW, async () => ok(body("2026-11-25", 5)));
    const j = JSON.parse(body("2026-11-25", 5, () => 20));
    j.hourly.pm2_5[13] = null;
    j.hourly.dust[14] = 0;
    await saveAirForecast(db, NOW + 3_600_000, async () => ok(JSON.stringify(j)));
    expect(PM(db, "2026-11-25T13:00:00+09:00")).toMatchObject({ pm2_5: 8, pm10: 12, dust: 13 });
    expect(PM(db, "2026-11-25T14:00:00+09:00")).toMatchObject({ pm2_5: 20, dust: 0 });
  });
  it("a shorter item array counts as missing, and a good answer afterwards fills it again", async () => {
    const db = d1();
    await saveAirForecast(db, NOW, async () => ok(body("2026-11-25", 5)));
    const j = JSON.parse(body("2026-11-25", 5, () => 20));
    j.hourly.pm2_5 = j.hourly.pm2_5.slice(0, 100);
    expect(await saveAirForecast(db, NOW + 3_600_000, async () => ok(JSON.stringify(j)))).toEqual({ saved: 120, ok: true });
    expect(PM(db, "2026-11-29T23:00:00+09:00")).toMatchObject({ pm2_5: 8, pm10: 12 });
    await saveAirForecast(db, NOW + 2 * 3_600_000, async () => ok(body("2026-11-25", 5, () => 25)));
    expect(PM(db, "2026-11-29T23:00:00+09:00")).toMatchObject({ pm2_5: 25 });
  });
});

describe("空気質の予測：日付が変わったとき", () => {
  // 11/24 23:55 に取得済み、11/25 0:00 の処理
  const EVE = Date.parse("2026-11-24T14:55:00Z");
  const MID = Date.parse("2026-11-24T15:00:00Z");
  it("fetches at once after midnight, keeps yesterday's forecast and drops older days", async () => {
    const db = d1();
    await saveAirForecast(db, EVE - 86_400_000, async () => ok(body("2026-11-23", 5)));
    await saveAirForecast(db, EVE, async () => ok(body("2026-11-24", 5)));
    const seen: string[] = [];
    expect(await saveAirForecast(db, MID, async (u) => (seen.push(u), ok(body("2026-11-25", 5))))).toEqual({ saved: 120, ok: true });
    expect(seen[0]).toContain("start_date=2026-11-25&end_date=2026-11-29");
    const days = db.raw.prepare("SELECT substr(valid_at, 1, 10) AS d, COUNT(*) AS n FROM air_quality_forecast GROUP BY d ORDER BY d").all();
    expect(days).toEqual([
      { d: "2026-11-24", n: 24 },
      { d: "2026-11-25", n: 24 },
      { d: "2026-11-26", n: 24 },
      { d: "2026-11-27", n: 24 },
      { d: "2026-11-28", n: 24 },
      { d: "2026-11-29", n: 24 },
    ]);
  });
  it("reads yesterday as the kept forecast until the finished day arrives, then as the finished day", async () => {
    const db = d1();
    await saveAirForecast(db, EVE, async () => ok(body("2026-11-24", 5)));
    expect(await readAir(db, "47893", "2026-11-24", "2026-11-25")).toMatchObject({ kind: "forecast", date: "2026-11-24" });
    expect((await readAir(db, "47893", "2026-11-24", "2026-11-25")).hours.length).toBe(24);
    await ensureAirSchema(db);
    db.raw
      .prepare("INSERT INTO air_quality_hourly (station, valid_at, pm2_5, pm10, dust, aod, source, fetched_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
      .run("47893", "2026-11-24T09:00:00+09:00", 5, 9, 1, 0.08, "open-meteo-cams", "2026-11-25T00:00:00Z");
    expect(await readAir(db, "47893", "2026-11-24", "2026-11-25")).toMatchObject({ kind: "past", hours: [{ h: 9, pm2_5: 5 }] });
  });
});

describe("空気質の読み出し（/api/air）", () => {
  it("today and later from the forecast, a past day from the finished days", async () => {
    const db = d1();
    await saveAirForecast(db, NOW, async () => ok(body("2026-11-25", 5)));
    const today = await readAir(db, "47893", "2026-11-25", "2026-11-25");
    expect(today).toMatchObject({ kind: "forecast", date: "2026-11-25", source: "Open-Meteo（CAMS）" });
    expect(today.hours.length).toBe(24);
    expect(today.hours[13]).toEqual({ h: 13, pm2_5: 8, pm10: 12, dust: 13, aod: 0.1 });
    expect(today.fetchedAt).toBe(new Date(NOW).toISOString());
    expect(today.olderHours).toBe(0);
    await ensureAirSchema(db);
    db.raw
      .prepare("INSERT INTO air_quality_hourly (station, valid_at, pm2_5, pm10, dust, aod, source, fetched_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
      .run("47893", "2026-11-24T09:00:00+09:00", 5, 9, 1, 0.08, "open-meteo-cams", "2026-11-25T00:00:00Z");
    // 値の無い印の行（古い側の提供前）は出さない
    db.raw
      .prepare("INSERT INTO air_quality_hourly (station, valid_at, pm2_5, pm10, dust, aod, source, fetched_at) VALUES (?, ?, NULL, NULL, NULL, NULL, ?, ?)")
      .run("47893", "2026-11-24T00:00:00+09:00", "open-meteo-cams", "2026-11-25T00:00:00Z");
    expect(await readAir(db, "47893", "2026-11-24", "2026-11-25")).toMatchObject({ kind: "past", hours: [{ h: 9, pm2_5: 5, pm10: 9, dust: 1, aod: 0.08 }] });
    expect((await readAir(db, "47893", "2026-11-20", "2026-11-25")).hours).toEqual([]);
  });
});

describe("空気質のふだん（手前30日の終わった日の値）", () => {
  it("uses the 30 days before the day, or before today for today and later", async () => {
    const { camsUsual } = await import("../worker/src/airForecast");
    const db = d1();
    await ensureAirSchema(db);
    const put = db.raw.prepare("INSERT INTO air_quality_hourly (station, valid_at, pm2_5, pm10, dust, aod, source, fetched_at) VALUES (?, ?, ?, NULL, NULL, NULL, ?, ?)");
    for (let d = 15; d <= 24; d++) for (let h = 0; h < 24; h++) put.run("47893", `2026-11-${d}T${String(h).padStart(2, "0")}:00:00+09:00`, d, "open-meteo-cams", "x");
    const u = await camsUsual(db, "47893", "2026-11-27", "2026-11-25");
    expect(u).toMatchObject({ from: "2026-10-26", to: "2026-11-24" });
    expect(u.items.pm2_5).toMatchObject({ n: 240 });
    expect(u.items.pm10).toBeNull();
    // 過ぎた日：その日の手前まで（11/20 は 15〜19 の5日分で足りない）
    expect((await camsUsual(db, "47893", "2026-11-20", "2026-11-25")).items.pm2_5).toBeNull();
  });
});

describe("比較の空気（/api/air-days）", () => {
  it("one summary per day: the finished days, the forecast, none; with the measured mean", async () => {
    const { readAirDays } = await import("../worker/src/airForecast");
    const { ensureSoramameSchema } = await import("../worker/src/soramame");
    const db = d1();
    await saveAirForecast(db, NOW, async () => ok(body("2026-11-25", 5)));
    await ensureAirSchema(db);
    const put = db.raw.prepare("INSERT INTO air_quality_hourly (station, valid_at, pm2_5, pm10, dust, aod, source, fetched_at) VALUES (?, ?, ?, NULL, ?, NULL, ?, ?)");
    for (let h = 0; h < 24; h++) put.run("47893", `2026-11-23T${String(h).padStart(2, "0")}:00:00+09:00`, 10 + (h % 2), h === 15 ? 30 : 2, "open-meteo-cams", "x");
    await ensureSoramameSchema(db);
    const m = db.raw.prepare("INSERT INTO soramame_hourly (station, date, hour, pm2_5, ox, spm, no2, so2, wd, ws, fetched_at) VALUES (?, ?, ?, ?, NULL, NULL, NULL, NULL, NULL, NULL, ?)");
    m.run("39201350", "2026-11-23", 1, 8, "x");
    m.run("39201350", "2026-11-23", 2, 12, "x");
    const r = await readAirDays(db, "47893", "39201350", "2026-11-22", "2026-11-26", "2026-11-25");
    expect(r.days.map((d) => [d.date, d.kind])).toEqual([
      ["2026-11-22", "none"],
      ["2026-11-23", "past"],
      ["2026-11-24", "none"],
      ["2026-11-25", "forecast"],
      ["2026-11-26", "forecast"],
    ]);
    expect(r.days[1]).toMatchObject({ pmMean: 10.5, pmHours: 24, dustMax: 30, dustMaxH: 15, measuredMean: 10, measuredHours: 2 });
    expect(r.days[0]).toMatchObject({ pmMean: null, pmHours: 0, dustMax: null, measuredMean: null, measuredHours: 0 });
    expect(r.days[3]).toMatchObject({ pmMean: 8, pmHours: 24 });
  });
});

describe("空気質の予測：項目ごとの取得時刻（11/29 レビュー）", () => {
  it("9時に PM2.5 を取り、12時は AOD だけ取れた：PM2.5 は 9時の取得、AOD は 12時の取得と分かる", async () => {
    const db = d1();
    const nine = Date.parse("2026-11-25T00:00:00Z"); // 9:00 JST
    await saveAirForecast(db, nine, async () => ok(body("2026-11-25", 5, () => 12)));
    // 12時：PM2.5・PM10・黄砂は無く、AOD だけ
    const j = JSON.parse(body("2026-11-25", 5, () => 12));
    for (const k of ["pm2_5", "pm10", "dust"]) j.hourly[k] = j.hourly[k].map(() => null);
    j.hourly.aerosol_optical_depth = j.hourly.aerosol_optical_depth.map(() => 0.2);
    await saveAirForecast(db, nine + 3 * 3_600_000, async () => ok(JSON.stringify(j)));
    const r = await readAir(db, "47893", "2026-11-25", "2026-11-25");
    expect(r.hours[10].pm2_5).toBe(12); // 前の値を残す
    expect(r.fetchedAt).toBe(new Date(nine + 3 * 3_600_000).toISOString()); // 行の時刻は進む
    expect(r.items!.pm2_5.fetchedAt).toBe(new Date(nine).toISOString());
    expect(r.items!.aod.fetchedAt).toBe(new Date(nine + 3 * 3_600_000).toISOString());
    expect(r.shownFetchedAt).toBe(new Date(nine).toISOString());
  });

  it("前の形の行（項目ごとの時刻が無い）は、行の取得時刻で数える", async () => {
    const db = d1();
    await saveAirForecast(db, NOW, async () => ok(body("2026-11-25", 5)));
    db.raw.prepare("UPDATE air_quality_forecast SET pm2_5_at = NULL, pm10_at = NULL, dust_at = NULL, aod_at = NULL").run();
    const r = await readAir(db, "47893", "2026-11-25", "2026-11-25");
    expect(r.shownFetchedAt).toBe(new Date(NOW).toISOString());
    expect(r.olderHours).toBe(0);
  });
});
