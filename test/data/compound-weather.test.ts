// 天気の合成の絵（2026-12-03 渡辺さん）：のち・時々・一時の分け方と、絵の出し方。
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { compoundOf as compoundOfId, weatherOf } from "../../shared/ids/weather";
import { CompoundWeatherIcon, COMPOUND_MIN_SIZE } from "../../src/ui/WeatherIcon";

const compoundOf = (t: string | null) => compoundOfId(weatherOf(t));
const segs = (t: string) => compoundOf(t).segs.map((s) => (s.sub ? `${s.main}+${s.sub}` : s.main)).join(" › ");

describe("言葉の分け方（compoundOf）", () => {
  it("のち・時々・一時（一時も時々と同じ扱い）", () => {
    expect(segs("晴")).toBe("sunny");
    expect(segs("曇後雨")).toBe("cloudy › rain");
    expect(segs("曇時々雨")).toBe("cloudy+rain");
    expect(segs("晴一時雨")).toBe("sunny+rain");
    expect(segs("曇時々雨後晴")).toBe("cloudy+rain › sunny");
    expect(segs("晴後曇一時雨")).toBe("sunny › cloudy+rain");
  });
  it("区切りの頭が時々・一時なら、主は前の区切りの空", () => {
    expect(segs("曇後時々雨")).toBe("cloudy › cloudy+rain");
    expect(segs("晴後一時雨")).toBe("sunny › sunny+rain");
  });
  it("従が2つなら悪い方（時々曇・一時雨 → 雨）", () => {
    expect(segs("晴時々曇一時雨")).toBe("sunny+rain");
  });
  it("4つ以上は 最初・間でいちばん悪いもの・最後", () => {
    const c = compoundOf("曇後雨後晴後曇");
    expect(segs("曇後雨後晴後曇")).toBe("cloudy › rain › cloudy");
    expect(c.omitted).toBe(true);
    expect(compoundOf("晴後曇後雨").omitted).toBe(false);
  });
  it("雷を伴う・大雨は印。本体に雷の絵があれば雷の印は付けない", () => {
    expect(compoundOf("雨後曇、雷を伴う")).toMatchObject({ thunder: true, heavy: false });
    expect(segs("雨後曇、雷を伴う")).toBe("rain › cloudy");
    expect(compoundOf("大雨後曇")).toMatchObject({ heavy: true });
    expect(compoundOf("曇時々雷雨").thunder).toBe(false);
  });
  it("予報の言葉（くもり・晴れ・止む・所により）", () => {
    expect(segs("くもり後雨")).toBe("cloudy › rain");
    expect(segs("晴れ時々くもり")).toBe("sunny+cloudy");
    expect(segs("雨時々止む")).toBe("rain");
    expect(segs("くもり 所により 雨")).toBe("cloudy");
    expect(compoundOf(null).segs).toEqual([]);
  });
});

describe("絵の出し方（CompoundWeatherIcon）", () => {
  const html = (text: string, size = 30) => renderToStaticMarkup(createElement(CompoundWeatherIcon, { wx: weatherOf(text), size }));
  it("区切りが1つで従も印も無ければ、今までの1つの絵", () => {
    expect(html("晴")).not.toContain("wx-compound");
    expect(html("晴")).toContain('data-sky="sun"');
  });
  it("のちは区切りの数だけ絵、時々は右上の従", () => {
    expect(html("曇後雨")).toContain('data-segs="2"');
    expect(html("曇時々雨")).toContain("wx-compound-sub");
    expect(html("晴時々雨")).not.toContain('data-sky="sunRain"'); // #171 の1枚の絵の代わりに、晴れ＋小さな雨
  });
  it(`小さい所（${COMPOUND_MIN_SIZE}px 未満）は1つの絵のまま`, () => {
    expect(html("曇後雨", 18)).not.toContain("wx-compound");
  });
  it("雷・大雨の印と、読み上げは画面の言葉（取得元に依らない）", () => {
    expect(html("雨後曇、雷を伴う")).toContain("wx-compound-bolt");
    expect(html("大雨後曇")).toContain("wx-compound-heavy");
    expect(html("曇時々雨後晴")).toContain('aria-label="曇り時々雨のち晴れ"');
  });
});
