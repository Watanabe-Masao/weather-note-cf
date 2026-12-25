// X1 PR 1「値と採用」（src/data/x1/values.ts）。構想書 第4.1版の 1・2・3 章と D1・D2・D6・D9。期待値は手で書いた（入口の計算を写していない）。
// 壊し方の一覧のうち PR 1 の分：正しい材料（今日の予報を観測で置き換えない）・採用が一意（欄ごとの出どころ）・観測と予報を保つ・
// 有効な値を使う・頼み忘れを無いと読まない・1〜T 時が全部そろう・T の意味（時計から）・分かっている程度を保つ（下限）。
import { describe, expect, it } from "vitest";
import type { OfficialDay } from "../../shared/jmaOfficial";
import type { WeatherRow } from "../../shared/types";
import { tOf } from "../../shared/x1/types";
import { forecastMax, observedDayMax, type RawDay, type RawHours, todayHourState, upToTMax } from "../../src/data/x1/values";

const S = "47893";
const TODAY = "2026-12-17";
const READ = Date.parse("2026-12-17T15:30:00+09:00");
const dayRow = (date: string, type: "actual" | "forecast", max: number | null, extra: Record<string, unknown> = {}) =>
  ({ date, n: +date.slice(8), type, provider: "JMA", raw: {}, quality: {}, max, min: 5, rain: 0, ...extra }) as unknown as WeatherRow;
const raw = (row: WeatherRow | null, kind: "fixed" | "variable" = "fixed", source: "jma" | "recent" | "forecast" = "jma"): RawDay => ({ state: "ready", rec: { row, kind, source, fetchedAt: 1 } });
const hr = (date: string, n: number, type: "actual" | "forecast", temp: number | null) => ({ date, n, type, provider: "JMA-amedas", raw: {}, quality: {}, temp }) as unknown as WeatherRow;
const hoursOf = (rows: WeatherRow[], over: Partial<RawHours> = {}): RawHours => ({ state: "ready", rows, coming: false, requested: true, ...over });
const official = (kind: "VPFD51" | "VPFW50", v: number): OfficialDay =>
  ({ date: TODAY, weather: null, min: null, popDay: null, pop6: [], reliability: null, max: { v, from: { kind, issuedAt: "2026-12-17T11:00:00+09:00", issueId: "x", place: "390010", placeName: "中部" } } }) as unknown as OfficialDay;

describe("X1 観測の日の最高（過ぎた日、量 day）", () => {
  it("確定の表の最高は、幅なし・観測・作った人は確定の表", () => {
    const g = observedDayMax(S, "2026-12-16", TODAY, raw(dayRow("2026-12-16", "actual", 17.5)), READ);
    expect(g.state).toBe("ok");
    if (g.state !== "ok") return;
    expect(g.value.meaning.quantity).toBe("day");
    expect(g.value.knowing.kind).toBe("fixed");
    expect(g.value.knowing.how).toBe("observed");
    expect(g.value.basis.maker).toBe("jma-fixed");
    expect(g.value.knowing.provisional).toBeUndefined();
  });
  it("締めの前の速報の最高は下限（幅なしに変えない）、確定前の印つき", () => {
    const g = observedDayMax(S, "2026-12-16", TODAY, raw(dayRow("2026-12-16", "actual", 17.5, { provider: "JMA-recent", quality: { max: "partial" } }), "variable", "recent"), READ);
    expect(g.state === "ok" ? g.value.knowing.kind : g.state).toBe("lower");
    expect(g.state === "ok" ? g.value.knowing.provisional : g.state).toBe(true);
    expect(g.state === "ok" ? g.value.basis.maker : g.state).toBe("amedas");
  });
  it("記録はあるが最高の欄が欠けている日は、無い（記録があるだけで受けない）", () => {
    expect(observedDayMax(S, "2026-12-16", TODAY, raw(dayRow("2026-12-16", "actual", null)), READ)).toEqual({ state: "none", why: "noMax" });
  });
  it("過ぎた日なのに予報の行のまま（観測が来ていない）は、無い。予報の値を観測として受けない", () => {
    expect(observedDayMax(S, "2026-12-16", TODAY, raw(dayRow("2026-12-16", "forecast", 18), "variable", "forecast"), READ).state).toBe("none");
  });
  it("読み込み中は、まだ。取れなかったは、無い", () => {
    expect(observedDayMax(S, "2026-12-16", TODAY, { state: "empty", rec: null }, READ).state).toBe("wait");
    expect(observedDayMax(S, "2026-12-16", TODAY, { state: "error", rec: null }, READ).state).toBe("none");
  });
  it("今日を日の最高で作ろうとしたら断る（今日の観測は 1〜T 時の最高）", () => {
    expect(observedDayMax(S, TODAY, TODAY, raw(dayRow(TODAY, "forecast", 18)), READ).state).toBe("refused");
  });
});

describe("X1 予報の最高（今日以降、D6）", () => {
  it("府県天気予報（VPFD51）の最高は、日中の最高。整数で、作った人と発表の時刻を根拠に", () => {
    const g = forecastMax(S, TODAY, TODAY, official("VPFD51", 18), raw(dayRow(TODAY, "forecast", 17.4), "variable", "forecast"), READ);
    expect(g.state === "ok" ? [g.value.meaning.quantity, g.value.knowing.v, g.value.knowing.digits, g.value.basis.maker, g.value.basis.issuedAt] : g).toEqual(["daytime", 18, 0, "VPFD51", "2026-12-17T11:00:00+09:00"]);
  });
  it("発表の種類が変わると量が変わる（週間天気予報 VPFW50 は 1 日の最高）", () => {
    const g = forecastMax(S, "2026-12-20", TODAY, official("VPFW50", 12), raw(null), READ);
    expect(g.state === "ok" ? g.value.meaning.quantity : g.state).toBe("dayForecast");
  });
  it("気象庁の値が無ければ保存した Open-Meteo の行。週間天気予報とは別の量（U6、12/17 に確かめた）", () => {
    const g = forecastMax(S, "2026-12-24", TODAY, null, raw(dayRow("2026-12-24", "forecast", 16.3), "variable", "forecast"), READ);
    expect(g.state === "ok" ? [g.value.meaning.quantity, g.value.knowing.v, g.value.knowing.digits] : g).toEqual(["dayOpenMeteo", 16.3, 1]);
  });
  it("今日の予報は、今日の観測で置き換えない（重ねる前の行の予報を読む。表の今日ここまでの 18.9 ではない）", () => {
    const today = dayRow(TODAY, "forecast", 18.0, { observed: { max: { v: 18.9, n: 14 }, upTo: 14 } });
    const g = forecastMax(S, TODAY, TODAY, null, raw(today, "variable", "forecast"), READ);
    expect(g.state === "ok" ? g.value.knowing.v : g.state).toBe(18);
  });
  it("過ぎた日の予報は無い（残っていない、S8）", () => {
    expect(forecastMax(S, "2026-12-16", TODAY, null, raw(dayRow("2026-12-16", "actual", 17.5)), READ)).toEqual({ state: "none", why: "pastForecast" });
  });
});

describe("X1 T と 1〜T 時の最高（3 章、D1・D2・D9）", () => {
  it("T は時計で決める：15:00:00 は 15、14:59:59 は 14、0:30 は 0（日本時間）", () => {
    expect([tOf(Date.parse("2026-12-17T15:00:00+09:00")), tOf(Date.parse("2026-12-17T14:59:59+09:00")), tOf(Date.parse("2026-12-17T00:30:00+09:00"))]).toEqual([15, 14, 0]);
  });
  it("頼んでいないのに比べようとしたら断る（頼み忘れを、無い・読み込み中と読まない）", () => {
    expect(upToTMax(S, "2026-12-16", TODAY, 15, hoursOf([], { requested: false, state: "empty", coming: true }), null, READ)).toEqual({ state: "refused", why: "notAsked" });
  });
  it("0 時台は T が無いので、無い", () => {
    expect(upToTMax(S, "2026-12-16", TODAY, 0, hoursOf([]), null, READ).state).toBe("none");
  });
  it("過ぎた日：1〜T 時が全部そろえば、毎正時の最大", () => {
    const rows = Array.from({ length: 24 }, (_, i) => hr("2026-12-16", i + 1, "actual", i + 1 === 14 ? 17.0 : i + 1 === 20 ? 19.0 : 10));
    const g = upToTMax(S, "2026-12-16", TODAY, 15, hoursOf(rows), null, READ);
    expect(g.state === "ok" ? [g.value.knowing.v, g.value.meaning.T, g.value.basis.hours?.length] : g).toEqual([17, 15, 15]);
  });
  it("過ぎた日：1 時刻でも欠けたら、その側は無い（欠けた時刻を外して作らない）", () => {
    const rows = Array.from({ length: 24 }, (_, i) => hr("2026-12-16", i + 1, "actual", i + 1 === 10 ? null : 12));
    expect(upToTMax(S, "2026-12-16", TODAY, 15, hoursOf(rows), null, READ)).toEqual({ state: "none", why: "hoursMissing", hours: { absent: [10] } });
  });
  // 資料不足（]）の時刻（rd-26、#1140 の記録して保留）。期待値は手で書いた：8 時だけ 21.0 で資料不足、9 時は 13.0 で準正常、ほかは 12。
  const qr = (n: number, temp: number | null, quality: string) => ({ ...hr("2026-12-16", n, "actual", temp), quality: { temp: quality } }) as unknown as WeatherRow;
  const thinRows = Array.from({ length: 24 }, (_, i) => (i + 1 === 8 ? qr(8, 21.0, "insufficient") : i + 1 === 9 ? qr(9, 13.0, "partial") : hr("2026-12-16", i + 1, "actual", 12)));
  const said = (g: ReturnType<typeof upToTMax>) => (g.state === "ok" ? String(g.value.knowing.v) : `${g.state}:${g.why}:${JSON.stringify(g.hours)}`);
  it("過ぎた日：資料不足の時刻は在るとしない（8 時の 21.0 を最大に使わない）", () => {
    expect(said(upToTMax(S, "2026-12-16", TODAY, 15, hoursOf(thinRows), null, READ))).toBe('none:hoursMissing:{"thin":[8]}');
  });
  it("過ぎた日：資料不足と値の無い時刻は、わけを分けて言う", () => {
    const both = thinRows.map((r) => (r.n === 3 ? hr("2026-12-16", 3, "actual", null) : r));
    expect(said(upToTMax(S, "2026-12-16", TODAY, 15, hoursOf(both), null, READ))).toBe('none:hoursMissing:{"absent":[3],"thin":[8]}');
  });
  it("過ぎた日：資料不足が T より後なら作れる。準正常（)）の時刻は使う（日の最高と同じ）", () => {
    expect(said(upToTMax(S, "2026-12-16", TODAY, 7, hoursOf(thinRows), null, READ))).toBe("12");
    const no8 = thinRows.map((r) => (r.n === 8 ? hr("2026-12-16", 8, "actual", 12) : r));
    expect(said(upToTMax(S, "2026-12-16", TODAY, 15, hoursOf(no8), null, READ))).toBe("13");
  });
  it("今日：観測の行の気温が資料不足なら、その時刻は無い（在るとしない）", () => {
    const ins = { ...hr(TODAY, 3, "actual", 9), quality: { temp: "insufficient" } } as unknown as WeatherRow;
    expect(todayHourState([ins], TODAY, 3, null)).toBe("none");
  });
  it("今日：T 時の観測がまだ予報の行なら、まだ", () => {
    const rows = [...Array.from({ length: 14 }, (_, i) => hr(TODAY, i + 1, "actual", 12)), hr(TODAY, 15, "forecast", 15)];
    expect(upToTMax(S, TODAY, TODAY, 15, hoursOf(rows), Date.parse("2026-12-17T15:05:00+09:00"), READ)).toEqual({ state: "wait", why: "hoursLate", hours: { late: [15] } });
  });
});

describe("X1 今日の時刻ごとの在る・まだ・無い（D1）", () => {
  const base = Array.from({ length: 14 }, (_, i) => hr(TODAY, i + 1, "actual", 12));
  it("観測の行で気温あり → 在る、観測の行で気温が欠け → 無い、予報の行 → まだ", () => {
    expect(todayHourState([hr(TODAY, 3, "actual", 9)], TODAY, 3, null)).toBe("here");
    expect(todayHourState([hr(TODAY, 3, "actual", null)], TODAY, 3, null)).toBe("none");
    expect(todayHourState([hr(TODAY, 3, "forecast", 9)], TODAY, 3, null)).toBe("wait");
  });
  it("あとの時刻の観測がもう在るのに、その時刻だけ予報の行 → 無い（抜けた）", () => {
    const rows = base.map((r) => (r.n === 10 ? hr(TODAY, 10, "forecast", 13) : r));
    expect(todayHourState(rows, TODAY, 10, null)).toBe("none");
  });
  it("今日の観測の取り直しが、その時刻から 1 時間過ぎて成功しても予報の行のまま → 無い。1 時間たたないうちは、まだ", () => {
    const rows = [...base, hr(TODAY, 15, "forecast", 15)];
    expect(todayHourState(rows, TODAY, 15, Date.parse("2026-12-17T16:00:00+09:00"))).toBe("none");
    expect(todayHourState(rows, TODAY, 15, Date.parse("2026-12-17T15:59:00+09:00"))).toBe("wait");
  });
  it("時間の行がまだ来ていない：来るなら、まだ。来ないと分かったら、無い", () => {
    expect(upToTMax(S, TODAY, TODAY, 15, hoursOf([], { state: "empty", coming: true }), null, READ).state).toBe("wait");
    expect(upToTMax(S, TODAY, TODAY, 15, hoursOf([], { state: "empty", coming: false }), null, READ).state).toBe("none");
  });
  it("無いが 1 つでもあれば、まだがあっても無い", () => {
    const rows = [...base.map((r) => (r.n === 3 ? hr(TODAY, 3, "actual", null) : r)), hr(TODAY, 15, "forecast", 15)];
    expect(upToTMax(S, TODAY, TODAY, 15, hoursOf(rows), null, READ)).toEqual({ state: "none", why: "hoursMissing", hours: { absent: [3] } });
  });
});
