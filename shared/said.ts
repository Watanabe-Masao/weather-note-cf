// 言葉の層が作った文の型（2026-12-24、外部レビュー 1 の再レビュー 必須 1「文の守りを、語の一覧でなく出口で掛ける」）。
// 人に届く出口（まずは端末の知らせ）は Said だけを受け取る。ただの文字は型が合わず、型だけ偽っても送る前に落ちる。
//   say      … 文を作る。書いた文字そのままと、数・名前・別の Said だけを差し込める。外から来た文字は差し込めない（言葉の層だけが読み込む）
//   nameFor  … 差し込む名前を作る（shared/names.ts だけが読み込む。表にある名前だけを渡す）
//   readSaid … 出口が、送る直前に文字にする（worker/src/deliver.ts だけが読み込む）
// 読み込んでよい所は test/layers の exit.keys が見る。

/** この型を作る鍵。外へ出さないので、値の constructor をたどっても作り直せない。 */
const KEY = Symbol("said");
let textOfSaid: (s: Said) => string;
let textOfName: (n: Name) => string;

class Said {
  readonly #text: string;
  constructor(key: symbol, text: string) {
    if (key !== KEY) throw new TypeError("文を作れるのは say だけ");
    this.#text = text;
  }
  static {
    textOfSaid = (s) => s.#text;
  }
}
class Name {
  readonly #name: string;
  constructor(key: symbol, name: string) {
    if (key !== KEY) throw new TypeError("名前を作れるのは nameFor だけ");
    this.#name = name;
  }
  static {
    textOfName = (n) => n.#name;
  }
}
export type { Name, Said };

/** 数は型だけを見る（NaN も書く）：番号の読めない知らせを、ここで止めて失わないため。 */
const slot = (x: number | Name | Said): string => {
  if (typeof x === "number") return String(x);
  if (x instanceof Name) return textOfName(x);
  if (x instanceof Said) return textOfSaid(x);
  throw new TypeError("文に差し込めるのは、数・名前・Said だけ");
};
export const say = (text: TemplateStringsArray, ...slots: (number | Name | Said)[]): Said => new Said(KEY, text.map((t, i) => (i < slots.length ? t + slot(slots[i]!) : t)).join(""));
export const nameFor = (name: string): Name => new Name(KEY, name);
export const readSaid = (s: Said): string => {
  if (!(s instanceof Said)) throw new TypeError("言葉の層が作った文ではない");
  return textOfSaid(s);
};
