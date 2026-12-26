// 図の試験で使う「いま」の点。本物と同じ入口（src/nowPoint.ts nowOf）から作る。hour は 14.5（14:30）のように書く。
import { type NowPoint, nowOf } from "../../src/nowPoint";

export function nowAt(hour: number, temp: number): NowPoint {
  const p = (n: number) => String(n).padStart(2, "0");
  const min = Math.round(hour * 60);
  return nowOf({ latest: { date: "2026-12-26", observedAt: `${p(Math.floor(min / 60))}:${p(min % 60)}`, temp }, date: "2026-12-26", today: "2026-12-26", item: "temp", points: [] })!;
}
