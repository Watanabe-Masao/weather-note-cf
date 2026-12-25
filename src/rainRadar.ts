// 雨雲レーダーの言葉の入口：状態（shared/claims/rainRadar.ts・rainOutlook.ts）を作り、言葉（shared/words/ の同じ名前）で書く。
// 1 日の画面の「レーダー：…」（DayGlance.tsx・day/DayTiles.tsx）、まとめの雨の欄と雨の見込みのカード（rainNow/RainNowCard.tsx）、
// 地図の板（rainNow/RainNowBoard.tsx）がここを通る。
import { amountRuns, type OutlookView, rainOutlookOf } from "../shared/claims/rainOutlook";
import { type RadarBrief, radarBriefOf } from "../shared/claims/rainRadar";
import { clockOf, type Level, type RainNowResponse } from "../shared/rainNow";
import type { Said } from "../shared/said";
import { amountSaid, bandNotes, type BandSaid, DRY_SAID, NOW_SAID, type OutlookSaid, outlookSaid } from "../shared/words/rainOutlook";
import { radarSaid } from "../shared/words/rainRadar";

/** こまの、今からの隔たり（地図と再生の棒）。 */
export { frameGapOf } from "../shared/claims/rainRadar";
export { frameGapText } from "../shared/words/rainRadar";

/** 短い言葉と、雨のこと（いま雨・このあと雨）を言うものか。 */
export interface RadarSay {
  said: Said;
  rain: boolean;
}
const sayOf = (b: RadarBrief): RadarSay => ({ said: radarSaid(b), rain: b.kind === "raining" || b.kind === "rain" });
export const RADAR_LOADING = sayOf({ kind: "loading" });
export const RADAR_LOST = sayOf({ kind: "lost" });
export const radarSay = ({ now, frames, hours }: Pick<RainNowResponse, "now" | "frames" | "hours">, levels: ReadonlyMap<string, Level>, nowMs = Date.now()): RadarSay => sayOf(radarBriefOf(now, frames, hours, levels, nowMs));

/** 雨の見込みの言葉と、帯の図に描くもの。band は雨が無い・読めないときは null。 */
export interface OutlookSay extends OutlookSaid {
  band: RainBandData | null;
}
export interface RainBandData extends BandSaid {
  now: string;
  line: NonNullable<OutlookView["line"]>;
  to: number;
  stopAt: number | null;
  amounts: { from: number; to: number; level: number; said: Said }[];
  dry: Said;
  nowSaid: Said;
}
export function rainOutlook({ now, frames, hours }: { now: string } & Pick<RainNowResponse, "frames" | "hours">, levels: ReadonlyMap<string, Level>, nowMs = Date.now()): OutlookSay {
  const { outlook, line, to, stopAt } = rainOutlookOf(now, frames, hours, levels, nowMs);
  const said = outlookSaid(outlook);
  if (!line || to === null) return { ...said, band: null };
  const notes = bandNotes(outlook, {
    split: line.split > 0 ? { clock: clockOf(now, line.split), hour: null, tomorrow: false } : null,
    hasHours: line.slots.some((s) => s.source === "hour"),
    hasHole: line.holes.some((h) => h.from < to),
  });
  return { ...said, band: { ...notes, now, line, to, stopAt, amounts: amountRuns(line.slots.filter((s) => s.from < to)).map(({ band, ...r }) => ({ ...r, said: amountSaid(band) })), dry: DRY_SAID, nowSaid: NOW_SAID } };
}
