// WPE M6 Phase 7 前段（集計の契約 設計 第2版 5-1、設計審査 12/9 M6-P7D-02・04・07）：移し替えの前に、今の差を試験で固定する。
// 本番のコードは変えない。ここに書いた「今の動き」は、移し替えの PR で
//   - 移設のみの PR：同じ結果のまま（この試験は通ったまま）
//   - 意味修正の PR：意図した所だけが変わる（この試験の期待を、承認した形に書き換える）
// として使う。今の main が約束を破っている所は it.fails（既知の失敗）にする（直す段：P1c・P5-0・P10b）。直した段で普通の試験に戻す（P5-0 は月の画面の monthDays、差 8 は P1c-1 の shared/airStandards.ts）。
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import type { AirHour, MeasuredHour } from "../../shared/airQuality";
import { DAY_MIN_HOURS, dayValue } from "../../shared/airUsual";
import { MIN_HOURS } from "../../shared/availability";
import type { WeatherRow } from "../../shared/types";
import { dayStats, measuredRows } from "../../src/airBreakdown";
import { airDay, airGistText, measuredMean, PM25_STANDARD, pmReading } from "../../src/airSummary";
import type { WeatherStore } from "../../src/data/store";
import { type Part, restWord, type Shown, splitToday, withDay } from "../../src/todaySplit";
import { monthDays, statsOf } from "../../src/ui/MonthReview";

const cams = (vals: (number | null)[], dust: (number | null)[] = vals.map(() => null)): AirHour[] => vals.map((v, h) => ({ h, pm2_5: v, pm10: null, dust: dust[h] ?? null, aod: null }));

describe("前段 P1：空気質の日の値の 4 つの実装の差（設計審査 M6-P7D-07 の 8 種類のうち、関数で呼べるもの）", () => {
  it("差 1・2（P1c-2 で、実測の日平均・内訳の基準は用途ごとの要る時間に：test/data/air-day.test.ts）：要る時間の数。airDay・dayStats・measuredMean は 1 時間でも平均を出す（時間の数を返すだけ）。airUsual の dayValue は 20 時間（DAY_MIN_HOURS）。画面の「そろった」は 24 時間（MIN_HOURS.fullDay）", () => {
    const ten = Array.from({ length: 10 }, () => 20);
    expect(airDay(cams(ten))).toMatchObject({ pmMean: 20, pmHours: 10 });
    expect(dayStats(ten)).toEqual({ n: 10, mean: 20, max: 20 });
    expect(measuredMean(ten.map((v, i) => ({ hour: i + 1, pm2_5: v }) as MeasuredHour))).toEqual({ mean: 20, n: 10 });
    expect(dayValue(ten, "mean")).toBeNull();
    expect(dayValue(Array.from({ length: 20 }, () => 20), "mean")).toBe(20);
    expect([DAY_MIN_HOURS, MIN_HOURS.fullDay]).toEqual([20, 24]);
  });

  it("差 3（P1c-2 で決めた形、12/9 渡辺さん）：基準との比べは見せる桁で。日平均 35.3 は、要点の文も読み方も「35・内側」、35.5 は「36・超える」", () => {
    const d = airDay(cams(Array.from({ length: 24 }, (_, i) => (i < 3 ? 37.4 : 35))));
    expect(d.pmMean).toBeCloseTo(35.3, 6);
    expect(airGistText({ kind: "past", hours: cams(Array.from({ length: 24 }, (_, i) => (i < 3 ? 37.4 : 35)), Array(24).fill(1)), usual: { items: { dust: { q: [0, 1, 50, 100, 200] } } } as never })).toContain("PM2.5 は環境基準の内側");
    expect(pmReading(d, "past")).toContain("日平均 35 µg/m³。環境省の環境基準（日平均 35 以下）の内側");
    expect(pmReading(airDay(cams(Array.from({ length: 24 }, () => 35.5))), "past")).toContain("日平均 36 µg/m³。環境省の環境基準（日平均 35 以下）を超える値");
  });

  it("差 4：時の数え方。CAMS は 0〜23 時（その時ちょうど）、実測は 1 時間の終わり（1〜24）から 1 を引いてマスに置く（airBreakdown）", () => {
    const rows = measuredRows([{ hour: 24, pm2_5: 9 } as MeasuredHour], undefined);
    expect(rows.find((r) => r.key === "pm2_5")!.values[23]).toBe(9);
    expect(cams([1, 2])[1].h).toBe(1);
  });

  it("差 5（P1c-2 で決めた形、12/9 渡辺さん）：黄砂の最大の同点は早い時刻（並び順に左右されない）", () => {
    const hours: AirHour[] = [
      { h: 15, pm2_5: null, pm10: null, dust: 40, aod: null },
      { h: 9, pm2_5: null, pm10: null, dust: 40, aod: null },
    ];
    expect(airDay(hours).dustMax).toEqual({ h: 9, v: 40 });
  });

  it("差 6：同じ関数で、PM2.5 のほか黄砂の日最大・SPM・NO2・SO2 の日平均と 1 時間値の最大も出す（dayStats）", () => {
    expect(dayStats([0.02, 0.06, null])).toEqual({ n: 2, mean: 0.04, max: 0.06 });
  });

  it("差 8（P1c-1 で戻した）：空気質の基準値は shared/airStandards.ts の 1 か所。画面と文のファイルに基準値の直書きが無い", () => {
    expect(PM25_STANDARD).toBe(35);
    for (const f of ["src/airSummary.ts", "src/airBreakdown.ts", "src/ui/AirQualityCard.tsx", "src/ui/AirCompare.tsx"]) {
      // 注釈と、基準値でない数の行（欄の高さ PANEL の 70）を除いて、基準値の数がどの形でも出てこない。
      const code = readFileSync(f, "utf8")
        .replace(/^\s*(\/\/|\*|\/\*).*$/gm, "")
        .replace(/^const PANEL = \{.*$/m, "");
      expect(code.match(/\b(35|70)\b|\b0\.(04|06|07|1|10|12|2|20)\b/g), f).toBeNull();
    }
  });
  // 差 7（予測の行の取得の回の違い）は D1 を読む所の違いで、ここでは呼べない。Worker の readAirDays の日の値は P1b で airDaysOf に出し、test/data/air-day.test.ts で固定した。
});

describe("前段 P5：月の集計に入る日（設計審査 M6-P7D-02、Q6）", () => {
  const day = (date: string, o: Partial<WeatherRow>): WeatherRow => ({ date, n: 0, type: "actual", provider: "JMA", raw: {}, quality: {}, temp: 10, max: 15, min: 5, rain: 0, sun: 5, ...o });
  const rows: Record<string, WeatherRow> = {
    "2026-12-01": day("2026-12-01", {}),
    "2026-12-02": day("2026-12-02", {}),
    // 今日の行は予報の行（今日の平均・降水量・日照は予報の値）
    "2026-12-03": day("2026-12-03", { type: "forecast", provider: "Open-Meteo", temp: 20, rain: 30, sun: 0 }),
  };
  // 本物の getDay と同じく、確定か・取得時刻も返す（#890）。
  const store = { getDay: (_s: string, d: string) => ({ row: rows[d] ?? null, kind: "fixed", fetchedAt: Date.parse("2026-12-09T00:00:00Z") }), getHours: () => ({ state: "empty", rows: [] }) } as unknown as WeatherStore;
  const days = Object.keys(rows);

  it("P5a・P5c-1：月の平均・合計・日数は集計の入口を通るので、予報の行を渡しても入らない（前は種類を見ずに入れていた）。予報の行の日は欠けとして下限の印", () => {
    // 画面では起きない：今日の行は P5-0 で渡さず、過ぎた日に予報の行は残らない（DS：過ぎた日で捨てるのは予報だけ）。
    const s = statsOf(store, "47893", days);
    expect([s.rain, s.temp, s.rainDays, s.q.rain?.lower, s.q.rainDays?.lower]).toEqual([0, 10, 0, true, true]);
  });

  it("P5-0：月の画面が数える日は終わった日だけ。今日の予報の行は、月の平均・合計・日数に入らない（DS-01、集計の契約 Q6。前段の既知の失敗を戻した）", () => {
    expect(monthDays("2026-12", "2026-12-03")).toEqual(["2026-12-01", "2026-12-02"]);
    const s = statsOf(store, "47893", monthDays("2026-12", "2026-12-03"));
    expect([s.rain, s.rainDays, s.temp]).toEqual([0, 0, 10]);
  });
  it("P5a-0：期間の平均は、使える日が 2 日以上あるときだけ（集計の契約 Q7。月の 2 日は終わった日が 1 日なので「—」）。合計と日数は 1 日でも出す", () => {
    const one = statsOf(store, "47893", monthDays("2026-12", "2026-12-02"));
    expect([one.temp, one.max, one.min, one.rain, one.rainDays]).toEqual([null, null, null, 0, 0]);
    const two = statsOf(store, "47893", monthDays("2026-12", "2026-12-03"));
    expect([two.temp, two.max, two.min]).toEqual([10, 15, 5]);
  });
  it("P5-0：月の 1 日は数える日が無い。終わった月は月末まで", () => {
    expect(monthDays("2026-12", "2026-12-01")).toEqual([]);
    expect(monthDays("2026-11", "2026-12-01")).toHaveLength(30);
    expect(monthDays("2027-01", "2026-12-09")).toEqual([]);
  });
});

describe("前段 P10b：欠けのある値から否定の文を作らない（設計審査 M6-P7D-04、設計 第2版 2-5 の 3）", () => {
  const part = (o: Partial<Part>): Part => ({ from: 0, to: 12, hours: [], max: null, min: null, rain: null, wind: null, ...o });
  // このあと（13〜24 時）の時刻が全部、雨の予報の値を持つときだけ「ありません」（12/12 渡辺さん：途中の空欄・抜けた時刻でも言っていた）。
  const obsTo12 = part({ rain: 3, hours: Array.from({ length: 12 }, (_, i) => i + 1) });
  const fcFrom13 = (rainHours: number[]) => ({ ...part({ rain: 0, from: 12, to: 24, hours: rainHours, rainHours }), max: null, min: null }) as Shown;
  const all = Array.from({ length: 12 }, (_, i) => i + 13);
  it("そろっていて雨が無いなら「このあと 0.5mm 以上の雨の予報はありません」と言ってよい（言い方は 12/13 渡辺さん J3）", () => {
    expect(restWord({ obs: obsTo12, fc: fcFrom13(all) }, "rainwind")).toBe("このあと 0.5mm 以上の雨の予報はありません。");
  });
  it("このあとの合計が 0.4mm でも「雨の予報はありません」とは言い切らない（12/13 完了審査 F-04 の同じ型）", () => {
    const fc = fcFrom13(all);
    expect(restWord({ obs: obsTo12, fc: { ...fc, rain: 0.4 } }, "rainwind")).toBe("このあと 0.5mm 以上の雨の予報はありません。");
  });
  it("途中だけ空欄（13 時は 0 mm、14 時は空欄）なら言わない", () => {
    expect(restWord({ obs: obsTo12, fc: fcFrom13(all.filter((n) => n !== 14)) }, "rainwind")).toBe("");
  });
  it("途中の時刻が抜ける（14 時の行そのものが無い）なら言わない", () => {
    const fc = { ...fcFrom13(all.filter((n) => n !== 14)), hours: all.filter((n) => n !== 14) };
    expect(restWord({ obs: obsTo12, fc }, "rainwind")).toBe("");
  });
  it("使う所の形（時間の行 → splitToday → withDay → restWord）：14 時の予報の雨が空欄なら言わない、そろえば言う", () => {
    const rows = (gap: boolean) =>
      Array.from({ length: 24 }, (_, i) => ({ date: "2026-12-12", n: i + 1, type: i < 12 ? "actual" : "forecast", provider: i < 12 ? "JMA-amedas" : "Open-Meteo", raw: {}, quality: {}, temp: 10, rain: i < 12 ? (i === 5 ? 1 : 0) : gap && i + 1 === 14 ? null : 0 }) as unknown as WeatherRow);
    const say = (gap: boolean) => restWord(withDay(splitToday(rows(gap))!, { max: null, min: null }), "rainwind");
    // 2 つを 1 つの文字にまとめない（長いと失敗の文で切られ、壊して確かめる手順が誤答を読めない。12/13）。
    expect(say(true)).toBe("");
    expect(say(false)).toBe("このあと 0.5mm 以上の雨の予報はありません。");
  });
  it("終わりの時刻（24 時）だけ欠けても言わない", () => {
    expect(restWord({ obs: obsTo12, fc: fcFrom13(all.filter((n) => n !== 24)) }, "rainwind")).toBe("");
  });
  it("このあとの雨が分からない（予報の値が無い）なら「このあと雨の予報はありません」と言わない（12/12 直した、1 日の所 D2）", () => {
    expect(restWord({ obs: part({ rain: 3 }), fc: { ...part({ rain: null }), max: null, min: null } as Shown }, "rainwind")).toBe("");
  });
});
