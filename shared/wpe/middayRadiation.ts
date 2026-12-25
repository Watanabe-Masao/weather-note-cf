// 平均日射（10〜14時、radiation.midday@1、12/6 外部審査）の、系列の作り方と走らせ方。画面は公開の入口（public.ts の middayRadiationOfDay）から呼ぶ。
import type { WeatherRow } from "../types";
import { run } from "./op";
import { MIDDAY_HOURS, radiationMidday } from "./ops/radiation";
import { valOfItem } from "./series";
import type { Series } from "./types";

export const MIDDAY_RADIATION = `${radiationMidday.id}@${radiationMidday.version}`;

const SOURCE = { obs: "jma.hourly", fc: "open-meteo" } as const;
/**
 * その出どころの行か。観測：気象庁の時別の全天日射量（MJ/㎡）で、予報から借りた・予報の時間・速報は入れない（その時刻が無いのと同じ）。
 * 予報：Open-Meteo の予報の行。日射（W/m²、前1時間の平均）は、取得の契約の換算で MJ/㎡ にする（12/6 渡辺さん「変数は1つ・換算を契約に」。
 * 換算は series.ts の valOfItem だけ）。
 */
const MINE = {
  obs: (h: WeatherRow) => h.type !== "forecast" && h.provider === "JMA" && (h.origin as Record<string, string> | undefined)?.radiation !== "forecast",
  fc: (h: WeatherRow) => h.type === "forecast" && h.provider === "Open-Meteo",
};

/**
 * 1時間ごとの行から、1つの出どころだけの系列を作る（観測と予報を混ぜない、審査 ⑤⑥）。同じ時刻の行が2つあれば、どちらが正しいか分からないので null。
 * 入れるのは窓の4時間だけ（演算が見るのはそこだけ。窓の外の時刻を理由に断らない）。品質・疑問値・資料不足の扱いは演算が決める。
 */
export function middaySeries(date: string, next: string, hours: readonly WeatherRow[], origin: "obs" | "fc"): Series | null {
  const own = hours.filter((h) => h.date === date && Number.isInteger(h.n) && h.n >= 1 && h.n <= 24);
  if (new Set(own.map((h) => h.n)).size !== own.length) return null;
  return {
    var: "hour.radiation",
    key: "radiation",
    unit: "MJ/㎡",
    grain: "1h",
    source: SOURCE[origin],
    origin,
    frame: { from: `${date}T00:00`, to: `${next}T00:00` },
    points: MIDDAY_HOURS.flatMap((n) => own.filter((h) => h.n === n && MINE[origin](h))).map((h) => ({ t: `${date}T${h.n}:00`, val: valOfItem(h, SOURCE[origin], "hour.radiation") })),
  };
}

/** 平均の強さ（W/㎡、丸めない）。4つそろわなければ null。 */
export function runMidday(s: Series): number | null {
  const r = run(radiationMidday, s);
  return "finding" in r && typeof r.finding.claim.mean === "number" ? r.finding.claim.mean : null;
}
