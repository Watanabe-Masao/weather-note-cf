import { describe, expect, it } from "vitest";
import { breakBeforeTurns, dayWeatherWords, weatherWords } from "../shared/weatherWords";

describe("天気の言葉を読める形に（weatherWords、2026-12-06）", () => {
  it("後→のち、晴→晴れ、曇→曇り。時々・一時はそのまま", () => {
    expect(weatherWords("雨後曇")).toBe("雨のち曇り");
    expect(weatherWords("曇時々晴")).toBe("曇り時々晴れ");
    expect(weatherWords("晴一時雨")).toBe("晴れ一時雨");
    expect(weatherWords("晴")).toBe("晴れ");
    expect(weatherWords("曇")).toBe("曇り");
    expect(weatherWords("晴後一時曇")).toBe("晴れのち一時曇り");
  });

  it("「、」とその後もそのまま（言葉だけ直す）", () => {
    expect(weatherWords("曇一時雨、雷を伴う")).toBe("曇り一時雨、雷を伴う");
  });

  it("すでに晴れ・曇り・のちと書いてあるものは二重にしない", () => {
    expect(weatherWords("晴れのち曇り")).toBe("晴れのち曇り");
    expect(weatherWords("曇り時々晴れ")).toBe("曇り時々晴れ");
    expect(weatherWords("晴れ後曇")).toBe("晴れのち曇り");
    expect(weatherWords(weatherWords("雨後曇"))).toBe("雨のち曇り");
  });

  it("予報の日の「くもり」も「曇り」にそろえる（12/7 渡辺さん）", () => {
    expect(weatherWords("くもり時々雨")).toBe("曇り時々雨");
    expect(weatherWords("晴れ時々くもり")).toBe("晴れ時々曇り");
    expect(weatherWords("くもり後晴れ")).toBe("曇りのち晴れ");
    expect(weatherWords(weatherWords("くもり"))).toBe("曇り");
  });

  it("「午後」は残し、天気の順の「後」だけを「のち」に（12/7 渡辺さん：天気の番号 125「晴午後は雷雨」が「晴れ午のちは雷雨」になっていた）", () => {
    expect(weatherWords("晴午後は雷雨")).toBe("晴れ午後は雷雨");
    expect(weatherWords("雨後曇")).toBe("雨のち曇り");
    expect(weatherWords("朝の内雨後晴")).toBe("朝の内雨のち晴れ");
    expect(weatherWords(weatherWords("晴午後は雷雨"))).toBe("晴れ午後は雷雨");
  });

  it("知らない文字はそのまま。快晴は晴れにしない", () => {
    expect(weatherWords("雪")).toBe("雪");
    expect(weatherWords("みぞれ")).toBe("みぞれ");
    expect(weatherWords("快晴")).toBe("快晴");
  });

  it("天気が無いときは null", () => {
    expect(weatherWords(null)).toBeNull();
    expect(weatherWords(undefined)).toBeNull();
    expect(weatherWords("")).toBeNull();
    expect(weatherWords("  ")).toBeNull();
  });
});

describe("その日の天気の言葉（dayWeatherWords）", () => {
  it("推定は言葉の後に（推定）", () => {
    expect(dayWeatherWords({ text: "曇時々晴", estimated: true })).toBe("曇り時々晴れ（推定）");
    expect(dayWeatherWords({ text: "雨後曇", estimated: false })).toBe("雨のち曇り");
  });
  it("天気が無いときは何も出さない（「—」も出さない）", () => {
    expect(dayWeatherWords({ text: null, estimated: false })).toBeNull();
    expect(dayWeatherWords({ text: "", estimated: true })).toBeNull();
  });
});

describe("折り返してよい所（breakBeforeTurns）", () => {
  it("のち・時々・一時の前だけに幅のない空白", () => {
    expect(breakBeforeTurns("雨のち曇り時々晴れ")).toBe("雨​のち曇り​時々晴れ");
    expect(breakBeforeTurns("晴れ一時雨")).toBe("晴れ​一時雨");
    expect(breakBeforeTurns("曇り（推定）")).toBe("曇り（推定）");
  });
});
