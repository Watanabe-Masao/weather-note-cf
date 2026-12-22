// 暦の本文の 1 行。「夏枯草（うつぼぐさ）」のように、親の字と読み、短いかぎかっこは、一つのまとまりとして途中で折らない
// （行が狭いとき・10 字より長いときは折ってよい。CSS は koyomi.css の .koyomi-nb）。文節の切れ目は組み立てのときに入っている（phraseBreaks.ts）。
import { Fragment } from "react";

const KEEP = /((?:「[^「」（）]*)?(?:[\u3400-\u9FFF々]|[ァ-ヶー])+[ぁ-ん]?」?（[ぁ-んァ-ヶー・]+）」?|「[^「」]{1,8}」)/;
const MAX = 10;

export function BookText({ children }: { children: string }) {
  return children.split(KEEP).map((t, i) => (i % 2 && t.replaceAll("\u200B", "").length <= MAX ? <span key={i} className="koyomi-nb">{t}</span> : <Fragment key={i}>{t}</Fragment>));
}
