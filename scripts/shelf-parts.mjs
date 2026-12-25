// 倉庫の棚の道具（scripts/shelf.mjs）が使う、アプリの部品。読み取り・地点・tar の作り方を、アプリと別に書かないため。
export { FORECAST_MODELS } from "../shared/forecastModels";
export { default as stations } from "../shared/stations.json";
export { numericCell, parseTable, tableUrl } from "../worker/src/jma-tables";
export { tar } from "../worker/src/offsite";
export { coords } from "../worker/src/open-meteo";
