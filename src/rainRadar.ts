// 雨雲レーダーの言葉の入口：状態（shared/claims/rainRadar.ts）を作り、言葉（shared/words/rainRadar.ts）で書く。
// 1 日の画面の「レーダー：…」（DayGlance.tsx・day/DayTiles.tsx）、まとめの雨の欄と雨の見込みのカード（rainNow/RainNowCard.tsx）、
// 地図の板（rainNow/RainNowBoard.tsx）がここを通る。
import { type AheadItem, type RadarBrief, radarBriefOf, rainAheadOf } from "../shared/claims/rainRadar";
import type { Level, RainFrame, RainNowResponse } from "../shared/rainNow";
import type { Said } from "../shared/said";
import { aheadSaid, type AheadSaid, radarSaid } from "../shared/words/rainRadar";

/** 短い言葉と、雨のこと（いま雨・このあと雨）を言うものか。 */
export interface RadarSay {
  said: Said;
  rain: boolean;
}
const sayOf = (b: RadarBrief): RadarSay => ({ said: radarSaid(b), rain: b.kind === "raining" || b.kind === "rain" });
export const RADAR_LOADING = sayOf({ kind: "loading" });
export const RADAR_LOST = sayOf({ kind: "lost" });
export const radarSay = ({ now, frames, hours }: Pick<RainNowResponse, "now" | "frames" | "hours">, levels: ReadonlyMap<string, Level>, nowMs = Date.now()): RadarSay => sayOf(radarBriefOf(now, frames, hours, levels, nowMs));

/** この先の言葉の 1 枚。id は 1 枚ごとに違う名前（見出しは同じになることがある）。 */
export interface Ahead extends AheadSaid, Pick<AheadItem, "long" | "span"> {
  id: string;
}
/** この先の言葉：今／降りはじめ・いちばん強い・やむ／その後・この先15時間。 */
export const aheadItems = (now: string, frames: RainFrame[], hours: RainFrame[], levels: ReadonlyMap<string, Level>, nowMs = Date.now()): Ahead[] =>
  rainAheadOf(now, frames, hours, levels, nowMs).map(({ state, long, span }) => ({ id: state.kind, ...aheadSaid(state), long, span }));

/**
 * 1 日の画面のカードに出す 2 枚：今に近い 1 枚と、今後の雨（この先N時間）の 1 枚。今後の雨は見出しの言葉でなく long の印で選ぶ
 * （見出しは届いた長さで「この先7時間」などに替わる。12/16 e2e RN0、#1123）。板と同じ並び。こまの詳しい言葉は地図の板で。
 */
export function cardPair<T extends { long?: true }>(items: T[]): T[] {
  return [items.find((x) => !x.long), items.find((x) => x.long)].filter((x): x is T => x != null);
}
