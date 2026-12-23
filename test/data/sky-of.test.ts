// The weather picture chosen from the JMA text (#171: rain with sunny spells gets its own picture).
import { describe, expect, it } from "vitest";
import { skyKindOf as skyKindOfId } from "../../shared/ids/skyKind";
import { anyWet, pictureOf, weatherGroupOf, weatherOf } from "../../shared/ids/weather";

const skyOf = (t: string | null) => { const w = weatherOf(t); return w ? pictureOf(w) : "none"; };
const skyKindOf = (t: string) => skyKindOfId(weatherOf(t));
const weatherGroup = (t: string) => weatherGroupOf(weatherOf(t));
const isWet = (t: string) => anyWet(weatherOf(t)!);

describe("skyOf", () => {
  it("rain with sunny spells: 晴 first with 雨, or 雨 first with 晴", () => {
    for (const t of ["晴時々雨", "晴一時雨", "晴れ時々雨", "雨時々晴", "雨後晴", "雨のち晴れ"]) expect(skyOf(t), t).toBe("sunRain");
  });
  it("the others stay as they were", () => {
    expect(skyOf("晴")).toBe("sun");
    expect(skyOf("晴後一時曇")).toBe("sunCloud");
    expect(skyOf("曇時々晴")).toBe("sunCloud");
    expect(skyOf("曇一時雨")).toBe("cloud");
    expect(skyOf("雨後曇")).toBe("rain");
    expect(skyOf("雨")).toBe("rain");
    expect(skyOf("晴時々雨、雷を伴う")).toBe("thunder");
    expect(skyOf("雪時々晴")).toBe("snow");
    expect(skyOf(null)).toBe("none");
  });

  it("自動観測の天気の言葉（12/2）：降水・ひょう・あられは雨、みぞれ・細氷は雪。霧雨は雨、もや・煙霧は今のまま（もやは曇り、煙霧は霧の絵）", () => {
    // 気象庁「天気欄と記事欄の記号の説明」の自動観測の列（高知は 2020-02-03 から自動）。
    const want: Record<string, string> = {
      降水: "rain",
      しゅう雨または止み間のある雨: "rain",
      ひょう: "rain",
      あられ: "rain",
      凍雨: "rain",
      着氷性の雨: "rain",
      霧雨: "rain",
      みぞれ: "snow",
      細氷: "snow",
      霧雪: "snow",
      しゅう雪または止み間のある雪: "snow",
      雷: "thunder",
      霧: "fog",
      もや: "cloud",
      煙霧: "fog", // 今のまま（「霧」の字で霧の絵）
      晴れ: "sun",
      曇: "cloud",
    };
    for (const [t, k] of Object.entries(want)) expect(skyOf(t), t).toBe(k);
  });
});

import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { WeatherIcon } from "../../src/ui/WeatherIcon";
import { ICON } from "../../src/design/tokens";

describe("WeatherIcon for rain with sunny spells", () => {
  it("by day the sun in its colour, the cloud and rain in rain's; by night the moon", () => {
    const day = renderToStaticMarkup(createElement(WeatherIcon, { wx: weatherOf("晴時々雨") }));
    expect(day).toContain('data-sky="sunRain"');
    expect(day).toContain(`stroke="${ICON.sun}"`);
    expect(day).toContain(`stroke="${ICON.rain}"`);
    const night = renderToStaticMarkup(createElement(WeatherIcon, { wx: weatherOf("晴時々雨"), night: true }));
    expect(night).toContain('data-sky="sunRain-night"');
    expect(night).toContain(`stroke="${ICON.moon}"`);
    expect(night).not.toContain(`stroke="${ICON.sun}"`);
  });
});

import { hoursWeather } from "../../shared/dayWeather";

describe("降るものの言葉を1か所で（shared/dayWeather.ts、12/2）", () => {
  it("1時間の天気の帯：降水・みぞれ・ひょうがあれば、その帯は降るものになる（曇りに負けない）", () => {
    const at = (n: number, weather: string) => ({ date: "2026-12-01", n, type: "actual", raw: {}, quality: {}, weather }) as never;
    expect(hoursWeather([at(1, "曇"), at(2, "曇"), at(3, "降水")], [1, 2, 3], "47893", 1).text).toBe("降水");
    expect(hoursWeather([at(1, "曇"), at(2, "みぞれ"), at(3, "曇")], [1, 2, 3], "47893", 1).text).toBe("みぞれ");
    expect(hoursWeather([at(1, "雨"), at(2, "みぞれ")], [1, 2], "47893", 1).text).toBe("みぞれ"); // 雪のなかまを先に
  });
  it("時間帯は悪いものを優先（重み：雷＞ひょう＞雪＞雨＞霧＞曇＞晴、12/3）", () => {
    const at = (n: number, weather: string) => ({ date: "2026-12-01", n, type: "actual", raw: {}, quality: {}, weather }) as never;
    const band = (...ws: string[]) => hoursWeather(ws.map((w, i) => at(i + 1, w)), ws.map((_, i) => i + 1), "47893", 1).text;
    expect(band("雨", "雨", "雷")).toBe("雷");
    expect(band("雪", "ひょう", "雪")).toBe("ひょう");
    expect(band("晴", "晴", "曇")).toBe("曇り"); // 多い方でなく、悪い方
    expect(band("曇", "霧", "曇")).toBe("霧");
    expect(band("晴", "快晴", "晴")).toBe("晴れ"); // 同じ重みなら多い方
    expect(band("雨", "しゅう雨")).toBe("雨"); // 同じ重み・同じ数なら早い方
  });
  it("空の絵・雨系の分け方も同じ決まり（霧雨は霧でなく雨）", () => {
    expect(skyKindOf("霧雨")).toBe("rain");
    expect(skyKindOf("霧雪")).toBe("snow");
    expect(skyKindOf("みぞれ")).toBe("snow");
    expect(skyKindOf("降水")).toBe("rain");
    expect(skyKindOf("霧")).toBe("fog");
    expect(weatherGroup("降水")).toBe("rain");
    expect(weatherGroup("みぞれ")).toBe("rain");
    expect(isWet("ひょう") && isWet("細氷") && isWet("雷")).toBe(true);
    expect(isWet("もや") || isWet("煙霧") || isWet("曇")).toBe(false);
  });
});
