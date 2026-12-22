// 暦のページの「今日の問い」（docs/koyomi.md 1 章：知る楽しさ＝問い → 触って確かめる → 気づく）。
// 問いは天文の計算で答えが確かめられるものだけ。答えの日はその地点の日の出入り（shared/sunTimes.ts）から数える。
// 至点の前後では「至点より先に朝・夕の向きが変わっている」問い（冬至の読みものと同じ話）。答えの日が今日と合わない向きのときは出さず、
// 一年じゅう成り立つ「昼の延び縮みの速さ」の問いにする。
import { addDays } from "../../shared/dates";
import { latLonOf, type Where } from "../../shared/dayParts";
import { calendarDays } from "../../shared/solarTerms";
import { solarTimes } from "../../shared/sunTimes";
import { termsOfYear } from "./koyomiNow";

export type KoyomiAsk =
  | { kind: "turn"; q: string; a: string; date: string; solstice: "冬至" | "夏至"; edge: "rise" | "set" }
  | { kind: "speed"; q: string; a: string };

const SPEED: KoyomiAsk = {
  kind: "speed",
  q: "昼が延びたり縮んだりする速さは、一年じゅう同じ？",
  a: "冬至と夏至のころはほとんど止まり、春分と秋分のころがいちばん速く変わります。",
};

const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;

/** 至点の前後 45 日で、日の出か日の入りがいちばん早い／遅い日。 */
function extreme(solstice: string, w: Where, edge: "rise" | "set", most: "min" | "max"): string {
  const { lat, lon } = latLonOf(w);
  let best = solstice;
  let v = most === "min" ? Infinity : -Infinity;
  for (let i = -45; i <= 45; i++) {
    const d = addDays(solstice, i);
    const t = solarTimes(d, lat, lon)[edge];
    if (most === "min" ? t < v : t > v) {
      v = t;
      best = d;
    }
  }
  return best;
}

export function koyomiAskOf(today: string, w: Where, placeName: string): KoyomiAsk {
  const y = +today.slice(0, 4);
  const sol = [y - 1, y, y + 1]
    .flatMap((yy) => termsOfYear(yy) ?? [])
    .filter((t) => t.ja === "冬至" || t.ja === "夏至")
    .map((t) => ({ ja: t.ja as "冬至" | "夏至", date: t.date }))
    .find((t) => Math.abs(calendarDays(today, t.date)) <= 30);
  if (!sol) return SPEED;
  const before = today < sol.date;
  const winter = sol.ja === "冬至";
  // 冬至の前：日の入りがいちばん早い日は過ぎた？／冬至の後：日の出はまだ遅くなる？（夏至は朝と夕が入れ替わる）
  const edge = winter === before ? "set" : "rise";
  const most = winter === before ? (winter ? "min" : "max") : winter ? "max" : "min";
  const at = extreme(sol.date, w, edge, most);
  const where = placeName ? `${placeName}で` : "";
  if (before && at <= today) {
    const q = winter ? `${sol.ja}はまだなのに、夕方はもう延び始めている？` : `${sol.ja}はまだなのに、朝はもう遅くなり始めている？`;
    const a = `${where}日の${edge === "set" ? "入り" : "出"}がいちばん${most === "min" ? "早かった" : "遅かった"}のは ${md(at)} ごろ。${sol.ja}より前に、もう向きが変わっています。`;
    return { kind: "turn", q, a, date: at, solstice: sol.ja, edge };
  }
  if (!before && at >= today) {
    // 当日は「過ぎた」と言わない（12/22 暦のページ UI の見直し 7、渡辺さん「おすすめ通り」で「迎えたのに」）
    const past = today === sol.date ? "を迎えたのに" : "を過ぎたのに";
    const q = winter ? `${sol.ja}${past}、朝はまだ遅くなる？` : `${sol.ja}${past}、夕方はまだ延びる？`;
    const a = `${where}日の${edge === "set" ? "入り" : "出"}がいちばん${most === "min" ? "早くなる" : "遅くなる"}のは ${md(at)} ごろ。${sol.ja}のあとも、しばらく続きます。`;
    return { kind: "turn", q, a, date: at, solstice: sol.ja, edge };
  }
  return SPEED;
}
