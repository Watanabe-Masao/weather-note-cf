// 演算が使う比べる基準（Reference）の名前（WPE M1a 完了審査の補修 2、12/6、MC-05）。
// 演算の定義（defineOp）の中に書かないのは、指紋（演算の意味の版）を、依存の書き足しだけで動かさないため（assets.ts と同じ考え）。
// 試験（test/wpe/assets.test.ts）が、演算のファイルが実際に import している基準と、ここが同じかを見張る。
// 台帳の依存（assets.ts の deps）と、実行の由来（provenance.ts の components の reference）は、ここから作る。
export const OP_REFS: Readonly<Record<string, readonly string[]>> = {
  // 時刻ごとの平均・中央値：足りる日数の条件を ref.sameHourBefore の perHour から読む（ops/hour.ts）
  "hour.mean@4": ["ref.sameHourBefore@1"],
  "hour.median@4": ["ref.sameHourBefore@1"],
  // 気温の変化：いつもの上がりとの差（riseDev）に、高知の1時間の上がりの表を使う（ops/tempChange.ts の normalRise）
  "temp.change@2": ["ref.tempRiseNormal@2"],
};
