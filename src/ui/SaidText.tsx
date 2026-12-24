// Worker の札の文を描く部品。端末で Said を文字にするのはここだけで、文字は 1 字も変えずに描く（test/layers の card.route）。
// strong は、札の答えの段のように数だけを太くするとき（文字は同じ）。
import { readSaid, type Said } from "../../shared/said";

export const SaidText = ({ said, strong = false }: { said: Said; strong?: boolean }) => (
  <>{strong ? readSaid(said).split(/(\d+(?:\.\d+)?)/).map((t, i) => (i % 2 === 1 ? <b key={i}>{t}</b> : t)) : readSaid(said)}</>
);
