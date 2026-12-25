// 画面に見せる桁の正本：単位ごとの小数の桁。画面（src/design/format.ts）も、状態の層（shared/claims）も、この 1 つの表を読む
// （PR 1278 の外部レビューの勧め、12/25 渡辺さん「進めてください」）。状態の側が自分で「1 桁」と書くと、表の桁を変えたときに、
// 並んだ数の差と、文の向き（高い・同じ）が食い違う。
// 桁は量の定義から（気象庁の日の値・時の値の桁。12/12 渡辺さん：表とまとめで同じ差が違って出たので、比べの表・まとめ・文はこの 1 つの表だけを使う）。
// 湿度は 1%、気圧は 0.1 hPa、PM2.5・黄砂は µg/m³ の整数、視程は 0.1 km。
// 観測の値そのものの刻み（最高・最低の 0.1℃ など、入力の確かめに使う物）は別の問いなので、ここに混ぜない。
const DIGITS: Record<string, number> = { "℃": 1, 肌感: 1, mm: 1, cm: 1, "%": 0, "m/s": 1, hPa: 1, "MJ/㎡": 1, "W/㎡": 0, h: 1, 時間: 0, "µg/m³": 0, km: 1 };

/** 単位の表の単位（文の登録の見張りが、数と単位を文に埋める所を探すのに使う。test/quality/sentences.test.ts）。 */
export const DIGIT_UNITS: readonly string[] = Object.keys(DIGITS);

/** 見せる桁。1 時間の日射だけ 2 桁（1 時間の値は 0.5 MJ/㎡ のように小さいため。1 日の合計は 1 桁）。 */
export const digitsOf = (unit: string, hourly = false) => (hourly && unit === "MJ/㎡" ? 2 : (DIGITS[unit] ?? 1));
