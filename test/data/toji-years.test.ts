// 冬至の読みもの：読む日が替わって、見せる冬の年が替わっても、本文と図が組み上がること（src/reading/readingTerm.ts）。
// 確かめる対象：年の切り替え。想定する故障：次の冬になっても前の年の日時と図のまま・暦要項の無い年で読みものが開けなくなる・
// 計算の値が暦要項の出典を名乗る・図の年と本文の年が食い違う。見つけ方：読む日を止めて、記事と図の部品を読み込み直す。
// toji-facts の試験（2026 年の冬に止めて数を照らす）とは、年を動かす所が違う。
import { afterEach, describe, expect, it, vi } from "vitest";

async function at(today: string, utc = `${today}T03:00:00Z`) {
  vi.setSystemTime(new Date(utc));
  vi.resetModules();
  const { TOJI, TOJI_FACTS, sentencesOf } = await import("../../src/reading/toji");
  const { arcSeries, seasonDays } = await import("../../src/reading/playFigs");
  const all = sentencesOf(TOJI);
  const hi06 = all.find((x) => x.id === "hi-06");
  return { TOJI, F: TOJI_FACTS, hi06: hi06?.text.replace(/\s/g, ""), hi06Source: hi06?.support?.[0], arc: arcSeries(), days: seasonDays() };
}
afterEach(() => vi.useRealTimers());

describe("冬至の読みもの：見せる冬の年は、読む日で替わる", () => {
  it("2027 年 6 月までは 2026 年の冬、7 月からは 2027 年の冬（日時・出典・図の年がそろって替わる）", async () => {
    const a = await at("2027-06-30");
    expect(a.hi06).toBe("2026年の冬至は、12月22日の5時50分（日本時間）です。");
    expect([a.F.solstice.year, a.days[0], a.days.length]).toEqual([2026, "2026-11-01", 151]);
    const b = await at("2027-07-01");
    expect(b.hi06).toBe("2027年の冬至は、12月22日の11時42分（日本時間）です。");
    expect(b.TOJI.sources.find((x) => x.id === "N2")!.url).toBe("https://eco.mtk.nao.ac.jp/koyomi/yoko/2027/rekiyou272.html");
    // うるう年の冬：2/29 が入って 152 日。図の冬至の印は、その年の冬至の日。
    expect([b.F.solstice.year, b.days[0], b.days.length, b.days.includes("2028-02-29")]).toEqual([2027, "2027-11-01", 152, true]);
    expect(b.arc.days[b.arc.solstice]!.date).toBe("2027-12-22");
  });
  it("年の境目は日本時間の 7 月 1 日 0 時（UTC ではまだ 6 月 30 日の 15 時）", async () => {
    expect((await at("", "2027-06-30T14:59:00Z")).F.solstice.year).toBe(2026);
    expect((await at("", "2027-06-30T15:00:00Z")).F.solstice.year).toBe(2027);
  });
  it("暦要項がまだ無い冬（2028 年）は、計算と断って見せ、暦要項の出典は出ている年（2027）のまま。図は 2028 年の冬", async () => {
    const c = await at("2028-07-01");
    expect(c.hi06).toMatch(/^2028年の冬至は、アプリの計算では12月21日の\d+時\d+分ごろ（日本時間）です。$/);
    expect(c.hi06Source).toMatchObject({ id: "N12" });
    expect(c.TOJI.sources.find((x) => x.id === "N2")!.url).toContain("/yoko/2027/");
    expect(c.TOJI.sources.find((x) => x.id === "N12")!.name).toContain("このアプリの暦の表に、2028 年の暦要項は、まだ入っていません");
    expect([c.F.solstice.year, c.days[0], c.arc.days[c.arc.solstice]!.date]).toEqual([2028, "2028-11-01", "2028-12-21"]);
  });
});
