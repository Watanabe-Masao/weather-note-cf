// 周りの地点と上空の「前の日との差」を、書く役が読む文にする（scripts/lookback-material.mjs の材料）。計算は shared/claims の型だけ。
// 高知の型の言えること（lookback-facts.ts）と分けるのは、.txt の行の始まりが「周り 〈地点〉」「上空 〈地点〉」でないと、
// 数の照らし（lookback-check-lib.mjs scopedNumbers）が、よその地点の数を高知の数として通してしまうため。
import { type HourDiffClaim, type HourDiffItem, hourDiffOf, type HourStep, type HourStepClaim, hourStepOf, NIGHT_FALL, type NightFallClaim, nightFallOf } from "../shared/claims/prevHours";
import { type UpperDiffClaim, type UpperDiffLevel, type UpperLevel, upperDiffOf } from "../shared/claims/upperDiff";
import type { WeatherRow } from "../shared/types";

const NAME: Record<HourDiffItem, string> = { temp: "気温", dew: "露点" };
const hours = (at: readonly number[]) => at.map((h) => `${h}時`).join("・");

function diffText(item: HourDiffItem, c: HourDiffClaim): string {
  if (c.kind === "none") return `${NAME[item]}は、2日とも値のある時刻が無い`;
  const { low, high, same, unknown } = c.counts;
  const counts = [`低い${low}回`, `高い${high}回`, ...(same ? [`同じ${same}回`] : []), ...(unknown ? [`分からない${unknown}回`] : [])].join("・");
  const edges = [c.lowest && `${hours(c.lowest.at)}が${Math.abs(c.lowest.d).toFixed(1)}℃低い`, c.highest && `${hours(c.highest.at)}が${c.highest.d.toFixed(1)}℃高い`].filter(Boolean);
  return `${NAME[item]}は前の日の同じ時刻より${counts}${edges.length ? `、差がいちばん大きいのは${edges.join("、")}` : unknown ? "。いちばん大きい差は言えない" : ""}`;
}
function nightText(c: NightFallClaim): string {
  const { from, to, until } = NIGHT_FALL;
  if (c.kind === "none") return `${from}時から${to}時の気温の動きは、分からない（値が無い）`;
  const move = (d: number) => (d === 0 ? "変わらない" : `${Math.abs(d).toFixed(1)}℃${d > 0 ? "下がった" : "上がった"}`);
  const day = (name: string, e: typeof c.before) => `${name}${e ? `${e.from.toFixed(1)}℃から${e.to.toFixed(1)}℃で${move(e.d)}` : "分からない（値が無い）"}`;
  return `${from}時から${to}時の気温は、${day("前の日が", c.before)}、${day("この日が", c.after)}${c.low ? `。間の夜は、1〜${until}時の毎正時でいちばん低いのが${hours(c.low.at)}の${c.low.v.toFixed(1)}℃` : `。間の夜のいちばん低い値は、分からない（値が無い時刻がある）`}`;
}
function stepText(item: HourDiffItem, c: HourStepClaim): string {
  if (c.kind === "none") return `${NAME[item]}の1時間の動きは、値が無い時刻があるので、いちばんを言えない`;
  const one = (s: HourStep) => `${s.at - 1}時から${s.at}時（風向 ${s.wind.map((w) => w ?? "無し").join("→")}）`;
  const side = (ss: readonly HourStep[], word: string) => {
    const [first] = ss;
    // 同じ大きさの時刻が多いときは、動きが小さい日。時刻を並べても、いつ動いたかは言えない
    return first ? [`${Math.abs(first.d).toFixed(1)}℃${word}${ss.length > 3 ? `が${ss.length}回` : `：${ss.map(one).join("・")}`}`] : [];
  };
  const parts = [...side(c.fall, "下がった"), ...side(c.rise, "上がった")];
  return `${NAME[item]}の1時間の動きでいちばん大きいのは、${parts.length ? parts.join("、") : "無い（一日じゅう同じ値）"}`;
}

/** 周りの 1 地点：気温・露点の前の日の同じ時刻との差、夜の動き、1 時間の動きのいちばん。rows は前の日とこの日の 1 時間ごとの行。 */
export function neighborDiffOf(x: { name: string; station: string; date: string; rows: readonly WeatherRow[] }) {
  const items = ["temp", "dew"] as const;
  const diffs = items.map((item) => hourDiffOf({ ...x, item }));
  const night = nightFallOf(x);
  const steps = items.map((item) => hourStepOf({ ...x, item }));
  return { name: x.name, diffs, night, steps, lines: [...items.map((k, i) => diffText(k, diffs[i])), nightText(night), ...items.map((k, i) => stepText(k, steps[i]))] };
}

const signed = (v: number | null, digits: number) => (v === null ? "分からない" : v === 0 ? "同じ" : `${v > 0 ? "+" : "-"}${Math.abs(v).toFixed(digits)}`);
function levelText(l: UpperDiffLevel): string {
  const pair = (k: "temp" | "humidity" | "dew", digits: number) => `${signed(l.round[k], digits)}／${signed(l.day[k], digits)}`;
  return `${l.hPa}hPa 気温(℃) ${pair("temp", 1)}・湿度(%の差) ${pair("humidity", 0)}・露点(℃${l.now.dew === null ? "" : `、この回${l.now.dew.toFixed(1)}`}) ${pair("dew", 1)}`;
}
/** 比べた結果の文。default を書かない：状態を足すと、ここが型の検査で止まる。 */
function changeLines(c: UpperDiffClaim): string[] {
  switch (c.kind) {
    case "ok":
      return c.levels.map(levelText);
    case "none":
      return ["前の回も前の日も値が無いので、比べられない"];
  }
}
/** 上空の 1 回：前の回と、前の日の同じ時刻との差。 */
export function upperChangeOf(x: { name: string; hour: number; now: readonly UpperLevel[]; round: readonly UpperLevel[] | null; day: readonly UpperLevel[] | null }) {
  const claim = upperDiffOf(x);
  return { name: x.name, hour: x.hour, claim, lines: changeLines(claim) };
}
