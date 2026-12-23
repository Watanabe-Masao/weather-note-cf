// 使う人への知らせの置き場：状態を言葉の層に渡して、送れる形（PersonNotice）にするだけ。計算・線・文は持たない。
import type { Name } from "../../../shared/said";
import { reportWords, testWords, type TyphoonState, typhoonWords } from "../../../shared/words/notices";
import type { PersonNotice } from "../notify";

export type { TyphoonState };

export const reportNotice = (at: number, band: Name | null): PersonNotice => ({ ...reportWords(band), url: `/?report=1&n=${at}`, tag: "weather-note-report" });
export const testNotice = (at: number): PersonNotice => ({ ...testWords(), url: `/?report=1&n=${at}`, tag: "weather-note-report" });

/** id は台風の番号（2632 など）、number は「台風32号」の数。 */
export const typhoonNotice = (id: string, number: number, place: Name, s: TyphoonState): PersonNotice => ({
  ...typhoonWords(number, place, s),
  url: `/?typhoon=${number}`,
  tag: `weather-note-typhoon-${id}-${s.kind === "inside" ? "gale" : "warning"}`,
});
