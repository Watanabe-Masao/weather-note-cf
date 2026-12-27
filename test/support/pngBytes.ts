/** 試験用の PNG の並び：頭（89 50 4E 47）＋ n 個の同じ値 ＋ 終わりの印（IEND）。絵としては開けない。 */
export const pngBytes = (n: number, fill = 1) => new Uint8Array([0x89, 0x50, 0x4e, 0x47, ...new Array(n).fill(fill), 0, 0, 0, 0, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82]);
