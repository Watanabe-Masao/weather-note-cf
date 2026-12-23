// 文に差し込む名前。表にある名前だけを、番号や ID から引く（名前の所に別の文を入れられないように、文字からは作れない）。
import { type Name, nameFor } from "./said";
import stations from "./stations.json";
import { SUN_BANDS, type SunBandId, sunBandName } from "./timeBands";

const STATIONS = new Map((stations as { blockNo: string; name: string }[]).map((s) => [s.blockNo, s.name]));

/** 観測地点の名前。表に無い番号は null。 */
export const stationNameOf = (blockNo: string): Name | null => {
  const name = STATIONS.get(blockNo);
  return name == null ? null : nameFor(name);
};
/** 時刻ひとつが入る時間帯の名前（朝・昼過ぎ・夜など）。 */
export const sunBandNameOf = (id: SunBandId): Name => nameFor(sunBandName(SUN_BANDS.find((b) => b.id === id)!));
