// 端末の保存の点検（段階4 工程0、外部レビュー第8回 R8-06）：古い形・すでにある食い違いを、読むだけで数える。
// 1. 書く関数（put・delete・setMeta・clear）を1つも呼ばない。本物の IndexedDB（fake-indexeddb）でも、数える前後で中身が同じ。
// 2. 条件 L1〜L6（Project「段階4_工程0_保存の経路と古い形の棚卸し」4章）ごとの数が合う。
import "fake-indexeddb/auto";
import { IDBFactory } from "fake-indexeddb";
import { describe, expect, it } from "vitest";
import { type DayRecord, type HourRecord, memoryStorage, openStorage, type Storage } from "../../src/data/db";
import { auditText } from "../../src/account/storageAuditText";
import { auditStorage } from "../../src/data/storageAudit";
import type { WeatherRow } from "../../shared/types";

const TODAY = "2026-12-04";
const ST = "47893";
const row = (date: string, n: number, over: Partial<WeatherRow> = {}): WeatherRow => ({ date, n, type: "actual", provider: "JMA", raw: {}, quality: {}, ...over });
const day = (date: string, over: Partial<DayRecord> = {}): DayRecord => ({ key: `${ST}/${date}`, station: ST, date, row: row(date, 1, { dayWeather: "晴" }), kind: "variable", source: "jma", savedAt: 1, fetchedAt: 1, fetchedAtByOrigin: { jma: 1 }, ...over });
const hours = (date: string, rows: WeatherRow[], over: Partial<HourRecord> = {}): HourRecord => ({ key: `${ST}/${date}`, station: ST, date, rows, kind: "variable", source: "jma", savedAt: 1, fetchedAt: 1, fetchedAtByOrigin: { jma: 1 }, ...over });
const full = (date: string, f: (n: number) => Partial<WeatherRow> = () => ({})) => Array.from({ length: 24 }, (_, i) => row(date, i + 1, f(i + 1)));

/** 書く関数を呼んだら投げる Storage。 */
function readOnly(s: Storage): Storage {
  const no = () => {
    throw new Error("点検が書こうとした");
  };
  return { ...s, putDays: no, putHours: no, deleteDays: no, deleteHours: no, deleteDaysIf: no, deleteHoursIf: no, setMeta: no, clear: no };
}

async function filled(s: Storage): Promise<Storage> {
  await s.putDays([
    day("2026-11-01"), // 何も無い
    day("2026-11-02", { fetchedAtByOrigin: undefined }), // L1
    day("2026-11-03", { kind: "fixed", row: row("2026-11-03", 3) }), // L3：天気概況が無いのに確定
    day("2026-11-04", { row: row("2026-11-04", 4, { sun: null, unpublished: ["sun"] }) }), // L2
  ]);
  await s.putHours([
    hours("2026-11-01", full("2026-11-01")),
    hours("2026-11-05", full("2026-11-05"), { fetchedAtByOrigin: undefined, kind: "fixed" }), // L1（確定は今の決まりでも確定）
    hours("2026-11-06", full("2026-11-06", (n) => (n === 9 ? { unpublished: ["temp"], temp: null } : {})), { kind: "fixed" }), // L2・L3（未公表の欄がある確定）
    // L4：観測の天気の横の予報の組が食い違う（曇り と 61＝雨）
    hours("2026-11-07", [row("2026-11-07", 9, { weather: "晴れ", forecastWeather: "曇り", weatherCode: 61, origin: { forecastWeather: "forecast", weatherCode: "forecast" } })]),
    // L5：気象庁の時間で、天気を予報から借りて元の文字が空（確定 1・それ以外 2）
    hours("2026-11-08", full("2026-11-08", (n) => (n === 3 ? { weather: "曇り", weatherCode: 3, raw: { weather: "" }, origin: { weather: "forecast", weatherCode: "forecast" } } : {})), { kind: "fixed" }),
    hours("2026-11-09", [row("2026-11-09", 3, { weather: "曇り", weatherCode: 3, origin: { weather: "forecast", weatherCode: "forecast" } }), row("2026-11-09", 4, { weather: "曇り", weatherCode: 3, raw: { weather: "" }, origin: { weather: "forecast", weatherCode: "forecast" } })]),
    // 記号のある時間（× を守った）は候補にしない。アメダス（source current）も候補にしない
    hours("2026-11-10", [row("2026-11-10", 3, { weather: null, raw: { weather: "×" }, forecastWeather: "曇り", weatherCode: 3 })]),
    hours("2026-11-11", [row("2026-11-11", 3, { weather: "曇り", weatherCode: 3, origin: { weather: "forecast", weatherCode: "forecast" } })], { source: "current" }),
  ]);
  await s.setMeta(`official:${ST}`, { at: 1, days: [{ date: "2026-12-01" }, { date: "2026-12-03" }] }); // L6：期限切れ
  await s.setMeta("official:99999", { at: 1, days: [officialDay("2026-12-05", 15)] }); // 今日から先に値がある
  return s;
}

/** 気象庁の予報の1日。`max` があれば値のある日、無ければ日付だけの空欄（値は1つも無い）。 */
function officialDay(date: string, max?: number) {
  return { date, weather: null, max: max == null ? null : { v: max }, min: null, popDay: null, pop6: [null, null, null, null], reliability: null };
}

const EXPECTED = {
  days: 4,
  hours: 8,
  noOriginTimes: { days: 1, hours: 1 },
  markWithoutRaw: 2,
  staleFixed: { days: 1, hours: 1 },
  mixedSky: 1,
  lentSkyCandidates: { fixed: 1, variable: 2 },
  expiredOfficial: 1,
};

describe("端末の保存の点検（読むだけ、段階4 工程0）", () => {
  it("条件 L1〜L6 ごとの数", async () => {
    const s = readOnly(await filled(memoryStorage()));
    expect(await auditStorage(s, [ST, "99999"], TODAY)).toEqual(EXPECTED);
  });

  it("書く関数を1つも呼ばない（呼べば投げる）", async () => {
    await expect(auditStorage(readOnly(await filled(memoryStorage())), [ST], TODAY)).resolves.toBeDefined();
  });

  it("本物の IndexedDB（fake-indexeddb）でも数が同じで、数える前後で中身が変わらない", async () => {
    const s = await filled(await openStorage(new IDBFactory()));
    // メモリーの保存に切り替わっていないこと（R8-06 8.1）：別の接続で開き直しても残っている
    const before = { days: await s.getDays(await s.allDayKeys()), hours: await s.getHours(await s.allHourKeys()), meta: await s.getMeta(`official:${ST}`) };
    expect(await auditStorage(readOnly(s), [ST, "99999"], TODAY)).toEqual(EXPECTED);
    const after = { days: await s.getDays(await s.allDayKeys()), hours: await s.getHours(await s.allHourKeys()), meta: await s.getMeta(`official:${ST}`) };
    expect(after).toEqual(before);
  });

  // #779 の L6：本体（officialTask）と同じく「今日から先に気象庁の値が1つでもあるか」で数える。日付だけ見ると、将来の日付が空欄だけの
  // 保存を「まだ使える」と数え、本体が使わない予報を見落とす（12/5 渡辺さんの指摘）。取り消し（発表はあるのに値の無い応答で、
  // 空の配列を保存）は期限切れとは別の意味なので数えない（#768）。
  describe("L6 期限切れの気象庁の予報（本体と同じ判定）", () => {
    const l6 = async (days: unknown[], today = TODAY) => {
      const s = memoryStorage();
      await s.setMeta(`official:${ST}`, { at: 1, days });
      return (await auditStorage(s, [ST], today)).expiredOfficial;
    };
    it("12/4 だけ値があり 12/5〜11 は日付だけの空欄：12/4 は使える、12/5 からは期限切れに数える（指摘の例）", async () => {
      const days = [officialDay("2026-12-04", 12), ...["05", "06", "07", "08", "09", "10", "11"].map((d) => officialDay(`2026-12-${d}`))];
      expect(await l6(days, "2026-12-04")).toBe(0);
      expect(await l6(days, "2026-12-05")).toBe(1);
      expect(await l6(days, "2026-12-11")).toBe(1);
    });
    it("将来の日付はあるが全部空：期限切れに数える", async () => {
      expect(await l6([officialDay("2026-12-03", 12), officialDay("2026-12-05"), officialDay("2026-12-11")])).toBe(1);
    });
    it("将来に値あり：数えない", async () => {
      expect(await l6([officialDay("2026-12-03", 12), officialDay("2026-12-06", 14)])).toBe(0);
    });
    it("取り消し済みで空の配列：期限切れとは別なので数えない", async () => {
      expect(await l6([])).toBe(0);
    });
  });

  it("貼れる文に L1〜L6 が並ぶ", () => {
    const t = auditText(EXPECTED, TODAY);
    for (const k of ["L1", "L2", "L3", "L4", "L5", "L6"]) expect(t).toContain(k);
    expect(t).toContain("見分けられない");
  });
});
