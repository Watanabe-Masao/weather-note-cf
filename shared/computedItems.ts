// 計算して保存する値の台帳（2026-12-28 渡辺さん「計算に使うデータの構造化とか保管場所とか含めてアプリ全体でも再利用できるように一度資産として」、札「この形で進める」）。
// ここに無い値は、保存も読み出しもできない。値の名前・単位・細かさ・いつから・使う式・できないことを、1 か所で決める。
//   - 保存するのは時刻ごとの値と、1 日に 1 つの値だけ。差・要因・順位は残さず、聞かれたときに計算する。肌感（β）は端末で計算し、ここには入れない
//   - 式や係数を変えたら、FORMULAS のその版だけを上げる。それを使う値の版が自動で変わり、その値だけが計算し直される
import { FEELS_LIKE_VERSION } from "./feelsLike";

/** 値の計算に使う式・係数と、その版。上げ忘れは test/computed-items.test.ts が止める（決まった入力の答えを、版と一緒に控えてある）。 */
export const FORMULAS = {
  /** オーストラリア気象局の体感温度（shared/feelsLike.ts feelsLikeOf）。 */
  bom: FEELS_LIKE_VERSION,
  /** 水蒸気圧と露点（shared/vapor.ts）。 */
  vapor: 1,
  /** 風速計の高さから 10m への直し方（shared/feelsLike.ts windTo10、高さは shared/availability.ts）。 */
  wind10: 1,
  /** 日照・雨・太陽の高さから推す、体が受ける熱（shared/mrt.ts hourRadiation）。 */
  sunwarm: 1,
  /** UTCI の式と、使える範囲（shared/utci.ts、shared/feelHour.ts）。 */
  utci: 1,
  /** 1 時間ごとの露点（気象庁の発表値）24 個の平均（shared/dewMean.ts dewMeanOf）。 */
  dewMean: 1,
} as const;
export type Formula = keyof typeof FORMULAS;

export interface ComputedItem {
  name: string;
  unit: "℃" | "hPa" | "m/s";
  /** hour は 1 日 24 個（1〜24 時）、ten は 144 個（0:10〜24:00）、day は 1 日に 1 個。 */
  step: "hour" | "ten" | "day";
  since: string;
  uses: readonly Formula[];
  /** 使う人が知っておくこと（できないこと）。 */
  cannot: string;
}
const HOURLY = { step: "hour", since: "2016-01-01" } as const;
const TEN = { step: "ten", since: "2021-11-01" } as const;
const MOVED = "風速計が 2023-03-02 に移ったので、前後の年の細かい差は比べられない。";
const GUESSED = "日照と雨と太陽の高さから推した値で、測った日射ではない。";
export const COMPUTED_ITEMS = {
  "feels.bom": { name: "体感温度（オーストラリア気象局の式、日かげ）", unit: "℃", ...HOURLY, uses: ["bom", "vapor", "wind10"], cannot: `日差しは入っていない。UTCI の体感温度とは別の式なので、混ぜて比べない。${MOVED}` },
  "dew.10min": { name: "露点", unit: "℃", ...TEN, uses: ["vapor"], cannot: "気温と湿度からの計算。1 時間ごとの露点は、気象庁の発表値を使う。" },
  "vapor.10min": { name: "水蒸気圧", unit: "hPa", ...TEN, uses: ["vapor"], cannot: "気温と湿度からの計算。1 時間ごとの水蒸気圧は、気象庁の発表値を使う。" },
  // 今日の札「空気の湿り」が読む（12/29）。それより前の日は要らない（比べる相手は shared/seasonSpread.ts の表）ので、過去の月は計算し直さない。
  "dew.day": { name: "露点の一日の平均", unit: "℃", step: "day", since: "2026-12-01", uses: ["dewMean"], cannot: "気象庁が発表した 1 時間ごとの露点の平均。24 時間のうち 1 つでも無い日は出さない。" },
  "wind.10m": { name: "10mの高さに直した風", unit: "m/s", ...HOURLY, uses: ["wind10"], cannot: `いつも同じ割合で直した目安。${MOVED}` },
  "sunwarm.open": { name: "日差しで体が受ける熱（日なた）", unit: "℃", ...HOURLY, uses: ["sunwarm"], cannot: `${GUESSED}気温に足す分で、気温そのものではない。夜の空へ逃げる熱は入っていない。` },
  "sunwarm.shade": { name: "日差しで体が受ける熱（日かげ）", unit: "℃", ...HOURLY, uses: ["sunwarm"], cannot: `${GUESSED}気温に足す分で、気温そのものではない。夜の空へ逃げる熱は入っていない。` },
  "utci.open": { name: "体感温度（UTCI、日なた）", unit: "℃", ...HOURLY, uses: ["utci", "wind10", "sunwarm"], cannot: `空が全部見える開けた場所の値。${GUESSED}${MOVED}` },
  "utci.shade": { name: "体感温度（UTCI、日かげ）", unit: "℃", ...HOURLY, uses: ["utci", "wind10", "sunwarm"], cannot: `空が 4 割だけ見える建物や木のかげの値。${GUESSED}${MOVED}` },
} as const satisfies Record<string, ComputedItem>;
export type ComputedItemId = keyof typeof COMPUTED_ITEMS;
export const COMPUTED_ITEM_IDS = Object.keys(COMPUTED_ITEMS) as ComputedItemId[];
export const isComputedItem = (id: string): id is ComputedItemId => Object.hasOwn(COMPUTED_ITEMS, id);

/** 値の版：使う式の版を全部つないだ物（例「utci.1 wind10.1 sunwarm.1」）。 */
export const versionOf = (id: ComputedItemId, formulas: Readonly<Record<Formula, number>> = FORMULAS): string => COMPUTED_ITEMS[id].uses.map((f) => `${f}.${formulas[f]}`).join(" ");
