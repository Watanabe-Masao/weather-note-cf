// 描いた札の HTML を書き出す（札の高さの検査 e2e/card_height.py の材料）。WN_CARD_DUMP に置き場を渡したときだけ働く。
import { appendFileSync } from "node:fs";
import { join } from "node:path";

const OUT = process.env.WN_CARD_DUMP;
export function dumpCards(html: () => string): void {
  if (!OUT) return;
  const h = html();
  if (/(nw|dg)-tile/.test(h)) appendFileSync(join(OUT, `${process.pid}.jsonl`), `${JSON.stringify(h)}\n`);
}
