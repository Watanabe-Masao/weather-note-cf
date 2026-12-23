// 端末へ送る中身。作れるのは送る入口（deliver.ts）だけ、暗号にする前に文字へ直せるのは webpush.ts だけ（test/layers の exit.keys）。
// ただの物を sendPush に渡すと型が合わず、型だけ偽っても投げる。
const KEY = Symbol("payload");
let read: (p: Payload) => string;

class Payload {
  readonly #sealed: string;
  constructor(
    key: symbol,
    readonly title: string,
    readonly body: string,
    readonly url: string,
    readonly tag: string,
  ) {
    if (key !== KEY) throw new TypeError("封をできるのは sealPayload だけ");
    this.#sealed = JSON.stringify({ title, body, url, tag });
  }
  static {
    read = (p) => p.#sealed;
  }
}
export type { Payload };

export const sealPayload = (m: { title: string; body: string; url: string; tag: string }): Payload => new Payload(KEY, m.title, m.body, m.url, m.tag);
export const payloadJson = (p: Payload): string => read(p);
