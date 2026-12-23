// 雲で見えにくい（2026-11-20 渡辺さん「雲の多い時間に、月を「雲で見えにくい」と出す」）。
import { describe, expect, it } from "vitest";
import { hoursWeather } from "../../shared/dayWeather";
import { skyHidden, skyVerdict } from "../../shared/skyHidden";
import { weatherOf } from "../../shared/ids/weather";
import { hidesSky as hidesSkyId } from "../../shared/ids/skyKind";
const hidesSky = (t: string | null) => hidesSkyId(weatherOf(t));
import type { WeatherRow } from "../../shared/types";

const hour = (n: number, over: Partial<WeatherRow> = {}): WeatherRow => ({ date: "2026-11-11", n, type: "actual", provider: "JMA", raw: {}, quality: {}, ...over }) as WeatherRow;

describe("sky hidden by clouds", () => {
  it("曇り・霧・雨・雪・雷で晴れの入らない天気だけ", () => {
    for (const t of ["曇", "くもり", "曇一時雨", "雨", "霧", "雪", "雷"]) expect(hidesSky(t), t).toBe(true);
    for (const t of ["晴", "晴れ", "曇時々晴", "晴時々曇"]) expect(hidesSky(t), String(t)).toBe(false);
    for (const t of [null, "", "竜巻"]) expect(hidesSky(t), String(t)).toBeNull(); // 分からない（見えるとは言わない）
  });

  it("その時間の天気の文、無ければ前後2時間の天気から。分からなければ null", () => {
    // 21時台（n=22）：文が無く、雨も無い夜。前後2時間にも無ければ分からない。
    expect(skyHidden([hour(22, { rain: 0 })], 22, "47893")).toBeNull();
    expect(skyHidden([hour(22, { weather: "くもり" })], 22, "47893")).toEqual({ hidden: true, text: "曇り", hour: 22 });
    expect(skyHidden([hour(22, { rain: 0 }), hour(21, { weather: "晴れ" })], 22, "47893")).toEqual({ hidden: false, text: "晴れ", hour: 21 });
    expect(skyHidden([hour(22, { rain: 2 })], 22, "47893")?.hidden).toBe(true); // 雨の記録
    // 文はあるが読めない時間：隠れるとも見えるとも言わない。帯の中に 1 時間でもあれば、帯の天気も分からない（読めた「晴れ」を言わない）。
    expect(skyHidden([hour(22, { weather: "竜巻" })], 22, "47893")).toEqual({ hidden: null, text: "竜巻", hour: 22 });
    expect(hoursWeather([hour(21, { weather: "晴れ" }), hour(22, { weather: "竜巻" })], [21, 22], "47893")).toMatchObject({ wx: null, text: "竜巻" });
    expect(hoursWeather([hour(21, { weather: "晴れ" }), hour(22, { weather: "雨または雪" })], [21, 22], "47893").text).toBe("雨か雪");
    // 見通しの一言：「よく見えそう」は、全部の時間が読めたときだけ
    const say = (...h: (boolean | null)[]) => skyVerdict(h.map((hidden) => ({ hidden })));
    expect([say(false, false), say(true, true), say(true, false), say(false, null), say(true, null), say(null)]).toEqual(["よく見えそう", "雲で見えにくいかも", "雲の切れ間から見えそう", "天気の分からない時間あり", "天気の分からない時間あり", "天気の分からない時間あり"]);
    // 3時間離れた天気は借りない。
    expect(skyHidden([hour(22, { rain: 0 }), hour(19, { weather: "くもり" })], 22, "47893")).toBeNull();
  });
});
