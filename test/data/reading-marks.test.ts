// 空の読みもの：節と項目の印、節の扉の図が、記事のどの節・どの小見出しにもそろっていること。
// 図の数（年・角度・月・日付）は TOJI_FACTS から読む（図の中に数を直書きしない）ので、ここでは図の位置の読み方を照らす。
import { describe, expect, it } from "vitest";
import { fromNov1, HEADING_ICON, THEME_DOOR, THEME_ICON, themeIcon } from "../../src/reading/marks";
import { arcSeries } from "../../src/reading/playFigs";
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
