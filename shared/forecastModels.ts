// モデルごとの気温の予報を残す・使うモデルの名前（Open-Meteo の書き方）。取得（worker/src/modelForecasts.ts）と、
// 予報が動きそうかの手がかり（shared/claims/forecastMove.ts）が同じ物を使う。替えるなら手がかりの線を数え直す（research/forecast-move/README.md）。
export const FORECAST_MODELS = ["jma_gsm", "ecmwf_ifs025", "gfs_global", "icon_global"] as const;
export type ForecastModel = (typeof FORECAST_MODELS)[number];
