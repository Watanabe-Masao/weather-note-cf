// Open-Meteo の天気の番号（WMO の天気の番号）と、その文（予報の行の weather・dayWeather）。気象庁の天気の番号の表
// （shared/weatherCode.ts）とは別の番号。予報の行の文は、この変換で番号から作る（worker/src/open-meteo.ts）。
// 画面側の正本管理（src/data/authority.ts）も、予報の文と番号を1つのまとまりとして扱うためにこれを使う（R7-11）。

/** WMO の天気の番号のうち、Open-Meteo が出すもの（https://open-meteo.com/en/docs の WMO Weather interpretation codes）。 */
export const WMO_CODES: ReadonlySet<number> = new Set([0, 1, 2, 3, 45, 48, 51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 71, 73, 75, 77, 80, 81, 82, 85, 86, 95, 96, 99]);

/** 番号の文。予報の行を作るときの変換（どの番号にも文を出す。今までの worker/src/open-meteo.ts のまま）。 */
export const wmoText = (code: number | null): string | null =>
  code == null
    ? null
    : code === 0
      ? "快晴"
      : code <= 2
        ? "晴れ時々曇り"
        : code === 3
          ? "曇り"
          : code <= 48
            ? "霧"
            : code <= 57
              ? "霧雨"
              : code <= 67
                ? "雨"
                : code <= 77
                  ? "雪"
                  : code <= 82
                    ? "にわか雨"
                    : code <= 86
                      ? "にわか雪"
                      : "雷雨";

/** 確かな番号だけの文（表に無い番号は null：推測で文を決めない）。 */
export const wmoTextIfKnown = (code: unknown): string | null => (typeof code === "number" && WMO_CODES.has(code) ? wmoText(code) : null);

/**
 * 予報の天気の組（文と WMO の番号）を、食い違わない形にする（12/4 潜在バグ監査 B：#751 の前に保存された組は、文が古い予報・番号が
 * 新しい予報のことがある）。番号が表にあれば、文は番号から作ったものにそろえる。番号が表に無ければ番号を外す（文だけ）。
 */
export function consistentSky(text: string | null, code: number | null): { text: string | null; code: number | null } {
  if (code == null) return { text, code: null };
  const t = wmoTextIfKnown(code);
  return t ? { text: t, code } : { text, code: null };
}
