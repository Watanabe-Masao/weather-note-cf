// 店（WeatherStore）から日の主張を作る（段2 工程5、移すだけ）。行があれば日の行の主張（shared/claims/day.ts）、
// 無ければ値は不明にし、わけを日の状態の正本（dayStates.ts dayStateOf）から持つ（設計 柱3：値が無いときは理由を返し、別の値で埋めない）。
// 言葉（「この日の記録を取れませんでした」など）は今までと同じ missingText から作る（claimMissingText）。
import { dayDef, dayValueClaim } from "../../shared/claims/day";
import { rulesOf } from "../../shared/claims/rules";
import { DAY_REV, type Claim, type UnknownWhy } from "../../shared/claims/types";
import { dayStateOf, missingText } from "./dayStates";
import type { WeatherStore } from "./store";

export function dayClaimOf(store: WeatherStore | null, station: string, date: string, today: string, item: "max" | "min" | "rain"): Claim {
  const v = store?.getDay(station, date);
  const row = v?.state === "ready" ? (v.row ?? null) : null;
  if (row) return dayValueClaim(row, station, item);
  const future = date > today;
  const st = dayStateOf(store, station, date);
  const why: UnknownWhy = st === "loading" ? "loading" : st === "failed" ? "failed" : future ? "outside" : "undetermined";
  return {
    // 値の無い主張も、問いの対象を持つ（MK-06）：今日と先の日は 1 日の予報、過ぎた日は 1 日の観測。
    key: { place: station, item, grain: "day", span: { from: date, to: date }, side: "value", def: dayDef(item, date >= today ? "forecast" : "observed"), rev: DAY_REV, rules: rulesOf("day.target") },
    value: { kind: "unknown", v: null, unit: item === "rain" ? "mm" : "℃", why },
    marks: {},
    conds: {},
    guarantee: future ? "forecast" : "observed",
    source: "日の状態（src/data/dayStates.ts dayStateOf）",
  };
}

/** 日の値が無いわけの文（読み込み中は null）。先の日は予報の言い方（guarantee が forecast）。 */
export function claimMissingText(c: Claim): string | null {
  const w = c.value.why;
  const future = c.guarantee === "forecast";
  return w === "failed" ? missingText("failed", "day", future) : w === "undetermined" || w === "outside" ? missingText("none", "day", future) : null;
}
