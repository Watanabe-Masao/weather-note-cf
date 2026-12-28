// 項目の id（2026-12-22 渡辺さん「天気、風など自体も id 化してください」「風向き、風量 言い方が取得先に依存しないように」）。
//
// 取得する値の種類ぜんぶの一覧。取得元の欄の名前（precipitation1h・rain・precipitation…）は、必ずここの id（hour.rain）に結び付く：
//   気象庁の表・アメダス・Open-Meteo … WPE の変数になる欄は shared/wpe/vars.ts の SOURCES の items（var がそのまま項目の id）、
//     それ以外の欄（SOURCES の others）は下の OTHER_ITEMS（vars.ts に書くと WPE の演算の指紋が変わるので、こちらに置く）
//   行にならない取得（予報の電文・空の履歴・大気の測定局・空気質）… 下の FEED_ITEMS
//   アプリの行の欄 … 下の ROW_ITEMS
// 結び付かない欄が増えたら test/ids/items.test.ts が落ちる。数値の単位・時間の意味・範囲は shared/wpe/vars.ts の VARS（ここの id の一部）。
// 日の項目の名前は shared/ids/dayItems.ts（画面が最初に読むのはそこだけ。ここは全体の一覧で、試験と文書が読む）。
// value は値の持ち方：number 数、weather 天気の id（shared/ids/weather.ts）、direction 風向の id（shared/ids/windDir.ts）、grade 段（A・B・C）、
// text 文のまま（「南西の風　後　北の風」のように、1 つの id で言えないもの）。

import { DAY_NAMES } from "./dayItems";

/** 要素：項目の上の分け方。 */
export const ELEMENT_NAMES = {
  weather: "天気", temp: "気温", rain: "雨", snow: "雪", wind: "風", humidity: "湿度", pressure: "気圧", sun: "日照", radiation: "日射",
  cloud: "雲", visibility: "視程", air: "空気", feel: "肌感", reliability: "信頼度",
} as const;
export type ElementId = keyof typeof ELEMENT_NAMES;
export type ValueForm = "number" | "weather" | "direction" | "grade" | "text";
export interface Item {
  /** 画面の名前（取得元に依らない）。 */
  name: string;
  of: ElementId;
  value: ValueForm;
}
const n = (of: ElementId, name: string): Item => ({ name, of, value: "number" });

export const ITEMS = {
  "day.weather": { name: DAY_NAMES["day.weather"], of: "weather", value: "weather" },
  "night.weather": { name: DAY_NAMES["night.weather"], of: "weather", value: "weather" },
  "day.max": n("temp", DAY_NAMES["day.max"]),
  "day.min": n("temp", DAY_NAMES["day.min"]),
  "day.temp": n("temp", DAY_NAMES["day.temp"]),
  "day.rain": n("rain", DAY_NAMES["day.rain"]),
  "day.rainHour": n("rain", DAY_NAMES["day.rainHour"]),
  "day.probability": n("rain", DAY_NAMES["day.probability"]),
  "day.snow": n("snow", DAY_NAMES["day.snow"]),
  "day.snowDepth": n("snow", DAY_NAMES["day.snowDepth"]),
  "day.wind": n("wind", DAY_NAMES["day.wind"]),
  "day.windMax": n("wind", DAY_NAMES["day.windMax"]),
  "day.gust": n("wind", DAY_NAMES["day.gust"]),
  "day.windText": { name: "風の予報文", of: "wind", value: "text" },
  "day.humidity": n("humidity", DAY_NAMES["day.humidity"]),
  "day.humidityMin": n("humidity", DAY_NAMES["day.humidityMin"]),
  "day.pressure": n("pressure", DAY_NAMES["day.pressure"]),
  "day.sun": n("sun", DAY_NAMES["day.sun"]),
  "day.radiation": n("radiation", DAY_NAMES["day.radiation"]),
  "day.reliability": { name: DAY_NAMES["day.reliability"], of: "reliability", value: "grade" },
  "part.weather": { name: "天気（3時間）", of: "weather", value: "weather" },
  "hour.weather": { name: "天気", of: "weather", value: "weather" },
  "hour.temp": n("temp", "気温"),
  "hour.dew": n("humidity", "露点温度"),
  "hour.rain": n("rain", "降水量"),
  "part.probability": n("rain", "降水確率"),
  "hour.probability": n("rain", "降水確率"),
  "hour.snow": n("snow", "降雪"),
  "hour.snowDepth": n("snow", "積雪"),
  "hour.wind": n("wind", "風速"),
  "hour.gust": n("wind", "最大瞬間風速"),
  "part.wind": n("wind", "風速"),
  "hour.direction": { name: "風向", of: "wind", value: "direction" },
  "part.direction": { name: "風向", of: "wind", value: "direction" },
  "hour.humidity": n("humidity", "湿度"),
  "hour.pressure": n("pressure", "気圧"),
  "hour.sun": n("sun", "日照時間"),
  "hour.radiation": n("radiation", "全天日射量"),
  "hour.cloud": n("cloud", "全雲量"),
  "hour.cloudLow": n("cloud", "下層の雲量"),
  "hour.cloudMid": n("cloud", "中層の雲量"),
  "hour.cloudHigh": n("cloud", "上層の雲量"),
  "hour.visibility": n("visibility", "視程"),
  "hour.pm25": n("air", "PM2.5"),
  "hour.pm10": n("air", "PM10"),
  "hour.dust": n("air", "黄砂"),
  "hour.aod": n("air", "エアロゾルの光学的厚さ"),
  "hour.ox": n("air", "光化学オキシダント"),
  "hour.spm": n("air", "浮遊粒子状物質"),
  "hour.no2": n("air", "二酸化窒素"),
  "hour.so2": n("air", "二酸化硫黄"),
  "hour.feel": n("feel", "肌感"),
} as const satisfies Record<string, Item>;
export type ItemId = keyof typeof ITEMS;

/** 取得した値から計算で作る日の項目（取得元の欄には結び付かない）。from は元の項目、by は計算の 1 か所。 */
export const DERIVED_ITEMS = {
  "day.range": { ...n("temp", "寒暖差"), from: ["day.max", "day.min"], by: "shared/claims/dayRange.ts#dayRangeOf" },
  "day.dew": { ...n("humidity", "露点の一日の平均"), from: ["hour.dew"], by: "shared/claims/seasonSpread.ts#dewMeanOf" },
  "hour.utci": { ...n("temp", "体感温度（UTCI）"), from: ["hour.temp", "hour.humidity", "hour.wind", "hour.sun", "hour.rain"], by: "shared/claims/feelReason.ts#feelReasonOf" },
} as const satisfies Record<string, Item & { from: readonly ItemId[]; by: string }>;

/** 項目でない欄（値についての控え）。 */
export const ROW_NOTES: readonly string[] = ["coverage", "observedAt", "visibilityFull", "sunrise", "sunset"];
/** アプリの行の欄 → 項目の id。日の行と時の行で、同じ名前の欄が別の項目になる（wind は日の平均風速・その時刻の風速）。 */
export const ROW_ITEMS = {
  day: {
    dayWeather: "day.weather", nightWeather: "night.weather", weatherCode: "day.weather", max: "day.max", min: "day.min", temp: "day.temp", rain: "day.rain", rainHour: "day.rainHour",
    probability: "day.probability", snow: "day.snow", snowDepth: "day.snowDepth", wind: "day.wind", windMax: "day.windMax", gust: "day.gust", humidity: "day.humidity",
    humidityMin: "day.humidityMin", pressure: "day.pressure", sun: "day.sun", radiation: "day.radiation",
  },
  hour: {
    weather: "hour.weather", weatherCode: "hour.weather", temp: "hour.temp", dew: "hour.dew", rain: "hour.rain", probability: "hour.probability", snow: "hour.snow", snowDepth: "hour.snowDepth",
    wind: "hour.wind", gust: "hour.gust", direction: "hour.direction", humidity: "hour.humidity", pressure: "hour.pressure", sun: "hour.sun", radiation: "hour.radiation", solar: "hour.radiation",
    cover: "hour.cloud", coverLow: "hour.cloudLow", coverMid: "hour.cloudMid", coverHigh: "hour.cloudHigh", visibility: "hour.visibility",
  },
} as const satisfies Record<"day" | "hour", Record<string, ItemId>>;

/** 取得元（SOURCES の id）ごとの、WPE の変数にしていない欄（others）→ 項目の id。 */
export const OTHER_ITEMS: Readonly<Record<string, Readonly<Record<string, ItemId>>>> = {
  "jma.daily": {
    humidity: "day.humidity", humidityMin: "day.humidityMin", wind: "day.wind", windMax: "day.windMax", gust: "day.gust", pressure: "day.pressure", rainHour: "day.rainHour", snow: "day.snow",
    snowDepth: "day.snowDepth", dayWeather: "day.weather", nightWeather: "night.weather",
  },
  "jma.hourly": { dew: "hour.dew", snowDepth: "hour.snowDepth", weather: "hour.weather" },
  "jma.amedas": { weather: "hour.weather" },
  "jma.amedas.daily": { precipitation24h: "day.rain" },
  "open-meteo": { wind_gusts_10m: "hour.gust", cloud_cover: "hour.cloud", cloud_cover_low: "hour.cloudLow", cloud_cover_mid: "hour.cloudMid", cloud_cover_high: "hour.cloudHigh" },
  "estimate.feel": {},
};

/** 行にならない取得（WPE の契約 SOURCES に無いもの）の欄 → 項目の id。 */
export const FEED_ITEMS = {
  /** 気象庁の府県天気予報の電文（VPFD51）。欄は、週間と合わせて shared/forecastHistory.ts の HISTORY_ELEMENTS。 */
  forecast: {
    weather: "day.weather", weather_text: "day.weather", weather_code: "day.weather", weather_3h: "part.weather", pop: "part.probability", temp_max: "day.max", temp_min: "day.min",
    temp: "hour.temp", wind_text: "day.windText", wind_dir_3h: "part.direction", wind_speed_3h: "part.wind",
  },
  /** 気象庁の府県週間天気予報の電文（VPFW50）。降水確率（pop）は 6 時間ごとでなく、日の値。 */
  weekForecast: { weather: "day.weather", weather_code: "day.weather", pop: "day.probability", temp_max: "day.max", temp_min: "day.min", reliability: "day.reliability" },
  /** 空の履歴（Open-Meteo の予報を時刻つきで残す。worker/src/skyHistory.ts）。 */
  skyHistory: {
    weather_code: "hour.weather", rain: "hour.rain", cover: "hour.cloud", cover_low: "hour.cloudLow", cover_mid: "hour.cloudMid", cover_high: "hour.cloudHigh", visibility: "hour.visibility",
    aod: "hour.aod", temp: "hour.temp", wind: "hour.wind", wind_dir: "hour.direction",
  },
  /** 環境省の大気の測定局（worker/src/soramame.ts）。 */
  soramame: { pm2_5: "hour.pm25", ox: "hour.ox", spm: "hour.spm", no2: "hour.no2", so2: "hour.so2", wd: "hour.direction", ws: "hour.wind" },
  /** 空気質（CAMS。worker/src/airQuality.ts・airForecast.ts）。 */
  cams: { pm2_5: "hour.pm25", pm10: "hour.pm10", dust: "hour.dust", aod: "hour.aod" },
} as const satisfies Record<string, Record<string, ItemId>>;
