// 材料の「型の事実」のうち、露点の大きな動き・気温が動かなかった時間・寒暖差と風の月の順位・3時間ごとの予報と記録（lookback-facts.ts の factsOf が呼ぶ）。
// 計算は shared/claims の型だけ。ここは、書く役が読む形にするだけ。分からない物も、わけを付けて出す。
import { type MonthTopClaim, type MonthTopItem, monthTopOf } from "../shared/claims/monthTop";
import { type DewMove, type DewMoveClaim, dewMoveOf, STILL_WIDTH, type StillClaim, stillOf, type TenValueRow } from "../shared/claims/tenMoves";
import { type SkySlot, type TempGap, type ThreeHourlyClaim, threeHourlyOf } from "../shared/claims/threeHourly";
import { windDirName } from "../shared/ids/windDir";
import type { WeatherRow } from "../shared/types";
import type { Fact } from "./lookback-facts";

/** 型の答え 1 つ分：文か、言えないわけ。 */
type Said = { ok: true; lines: string[] } | { ok: false; why: string };
const no = (why: string): Said => ({ ok: false, why });
const yes = (lines: string[]): Said => ({ ok: true, lines });
const ROWS_WHY = "10分ごとの表が取れていないか、144行そろっていない";

const windOf = (d: DewMove["wind"][number]) => (d === null ? "分からない" : d === "calm" ? "静穏" : windDirName(d));
/** 続けて並ぶ窓が多いときは、どこも同じくらいで、いつ動いたかは言えない。時刻を並べるのはこの数まで。 */
const LIST = 3;
function dewMoveSaid(c: DewMoveClaim): Said {
  switch (c.kind) {
    case "none":
      return no(c.why === "rows" ? ROWS_WHY : "10分ごとの気温か湿度に、値の無い時刻がある");
    case "ok": {
      const one = (m: DewMove) => `${m.from}の${m.a.toFixed(1)}℃から${m.to}の${m.b.toFixed(1)}℃（湿度 ${m.humidity[0]}%→${m.humidity[1]}%、気温 ${m.temp[0].toFixed(1)}℃→${m.temp[1].toFixed(1)}℃、風向 ${windOf(m.wind[0])}→${windOf(m.wind[1])}）`;
      const side = (ms: readonly DewMove[], word: string) => {
        const [first] = ms;
        if (!first) return `1時間で${word}所は無い`;
        return `1時間でいちばん大きく${word}のは${Math.abs(first.d).toFixed(1)}℃で、${ms.length > LIST ? `同じ大きさの1時間が${ms.length}個ある` : ms.map(one).join("、")}`;
      };
      const edge = (e: { v: number; at: string[] }) => `${e.at.length > LIST ? `${e.at[0]}など${e.at.length}回` : e.at.join("・")}の${e.v.toFixed(1)}℃`;
      return yes([side(c.fall, "下がった"), side(c.rise, "上がった"), `一日でいちばん低いのは${edge(c.low)}、いちばん高いのは${edge(c.high)}`]);
    }
  }
}
function stillSaid(c: StillClaim): Said {
  switch (c.kind) {
    case "none":
      return no(c.why === "rows" ? ROWS_WHY : "10分ごとの気温に、値の無い時刻がある");
    case "ok":
      return yes([
        `気温の動きが${STILL_WIDTH}℃の幅の中におさまった、いちばん長い続き：${c.longest.length > LIST ? `${c.longest[0]!.minutes}分の続きが${c.longest.length}か所` : c.longest.map((s) => `${s.from}から${s.to}（${Math.floor(s.minutes / 60)}時間${s.minutes % 60 ? `${s.minutes % 60}分` : ""}、${s.low.toFixed(1)}〜${s.high.toFixed(1)}℃）`).join("、")}`,
      ]);
  }
}

const TOP_NAME: Record<MonthTopItem, { name: string; unit: string; high: string; low: string }> = {
  range: { name: "一日の寒暖差", unit: "℃", high: "大きい", low: "小さい" },
  windMax: { name: "最大風速", unit: "m/s", high: "強い", low: "弱い" },
  gust: { name: "最大瞬間風速", unit: "m/s", high: "強い", low: "弱い" },
};
/** 何番目と言うのは、この順位まで（最高・最低・日照の月の順位の表と同じ線）。 */
const MONTH_TOP = 3;
function monthTopSaid(c: MonthTopClaim): Said {
  switch (c.kind) {
    case "none":
      return no(c.why === "noValue" ? "この日の値が無い" : "この月に値の無い日がある");
    case "ok": {
      const { unit, high, low } = TOP_NAME[c.item];
      if (c.n === 1) return yes(["月の初めの日なので、順位は無い"]);
      const tie = c.same ? `に並ぶ（同じ値の日がほかに${c.same}日）` : "";
      // 日数で切ると、同じ値で並ぶこの日が落ちるので、順位で切る
      const upTo = (k: "high" | "low") => c.top[k].filter(([, v]) => c.top[k].filter(([, w]) => (k === "high" ? w > v : w < v)).length < MONTH_TOP);
      const lines = ([["high", high], ["low", low]] as const)
        .filter(([k]) => c[k] <= MONTH_TOP)
        .map(([k, word]) => `${+c.date.slice(5, 7)}月1日からこの日までの${c.n}日のうち、${word}方から${c[k]}番目${tie}。${word}方から：${upTo(k).map(([d, v]) => `${+d.slice(8)}日 ${v.toFixed(1)}${unit}`).join("、")}`);
      return yes(lines.length ? lines : [`${MONTH_TOP}番目までに入らない（何番目とは言わない）`]);
    }
  }
}

function threeHourlySaid(c: ThreeHourlyClaim): Said {
  switch (c.kind) {
    case "none":
      return no("前の日17時の、3時間ごとの予報が8つそろっていない");
    case "ok": {
      const gap = (t: TempGap) => `${t.hour}時 予報${t.forecast}℃・記録${t.observed === null ? "分からない" : `${t.observed.toFixed(1)}℃（${t.d === 0 ? "同じ" : `${Math.abs(t.d!).toFixed(1)}℃${t.d! > 0 ? "高い" : "低い"}`}）`}`;
      const wet = (w: SkySlot["wet"]) => (w === null ? "雨は分からない時刻がある" : w.n ? `0.5mm以上の雨が${w.n}時間・合わせて${w.mm.toFixed(1)}mm` : "0.5mm以上の雨は無い");
      const slot = (s: SkySlot) => `${s.hour}〜${s.hour + s.sky.length}時 予報「${s.forecast}」・記録 ${s.sky.map((w) => w ?? "分からない").join("→")}（${wet(s.wet)}）`;
      return yes([
        `気温（その時刻どうし。記録が予報より）：${c.temp.map(gap).join("、")}`,
        ...(c.widest.length ? [`差がいちばん大きい時刻：${c.widest.map((t) => `${t.hour}時の${Math.abs(t.d!).toFixed(1)}℃`).join("、")}`] : []),
        `天気（予報はその3時間の言葉、記録は毎正時の空）：${c.sky.map(slot).join("、")}`,
      ]);
    }
  }
}

export interface MoveFactsInput {
  date: string;
  ten: readonly TenValueRow[];
  hours: readonly WeatherRow[];
  /** 日ごとの値（見せる桁にそろえた物。資料不足・無い日は null）。 */
  valueOf: (item: MonthTopItem) => (date: string) => number | null;
  /** 前の日 17 時の 3 時間ごとの予報（取れなければ null）。 */
  threeHourly: { temp: readonly { hour: number; v: number }[]; weather: readonly { hour: number; v: string }[] } | null;
}
export function moveFactsOf(x: MoveFactsInput): Fact[] {
  const fact = (type: string, of: string, claim: object, said: Said): Fact => (said.ok ? { type, of, ok: true, claim: { ...claim, 言えること: said.lines } } : { type, of, ok: false, why: said.why });
  const dew = dewMoveOf(x.ten);
  const still = stillOf(x.ten);
  const three = threeHourlyOf({ date: x.date, temp: x.threeHourly?.temp ?? [], weather: x.threeHourly?.weather ?? [], rows: x.hours });
  return [
    fact("dewMoveOf", "露点の、1時間でいちばん大きい動き（10分ごとの気温と湿度からの計算で、発表値ではない。湿度が1%刻みなので、0.3℃くらいの上下は刻みでも出る）", dew, dewMoveSaid(dew)),
    fact("stillOf", "気温がほとんど動かなかった時間（10分ごとの値。わけは言わない）", still, stillSaid(still)),
    ...(Object.keys(TOP_NAME) as MonthTopItem[]).map((item) => {
      const c = monthTopOf({ date: x.date, item, valueOf: x.valueOf(item) });
      return fact("monthTopOf", `${TOP_NAME[item].name}の、この月のここまでの中の順位`, c, monthTopSaid(c));
    }),
    fact("threeHourlyOf", "前の日17時の3時間ごとの予報と、記録（並べるだけ。当たった・外れたとは言わない）", three, threeHourlySaid(three)),
  ];
}
