// 空の読みもの：節と項目の印、節の扉の図が、記事のどの節・どの小見出しにもそろっていること。
// 図の数（年・角度・月・日付）は TOJI_FACTS から読む（図の中に数を直書きしない）ので、ここでは図の位置の読み方を照らす。
import { describe, expect, it, vi } from "vitest";
// 図の位置の数は 2026 年の冬の物なので、読む日を止める（読みものは読む日から冬の年を選ぶ。src/reading/readingTerm.ts）。
vi.hoisted(() => vi.setSystemTime(new Date("2027-01-02T03:00:00Z")));
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { fromNov1, HEADING_ICON, THEME_DOOR, THEME_ICON, themeIcon, TurnsFigure } from "../../src/reading/marks";
import { arcSeries, seasonDays } from "../../src/reading/playFigs";
import { TOJI, TOJI_FACTS as F } from "../../src/reading/toji";

describe("空の読みもの：節と項目の印・扉の図", () => {
  it("どの節にも、印と扉の図と 1 行の言葉がある", () => {
    for (const s of TOJI.sections) {
      expect(THEME_ICON[s.theme], s.theme).toBeTruthy();
      expect(THEME_DOOR[s.theme]?.caption, s.theme).toBeTruthy();
    }
  });
  it("雪の結晶の印は冬の話だけ。公開中の冬至の印はどれも前のまま", () => {
    for (const s of TOJI.sections) expect(themeIcon(s.theme, TOJI.season), s.theme).toBe(THEME_ICON[s.theme]);
    for (const season of ["spring", "summer", "autumn"] as const) expect(themeIcon("季節", season), season).not.toBe(THEME_ICON.季節);
    expect(themeIcon("文化", "spring")).toBe(THEME_ICON.文化);
  });
  it("どの小見出しにも印があり、使われない印は無い（小見出しの字を変えたら印の鍵も変える）", () => {
    const heads = TOJI.sections.flatMap((s) => s.blocks.flatMap((b) => (b.k === "h3" ? [b.text] : [])));
    expect(heads.filter((h) => !HEADING_ICON[h])).toEqual([]);
    expect(Object.keys(HEADING_ICON).filter((k) => !heads.includes(k))).toEqual([]);
  });
  it("季節の扉の図：昼の谷（冬至）は寒さの谷（平年値の範囲）より前に描く", () => {
    expect(fromNov1("11-01")).toBe(0);
    expect(fromNov1("01-01")).toBe(61);
    const light = fromNov1(F.solstice.date.slice(5));
    expect(light).toBeLessThan(fromNov1(F.normals.bottom.from));
    expect(fromNov1(F.normals.bottom.from)).toBeLessThan(fromNov1(F.normals.bottom.to));
  });
  // 確かめる対象：季節の扉のつまみが動く日の一覧。想定する故障：日数を直に書き、終わりが 4 月 1 日にはみ出す・うるう年の冬に 3 月 31 日へ届かない。
  it("季節の扉のつまみは 11 月 1 日から 3 月 31 日まで（うるう年の冬は 2 月 29 日が入って 152 日）", () => {
    const a = seasonDays(2026), b = seasonDays(2027);
    expect([a[0], a.at(-1), a.length]).toEqual(["2026-11-01", "2027-03-31", 151]);
    expect([b[0], b.at(-1), b.length]).toEqual(["2027-11-01", "2028-03-31", 152]);
    expect(b).toContain("2028-02-29");
    expect(a.filter((d) => d.endsWith("-01")).map((d) => a.indexOf(d))).toEqual([0, 30, 61, 92, 120]);
    expect(seasonDays().at(-1)!.slice(5)).toBe("03-31");
  });
  // 確かめる対象：「四つの時期」の図が、折り返しの帯を 1 本ずつ描くこと。想定する故障：帯を南と北の 2 本に戻し、あいだの地点の日が空いて見える（TOJI_FACTS の値の試験だけでは見つからない）。
  it("四つの時期の図：折り返しの帯は夕方と朝で 1 本ずつ、端は全地点の計算の日（setTurn.all・riseTurn.all）", () => {
    const html = renderToStaticMarkup(createElement(TurnsFigure));
    const d = (cls: string) => [...html.matchAll(new RegExp(`class="${cls}" d="M([\\d.]+) `, "g"))].map((m) => +m[1]!);
    const x = (md: string) => 14 + ((fromNov1(md) - 14) * 312) / 92 + 4; // 帯の左の丸みの中心（X0 + 日数 × 1 日の幅 + 半径）
    expect(d("rd-dr-pill-key")).toEqual([+x(F.setTurn.all.from).toFixed(1)]);
    expect(d("rd-dr-pill-sub")).toEqual([+x(F.riseTurn.all.from).toFixed(1)]);
  });
  it("季節の扉の図：つまみの日付の一覧の中で、冬至は寒さの底の範囲より前", () => {
    const at = (mmdd: string) => seasonDays().findIndex((x) => x.slice(5) === mmdd);
    expect(at(F.solstice.date.slice(5))).toBeGreaterThan(0);
    expect(at(F.solstice.date.slice(5))).toBeLessThan(at(F.normals.bottom.from));
    expect(at(F.normals.bottom.from)).toBeLessThan(at(F.normals.bottom.to));
  });
  it("扉の 1 行は、こよみの角度を記事の定義から読む", () => {
    expect(THEME_DOOR["こよみ"].caption).toContain(`${F.eclipticDeg}°`);
  });
});

describe("触って動かす科学の扉の図（playFigs.arcSeries）", () => {
  it("図の夕方・朝の折り返しは本文の言葉の範囲（南〜北）に入り、夕方は冬至より前、朝は冬至より後", () => {
    const s = arcSeries();
    const md = (i: number) => s.days[i]!.date.slice(5);
    expect(s.solstice).toBeGreaterThan(0);
    expect(md(s.setTurn) >= F.setTurn.south.from && md(s.setTurn) <= F.setTurn.north.to, md(s.setTurn)).toBe(true);
    expect(md(s.riseTurn) >= F.riseTurn.north.from && md(s.riseTurn) <= F.riseTurn.south.to, md(s.riseTurn)).toBe(true);
    expect(s.setTurn).toBeLessThan(s.solstice);
    expect(s.riseTurn).toBeGreaterThan(s.solstice);
    // 昼の長さがいちばん短い日は冬至（前後 1 日の差は数秒なので、計算の日がずれても 1 日まで）。
    const lens = s.days.map((d) => d.set - d.rise);
    expect(Math.abs(lens.indexOf(Math.min(...lens)) - s.solstice)).toBeLessThanOrEqual(1);
  });
});
