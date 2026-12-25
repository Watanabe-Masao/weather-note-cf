// モデルごとの気温の予報を1日1回残す所（worker/src/modelForecasts.ts、12/25）。
// 返事は実物（test/fixtures/model-forecasts.json、2026-12-25 に高知で 4 つのモデルをまとめて頼んだもの）。
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { judgeHealth, type HealthView } from "../shared/healthJudge";
import { FORECAST_MODELS } from "../shared/forecastModels";
import type { Station } from "../shared/types";
import { health } from "../worker/src/health";
import { modelForecastsAt, modelForecastUrl, modelSource, modelValues, saveModelForecasts } from "../worker/src/modelForecasts";
import { recordSkyHistory, skyAsOfDay } from "../worker/src/skyHistory";
import { d1 } from "./d1";

const KOCHI = { blockNo: "47893", lat: [33, 34], lon: [133, 33] } as unknown as Station;
const BODY = readFileSync(new URL("./fixtures/model-forecasts.json", import.meta.url), "utf8");
const at = (jst: string, day = "2026-12-25") => Date.parse(`${day}T${jst}:00+09:00`);
type Body = { hourly: Record<string, (number | string | null)[]>; hourly_units: Record<string, string> };
const edited = (f: (b: Body) => void) => {
  const b = JSON.parse(BODY) as Body;
  f(b);
  return JSON.stringify(b);
};
function run(db: ReturnType<typeof d1>, now: number, body = BODY, status = 200, takes = 0) {
  const seen: string[] = [];
  const get = async (url: string) => {
    seen.push(url);
    return { ok: status === 200, status, text: async () => body };
  };
  return saveModelForecasts(db, [KOCHI], now, { get, clock: () => now + takes }).then((r) => ({ ...r, asked: seen.length, seen }));
}
const count = (db: ReturnType<typeof d1>, where = "1 = 1") => (db.raw.prepare(`SELECT COUNT(*) AS n FROM sky_forecast_values WHERE ${where}`).get() as { n: number }).n;

describe("モデルごとの気温の予報：保存", () => {
  it("4 つのモデルを 1 回の要求でまとめて頼む", () => {
    const u = new URL(modelForecastUrl(KOCHI));
    expect(u.searchParams.get("models")).toBe("jma_gsm,ecmwf_ifs025,gfs_global,icon_global");
    expect(u.searchParams.get("hourly")).toBe("temperature_2m");
    expect(u.searchParams.get("forecast_days")).toBe("8");
    expect(u.searchParams.get("timezone")).toBe("Asia/Tokyo");
  });

  it("18 時から、その日の最初の 1 回だけ取り、7 日分をモデルごとの出典で残す", async () => {
    const db = d1();
    expect((await run(db, at("17:59"))).asked).toBe(0);
    expect(await run(db, at("18:00"))).toMatchObject({ saved: [...FORECAST_MODELS], failed: [], asked: 1 });
    expect(count(db)).toBe(4 * 7 * 24);
    for (const m of FORECAST_MODELS) expect(count(db, `source = '${modelSource(m)}' AND item = 'temp' AND unit = '℃'`)).toBe(168);
    expect(db.raw.prepare("SELECT MIN(valid_at) AS a, MAX(valid_at) AS b FROM sky_forecast_values").get()).toEqual({ a: "2026-12-25T01:00:00+09:00", b: "2027-01-01T00:00:00+09:00" });
    // 値は返事のその時刻の値
    const b = JSON.parse(BODY) as Body;
    const i = b.hourly.time.indexOf("2026-12-28T14:00");
    const row = db.raw.prepare("SELECT value FROM sky_forecast_values WHERE source = 'open-meteo-gfs_global' AND valid_at = '2026-12-28T14:00:00+09:00'").get();
    expect(row).toEqual({ value: b.hourly.temperature_2m_gfs_global[i] });
    expect(db.raw.prepare("SELECT DISTINCT via, ok, model, grid_lat, range_to FROM sky_forecast_receipts WHERE model = 'jma_gsm'").all()).toEqual([{ via: "cron", ok: 1, model: "jma_gsm", grid_lat: 33.5, range_to: "2027-01-01T00:00:00+09:00" }]);
    // 同じ日はもう取らない。次の日はまた 18 時から
    expect((await run(db, at("18:30"))).asked).toBe(0);
    expect((await run(db, at("23:55"))).asked).toBe(0);
    expect((await run(db, at("00:30", "2026-12-26"))).asked).toBe(0);
    expect((await run(db, at("18:00", "2026-12-26"))).asked).toBe(1);
  });

  it("取れなければ記録して、30 分あけて同じ日のうちに取り直す", async () => {
    const db = d1();
    expect(await run(db, at("18:00"), "", 503, 2_000)).toMatchObject({ saved: [], failed: [...FORECAST_MODELS] });
    expect(count(db)).toBe(0);
    expect(db.raw.prepare("SELECT DISTINCT ok, kind, error FROM sky_forecast_receipts").all()).toEqual([{ ok: 0, kind: "fetch", error: "モデルごとの予報の取得に失敗しました（503）。" }]);
    expect((await run(db, at("18:15"))).asked).toBe(0);
    expect((await run(db, at("18:30"))).saved).toEqual([...FORECAST_MODELS]);
  });

  it("読めない返事も「取れなかった」と記録する", async () => {
    const db = d1();
    expect((await run(db, at("18:00"), "<html>")).failed).toEqual([...FORECAST_MODELS]);
    expect(count(db)).toBe(0);
  });

  it("返事に無い・値が無い・単位の違うモデルは行を足さず、足りないモデルだけを後で足す", async () => {
    const db = d1();
    const body = edited((b) => {
      delete b.hourly.temperature_2m_jma_gsm;
      b.hourly.temperature_2m_gfs_global = b.hourly.temperature_2m_gfs_global.map(() => null);
      b.hourly_units.temperature_2m_icon_global = "°F";
    });
    expect(await run(db, at("18:00"), body)).toMatchObject({ saved: ["ecmwf_ifs025"], failed: ["jma_gsm", "gfs_global", "icon_global"] });
    expect(count(db)).toBe(168);
    expect(await run(db, at("18:30"))).toMatchObject({ saved: ["jma_gsm", "gfs_global", "icon_global"], failed: [] });
    expect(count(db)).toBe(4 * 168);
  });

  it("一部の時間だけ値が無ければ、その時間を missing として残す", async () => {
    const icon = modelValues(JSON.parse(BODY)).icon_global as { value: number | null }[];
    expect(icon.filter((v) => v.value == null)).toHaveLength(14); // 実物：ICON は先の終わりのほうに値が無い
    const db = d1();
    await run(db, at("18:00"), edited((b) => (b.hourly.temperature_2m_jma_gsm[30] = null)));
    expect(db.raw.prepare("SELECT valid_at, value FROM sky_forecast_values WHERE status = 'missing'").all()).toEqual([{ valid_at: "2026-12-26T06:00:00+09:00", value: null }]);
  });

  it("画面と同じ予報の再現には混ざらない", async () => {
    const db = d1();
    await recordSkyHistory(db, { station: "47893", source: "open-meteo-forecast", via: "cron", receivedAt: new Date(at("17:00")).toISOString(), values: [{ item: "temp", validAt: "2026-12-26T06:00:00+09:00", value: 99 }] });
    await run(db, at("18:00"));
    const r = await skyAsOfDay(db, "47893", "temp", "2026-12-26", undefined, new Date(at("23:00")).toISOString());
    expect(r[5]).toMatchObject({ source: "open-meteo-forecast", value: 99 });
    expect(r[6]).toMatchObject({ status: "none", value: null });
  });
});

describe("モデルごとの気温の予報：見張り", () => {
  it("一度も試していなければ判断しない。1 つでも取れていなければ null、そろえばいちばん古い時刻", async () => {
    const db = d1();
    expect(await modelForecastsAt(db)).toEqual({});
    await run(db, at("18:00"), edited((b) => delete b.hourly.temperature_2m_jma_gsm));
    expect(await modelForecastsAt(db)).toEqual({ modelForecastsLastOk: null });
    await run(db, at("18:30"));
    expect(await modelForecastsAt(db)).toEqual({ modelForecastsLastOk: new Date(at("18:00")).toISOString() });
    expect((await health(db, at("19:00"))).state).toMatchObject({ modelForecastsLastOk: new Date(at("18:00")).toISOString() });
  });

  it("30 時間で注意、54 時間で異常", async () => {
    const db = d1();
    await run(db, at("18:00"));
    const judged = async (now: number) => {
      const j = judgeHealth((await health(db, now)) as unknown as HealthView, now);
      const has = (l: { key: string }[]) => l.some((f) => f.key === "modelForecastsStale");
      return [has(j.notes), has(j.problems)];
    };
    expect(await judged(at("18:30", "2026-12-26"))).toEqual([false, false]);
    expect(await judged(at("01:00", "2026-12-27"))).toEqual([true, false]);
    expect(await judged(at("01:00", "2026-12-28"))).toEqual([false, true]);
  });
});
