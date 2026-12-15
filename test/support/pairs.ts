// 手で作った組の差（表示の試験用）の「使った組」。表示の試験は組の中身を見ないので空にする（12/15 意味の鍵の再審査 申告 9：
// 本番の成功した差は used を必ず持つ。型で必須にしたので、手で作る所はこれを書く）。
export const NO_USED = { a: [], b: [], provisional: [] } as { a: string[]; b: string[]; provisional: string[] };
