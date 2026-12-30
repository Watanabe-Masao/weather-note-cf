// 主張：10 分ごとの観測の表から、露点がいちばん大きく動いた 1 時間と、気温がほとんど動かなかった時間
// （12/28 渡辺さんの札「この順で全部進める」の 3 番目。記事から出た型の候補）。画面にはつながない（毎日の記事の材料が使う）。
// 決まり（何が壊れるか、から）：
//   - 気温と湿度は、その時刻の値（前の 10 分の平均ではない）。動きは「○時○分から○時○分」と、時刻から時刻で書く。
//   - 露点は、10 分ごとの気温と湿度からの計算（shared/vapor.ts）。湿度が 1% 刻みなので、0.3℃ くらいの上下は刻みのせいでも出る。
//   - 「急に」「急変」とは言わない（線がまだ無い。線を決めるかの行き先と日は research/wpe-humidity/README.md）。いちばん大きい物と、その大きさだけを返す。
//   - 始まりと終わりの湿度と気温も並べる。湿度は気温が上がるだけでも下がるので、露点の代わりにはしない（いちばん大きい所は露点で選ぶ）。
//   - 値の無い時刻が 1 つでもあれば、いちばんは言わない（無い所がいちばんだったかもしれない）。
//   - 風向は並べるだけで、風が変わったので乾いた、のようなわけは言わない。
import { roundJma } from "../numbers";
import { digitsOf } from "../shownDigits";
import { dewPointOf } from "../vapor";
import { isFullTen, type TenRow } from "./tenMinutes";

const DIGITS = digitsOf("℃");
const STEP_MIN = 10;
export type TenValueRow = Pick<TenRow, "time" | "temp" | "direction"> & { humidity: number | null };
type None = { kind: "none"; why: "rows" | "gap" };

/** 動きを見る幅（6 回＝1 時間）。 */
export const DEW_WINDOW = 6;
export interface DewMove {
  from: string;
  to: string;
  /** 始まりと終わりの露点（計算、0.1℃）。d はその差。 */
  a: number;
  b: number;
  d: number;
  /** 始まりと終わりの湿度（%）と気温（℃）。表の値のまま。 */
  humidity: [number, number];
  temp: [number, number];
  wind: [TenRow["direction"], TenRow["direction"]];
}
export type DewMoveClaim =
  | {
      kind: "ok";
      /** 1 時間でいちばん大きく下がった・上がった所（同じ大きさなら全部）。下がった・上がった所が無ければ空。 */
      fall: DewMove[];
      rise: DewMove[];
      /** 一日でいちばん低い・高い露点と、その時刻（全部）。 */
      low: { v: number; at: string[] };
      high: { v: number; at: string[] };
    }
  | None;
export function dewMoveOf(rows: readonly TenValueRow[]): DewMoveClaim {
  if (!isFullTen(rows)) return { kind: "none", why: "rows" };
  const dew: number[] = [];
  for (const r of rows) {
    const v = r.temp === null || r.humidity === null ? null : dewPointOf(r.temp, r.humidity);
    if (v === null) return { kind: "none", why: "gap" };
    dew.push(roundJma(v, DIGITS));
  }
  const moves = dew.slice(DEW_WINDOW).map((b, i): DewMove => {
    const [from, to] = [rows[i]!, rows[i + DEW_WINDOW]!];
    return { from: from.time, to: to.time, a: dew[i]!, b, d: roundJma(b - dew[i]!, DIGITS), humidity: [from.humidity!, to.humidity!], temp: [from.temp!, to.temp!], wind: [from.direction, to.direction] };
  });
  const least = Math.min(...moves.map((m) => m.d));
  const most = Math.max(...moves.map((m) => m.d));
  const edge = (v: number) => ({ v, at: rows.filter((_, i) => dew[i] === v).map((r) => r.time) });
  return { kind: "ok", fall: least < 0 ? moves.filter((m) => m.d === least) : [], rise: most > 0 ? moves.filter((m) => m.d === most) : [], low: edge(Math.min(...dew)), high: edge(Math.max(...dew)) };
}

/** 「動かなかった」と数える幅（℃）：続きの中の、いちばん高い値といちばん低い値の差がこれ以下。 */
export const STILL_WIDTH = 0.5;
export interface StillSpan {
  from: string;
  to: string;
  minutes: number;
  low: number;
  high: number;
}
export type StillClaim = { kind: "ok"; longest: StillSpan[] } | None;
/** 気温が STILL_WIDTH の幅の中にとどまった、いちばん長い続き（同じ長さなら全部）。 */
export function stillOf(rows: readonly TenValueRow[]): StillClaim {
  if (!isFullTen(rows)) return { kind: "none", why: "rows" };
  const temps: number[] = [];
  for (const r of rows) {
    if (r.temp === null) return { kind: "none", why: "gap" };
    temps.push(r.temp);
  }
  const spans: StillSpan[] = [];
  let i = 0;
  for (let j = 0; j < temps.length; j++) {
    const width = () => {
      const part = temps.slice(i, j + 1);
      return [Math.min(...part), Math.max(...part)] as const;
    };
    while (roundJma(width()[1] - width()[0], DIGITS) > STILL_WIDTH) i++;
    const [low, high] = width();
    spans.push({ from: rows[i]!.time, to: rows[j]!.time, minutes: (j - i) * STEP_MIN, low, high });
  }
  const most = Math.max(...spans.map((s) => s.minutes));
  return { kind: "ok", longest: spans.filter((s) => s.minutes === most) };
}
