// 雨雲レーダーの言葉（src/rainRadar.ts）を、試験で読む文字にする。画面は Said のまま描く（src/ui/SaidText.tsx）。
import type { Level, RainFrame } from "../../shared/rainNow";
import { readSaid } from "../../shared/said";
import * as radar from "../../src/rainRadar";

type Levels = ReadonlyMap<string, Level>;
export const radarBrief = (now: string | null, frames: RainFrame[], hours: RainFrame[], levels: Levels, nowMs: number): string => readSaid(radar.radarSay({ now, frames, hours }, levels, nowMs).said);
/** 雨の見込み：大きな一言と小さな行を「／」でつなぐ。帯があれば、下の 2 行も。 */
export const rainOutlookText = (now: string, frames: RainFrame[], hours: RainFrame[], levels: Levels, nowMs: number): { say: string; band: string | null } => {
  const { answer, notes, band } = radar.rainOutlook({ now, frames, hours }, levels, nowMs);
  return { say: [answer, ...notes].map(readSaid).join("／"), band: band && [band.scale, band.foot].flatMap((x) => (x ? [readSaid(x)] : [])).join("／") };
};
