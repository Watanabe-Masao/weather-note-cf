// 測り方の変わり目の事実と疑問値の印（2026-12-03 渡辺さん：画面は変えず、内部で分かるように）。
import { describe, expect, it } from "vitest";
import { anemometerHeightOn, changesBetween, changesOf, comparable, isDoubtful } from "../shared/availability";
import { parseTable } from "../worker/src/jma-tables";
import { fixture } from "./fixture";

describe("測り方の変わり目（shared/availability.ts）", () => {
  it("どの変わり目にも、何が変わったかと出典がある", () => {
    for (const f of ["wind", "windMax", "gust", "direction", "sun", "max", "min", "weather", "visibility", "temp"])
      for (const c of changesOf(f)) {
        expect(c.what.length, f).toBeGreaterThan(0);
        expect(c.source.length, f).toBeGreaterThan(0);
        expect(!c.to || c.to >= c.from, f).toBe(true);
      }
  });

  it("2023-03-02 の風の移設をまたぐ比べ方を見つける（向きは問わない）", () => {
    const hit = (a: string, b: string) => changesBetween("wind", a, b).some((c) => c.statCut && c.from === "2023-03-02");
    expect(hit("2022-08-01", "2024-08-01")).toBe(true);
    expect(hit("2024-08-01", "2022-08-01")).toBe(true);
    expect(hit("2023-03-01", "2023-03-02")).toBe(true);
    expect(hit("2023-03-02", "2025-08-01")).toBe(false);
    expect(hit("2021-08-01", "2022-08-01")).toBe(false);
    expect(changesBetween("wind", "2022-08-01", null)).toEqual([]);
  });

  it("時期が幅でしか分からない変わり目は、幅にかかれば入る", () => {
    const sun = (a: string, b: string) => changesBetween("sun", a, b).filter((c) => c.from === "1986-01-01").length;
    expect(sun("1980-01-01", "1995-01-01")).toBe(1);
    expect(sun("1988-06-01", "1995-01-01")).toBe(1); // 片方が幅の中：またいだかもしれない
    expect(sun("1991-01-01", "1995-01-01")).toBe(0);
  });

  it("地点の変わり目（1977 年の移転、未確認）はどの項目にも入る", () => {
    expect(changesBetween("temp", "1977-01-10", "1977-06-01").map((c) => c.confirmed)).toEqual([false]);
    expect(changesBetween("rain", "1980-01-01", "1990-01-01")).toEqual([]);
  });

  it("風向風速計の高さ：2023-03-02 から 58.8 m、その前は 15.5 m（いつからかは未確認）", () => {
    expect(anemometerHeightOn("2023-03-02")).toEqual({ height: 58.8, certain: true });
    expect(anemometerHeightOn("2025-07-01")).toEqual({ height: 58.8, certain: true });
    expect(anemometerHeightOn("2023-03-01")).toEqual({ height: 15.5, certain: false });
    expect(anemometerHeightOn("2020-07-01")).toEqual({ height: 15.5, certain: false });
  });

  it("画面の「比べられない」は変えない：風・日照は移設をまたいでも comparable のまま", () => {
    expect(comparable("wind", "2022-08-01", "2024-08-01")).toBe(true);
    expect(comparable("sun", "2022-08-01", "2024-08-01")).toBe(true);
    expect(comparable("weather", "2019-08-01", "2021-08-01")).toBe(false); // もとからの区間はそのまま
  });
});

describe("疑問値の印（#、案A：印だけ）", () => {
  const withMark = fixture("daily.html").replace('<td class="data_0_0">15.6</td>', '<td class="data_0_0">15.6 #</td>');
  const day1 = parseTable(withMark).find((r) => r.n === 1)!;
  const plain = parseTable(fixture("daily.html")).find((r) => r.n === 1)!;

  it("気象庁の表の「#」は元の文字に残り、isDoubtful で分かる", () => {
    expect(day1.raw.temp).toBe("15.6#");
    expect(isDoubtful(day1, "temp")).toBe(true);
    expect(isDoubtful(plain, "temp")).toBe(false);
    expect(isDoubtful(day1, "rain")).toBe(false);
    expect(isDoubtful(null, "temp")).toBe(false);
  });

  it("計算に使う値と品質の印は今のまま（印が無いときと同じ）", () => {
    expect(day1.temp).toBe(plain.temp);
    expect(day1.quality.temp).toBe(plain.quality.temp);
  });
});
