// 風向の id（2026-12-22 渡辺さん「風も正本化してなさそうですね。方角コードなど」「言い方が取得先に依存しないように」）。
//
// 出どころごとの書き方を、ここ 1 か所で 16 方位の id か静穏に直す：
//   気象庁の表・府県の予報・台風の電文 … 漢字（北北西。静穏は「静穏」）
//   アメダス … 番号（1 北北東 … 16 北、0 静穏）。高知の 12/13〜21 の 194 時間を気象庁の時別の表と並べ、出てきた 14 の番号は全部合った
//     （5 東南東・6 南東・0 静穏は、この間に出ず未確認。番号の意味を書いた公開の仕様書は見つかっていない）
//   環境省の大気の測定局 … 英字（SSE、静穏は CALM。直近の CSV は漢字）
//   Open-Meteo … 角度（北 0°、時計回り）
// 角度のある取得元は、角度も捨てない（平均の向きの計算に使う。shared/windDirection.ts の windOf）。
// 16 方位の名前は、月・写真の方角（shared/ids/windDir.ts の compassAt）も同じ表を使う。

const TABLE = [
  ["n", "北"], ["nne", "北北東"], ["ne", "北東"], ["ene", "東北東"], ["e", "東"], ["ese", "東南東"], ["se", "南東"], ["sse", "南南東"],
  ["s", "南"], ["ssw", "南南西"], ["sw", "南西"], ["wsw", "西南西"], ["w", "西"], ["wnw", "西北西"], ["nw", "北西"], ["nnw", "北北西"],
] as const;

/** 16 方位の id（北から時計回り）。 */
export type WindDirId = (typeof TABLE)[number][0];
export const WIND_DIR_IDS: readonly WindDirId[] = TABLE.map(([id]) => id);
export const CALM_NAME = "静穏";
const STEP = 22.5;

const NAME = new Map<WindDirId, string>(TABLE);
export const windDirName = (id: WindDirId | "calm"): string => (id === "calm" ? CALM_NAME : NAME.get(id)!);
/** 区分の中心の角度（北 0°、時計回り）。 */
export const windDirDeg = (id: WindDirId): number => WIND_DIR_IDS.indexOf(id) * STEP;
/** 角度 → いちばん近い 16 方位。 */
export const windDirAt = (deg: number): WindDirId => WIND_DIR_IDS[Math.round((((deg % 360) + 360) % 360) / STEP) % 16]!;
/** 角度 → 16 方位の名前（月・太陽・写真の方角にも使う）。 */
export const compassAt = (deg: number): string => windDirName(windDirAt(deg));

const BY_WORD = new Map<string, WindDirId | "calm">([
  ...TABLE.flatMap(([id, ja]) => [[ja, id], [id.toUpperCase(), id]] as [string, WindDirId][]),
  [CALM_NAME, "calm"],
  ["CALM", "calm"],
]);
/** 漢字・英字の風向 → id。読めない印（×・///）や、方位でない言葉は null。表の値に付く品質の印「)」「]」は外して読む。 */
export const windDirOfWord = (word: unknown): WindDirId | "calm" | null => (typeof word === "string" ? (BY_WORD.get(word.replace(/[\s)\]）]/g, "")) ?? null) : null);
/** アメダスの番号（0 静穏、1 北北東 … 16 北）→ id。 */
export const windDirOfAmedas = (no: number | null): WindDirId | "calm" | null =>
  no === 0 ? "calm" : no != null && Number.isInteger(no) && no >= 1 && no <= 16 ? WIND_DIR_IDS[no % 16]! : null;
/** 環境省の測定局の書き方（保存の形）。 */
export const windDirCode = (id: WindDirId | "calm"): string => id.toUpperCase();
