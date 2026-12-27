// ひまわりの雲の画像（2026-12-27 渡辺さん「30分ごと・6枚」）：気象庁「気象衛星ひまわり」の地図タイル（JPEG 256×256）。
//   タイル：www.jma.go.jp/bosai/himawari/data/satimg/{UTC の yyyyMMddHHmmss}/jp/{同じ}/{種類}/{z}/{x}/{y}.jpg
//   日本域は段階6だけ、2分30秒ごと。頁の一覧（targetTimes_jp.json）に載るのは36時間分。画像そのものは4〜5日残っていた
//   （2026-12-27 に確かめ、返事の x-amz-expiration も同じ。公表された約束ではない）。
// 残す時刻：日の出の1時間前から日の入りの1時間後までは30分ごとに、赤外と色つき。夜は毎正時に赤外だけ（色つきは夜は真っ黒）。
// 残す範囲：段階6の 3×2 枚（東経 123.75〜140.6 度・北緯 27.1〜36.6 度）。夏至と冬至の日の出・日の入りの方角で、約700km 先まで入る。
// 出典：気象庁ホームページ「気象衛星ひまわり」。色つき（トゥルーカラー再現画像）を人に見せるときは、気象庁・NOAA/NESDIS・CSU/CIRA の名も書く。
import { jstToday } from "./dates";
import { STATION_PLACES } from "./stationPlaces";
import { solarTimes } from "./sunTimes";

/** ir … 赤外（B13。昼も夜も写り、高い雲ほど白い）／color … 色つき（トゥルーカラー再現。昼だけ）。 */
export const SAT_PRODUCTS = { ir: "B13/TBB", color: "REP/ETC" } as const;
export type SatProduct = keyof typeof SAT_PRODUCTS;

const Z = 6;
export const SAT_TILES: readonly { z: number; x: number; y: number }[] = [25, 26].flatMap((y) => [54, 55, 56].map((x) => ({ z: Z, x, y })));

/** 撮影の時刻の名前（UTC の yyyyMMddHHmmss）。 */
export const satName = (ms: number) => new Date(ms).toISOString().slice(0, 19).replace(/[-:T]/g, "");
export const satTileUrl = (ms: number, product: SatProduct, z: number, x: number, y: number) =>
  `https://www.jma.go.jp/bosai/himawari/data/satimg/${satName(ms)}/jp/${satName(ms)}/${SAT_PRODUCTS[product]}/${z}/${x}/${y}.jpg`;

const MIN = 60_000;
export const SAT_STEP_MS = 30 * MIN;
/** 日の出の前・日の入りの後の、昼と同じに残す長さ（分）。 */
const EDGE_MIN = 60;

/** その時刻（30分ごと）に残す種類。 */
export function satProductsAt(ms: number): SatProduct[] {
  const { lat, lon } = STATION_PLACES["47893"].radar;
  const { rise, set } = solarTimes(jstToday(ms), lat, lon);
  const m = ((ms + 9 * 60 * MIN) % (24 * 60 * MIN)) / MIN; // 日本時間の0時からの分
  if (m >= rise - EDGE_MIN && m <= set + EDGE_MIN) return ["ir", "color"];
  return m % 60 === 0 ? ["ir"] : [];
}

export interface SatSlot {
  ms: number;
  product: SatProduct;
}
/** from から to まで（両はしを含む）の、残すはずの時刻と種類。古い順。 */
export function satSlots(from: number, to: number): SatSlot[] {
  const out: SatSlot[] = [];
  for (let ms = Math.ceil(from / SAT_STEP_MS) * SAT_STEP_MS; ms <= to; ms += SAT_STEP_MS) for (const product of satProductsAt(ms)) out.push({ ms, product });
  return out;
}
