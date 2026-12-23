// 天気の id → 空の絵の雲の種類と、月や星が隠れるか。開いたときだけ使う画面（太陽と月・空の出来事・満月の物語）が読むので、最初に読む JS に入らないよう weather.ts と分ける。
import { anySun, familyOf, isWetSky, skiesOf, type SkyId, type Weather } from "./weather";

/** 空の絵の雲の種類。初めの空が主、あとは一部の時間（晴一時雨は、晴れの空ににわか雨）。霧は霧のまま（曇りに換算しない）。 */
export type SkyKind = "clear" | "partly" | "showers" | "cloudy" | "rain" | "snow" | "fog";
export function skyKindOf(w: Weather | null): SkyKind | null {
  if (!w) return null;
  const [lead, ...rest] = skiesOf(w) as [SkyId, ...SkyId[]];
  const wet = rest.some(isWetSky);
  if (familyOf(lead) === "snow") return "snow";
  if (isWetSky(lead)) return "rain";
  if (familyOf(lead) === "sun") return wet ? "showers" : rest.some((x) => familyOf(x) === "cloud") ? "partly" : "clear";
  if (familyOf(lead) === "cloud") return !wet && rest.some((x) => familyOf(x) === "sun") ? "partly" : "cloudy";
  return lead === "mist" ? (wet ? "rain" : null) : "fog";
}

/** 雲で月や星が見えにくいか（晴れの入らない曇り・霧・雨・雪・雷）。「曇時々晴」は見える時間があるので入れない。天気が分からないときは null（見えるとは言わない）。 */
export const hidesSky = (w: Weather | null): boolean | null => w && !anySun(w) && skiesOf(w).some((x) => x !== "mist");
