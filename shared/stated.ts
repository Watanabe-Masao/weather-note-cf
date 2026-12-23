// 状態の層が決めた状態の型（2026-12-24、外部レビュー 1 の再レビュー 必須 5「状態の名前も、状態の層でしか作れない型に」）。
// 文の出口（said.ts）を守っても、どの文にするかを取得や保存のファイルが選べれば、判断が層の外に残る。
// 札と知らせの置き場は、中を見られないこの型のまま、状態の層から言葉の層へ渡す。
//   stated    … 状態にする（状態の層 shared/claims・shared/x1 だけが読み込む）
//   readState … 中の名前と値を読む（言葉の層だけが読み込む）
//   keep      … 保存する記録にする（状態の層だけ）
//   keptText  … 表に入れる直前に文字にする（保存のファイルが、bind の中に直に書くときだけ）
// 読み込んでよい所は test/layers の exit.keys が見る。型だけ偽っても、言葉が読むときに落ちる。

/** この型を作る鍵。外へ出さないので、値の constructor をたどっても作り直せない。 */
const KEY = Symbol("stated");
let valueOf: <T>(s: Stated<T>) => T;
let textOfKept: (k: Kept) => string;

class Stated<T> {
  readonly #value: T;
  constructor(key: symbol, value: T) {
    if (key !== KEY) throw new TypeError("状態を作れるのは stated だけ");
    this.#value = value;
  }
  static {
    valueOf = (s) => s.#value;
  }
}
/** 状態の層が、あとで読み戻すために保存する記録。保存のファイルは中を見ずに表へ入れる（開いて場合分けすると、判断が層の外に出る）。 */
class Kept {
  readonly #text: string;
  constructor(key: symbol, text: string) {
    if (key !== KEY) throw new TypeError("保存する記録を作れるのは keep だけ");
    this.#text = text;
  }
  static {
    textOfKept = (k) => k.#text;
  }
}
export type { Kept, Stated };
/** 状態と、その状態を決めた基準の日（YYYY-MM-DD）。言葉は「今日・昨日・明日」をこの日から言う。 */
export interface OnDay<T> {
  day: string;
  of: T;
}

export const stated = <T>(value: T): Stated<T> => new Stated(KEY, value);
export const readState = <T>(s: Stated<T>): T => {
  if (!(s instanceof Stated)) throw new TypeError("状態の層が決めた状態ではない");
  return valueOf(s);
};
export const keep = (text: string): Kept => new Kept(KEY, text);
export const keptText = (k: Kept): string => {
  if (!(k instanceof Kept)) throw new TypeError("状態の層が作った記録ではない");
  return textOfKept(k);
};
