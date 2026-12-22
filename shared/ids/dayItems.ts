// 日の項目の、画面の名前（項目の一覧の全体と決まりは shared/ids/items.ts）。画面が最初に読む JS に入るので、名前だけをここに置く。

export const DAY_NAMES = {
  "day.weather": "天気概況（昼）",
  "night.weather": "天気概況（夜）",
  "day.max": "最高気温",
  "day.min": "最低気温",
  "day.temp": "平均気温",
  "day.rain": "降水量",
  "day.rainHour": "1時間の最大降水量",
  "day.probability": "降水確率",
  "day.snow": "降雪",
  "day.snowDepth": "積雪",
  "day.wind": "平均風速",
  "day.windMax": "最大風速",
  "day.gust": "最大瞬間風速",
  "day.humidity": "平均湿度",
  "day.humidityMin": "最小湿度",
  "day.pressure": "気圧",
  "day.sun": "日照時間",
  "day.radiation": "全天日射量",
  "day.reliability": "信頼度",
} as const;
export type DayItemId = keyof typeof DAY_NAMES;

/** 日の行の欄 → 項目の id：欄の名前がそのまま id（max → day.max）。天気だけ別（同じことを items.ts の ROW_ITEMS.day が並べ、試験が照らす）。 */
export const dayItemOf = (field: string): string => (field === "dayWeather" || field === "weatherCode" ? "day.weather" : field === "nightWeather" ? "night.weather" : `day.${field}`);
/** 日の行の欄の、画面の名前。項目の無い欄は欄の名前のまま。 */
export const dayColumnName = (field: string): string => (DAY_NAMES as Record<string, string>)[dayItemOf(field)] ?? field;
