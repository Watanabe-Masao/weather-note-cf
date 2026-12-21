// 見出しの下の暦の 1 行と暦のカレンダーのます（src/koyomi/koyomiNow.ts、12/21）。
import { describe, expect, it } from "vitest";
import { koyomiNow, koyomiYear, termsOfYear } from "../src/koyomi/koyomiNow";

describe("今の節気（koyomiNow）", () => {
  it("節気の日は onDay、前の日は前の節気（2026 年の冬至は暦要項で 12/22）", () => {
    const a = koyomiNow("2026-12-21");
    const b = koyomiNow("2026-12-22");
    expect(a.kind === "ok" && [a.term.ja, a.onDay, a.next?.ja, a.season.part]).toEqual(["大雪", false, "冬至", "仲冬"]);
    expect(b.kind === "ok" && [b.term.ja, b.onDay, b.next?.date]).toEqual(["冬至", true, "2027-01-05"]);
  });
  it("年の初めは前の年の冬至から続く", () => {
    const n = koyomiNow("2027-01-02");
    expect(n.kind === "ok" && [n.term.ja, n.term.date, n.next?.ja]).toEqual(["冬至", "2026-12-22", "小寒"]);
  });
});

describe("暦のカレンダーのます", () => {
  it("暦の季節は四立の日から切り替わり、2026 年に食い違う日は 101 日（12/19 の見本と同じ）", () => {
    const days = koyomiYear(2026)!.flat();
    expect(days).toHaveLength(365);
    expect(days.find((d) => d.date === "2026-02-03")!.koyomi).toBe("冬");
    expect(days.find((d) => d.date === "2026-02-04")!.koyomi).toBe("春");
    expect(days.filter((d) => d.koyomi !== d.meteo)).toHaveLength(101);
    expect(days.filter((d) => d.term)).toHaveLength(24);
  });
  it("表の無い年は出さない（計算の年は 0 時の近くで日付が決まらないことがある）", () => {
    expect(koyomiYear(2030)).toBeNull();
    expect(termsOfYear(2030)).toBeNull();
  });
});
