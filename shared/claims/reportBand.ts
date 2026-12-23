// 感じ方の記録のすすめの状態：鳴った時刻が入る時間帯（その日・その地点の太陽から決める）。名前は言葉の層が引く。
import type { Clock, StationId } from "../facts";
import { type Stated, stated } from "../stated";
import { SUN_BANDS, type SunBandId, sunBandAt } from "../timeBands";

export interface ReportBand {
  band: SunBandId | null;
}

/**
 * `station`: the person's (their latest report's), whose sun names the 時間帯; null: Japan's middle.
 * 太陽基準の区分（shared/timeBands.ts の8つ、2026-11-30）は一日を覆うので、いつ鳴っても名前がある。
 */
export function reportBandState(at: Clock, station: StationId | null): Stated<ReportBand> {
  const { id } = sunBandAt(at, station);
  return stated<ReportBand>({ band: SUN_BANDS.find((b) => b.id === id)?.id ?? null });
}
