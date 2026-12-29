// shared と Worker のファイルの置き場（どの層の物か）。層の決まりは、置き場ごとに当てる。
// 新しいファイルは、ここのどれかに入れないと place.known が落ちる：計算・線・文を「どの層でもないファイル」へ逃がせないようにするため。
// これは例外の一覧ではない（ここに書いても、その置き場の決まりは当たる）。src の画面は、置き場でなく範囲（scope.ts）で決める。
//   words  … 言葉（文と、状態の名前から文を選ぶ条件だけ）
//   state  … 状態（主張・X1。計算と線を持ち、文を持たない）
//   weight … 重さ（札に出すか・どの重さで言うかの線と段の名前。状態を読み、状態からは読まれない。決まりは weighed.ts）
//   wpe    … 演算と線の台帳
//   insights … 前からあるふり返り。1 日の気づき（day・month）は状態だけを作り、文は join が付ける。比べる・発表と実績（pair・issue）は、まだ文も持つ。新しい物は足さない
//   select … 札選び（作れた札の名前だけで選ぶ。文も言葉の答えも見ない。呼ぶのは札の出口）
//   card   … Worker の札の置き場（札を決めるのは Worker：2026-12-23 渡辺さん）。渡された事実を状態と言葉へ渡すだけで、データは読まない
//   door   … 札の出口（worker/src/cardDoor.ts）と、端末までの道の名前と形（shared/cardWire.ts）。札を端末へ返す所はここだけ
//   notice … 使う人への知らせの置き場（worker/src/notices/）。状態を言葉に渡して送れる形にするだけ
//   record … 判定の記録の置き場（worker/src/records/）。画面に出さず、事実を状態に渡して答えを表に残すだけ。呼ぶのは定時処理だけ
//   answer … 状態の出口（worker/src/answers/）。事実を状態に渡し、状態の答えを文にせずそのまま返す API。言葉・札・知らせは読まない。呼ぶのは道の入口（index.ts）だけ
//   join   … 気づきに文を付ける所（shared/insightText.ts）。端末と、AI の言い回しを作る Worker が同じ文を持つための 1 か所。状態を言葉に渡すだけ
//   fact   … 事実（取得した値の形・暦・単位・書き方）。言葉と札の状態を読まない
//   server … Worker の取得・保存・知らせ。言葉と札の状態を読まない
export type Place = "words" | "state" | "weight" | "wpe" | "insights" | "select" | "card" | "door" | "notice" | "record" | "answer" | "join" | "fact" | "server";

const FOLDERS: readonly [RegExp, Place][] = [
  [/^shared\/words\//, "words"],
  [/^shared\/(claims|x1)\//, "state"],
  [/^shared\/weight\//, "weight"],
  [/^shared\/wpe\//, "wpe"],
  [/^shared\/insights\/(day|index|issue|month|nearGap|pair|params|pick|roles|types|verify|wire|words)\.ts$/, "insights"],
  [/^shared\/insightText\.ts$/, "join"],
  [/^shared\/todaySelect\.ts$/, "select"],
  [/^shared\/ids\/(dayItems|items|skyKind|weather|windDir)\.ts$/, "fact"],
  [/^worker\/src\/cards\//, "card"],
  [/^(worker\/src\/cardDoor|shared\/cardWire)\.ts$/, "door"],
  [/^worker\/src\/notices\//, "notice"],
  [/^worker\/src\/records\//, "record"],
  [/^worker\/src\/answers\//, "answer"],
  [/^worker\/src\/accounts\//, "server"],
];
/** shared の直下の、事実のファイル。 */
const FACT = new Set([
  "airDay", "airQuality", "airSchedule", "airStandards", "airUsual", "amedasWeather", "availability", "brightness", "budgets", "calendar", "closing", "computedItems", "dewMean",
  "conditions", "confidence", "corrections", "dataHoldings", "dates", "dayHours", "dayKinds", "dayParts", "daySplit", "dayWeather", "declination", "facts", "dryAdvisory", "dryAir", "feel", "feelHour", "feelsLike", "fixed", "forecastChanges",
  "forecastCompare", "forecastHistory", "forecastHistoryModel", "forecastPoint", "forecastSchedule", "forecastShiromatz", "forecastTypes", "forecastXml", "forecastModels", "frost",
  "fullMoonNames", "healthJudge", "holidays", "jmaCell", "jmaOfficial", "judgement", "koyomiSeason", "lightShift", "liveExtremes", "longestRun", "lookback", "monthForecast",
  "moon", "moonLook", "mrt", "names", "nextMorning", "normalSpread", "normals", "nowWeather", "numbers", "plotted", "popDay", "prevYear", "provisionalNote", "radar", "satellite",
  "rainAsOf", "rainNow", "rainRange", "recent", "recentDays", "restTemp", "reviewText", "runbook", "said", "season", "seasonCalendar", "seasonHistory", "seasonSpread", "seasonWalk", "shownDigits", "sky", "skyAngle",
  "skyEvents", "skyHidden", "skyLook", "skyScene", "solarTerms", "stated", "weighed", "stationPlaces", "storm", "sunLoad", "sunTimes", "timeBands", "types", "typhoon",
  "typhoonForecast", "typhoonMap", "typhoonRecent", "typhoonXml", "usual", "usualRange", "utci", "vapor", "versions", "watchList", "weatherCode", "weatherThresholds",
  "weatherWords", "windDirection", "windowMoon", "wordNames", "wmoWeather", "wxchart",
].map((n) => `shared/${n}.ts`));
/** worker/src の直下の、取得・保存・知らせのファイル。 */
const SERVER = new Set([
  "accounts", "airAudit", "airForecast", "airQuality", "amedas", "amedasArchive", "amedasArrival", "cache", "cardFacts", "clientErrors", "completeness", "computedItems", "config",
  "dailyDigest", "dailyGaps", "dailyHistory", "dailyRecent", "deliver", "errors", "forecastArchive", "forecastHistory", "forecastImport", "forecastParse",
  "dryAdvisoryWatch", "forecastTypeWatch", "forecastWatch", "frostObs", "health", "healthWatch", "index", "jma-tables", "listed", "longRangeArchive", "maintenance",
  "migrate", "monthForecast", "normals", "notify", "offsite", "once", "open-meteo", "payload", "pushKeys", "r2Archive", "r2Files", "r2Tables", "radarArchive", "satelliteArchive", "rainForecastArchive", "rainNow",
  "refetch", "retry", "lookback", "lookbackPublish", "missMaterials", "modelForecasts", "moveRecord", "skyHistory", "skyPhotos", "soramame", "summaryText", "telegramName", "typhoon", "typhoonArchive", "typhoonNotify", "typhoonRecent",
  "typhoonWatch", "usage", "warningArchive", "warningOutlook", "warningRead", "weatherObs", "webpush", "weeklyAudit", "wxchartSaved",
].map((n) => `worker/src/${n}.ts`));

export const placeOf = (f: string): Place | null => FOLDERS.find(([re]) => re.test(f))?.[1] ?? (FACT.has(f) ? "fact" : SERVER.has(f) ? "server" : null);
