// WPE M6 試験 D（品質と責務の破壊）の Phase 7 分（D-P7-01〜12、2026-12-08 分類審査）。
// 設計上の約束を、今の実装の関数に対して書く。約束を守っている所は「わざと壊すと落ちる・戻すと通る」を一覧（test/wpe/breaks.json）に
// 持ち、npm run wpe-breaks で確かめる（PR と Phase 8 の固定 SHA の記録に貼る）。
// 今の main が約束を破っている所は it.fails（既知の失敗）にする：試験を無効にしたのではなく「今は落ちる」ことを固定する。
// 直したら it.fails が落ちるので、そのとき普通の it に戻す（直す段は Phase 7 の移し替え。移設のみと意味修正は別の PR）。
//
// 対応表（ここに無い ID は、画面の部品の中にあって関数として呼べない所。移し替えで関数に出してから試験を足す）：
//   D-P7-01 6時間・時間帯の雨の欠け         … splitToday の rainCoverage・rainPartNote（守っている。12/13 外の審査 T1-01 で直した）。画面は test/data/today-split-rain.test.ts
//   D-P7-02 日射の夜の例外を日中に広げない   … dailyRadiation の予報の日（守っている。12/13 外の審査 T1-02 で直した）。実績の日は test/daily-radiation.test.ts
//   D-P7-03 資料不足を月の集計に混ぜない     … statsOf（守っている。画面の部品のファイルなので test/data/m6-break-ui.test.ts）。WeekDetail.value は画面の中（既知の違い、移し替えで）
//   D-P7-04 雨の日の閾値を複製しない         … 定義の場所を数える・閾値の見張り（P4a・P4b で閉じた）
//   D-P7-05 行はあるが値が欠測               … hourlyExtreme（守っている）・splitToday（D-P7-01 と同じ。12/13 に直した）
//   D-P7-06 府県の時間帯の気温の実績         … rangedTemps（守っている）
//   D-P7-07 降水確率の採用元                 … overlayOfficial（守っている）。test/ui/source-tag.test.ts も
//   D-P7-08 到達時刻と連続した範囲           … latestMeasuredHour・hourNowOf・ForecastHistoryPanel は関数として呼べない（移し替えで）
//   D-P7-09 ループの独自集計                 … calc-sites の限界（既知の失敗）
//   D-P7-10 shared/ に置くだけで正本扱い     … calc-sites の範囲（既知の失敗）
//   D-P7-11 描画の目盛りを実績として言う     … DayGlance は画面の中（移し替えで）。決まり：engineering-principles 8章
//   D-P7-12 入口より厳しい条件を画面で足す   … test/ui/temp-fall.test.ts・test/ui/rain-cool.test.ts の「前の日が無くても消さない」（#866）
import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { MIN_HOURS } from "../../shared/availability";
import type { OfficialDay } from "../../shared/jmaOfficial";
import type { WeatherRow } from "../../shared/types";
import { dailyRadiation, hourlyExtreme } from "../../src/chartMetrics";
import { overlayOfficial } from "../../src/data/official";
import { rainCoverage, rainPartNote, splitToday } from "../support/todaySplitText";
import { rangedTemps } from "../../src/ui/forecastHistory/actual";
import { sitesIn, sourceFiles } from "./calcSites";

const D = "2026-11-10";
const hour = (n: number, o: Partial<WeatherRow> = {}): WeatherRow => ({ date: D, n, type: "actual", provider: "JMA", raw: {}, quality: {}, ...o });
const day24 = (f: (n: number) => Partial<WeatherRow>, type: WeatherRow["type"] = "actual") => Array.from({ length: 24 }, (_, i) => hour(i + 1, { type, ...f(i + 1) }));

describe("D-P7-01・05 欠けた時間の雨を、そろった合計として出さない", () => {
  // 今日の 1〜3 時が観測（2 時の雨が欠測）、4 時からが予報。観測の側の雨の合計が「3 時間分そろった合計」に見えてはいけない。
  const rows = [hour(1, { rain: 1 }), hour(2, { rain: null }), hour(3, { rain: 2 }), hour(4, { type: "forecast", rain: 0 }), hour(5, { type: "forecast", rain: 0 })];
  it("そろっていれば合計（守っている）", () => {
    const s = splitToday([hour(1, { rain: 1 }), hour(2, { rain: 0 }), hour(3, { rain: 2 }), hour(4, { type: "forecast", rain: 0 })])!;
    expect([s.obs.rain, s.obs.hours]).toEqual([3, [1, 2, 3]]);
  });
  // 12/13 外の審査 T1-01：前は既知の失敗の印（it.fails）で、配列を数に見立てた判定（used < 行の数）がいつも偽になり、失敗を固定していた。
  it("欠測の時間があると、そろった時間の数が、あるはずの時間の数より少ないと分かる（3 時間中 2 時間分）", () => {
    const s = splitToday(rows)!;
    expect(`${JSON.stringify(rainCoverage(s, "obs"))}｜${rainPartNote(s, "obs")}`).toBe('{"known":2,"expected":3}｜（2時間分）');
  });
  it("時刻の行そのものが抜けても、そろっていないと分かる（1・3 時だけ）", () => {
    const s = splitToday([hour(1, { rain: 1 }), hour(3, { rain: 2 }), hour(4, { type: "forecast", rain: 0 })])!;
    expect(rainPartNote(s, "obs")).toBe("（2時間分）");
  });
  it("実測の 0 はそろった時間に数える（添え書きなし）", () => {
    const s = splitToday([hour(1, { rain: 1 }), hour(2, { rain: 0 }), hour(3, { rain: 2 }), hour(4, { type: "forecast", rain: 0 })])!;
    expect(rainPartNote(s, "obs")).toBe("");
  });
});

describe("D-P7-02 日射の「夜の空欄は 0」を日中に広げない", () => {
  const fc = { date: D, type: "forecast", provider: "Open-Meteo", raw: {}, quality: {} } as unknown as WeatherRow;
  // 11/10 の高知（地点 47893 を渡す。渡さないと東経 135°・北緯 35° で、6 時が昼になる）：日射の観測時間の外（夜）は 1〜6 時と 19〜24 時（shared/sunTimes.ts の radiationNightHour）。18 時（17時台）は日の入りの前後で、昼に数える。
  // 7〜17 時が各 300 W/m²、18 時が 0、ほかは空欄：11 × 300 × 0.0036 ＝ 11.88 MJ/㎡（板 A の計算）。
  const solar = (n: number) => (n >= 7 && n <= 17 ? 300 : n === 18 ? 0 : null);
  it("夜だけ空欄の予報の日は合計する（11.88 MJ/㎡）", () => {
    expect(dailyRadiation(fc, day24((n) => ({ solar: solar(n) }), "forecast"), undefined, "47893")).toBe(11.88);
  });
  // 12/13 外の審査 T1-02：前は既知の失敗の印（it.fails）のまま、昼の欠けを 0 として足していた（10.8）。
  it("予報の日に日中（12時）が欠けたら、0 として足さない（合計を出さない）", () => {
    expect(dailyRadiation(fc, day24((n) => ({ solar: n === 12 ? null : solar(n) }), "forecast"), undefined, "47893")).toBe(null);
  });
});

describe("D-P7-04 雨の日の判定条件（1 mm 以上）を複製しない", () => {
  // P4a（12/9）：雨の日の 1 mm は shared/weatherThresholds.ts の rainDay だけ。画面は meets(TH.rainDay, v) で読む。
  // 閉じる条件（P4 設計審査 12/9）の 7 つのうち「画面に独自の閾値を足すと落ちる」は、構文の閾値の見張り（P4b）で初めてできるので、
  // P4b で閉じた。正規表現の数えは移す前の形（"rain").filter((x) => x >= 1).length）しか拾わない（限界）。
  const places = () =>
    sourceFiles()
      .flatMap((f) => readFileSync(f, "utf8").split("\n").map((l, i) => ({ f, i: i + 1, l })))
      .filter(({ l }) => /"rain"\)\.filter\(\((\w+)\) => \1 >= 1\)\.length/.test(l))
      .map(({ f, i }) => `${f}:${i}`);
  it("P4a：移す前の形の直書きは 0 か所（rainDay の定義を読む）", () => {
    expect(places()).toEqual([]);
  });
  it("P4b（D-P7-04 を閉じた）：構文の閾値の見張りがある。画面に雨の日の閾値を足すと落ちる（test/wpe/thresholds-watch.test.ts）。閉じる条件の 7 つは P4b の PR の本文に", () => {
    expect(existsSync("test/wpe/threshold-sites.json")).toBe(true);
  });
});

describe("D-P7-05 行があっても値が無い時間は、時間の数に数えない（hourlyExtreme）", () => {
  it("値のある時間が条件より少なければ極値を出さない（守っている）", () => {
    const need = MIN_HOURS.extreme;
    const rows = day24((n) => ({ temp: n <= need - 1 ? 10 + n : null }));
    expect(rows.length).toBe(24);
    expect(hourlyExtreme(rows, "temp", "max")).toBeNull();
    const ok = day24((n) => ({ temp: n <= need ? 10 + n : null }));
    expect(hourlyExtreme(ok, "temp", "max")).toBe(10 + need);
  });
});

describe("D-P7-06 府県の時間帯の気温の実績は、時間帯がそろったときだけ", () => {
  it("最高（10〜18時）の 1 時間が欠けたら null。最低（1〜9時）は影響しない（守っている）", () => {
    const hours = Array.from({ length: 24 }, (_, i) => ({ h: i + 1, precip: 0, temp: i + 1 === 14 ? null : 10 + ((i + 1) % 7), wx: null }));
    const r = rangedTemps("VPFD51", { max: 20, min: 5, hours });
    expect(r.max).toBeNull();
    expect(r.min).not.toBeNull();
  });
});

describe("D-P7-07 降水確率の日の値は、採用元と時間帯ごとの発表を保つ", () => {
  const from = (issuedAt: string) => ({ kind: "VPFD51" as const, issuedAt, issueId: issuedAt, place: "74182", placeName: "高知" });
  const day: OfficialDay = {
    date: D,
    weather: null,
    max: null,
    min: null,
    popDay: null,
    pop6: [{ v: 20, from: from("2026-11-09T17:00:00+09:00") }, { v: 30, from: from("2026-11-09T17:00:00+09:00") }, { v: 60, from: from("2026-11-10T05:00:00+09:00") }, { v: 40, from: from("2026-11-10T05:00:00+09:00") }],
    reliability: null,
  } as unknown as OfficialDay;
  it("日の値は最大の時間帯の確率で、出どころはその時間帯の発表。時間帯ごとの値と発表時刻も残す（守っている）", () => {
    const out = overlayOfficial(hour(0, { type: "forecast", provider: "Open-Meteo", probability: 50 }), day);
    const src = (out.jmaSources as Record<string, { issuedAt: string; pop6?: { hour: number; v: number; issuedAt: string }[] }> | undefined)?.probability;
    expect(out.probability).toBe(60);
    expect(src?.issuedAt).toBe("2026-11-10T05:00:00+09:00");
    expect(src?.pop6?.map((p) => [p.hour, p.v, p.issuedAt.slice(11, 13)])).toEqual([
      [0, 20, "17"],
      [6, 30, "17"],
      [12, 60, "05"],
      [18, 40, "05"],
    ]);
  });
});

describe("D-P7-09・10 構文の数え（calc-sites）の限界", () => {
  // 既知の失敗の印（docs/test-quality.md 5 章）。利用者に出ているもの：なし（計算の場所の見張りが見落とす範囲で、画面の値ではない）。
  // 持ち主：rd-2（段2 の土台の設計で、計算の場所の見張りの範囲を決めるとき）。戻す条件：見張りがループと shared/ を数えるようになったら。
  it.fails("【既知の限界】ループで書いた集計も見つける（今は reduce・Math.max(...x)・名前の呼び出しだけ）", () => {
    const s = sitesIn("src/x.ts", "export function f(hs: { rain: number }[]) { let t = 0; for (const h of hs) t += h.rain; return t; }");
    expect(s.length).toBeGreaterThan(0);
  });
  // 持ち主・戻す条件は上と同じ（rd-2）。
  it.fails("【既知の限界】shared/ に置いた気象の集計も数えの対象にする（今は src/ だけ）", () => {
    expect(sourceFiles().some((f) => f.startsWith("shared/"))).toBe(true);
  });
});
