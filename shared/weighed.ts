// 重さの層が決めた答えの型（2026-12-24、5 つの層：事実・状態・重さ・見せ方・言葉。渡辺さん 12/24 3:54「札に出すかの線は重さの側へ」）。
// 重さの関数は、状態 1 つ（Stated）を受け取り、その状態と段の名前を一緒に包んで返す。別の日・別の地点の状態と重さを組み合わせて渡せないようにするため
// （言葉が受け取るのは Stated か Weighed のどちらか 1 つだけ、test/layers/handed.ts）。
//   weighed     … 重さの答えにする（重さの層 shared/weight だけが読み込む）
//   readWeighed … 中を読む（言葉の層だけが読み込む）
// 読み込んでよい所は test/layers の exit.keys が見る。

/** この型を作る鍵。外へ出さない。 */
const KEY = Symbol("weighed");
let valueOf: <T>(w: Weighed<T>) => T;

class Weighed<T> {
  readonly #value: T;
  constructor(key: symbol, value: T) {
    if (key !== KEY) throw new TypeError("重さの答えを作れるのは weighed だけ");
    this.#value = value;
  }
  static {
    valueOf = (w) => w.#value;
  }
}
export type { Weighed };

export const weighed = <T>(value: T): Weighed<T> => new Weighed(KEY, value);
export const readWeighed = <T>(w: Weighed<T>): T => {
  if (!(w instanceof Weighed)) throw new TypeError("重さの層が決めた答えではない");
  return valueOf(w);
};
