// Worker の札の文を描く部品。端末で Said を文字にするのはここだけで、文字は 1 字も変えずに描く（test/layers の card.route）。
import { readSaid, type Said } from "../../shared/said";

export const SaidText = ({ said }: { said: Said }) => <>{readSaid(said)}</>;
