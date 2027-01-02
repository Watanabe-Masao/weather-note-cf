// 見出しの下の暦の 1 行と暦のカレンダーのます（src/koyomi/koyomiNow.ts、12/21）。
import { describe, expect, it } from "vitest";
import { koyomiNow, koyomiYear, meteoSeasonEnd, seasonStarts, termsOfYear } from "../src/koyomi/koyomiNow";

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

describe("四季の始まりの比べ（seasonStarts）と気象の季節の終わり", () => {
  it("2026 年は暦が 25・27・25・24 日早い（渡辺さんの 12/21 の表と同じ）", () => {
    expect(seasonStarts(2026)!.map((x) => [x.season, x.koyomi, x.meteo, x.ahead])).toEqual([
      ["春", "2026-02-04", "2026-03-01", 25],
      ["夏", "2026-05-05", "2026-06-01", 27],
      ["秋", "2026-08-07", "2026-09-01", 25],
      ["冬", "2026-11-07", "2026-12-01", 24],
    ]);
  });
  it("気象の季節の終わり：冬は年をまたぎ、うるう年の 2 月も", () => {
    expect(meteoSeasonEnd("2026-02-08")).toBe("2026-02-28");
    expect(meteoSeasonEnd("2026-12-21")).toBe("2027-02-28");
    expect(meteoSeasonEnd("2027-12-01")).toBe("2028-02-29");
    expect(meteoSeasonEnd("2026-05-10")).toBe("2026-05-31");
  });
});

describe("暦のカレンダーのます", () => {
  it("暦の季節は四立の日から切り替わり、2026 年に暦が先に次の季節へ進んでいる日は 101 日（12/19 の見本と同じ）", () => {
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

describe("七十二候と今日の問い（暦のページの輪、docs/koyomi.md）", async () => {
  const { kouOf, KOU } = await import("../src/koyomi/kou");
  const { koyomiAskOf } = await import("../src/koyomi/koyomiAsk");
  const { seasonStarts: starts, CALENDAR_YEARS: years } = await import("../src/koyomi/koyomiNow");
  it("候は 72、節気の日は初候（暦要項の節気の日と同じ日に替わる）", () => {
    expect(Object.values(KOU).flat()).toHaveLength(72);
    expect(kouOf("2026-12-21")).toMatchObject({ term: "大雪", part: "末候", name: "鱖魚群" });
    expect(kouOf("2026-12-22")).toMatchObject({ term: "冬至", part: "初候", name: "乃東生" });
    expect(kouOf("2027-01-05")).toMatchObject({ term: "小寒", part: "初候" }); // 小寒 17:23 の日
    expect(kouOf("2026-02-04")).toMatchObject({ term: "立春", part: "初候", name: "東風解凍" });
  });
  it("表のある年は、どの節気の日も候の節気と同じ名前", () => {
    for (const y of years) for (const t of termsOfYear(y) ?? []) expect(kouOf(t.date).term, t.date).toBe(t.ja);
  });
  it("早さの答え「3〜4 週間」：表のある年はどれも 21〜28 日", () => {
    for (const y of years) for (const s of starts(y) ?? []) expect(s.ahead).toBeGreaterThanOrEqual(21), expect(s.ahead).toBeLessThanOrEqual(28);
  });
  it("問い：表のある年は節気ごと。表の無い年は、冬至のあと日の出がまだ遅くなる間だけ「向き」の問い、ほかは速さの問い", () => {
    expect(koyomiAskOf("2026-12-10", "47893", "高知")).toMatchObject({ kind: "sekki", date: "2026-12-05" }); // 大雪
    expect(koyomiAskOf("2026-12-01", "47893", "高知")).toMatchObject({ kind: "sekki", basis: "words" }); // 小雪
    expect(koyomiAskOf("2026-03-10", "47893", "高知").kind).toBe("speed"); // 啓蟄
    // 至点の節気の間は、節気ごとの問い（test/koyomi-ask8.test.ts）
    expect(koyomiAskOf("2026-06-25", "47893", "高知")).toMatchObject({ kind: "sekki", basis: "pair" });
    expect(koyomiAskOf("2026-12-22", "47893", "高知")).toMatchObject({ kind: "sekki", date: "2027-01-08" });
    for (let i = 0; i < 365; i++) {
      const d = new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10);
      const a = koyomiAskOf(d, "47893", "高知");
      expect(a.kind, d).not.toBe("turn");
    }
    // 表の無い 2028 年：高知の日の出がいちばん遅い 1/8 ごろまでは「向き」、過ぎたら速さ
    const t = koyomiAskOf("2028-01-05", "47893", "高知");
    expect(t).toMatchObject({ kind: "turn", basis: "rise" });
    expect(t.date).toMatch(/^2028-01-0[789]$/);
    expect(t.a).toContain(`高知で日の出がいちばん遅くなるのは 1/${Number(t.date!.slice(8))} ごろ`);
    expect(koyomiAskOf(t.date!, "47893", "高知").kind).toBe("turn");
    for (const d of ["2028-01-10", "2028-01-25", "2028-06-10", "2028-12-10"]) expect(koyomiAskOf(d, "47893", "高知").kind, d).toBe("speed");
  });
});
