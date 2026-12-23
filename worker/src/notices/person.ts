// 使う人への知らせの置き場：状態を言葉の層に渡して、送れる形（PersonNotice）にするだけ。計算・線・文・場合分けは持たない。
import { reportBandState } from "../../../shared/claims/reportBand";
import type { TyphoonState } from "../../../shared/claims/typhoonNear";
import type { Clock, StationId } from "../../../shared/facts";
import type { Stated } from "../../../shared/stated";
import { reportWords, testWords, typhoonWords } from "../../../shared/words/notices";
import type { PersonNotice } from "../notify";

/** 何を保存し、待っている物を今伝えるか。決めるのは状態の層で、取得と保存の側（typhoonNotify.ts）は中を見ずに受け取る。 */
export { typhoonDue, typhoonSeen } from "../../../shared/claims/typhoonNear";

/** station は、いちばん新しい記録の地点（その日の太陽で時間帯の名前が決まる）。無ければ null。 */
export const reportNotice = (at: Clock, station: StationId | null): PersonNotice => ({ ...reportWords(reportBandState(at, station)), url: `/?report=1&n=${at}`, tag: "weather-note-report" });
export const testNotice = (at: Clock): PersonNotice => ({ ...testWords(), url: `/?report=1&n=${at}`, tag: "weather-note-report" });

/** id は台風の番号（2632 など）、kind は待っている行の種類。端末では、同じ印の知らせを上書きする。 */
export const typhoonNotice = (id: string, kind: string, state: Stated<TyphoonState>): PersonNotice => ({
  ...typhoonWords(state),
  url: `/?typhoon=${+id.slice(2)}`,
  tag: `weather-note-typhoon-${id}-${kind}`,
});
