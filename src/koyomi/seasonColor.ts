// 暦の季節と色の対応の 1 か所（12/22 暦のページ UI の見直し：輪・帯・ます・上の糸・七十二候の糸が別々に持っていた）。
// 季節の色の値そのものは src/design/tokens.ts の season。ここは「どの季節にどの色の変数を当てるか」と、四立の位置だけ。
// 暦の中だけで使い、字には使わない（docs/design-system.md の季節の差し色）。CSS からは --koyomi-season で読む。
import type { CSSProperties } from "react";
import type { SeasonName } from "../../shared/seasonCalendar";
import { SOLAR_TERMS } from "../../shared/solarTerms";

export const SEASON_VAR: Record<SeasonName, string> = {
  春: "var(--season-spring)",
  夏: "var(--season-summer)",
  秋: "var(--season-autumn)",
  冬: "var(--season-winter)",
};

/** 要素に季節の色を渡す（CSS では var(--koyomi-season)）。 */
export const seasonStyle = (s: SeasonName): CSSProperties => ({ ["--koyomi-season" as string]: SEASON_VAR[s] });

const lonOf = (ja: string) => SOLAR_TERMS.find((t) => t.ja === ja)!.lon;
/** 太陽の黄経で見た暦の季節：四立から次の四立まで（輪の弧）。 */
export const SEASON_ARCS = (
  [
    ["春", "立春", "立夏"],
    ["夏", "立夏", "立秋"],
    ["秋", "立秋", "立冬"],
    ["冬", "立冬", "立春"],
  ] as const
).map(([s, a, b]) => ({ s, from: lonOf(a), to: lonOf(b) }));
