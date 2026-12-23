// 天気の id（shared/ids/weather.ts）：取得元の番号・文が、残らず id になり、id にする前と同じ絵・同じ分け方になる。
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { AMEDAS_WEATHER } from "../../shared/amedasWeather";
import { skyKindOf } from "../../shared/ids/skyKind";
import { anyWet, compoundOf, pictureOf, plainWeather, SKY_IDS, skyName, type SkyId, weatherBadness, weatherGroupOf, weatherOf } from "../../shared/ids/weather";
import { hidesSky } from "../../shared/ids/skyKind";
import { WEATHER_CODES } from "../../shared/weatherCode";
import { WMO_CODES, wmoText } from "../../shared/wmoWeather";

type Before = [text: string, pic: string, kind: string | null, group: string | null, hides: boolean, bad: number, compound: string];
const { rows, historyNames, threeHours } = JSON.parse(readFileSync(new URL("./weather-before.json", import.meta.url), "utf8")) as { rows: Before[]; historyNames: [string, string][]; threeHours: [string, string][] };

const idOf = (t: string) => weatherOf(t)?.id ?? null;
/** 前の合成の絵（言葉）を id に直して並べる。1 つの空でない言葉（前は区切れずに 1 つの空と読んだ）は「」のまま。 */
const segId = (s: string) => s.replace(/^[^ ]*/, (b) => b.split(">").map((g) => g.split("/").map((x) => (SKY_IDS.includes(idOf(x) as SkyId) ? idOf(x) : `「${x}」`)).join("/")).join(">"));
const answers = (t: string) => {
  const w = weatherOf(t)!;
  const c = compoundOf(w);
  const compound = c.segs.map((s) => (s.sub ? `${s.main}/${s.sub}` : s.main)).join(">") + (c.omitted ? " 省" : "") + (c.thunder ? " 雷" : "") + (c.heavy ? " 大" : "");
  return { 絵: pictureOf(w), 空: skyKindOf(w), 系: weatherGroupOf(w), 隠: hidesSky(w), 悪: weatherBadness(w), 合成: compound };
};

describe("取得元の書き方 → 天気の id", () => {
  it("取得元の番号の表と、気象庁の表に実際に出た文が、全部 id になる（読めない文が無い）", () => {
    const texts = [...Object.values(WEATHER_CODES).map((c) => c[3]), ...[...WMO_CODES].map((c) => wmoText(c)!), ...Object.values(AMEDAS_WEATHER), ...[...rows, ...historyNames, ...threeHours].map((r) => r[0])];
    expect(texts.length).toBeGreaterThan(800);
    expect(texts.filter((t) => !weatherOf(t))).toEqual([]);
  });

  it("同じ天気は、取得元の書き方が違っても同じ id と同じ言葉", () => {
    for (const [same, id, words] of [
      [["晴", "晴れ"], "sunny", "晴れ"],
      [["曇", "曇り", "くもり"], "cloudy", "曇り"],
      [["曇後雨", "くもりのち雨", "曇り のち 雨"], "cloudy>rain", "曇りのち雨"],
      [["雨で雷を伴う", "雨、雷を伴う"], "rain+thunder", "雨、雷を伴う"],
      [["曇一時雨後晴、雷を伴う"], "cloudy^rain>sunny+thunder", "曇り一時雨のち晴れ、雷を伴う"],
      [["曇後時々雨"], "cloudy>cloudy~rain", "曇りのち時々雨"],
      [["雷", "雷電", "雷鳴"], "thunder", "雷"],
      [["雨か雪", "雨または雪"], "rainOrSnow", "雨か雪"],
      [["雨、雷を伴う", "雨、雷鳴を伴う"], "rain+thunder", "雨、雷を伴う"],
      [["暴風雨", "雨で暴風を伴う", "雨、暴風を伴う"], "rainstorm", "暴風雨"],
    ] as const)
      for (const t of same) expect(weatherOf(t), t).toMatchObject({ id, words });
  });

  it("id に入らない時刻・場所の言い方は、画面の言葉に残す", () => {
    expect(weatherOf("曇昼頃から雨")).toMatchObject({ id: "cloudy>rain", words: "曇り昼頃から雨" });
    expect(weatherOf("雨時々止む")).toMatchObject({ id: "rain", words: "雨時々止む" });
    expect(weatherOf("雪、大風・雷を伴う")).toMatchObject({ id: "snow+thunder", words: "雪、大風・雷を伴う" });
    expect(weatherOf("晴午後は雷雨")).toMatchObject({ id: "sunny>thunderRain", words: "晴れ午後は雷雨" });
    expect(weatherOf("雨一時強く降る")).toMatchObject({ id: "rain+strongRain", words: "雨一時強く降る" }); // 強い雨は大雨とは別の言葉
  });

  it("場所の言い方（山沿い・海上海岸・所により）は、時間の「一時」にしない。言葉にだけ残す", () => {
    expect(weatherOf("晴山沿い雷雨")).toMatchObject({ id: "sunny", words: "晴れ山沿い雷雨" });
    expect(weatherOf("晴山沿い雪")).toMatchObject({ id: "sunny", words: "晴れ山沿い雪" });
    expect(weatherOf("曇海上海岸は霧か霧雨")).toMatchObject({ id: "cloudy", words: "曇り海上海岸は霧か霧雨" });
    expect(weatherOf("雨　時々　くもり　所により　雷　を伴う")?.id).toBe("rain~cloudy");
    // 気象庁の番号の表の絵（昼）と同じ種類
    expect(["123", "124", "231"].map((c) => WEATHER_CODES[c]![0])).toEqual(["100.svg", "100.svg", "200.svg"]);
  });

  it("知らない言葉が 1 つでもあれば「分からない」（推測しない）。空・文でないものも同じ", () => {
    for (const t of ["竜巻", "曇時々竜巻", "曇、竜巻を伴う", "雨、雷・竜巻を伴う", "晴後", "後晴", "", "  ", null, undefined, 3, "番号 999", "×", "///"]) expect(weatherOf(t), String(t)).toBeNull();
  });

  it("画面の言葉をもう一度読んでも同じ id（言葉と id が行き来できる）", () => {
    const off = rows.map((r) => weatherOf(r[0])!).filter((w) => weatherOf(w.words)?.id !== w.id);
    expect(off.map((w) => w.words)).toEqual([]);
    for (const id of SKY_IDS) expect(idOf(skyName(id)), id).toBe(id);
  });

  it("天気の絵の種類（8 つ）は、どれも id から出せる", () => {
    expect(new Set(rows.map((r) => pictureOf(weatherOf(r[0])!))).size).toBe(8);
    const plain = (id: SkyId) => pictureOf(plainWeather(id));
    expect(SKY_IDS.map((id) => `${id} ${plain(id)}`)).toMatchInlineSnapshot(`
      [
        "clear sun",
        "sunny sun",
        "thin cloud",
        "cloudy cloud",
        "mist cloud",
        "haze fog",
        "dustHaze fog",
        "dustStorm fog",
        "fog fog",
        "drizzle rain",
        "freezingDrizzle rain",
        "fogOrDrizzle rain",
        "shower rain",
        "showerOrBreaks rain",
        "rain rain",
        "strongRain rain",
        "heavyRain rain",
        "rainstorm rain",
        "freezingRain rain",
        "icePellets rain",
        "precip rain",
        "graupel rain",
        "hail rain",
        "rainOrSnow snow",
        "snowOrRain snow",
        "drizzleOrSnowGrains snow",
        "sleet snow",
        "snowShower snow",
        "snowShowerOrBreaks snow",
        "snow snow",
        "heavySnow snow",
        "snowstorm snow",
        "galeSnow snow",
        "blowingSnow snow",
        "highDriftingSnow snow",
        "snowGrains snow",
        "iceCrystals snow",
        "thunderRain thunder",
        "rainOrThunder thunder",
        "thunder thunder",
      ]
    `);
    expect(SKY_IDS.filter((id) => anyWet(plainWeather(id))).every((id) => ["rain", "snow", "thunder"].includes(plain(id)))).toBe(true);
  });
});

describe("id にする前と同じ答え", () => {
  it("予報の移り変わりの絵：違うのは、並べた名前だけ（前は「のち」で区切れず、文の全体を 1 つの空と読んでいた）", () => {
    expect(threeHours.map(([t, pic]) => [t, pictureOf(weatherOf(t)!), pic]).filter(([, now, old]) => now !== old)).toEqual([]);
    expect(historyNames.length).toBe(Object.keys(WEATHER_CODES).length);
    expect(Object.fromEntries(historyNames.map(([t, pic]) => [t, `${pic}→${pictureOf(weatherOf(t)!)}`]).filter(([, d]) => d!.split("→")[0] !== d!.split("→")[1]))).toMatchInlineSnapshot(`
      {
        "晴れのち雨か雪": "snow→sunRain",
        "晴れのち雪": "snow→sun",
        "晴れのち雪か雨": "snow→sunRain",
        "晴れ山沿い雪": "snow→sun",
        "晴れ山沿い雷雨": "thunder→sun",
        "晴れ明け方霧": "fog→sun",
        "曇りのち雨": "rain→cloud",
        "曇りのち雨か雪": "snow→cloud",
        "曇りのち雪": "snow→cloud",
        "曇りのち雪か雨": "snow→cloud",
        "曇り夕方から雨": "rain→cloud",
        "曇り夕方から雪": "snow→cloud",
        "曇り夜は雨": "rain→cloud",
        "曇り夜は雪": "snow→cloud",
        "曇り昼頃から雨": "rain→cloud",
        "曇り昼頃から雪": "snow→cloud",
        "曇り海上海岸は霧か霧雨": "rain→cloud",
        "雨のち雪": "snow→rain",
        "雨夕方から雪": "snow→rain",
        "雨夜は雪": "snow→rain",
      }
    `);
  });

  it("違うのは、並べた文だけ（わけは下の見出し）", () => {
    const diffs: Record<string, string> = {};
    for (const [t, pic, kind, group, hides, bad, compound] of rows) {
      const old = { 絵: pic, 空: kind, 系: group, 隠: hides, 悪: bad, 合成: segId(compound) } as Record<string, unknown>;
      const now = answers(t) as Record<string, unknown>;
      const d = Object.keys(old).filter((k) => old[k] !== now[k]);
      if (d.length) diffs[t] = d.map((k) => `${k} ${old[k]}→${now[k]}`).join("、");
    }
    // 1. 時刻・場所の言い方の入った番号の文（曇昼頃から雨 など）：前は全体を 1 つの空と読み、「曇後雨」と違う絵になった。今は同じ。
    // 2. 「で雷を伴う」：前は合成の絵の雷の印が抜けた。
    // 3. 「一時強く降る」：前は小さな雲を重ねた。今は「大」の印。
    // 4. 山沿い・海上海岸：前は雷・雪・霧雨の絵。今は気象庁の表の絵と同じ、晴れ・曇りだけ（場所の言い方は言葉に残る）。
    expect(diffs).toMatchInlineSnapshot(`
      {
        "晴午後は雷雨": "合成 「晴午」>「は雷雨」→sunny>thunderRain",
        "晴夕方から雨": "空 rain→showers、系 rain→sun、合成 「晴夕方から雨」→sunny>rain",
        "晴夕方一時雨": "合成 「晴夕方」/rain→sunny/rain",
        "晴夜は雨": "空 rain→showers、系 rain→sun、合成 「晴夜は雨」→sunny>rain",
        "晴山沿い雪": "絵 snow→sun、空 snow→clear、系 rain→sun、悪 4→0",
        "晴山沿い雷雨": "絵 thunder→sun、空 rain→clear、系 rain→sun、悪 6→0",
        "晴明け方霧": "絵 fog→sun、空 fog→clear、合成 「晴明け方霧」→sunny/fog",
        "晴昼頃から雨": "空 rain→showers、系 rain→sun、合成 「晴昼頃から雨」→sunny>rain",
        "晴時々雨で雷を伴う": "合成 sunny/「雨で雷を伴う」→sunny/rain 雷",
        "晴朝の内一時雨": "合成 「晴朝の内」/rain→sunny/rain",
        "晴朝夕一時雨": "合成 「晴朝夕」/rain→sunny/rain",
        "晴朝夕曇": "空 clear→partly、合成 「晴朝夕曇」→sunny/cloudy",
        "曇夕方から雨": "絵 rain→cloud、空 rain→cloudy、系 rain→cloud、合成 「曇夕方から雨」→cloudy>rain",
        "曇夕方から雪": "絵 snow→cloud、空 snow→cloudy、系 rain→cloud、合成 「曇夕方から雪」→cloudy>snow",
        "曇夕方一時雨": "合成 「曇夕方」/rain→cloudy/rain",
        "曇夜は雨": "絵 rain→cloud、空 rain→cloudy、系 rain→cloud、合成 「曇夜は雨」→cloudy>rain",
        "曇夜は雪": "絵 snow→cloud、空 snow→cloudy、系 rain→cloud、合成 「曇夜は雪」→cloudy>snow",
        "曇日中時々晴": "合成 「曇日中」/sunny→cloudy/sunny",
        "曇昼頃から雨": "絵 rain→cloud、空 rain→cloudy、系 rain→cloud、合成 「曇昼頃から雨」→cloudy>rain",
        "曇昼頃から雪": "絵 snow→cloud、空 snow→cloudy、系 rain→cloud、合成 「曇昼頃から雪」→cloudy>snow",
        "曇時々雨で雷を伴う": "合成 cloudy/「雨で雷を伴う」→cloudy/rain 雷",
        "曇時々雪で雷を伴う": "合成 cloudy/「雪で雷を伴う」→cloudy/snow 雷",
        "曇朝の内一時雨": "合成 「曇朝の内」/rain→cloudy/rain",
        "曇朝夕一時雨": "合成 「曇朝夕」/rain→cloudy/rain",
        "曇海上海岸は霧か霧雨": "絵 rain→cloud、空 rain→cloudy、系 rain→cloud、悪 3→1",
        "雨で雷を伴う": "合成 「雨で雷を伴う」→rain 雷",
        "雨一時強く降る": "合成 rain/「強く降る」→rain 大",
        "雨夕方から晴": "合成 「雨夕方から晴」→rain>sunny",
        "雨夕方から雪": "絵 snow→rain、空 snow→rain、合成 「雨夕方から雪」→rain>snow",
        "雨夜は晴": "合成 「雨夜は晴」→rain>sunny",
        "雨夜は雪": "絵 snow→rain、空 snow→rain、合成 「雨夜は雪」→rain>snow",
        "雨昼頃から晴": "合成 「雨昼頃から晴」→rain>sunny",
        "雨朝晩一時雪": "合成 「雨朝晩」/snow→rain/snow",
        "雪で雷を伴う": "合成 「雪で雷を伴う」→snow 雷",
        "雪一時強く降る": "合成 snow/「強く降る」→snow",
        "雪夕方から雨": "合成 「雪夕方から雨」→snow>rain",
        "雪昼頃から雨": "合成 「雪昼頃から雨」→snow>rain",
      }
    `);
  });
});
