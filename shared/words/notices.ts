// 使う人の端末に届く知らせの文。どの文にするかは、渡された状態の名前だけで選ぶ。
// どの関数も、受け取るのは状態 1 つだけ（数・地点・時間帯も状態の中にある物を読む。別に渡すと、向きと数や地点が食い違う）。
// say に差し込めるのは数・名前（shared/names.ts）・Said だけなので、外で作った文は入らない。
import type { ReportBand } from "../claims/reportBand";
import type { DayHour, TyphoonState } from "../claims/typhoonNear";
import { stationNameOf, sunBandNameOf } from "../names";
import { type Said, say } from "../said";
import { readState, type Stated } from "../stated";

export interface NoticeWords {
  title: Said;
  body: Said;
}

/** 感じ方の記録のすすめ。鳴った時刻の時間帯の名前で呼ぶ。 */
export const reportWords = (state: Stated<ReportBand>): NoticeWords => {
  const { band } = readState(state);
  return {
    title: band === null ? say`今、外はどう感じますか？` : say`${sunBandNameOf(band)}の感じ方は？`,
    body: say`Weather Note：感じ方を記録しましょう（数秒で終わります）`,
  };
};
/** 気象のことを言わないので、状態を受け取らない（test/layers の state.handed に、この 1 つだけを書いてある）。 */
export const testWords = (): NoticeWords => ({ title: say`通知のテスト`, body: say`この通知を押すと、感じ方の記録が開きます。` });

const WEEK = [say`日`, say`月`, say`火`, say`水`, say`木`, say`金`, say`土`] as const;
const dayHour = (t: DayHour) => say`${t.month}/${t.day}（${WEEK[t.weekday]}）${t.hour}時`;
const GUIDE = say`Weather Note の目安です。警報・注意報は気象庁の発表で確かめてください。`;

export const typhoonWords = (state: Stated<TyphoonState>): NoticeWords => {
  const s = readState(state);
  const place = stationNameOf(s.station)!; // StationId は地点の表と照らして作る（shared/facts.ts）。万一名前が無ければ say が投げ、文は出ない
  const typhoon = s.number === null ? say`台風` : say`台風${s.number}号`;
  return s.kind === "warning"
    ? {
        title: say`${typhoon}：${place}が暴風警戒域に入る予報`,
        body: say`${dayHour(s.from)}ごろから。${GUIDE}`,
      }
    : {
        title: say`${typhoon}：${place}が${s.area === "storm" ? say`暴風域` : say`強風域`}に入りました`,
        body: say`${s.at.hour}時の解析。${GUIDE}`,
      };
};
