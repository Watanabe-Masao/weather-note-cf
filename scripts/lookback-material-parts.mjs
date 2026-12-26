// 振り返りの材料の道具（scripts/lookback-material.mjs）が使う、アプリの部品。読み取り・地点・型を、アプリと別に書かないため。
export { STATION_PLACES } from "../shared/stationPlaces";
export { columnMap } from "../worker/src/jma-tables";
export { SAME_SEASON_HALF } from "../shared/claims/sameSeason";
export { seasonOf } from "../shared/seasonCalendar";
export { factsOf } from "./lookback-facts";
export * from "./shelf-parts.mjs";
