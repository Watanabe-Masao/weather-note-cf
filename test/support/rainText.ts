// 雨雲レーダーの言葉（src/rainRadar.ts）を、試験で読む文字にする。画面は Said のまま描く（src/ui/SaidText.tsx）。
import type { Level, RainFrame } from "../../shared/rainNow";
import { readSaid } from "../../shared/said";
import * as radar from "../../src/rainRadar";

type Levels = ReadonlyMap<string, Level>;
export interface AheadText {
  label: string;
  value: string;
  sub?: string;
  long?: true;
  span?: { from: number; to: number };
}
export const radarBrief = (now: string | null, frames: RainFrame[], hours: RainFrame[], levels: Levels, nowMs: number): string => readSaid(radar.radarSay({ now, frames, hours }, levels, nowMs).said);
export const aheadItems = (now: string, frames: RainFrame[], hours: RainFrame[], levels: Levels, nowMs: number): AheadText[] =>
  radar.aheadItems(now, frames, hours, levels, nowMs).map((x) => ({ label: readSaid(x.label), value: readSaid(x.value), ...(x.sub ? { sub: readSaid(x.sub) } : {}), ...(x.long ? { long: x.long } : {}), ...(x.span ? { span: x.span } : {}) }));
