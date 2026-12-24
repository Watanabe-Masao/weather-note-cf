// 言葉の層が作った文の型（2026-12-24、外部レビュー 1 の再レビュー 必須 1「文の守りを、語の一覧でなく出口で掛ける」）。
// 人に届く出口（まずは端末の知らせ）は Said だけを受け取る。ただの文字は型が合わず、型だけ偽っても送る前に落ちる。
//   say      … 文を作る。書いた文字そのままと、数・名前・別の Said だけを差し込める。外から来た文字は差し込めない（言葉の層だけが読み込む）
//   sayNumber・sayDate・sayClock … 桁をそろえた数・暦の日（YYYY-MM-DD）・時刻（7:11）を、差し込める形にする。形を確かめるので、別の文は入らない
//   sayForm  … 台帳の言い方（{名前} の入った文）に値を差し込む（言葉の台帳 shared/words/rule.ts だけが読み込む）
//   nameFor  … 差し込む名前を作る（shared/names.ts・shared/wordNames.ts だけが読み込む。表にある名前だけを渡す）
//   heard    … Worker の札の出口から届いた文を、端末の受け口（src/data/todayCards.ts）がこの型に戻す
//   readSaid … 出口が、出す直前に文字にする（知らせは worker/src/deliver.ts、札は worker/src/cardDoor.ts と、端末で描く src/ui/SaidText.tsx。今の画面の分は、
//               札が Worker に移るまで言葉の台帳 shared/words/rule.ts が文字も添えて返す）
// 読み込んでよい所は test/layers の exit.keys が見る。
import { formatNumber } from "./numbers";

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
/** 文に差し込める物。 */
export type Slot = number | Name | Said;

/**
 * 数は NaN も書く：番号の読めない知らせを、ここで止めて失わないため。
 * 負の数は直に差し込めない：符号は向きを言うので、向きは状態から言い、数は大きさだけにする（気温そのものは、単位の付く sayNumber で書く）。
 */
const slot = (x: Slot): string => {
  if (typeof x === "number") {
    if (x < 0) throw new TypeError("負の数を、文に直に差し込めない");
    return String(x);
  }
  if (x instanceof Name) return textOfName(x);
  if (x instanceof Said) return textOfSaid(x);
  throw new TypeError("文に差し込めるのは、数・名前・Said だけ");
};
export const say = (text: TemplateStringsArray, ...slots: Slot[]): Said => new Said(KEY, text.map((t, i) => (i < slots.length ? t + slot(slots[i]!) : t)).join(""));
export const sayNumber = (v: number, digits: number, unit: "" | "℃" = ""): Said => new Said(KEY, formatNumber(v, digits) + unit);
export const sayDate = (date: string): Said => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new TypeError("暦の日（YYYY-MM-DD）ではない");
  return new Said(KEY, date);
};
export const sayClock = (clock: string): Said => {
  if (!/^\d{1,2}:\d{2}$/.test(clock)) throw new TypeError("時刻（7:11）ではない");
  return new Said(KEY, clock);
};
export const sayForm = (form: string, slots: Readonly<Record<string, Slot>>): Said => new Said(KEY, form.replace(/\{(\w+)\}/g, (all, k: string) => (Object.hasOwn(slots, k) ? slot(slots[k]!) : all)));
export const nameFor = (name: string): Name => new Name(KEY, name);
export const heard = (text: string): Said => {
  if (typeof text !== "string" || text === "") throw new TypeError("届いた物が文ではない");
  return new Said(KEY, text);
};
export const readSaid = (s: Said): string => {
  if (!(s instanceof Said)) throw new TypeError("言葉の層が作った文ではない");
  return textOfSaid(s);
};
