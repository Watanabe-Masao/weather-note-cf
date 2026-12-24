// 今日の「このあと」の気温と、今日ここまでの最高・最低の添え書き（12/16 23:42 の実機、渡辺さん「過ぎたこととこれからの事を分けて言う」、
// 段3 中の決まり①）。比べのグラフ・表・札（src/ui/chartDiff.ts todayLead）と、1 日の画面の気づき（shared/insights の dayFlow・dayMonth）が
// 同じ決め方で言う（12/17 渡辺さん「おすすめで」：気づきも同じ形にそろえる）。
import { formatNumber, roundJma } from "./numbers";
import type { WeatherRow } from "./types";

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

/**
 * 今日の「このあと」の気温。from〜to は「このあと（from〜to時）」の時刻。complete は、このあとの時間がどれも予報の気温を持ち、
 * 観測待ちの時間（最後の観測の次〜今の時）も無いとき。
 */
export type RestTemp = { from: number; to: number; min: number | null; max: number | null; complete: boolean };

/** 今日の時間の行から、このあとの気温を読む。分け方は 1 日の画面（src/todaySplit.ts splitToday）と同じ：今の時より後の予報の時間（B02）。 */
export function restTempOf(rows: readonly WeatherRow[] | null, hourNow: number): RestTemp | null {
  if (!rows?.length) return null;
  // 最後に気温を観測した時刻（時刻の並びで、気温の値の集計ではない）
  let last = 0;
  for (const r of rows) if (r.type !== "forecast" && num(r.temp) != null && r.n > last) last = r.n;
  const start = Math.max(last, hourNow) + 1;
  const fc = new Map(rows.filter((r) => r.type === "forecast" && r.n > hourNow).map((r) => [r.n, num(r.temp)]));
  let min: number | null = null;
  let max: number | null = null;
  let complete = last >= hourNow;
  for (let n = start; n <= 24; n++) {
    const t = fc.get(n);
    if (t == null) complete = false;
    else {
      if (min == null || t < min) min = t;
      if (max == null || t > max) max = t;
    }
  }
  return { from: start - 1, to: 24, min, max, complete };
}

/**
 * このあと変わりうるか：このあとの予報がここまでの値を越えうる（最低なら このあとの最低 ≤ ここまでの最低、最高は逆。見せる桁で比べる）
 * →「まだ下がりそう／上がりそう」。越えないが、予報の無い時間が残る（rest が分からないときも）→「このあと変わることがある」。どちらでもない → null。
 * 決めるのは restOutlook（crosses・open・null）、言葉にするのは restAhead。
 */
export function restOutlook(key: "max" | "min", so: number | null, rest: RestTemp | null, digits: number): "crosses" | "open" | null {
  if (!rest) return "open";
  const r = (v: number) => roundJma(v, digits);
  const ahead = key === "min" ? rest.min : rest.max;
  const crosses = so != null && ahead != null && (key === "min" ? r(ahead) <= r(so) : r(ahead) >= r(so));
  if (crosses) return "crosses";
  return rest.complete ? null : "open";
}
export function restAhead(key: "max" | "min", so: number | null, rest: RestTemp | null, digits: number): string | null {
  const outlook = restOutlook(key, so, rest, digits);
  if (outlook === "crosses") return key === "min" ? "まだ下がりそう" : "まだ上がりそう";
  return outlook === "open" ? "このあと変わることがある" : null;
}

/**
 * 添え書きの全部：「◯〜24時の予報は ◯℃」と、restAhead の言葉。どちらも無ければ undefined。
 * 括弧の中に置かれる文なので、括弧を持たない（rd-25、12/18 渡辺さん「勧めで」：括弧の二重をやめる）。
 * 2 つを並べるときは、変わるのが気温だと主語を言う（「予報は…、まだ下がりそう」では予報が下がるように読める）。
 */
export function restNote(key: "max" | "min", so: number | null, rest: RestTemp | null, digits: number): string | undefined {
  const parts: string[] = [];
  if (rest && rest.min != null && rest.max != null) {
    const range = roundJma(rest.min, digits) === roundJma(rest.max, digits) ? formatNumber(rest.min, digits) : `${formatNumber(rest.min, digits)}〜${formatNumber(rest.max, digits)}`;
    parts.push(`${rest.from}〜${rest.to}時の予報は ${range}℃`);
  }
  const ahead = restAhead(key, so, rest, digits);
  if (ahead) parts.push(parts.length ? `気温は${ahead}` : ahead);
  return parts.length ? parts.join("、") : undefined;
}
