// 使う人への知らせの置き場：状態を言葉の層に渡して、送れる形（PersonNotice）にするだけ。計算・線・文は持たない。
import type { TyphoonFound } from "../../../shared/claims/typhoonNear";
import type { Name } from "../../../shared/said";
import { reportWords, testWords, typhoonWords } from "../../../shared/words/notices";
import type { PersonNotice } from "../notify";

/** 知らせるかどうかの元になる状態。決めるのは状態の層で、取得と保存の側（typhoonNotify.ts）は中を見ずに受け取る。 */
export { type TyphoonFound, typhoonFound, typhoonFrom } from "../../../shared/claims/typhoonNear";

export const reportNotice = (at: number, band: Name | null): PersonNotice => ({ ...reportWords(band), url: `/?report=1&n=${at}`, tag: "weather-note-report" });
export const testNotice = (at: number): PersonNotice => ({ ...testWords(), url: `/?report=1&n=${at}`, tag: "weather-note-report" });

/** id は台風の番号（2632 など）、number は「台風32号」の数。 */
export const typhoonNotice = (id: string, number: number, place: Name, f: TyphoonFound): PersonNotice => ({
  ...typhoonWords(number, place, f.state),
  url: `/?typhoon=${number}`,
  tag: `weather-note-typhoon-${id}-${f.kind}`,
});
