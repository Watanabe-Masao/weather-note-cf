// 天気の言葉を読める形に（2026-12-06 渡辺さん）：天気の絵の横に「雨のち曇り」のように出すため。
//
// 元は気象庁の天気概況（雨後曇・曇時々晴…）か、予報の行の天気の文字、まだ無い日は日照と降水からの推定（shared/dayWeather.ts の dayWeatherOf）。
// 意味は変えず、書き方だけを直す：天気の順を表す「後」→「のち」（「午後」はそのまま）、「晴」→「晴れ」、「曇」「くもり」→「曇り」（12/7 渡辺さん「曇りで」：予報の日の
// 「くもり」（予報の天気の番号の表の言葉、shared/weatherCode.ts）も実績の日と同じ「曇り」にそろえる）。「時々」「一時」「、」と、知らない文字はそのまま。
// すでに「晴れ」「曇り」「のち」と書いてあるものは二重にしない。「快晴」は1つの言葉なので「晴れ」にしない。

/** 天気の文字を読める言葉に。空・空白だけなら null。 */
export function weatherWords(text: string | null | undefined): string | null {
  const t = (text ?? "").trim();
  if (!t) return null;
  return t
    .replace(/くもり/g, "曇り")
    // 天気の順を表す「後」だけを「のち」に。「午後」（「晴午後は雷雨」、天気の番号 125）は言葉の一部なので残す（12/7 渡辺さん）
    .replace(/(?<!午)後/g, "のち")
    .replace(/(?<!快)晴(?!れ)/g, "晴れ")
    .replace(/曇(?!り)/g, "曇り");
}

/**
 * その日の天気の言葉（dayWeatherOf の答えから）：推定は言葉の後に「（推定）」。天気が無いときは null（「—」も出さない）。
 */
export function dayWeatherWords(w: { text: string | null; estimated: boolean }): string | null {
  const words = weatherWords(w.text);
  if (!words) return null;
  return w.estimated ? `${words}（推定）` : words;
}

/** 折り返してよい所：「のち・時々・一時」の前だけ（幅のない空白をはさむ。CSS の word-break: keep-all と組で使う）。 */
export const breakBeforeTurns = (words: string): string => words.replace(/(のち|時々|一時)/g, "​$1");
