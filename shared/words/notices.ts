// 使う人の端末に届く知らせの文。どの文にするかは、渡された状態の名前だけで選ぶ。
// say に差し込めるのは数・名前（shared/names.ts）・Said だけなので、外で作った文は入らない。
import type { DayHour, TyphoonState } from "../claims/typhoonNear";
import { type Name, type Said, say } from "../said";
import { readState, type Stated } from "../stated";

export interface NoticeWords {
  title: Said;
  body: Said;
}

/** 感じ方の記録のすすめ。band は鳴った時刻の時間帯の名前。 */
export const reportWords = (band: Name | null): NoticeWords => ({
  title: band === null ? say`今、外はどう感じますか？` : say`${band}の感じ方は？`,
  body: say`Weather Note：感じ方を記録しましょう（数秒で終わります）`,
});
export const testWords = (): NoticeWords => ({ title: say`通知のテスト`, body: say`この通知を押すと、感じ方の記録が開きます。` });

const WEEK = [say`日`, say`月`, say`火`, say`水`, say`木`, say`金`, say`土`] as const;
const dayHour = (t: DayHour) => say`${t.month}/${t.day}（${WEEK[t.weekday]}）${t.hour}時`;
const GUIDE = say`Weather Note の目安です。警報・注意報は気象庁の発表で確かめてください。`;

export const typhoonWords = (number: number, place: Name, state: Stated<TyphoonState>): NoticeWords => {
  const s = readState(state);
  return s.kind === "warning"
    ? {
        title: say`台風${number}号：${place}が暴風警戒域に入る予報`,
        body: say`${dayHour(s.from)}ごろから。${GUIDE}`,
      }
    : {
        title: say`台風${number}号：${place}が${s.area === "storm" ? say`暴風域` : say`強風域`}に入りました`,
        body: say`${s.at.hour}時の解析。${GUIDE}`,
      };
};
