// 言葉：雨の見込み（いつ降り出し、いつ強まり、いつ上がるか）。状態（shared/claims/rainOutlook.ts）の名前から選ぶだけで、数えない・比べない。
// 取れなかった・読み込み中・予報の無い所を、雨なしと分けて言う。
import type { Beyond, OutlookStart, OutlookTime, RainOutlook } from "../claims/rainOutlook";
import type { RainBand, RainStrength } from "../claims/rainRadar";
import { type Said, say, sayClock } from "../said";
import { bandSaid } from "./rainRadar";

const STRENGTH: Readonly<Record<RainStrength, Said>> = {
  weak: say`弱い雨`,
  plain: say`雨`,
  ratherStrong: say`やや強い雨`,
  strong: say`強い雨`,
  heavy: say`激しい雨`,
  veryHeavy: say`非常に激しい雨`,
  violent: say`猛烈な雨`,
};
/** 並びの先のこと。 */
const BEYOND: Readonly<Record<Beyond, Said>> = { unknown: say`その先は分からない`, gap: say`その先は一部予報なし`, lost: say`その先は一部取れず` };

const day = (t: OutlookTime): Said => (t.tomorrow ? say`あす ` : say``);
/** 「13時」「8:50」（あすなら「あす 2時」）。 */
export const outlookTime = (t: OutlookTime): Said => say`${day(t)}${t.hour === null ? sayClock(t.clock) : say`${t.hour}時`}`;
function startSaid(s: OutlookStart): Said {
  if (s.kind === "moment") return say`${day(s.at)}${sayClock(s.at.clock)}ごろから`;
  // 1 時間の量は、その 1 時間のどこで降るかまでは分からない。正時から 1 時間なら「11時台」、そうでなければ始まりと終わりを言う（RN-06）。
  return s.from.hour !== null && s.to.hour !== null ? say`${day(s.from)}${s.from.hour}時台から` : say`${day(s.from)}${sayClock(s.from.clock)}〜${sayClock(s.to.clock)}の間から`;
}

/** 雨の見込みの言葉。answer は大きな一言、notes はその下の小さな行。 */
export interface OutlookSaid {
  answer: Said;
  notes: Said[];
}
export function outlookSaid(o: RainOutlook): OutlookSaid {
  switch (o.kind) {
    case "loading":
      return { answer: say`読み込み中…`, notes: [] };
    case "lost":
      return { answer: say`取れなかった`, notes: [say`雨がないという意味ではありません`] };
    case "old":
      return { answer: say`一覧が古い`, notes: [say`雨の見込みは、新しい一覧が届いてから出します`] };
    case "dry":
      return {
        answer: say`雨の予報なし`,
        notes: [o.beyond === "unknown" ? say`予報は ${outlookTime(o.until)} まで` : say`${outlookTime(o.until)} まで。${BEYOND[o.beyond]}`, ...(o.nowLost ? [say`いまの雨は取れなかった`] : [])],
      };
    case "rain": {
      const end = o.stop ? say`${outlookTime(o.stop.at)}までに上がる見込み` : say`${outlookTime(o.until)}ごろまで雨の見込み`;
      const stronger = o.stronger && (o.stronger.strength ? say`${sayClock(o.stronger.clock)}ごろから${STRENGTH[o.stronger.strength]}` : say`${sayClock(o.stronger.clock)}ごろから強まる`);
      const now = o.now === "lost" ? say`いまの雨は取れなかった` : o.now === "dry" ? null : say`いまは${STRENGTH[o.now.strength]}`;
      const state = now && stronger ? say`${now}。${stronger}` : (now ?? stronger);
      const again = o.stop?.again ? say`${startSaid(o.stop.again)}また雨の見込み` : null;
      const beyond = o.stop ? null : BEYOND[o.beyond];
      const lines = [o.start ? end : null, state, again, beyond, o.partial ? say`一部のこまは取れなかった` : null];
      return { answer: o.start ? say`${startSaid(o.start)}雨の見込み` : end, notes: lines.filter((x): x is Said => x !== null) };
    }
  }
}

/** 帯の図に添える言葉。 */
export interface BandSaid {
  /** 刻みの違い（5 分ごとの強さと、1 時間の量）。 */
  scale: Said;
  /** 上がったあとの雨なしの終わりと、点線の意味。 */
  foot: Said | null;
}
export function bandNotes(o: RainOutlook, { split, hasHours, hasHole }: { split: OutlookTime | null; hasHours: boolean; hasHole: boolean }): BandSaid {
  const scale = !split ? say`1時間の量` : hasHours ? say`${sayClock(split.clock)}まで＝5分ごとの強さ・その先＝1時間の量` : say`5分ごとの強さ・その先の予報は取れなかった`;
  const dry = o.kind === "rain" && o.stop ? say`${outlookTime(o.stop.at)}から${outlookTime(o.stop.dryUntil)}まで雨の予報なし` : null;
  const hole = hasHole ? say`底の点線＝予報が無い時間` : null;
  return { scale, foot: dry && hole ? say`${dry}・${hole}` : (dry ?? hole) };
}
/** 帯の棒の上に書く 1 時間の量。 */
export const amountSaid = (b: RainBand): Said => say`${bandSaid(b)}mm`;
export const DRY_SAID = say`雨なし`;
export const NOW_SAID = say`いま`;
