// 言葉：雨雲レーダーの短い言葉と、この先の言葉。状態（shared/claims/rainRadar.ts）の名前から選ぶだけで、数えない・比べない。
// 取れなかった・読み込み中・予報の無い所を、雨なしと分けて言う。
import type { AheadState, HoursSay, HoursTitle, RadarBrief, RadarTime, RainBand, RainStart, RainStrength } from "../claims/rainRadar";
import { type Said, say, sayClock } from "../said";

const dayWord = (tomorrow: boolean): Said => (tomorrow ? say`あす ` : say``);

function startSaid(s: RainStart): Said {
  switch (s.kind) {
    case "moment":
      return say`${sayClock(s.clock)}ごろ雨`;
    case "hour":
      return say`${s.hour}時台に雨`;
    case "span":
      return say`${sayClock(s.clock)}〜${sayClock(s.end)}に雨`;
  }
}
/** 雨なしの終わりの先のこと。 */
const BEYOND: Readonly<Record<NonNullable<Extract<RadarBrief, { kind: "dry" }>["beyond"]>, Said>> = { unknown: say`その先は分からない`, gap: say`その先は一部予報なし`, lost: say`一部取れず` };
/** 雨雲レーダーの短い言葉。雨の予報は「◯の見込み」。 */
export function radarSaid(b: RadarBrief): Said {
  switch (b.kind) {
    case "lost":
      return say`取れず`;
    case "old":
      return say`一覧が古い`;
    case "loading":
      return say`読み込み中`;
    case "raining":
      return say`いま雨`;
    case "rain":
      return say`${dayWord(b.tomorrow)}${startSaid(b.start)}の見込み`;
    case "dry": {
      // 結論（雨なし）を先に、どこまでかを後ろの括弧に（rd-25、12/18 渡辺さん「勧めで」：「あす 5:00まで雨なし」は 5 時から降るように読めた）。
      const until = say`${dayWord(b.tomorrow)}${sayClock(b.until)} まで`;
      return b.beyond ? say`雨なし（${until}。${BEYOND[b.beyond]}）` : say`雨なし（予測は ${until}）`;
    }
  }
}

const STRENGTH: Readonly<Record<RainStrength, Said>> = {
  weak: say`弱い雨`,
  plain: say`雨`,
  ratherStrong: say`やや強い雨`,
  strong: say`強い雨`,
  heavy: say`激しい雨`,
  veryHeavy: say`非常に激しい雨`,
  violent: say`猛烈な雨`,
};
/** 段の幅（凡例の字 shared/rainNow.ts RAIN_LEVELS の label と同じ形。同じかは試験が見る）。 */
export const bandSaid = (b: RainBand): Said => (b.from === null ? say`${b.to}未満` : b.to === null ? say`${b.from}以上` : say`${b.from}〜${b.to}`);

/** この先の 1 枚の言葉。 */
export interface AheadSaid {
  label: Said;
  value: Said;
  sub: Said | null;
}
const HOUR_AHEAD = say`この先1時間`;
const HOURS_AHEAD = say`この先15時間`;
const LOST = say`取れなかった`;
const LOADING = say`読み込み中…`;
const nearSaid = (reach: number | null): Said => (reach === null ? HOUR_AHEAD : say`この先${reach}分`);
const afterSaid = (minutes: number | null): Said | null => (minutes === null ? null : say`${minutes}分後`);

/** 時刻を「11時」「11:30」の形で（文の中の始まりの時刻）。 */
const timeSaid = (t: RadarTime): Said => (t.hour === null ? sayClock(t.clock) : say`${t.hour}時`);
function titleSaid(t: HoursTitle): Said {
  switch (t.kind) {
    case "range":
      return say`${sayClock(t.from)}〜${sayClock(t.to)}の予報`;
    case "from":
      return say`${timeSaid(t.at)}から${t.hours}時間`;
    case "ahead":
      return say`この先${t.hours}時間`;
  }
}
function hoursSaid({ title, rain, missed, gap }: HoursSay): AheadSaid {
  const missedSaid = missed === null ? null : say`${missed}時間分は取れなかった`;
  const gapSaid = gap && say`${sayClock(gap.from)}〜${sayClock(gap.to)}は予報なし${gap.more ? say`（ほかにも）` : say``}`;
  const note = missedSaid ?? (rain && say`多いのは${sayClock(rain.most.from)}〜 ${bandSaid(rain.most.band)}mm`);
  const dry = missedSaid ? say`雨の予測なし（一部取れず）` : gapSaid ? say`雨の予測なし（一部予報なし）` : say`雨の予測なし`;
  return {
    label: titleSaid(title),
    value: rain ? say`雨は${rain.hours}時間${missedSaid ? say`以上` : say``}` : dry,
    sub: note && gapSaid ? say`${note}・${gapSaid}` : (note ?? gapSaid),
  };
}

export function aheadSaid(s: AheadState): AheadSaid {
  switch (s.kind) {
    case "loading":
      return { label: HOUR_AHEAD, value: LOADING, sub: null };
    case "noNowcast":
      return { label: HOUR_AHEAD, value: LOST, sub: say`予測の一覧がありません` };
    case "now":
      return s.amount ? { label: say`今`, value: STRENGTH[s.amount.strength], sub: say`${bandSaid(s.amount.band)}mm/h` } : { label: say`今`, value: LOST, sub: null };
    case "start":
      return { label: say`降りはじめ`, value: say`${sayClock(s.clock)}ごろ`, sub: afterSaid(s.inMinutes) };
    case "dry":
      return { label: nearSaid(s.reach), value: s.partial ? say`雨の予測なし（一部取れず）` : say`雨の予測なし`, sub: null };
    case "peak":
      return { label: say`いちばん強い`, value: say`${sayClock(s.clock)}ごろ`, sub: say`${bandSaid(s.amount.band)}mm/h・${STRENGTH[s.amount.strength]}` };
    case "stop":
      return { label: say`やむ`, value: say`${sayClock(s.clock)}ごろ`, sub: afterSaid(s.inMinutes) };
    case "until":
      return { label: say`その後`, value: say`${sayClock(s.clock)}まで雨の予測`, sub: say`5分ごとの予測はここまで` };
    case "lost":
      return { label: nearSaid(s.reach), value: say`${s.count}こま取れなかった`, sub: null };
    case "hoursNone":
      return { label: HOURS_AHEAD, value: LOST, sub: s.listed ? say`5 分ごとの予報より先の今後の雨がありません` : say`今後の雨の一覧がありません` };
    case "hoursLoading":
      return { label: HOURS_AHEAD, value: LOADING, sub: null };
    case "hours":
      return hoursSaid(s);
  }
}
