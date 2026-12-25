// 空や明るさの言葉を、狭い欄で文節でだけ折れるように描く。折ってよい所は shared/words/phraseBreaks.ts。
import { phraseBreak } from "../../shared/words/phraseBreaks";

export const PhraseText = ({ word }: { word: string }) => <span className="ro-words">{phraseBreak(word)}</span>;
