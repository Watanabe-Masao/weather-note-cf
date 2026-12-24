// 言葉：見ている日と相手の日の差の 1 文と、今日ここまでの値の添え書き。状態（shared/claims/dayDiff.ts）の名前から選ぶだけで、数えない・比べない。
// 0 なら「どちらも」、片方が無ければ「確認できず」、予報の値なら「見込み」（11/29 渡辺さんの言葉の案）。今日ここまでの観測は「今日ここまでの」を主語にし、
// 「見込み」は付けない（12/15 21:16 渡辺さんの決定 ①）。上限（視程の 20 km）がからむときは「少なくとも」か「差は分かりません」（12/4 レビュー）。
import type { DayDiff, DayScope, DiffUnit, DiffVersus, RestAhead, SoFarItem } from "../claims/dayDiff";
import type { DiffWay } from "../claims/shownDiff";
import { type Said, say, sayNumber } from "../said";

/** 差の 1 文の主語になる項目の名前（グラフの線の key ごと。上限のある視程は、項目の名前まで言う：12/4 レビュー）。 */
export type LeadItem = SoFarItem | "sun" | "humidity" | "humidityMin" | "visibilityMin" | "visibilityMax" | "wind" | "pressureMax" | "pressureMin";
export const LEAD_NAME: Readonly<Record<LeadItem, Said>> = {
  max: say`最高`,
  min: say`最低`,
  rain: say`降水量`,
  sun: say`日照`,
  humidity: say`平均`,
  humidityMin: say`最小`,
  visibilityMin: say`最小視程`,
  visibilityMax: say`最大視程`,
  wind: say`平均`,
  pressureMax: say`最高`,
  pressureMin: say`最低`,
};

const UNIT: Readonly<Record<DiffUnit, Said>> = { "℃": say`℃`, mm: say`mm`, cm: say`cm`, "%": say`%`, "m/s": say`m/s`, h: say`h`, hPa: say`hPa`, km: say`km` };
const HIGH: Readonly<Record<DiffWay, Said>> = { more: say`高い`, less: say`低い` };
const MANY: Readonly<Record<DiffWay, Said>> = { more: say`多い`, less: say`少ない` };
const LONG: Readonly<Record<DiffWay, Said>> = { more: say`長い`, less: say`短い` };
const STRONG: Readonly<Record<DiffWay, Said>> = { more: say`強い`, less: say`弱い` };
/** 差を言う言葉（単位ごと）：気温は高い・低い、雨は多い・少ない（11/29）。 */
const WAY: Readonly<Record<DiffUnit, Readonly<Record<DiffWay, Said>>>> = { "℃": HIGH, mm: MANY, cm: MANY, "%": HIGH, "m/s": STRONG, h: LONG, hPa: HIGH, km: LONG };

/** 今日ここまでの値なら、範囲を付けた名前。 */
export const scopedName = (scope: DayScope, name: Said): Said => (scope.target === "soFar" ? say`今日ここまでの${name}` : name);

function laterSaid({ item, later }: RestAhead): Said | null {
  if (later === "crosses") return item === "min" ? say`まだ下がりそう` : say`まだ上がりそう`;
  if (later === "open") return item === "rain" ? say`このあと増えることがある` : say`このあと変わることがある`;
  return null;
}
/**
 * 添え書き：「◯〜24時の予報は ◯℃」と、このあと変わりうること。括弧の中に置かれるので、括弧を持たない（rd-25、12/18 渡辺さん「勧めで」）。
 * 2 つを並べるときは、変わるのが気温だと主語を言う（「予報は…、まだ下がりそう」では予報が下がるように読める）。
 */
export function restSaid(r: RestAhead): Said | null {
  const later = laterSaid(r);
  if (!r.range) return later;
  const { from, to, low, high, digits } = r.range;
  const range = say`${from}〜${to}時の予報は ${high == null ? sayNumber(low, digits) : say`${sayNumber(low, digits)}〜${sayNumber(high, digits)}`}℃`;
  return later ? say`${range}、気温は${later}` : range;
}
/** 範囲の主語を付けた添え書き（「今日ここまでの最高は、…」）。 */
export function soFarNote(scope: DayScope, name: Said): Said | null {
  const note = scope.target === "soFar" && scope.rest && restSaid(scope.rest);
  return note ? say`${scopedName(scope, name)}は、${note}` : null;
}

/** 日の値の棒の図の説明に添えるとき（項目の名前は図の見出しが言う）。 */
export const soFarValueSaid = (note: Said): Said => say`今日ここまでの値は、${note}`;

/** 今日ここまでの値の項目。 */
export interface SoFarOf {
  name: Said;
  scope: DayScope;
}
/** 比べる表の下に 1 回だけ言う範囲と添え書き。項目は 1 つか 2 つ（最高と最低）。 */
export function boardSoFar(first: SoFarOf, second: SoFarOf | null): Said {
  const names = second ? say`${first.name}・${second.name}` : first.name;
  const note = (x: SoFarOf | null): Said => {
    const said = x && soFarNote(x.scope, x.name);
    return said ? say`。${said}` : say``;
  };
  return say`今日の${names}は今日ここまでの値で、差は今日ここまでの${names}との差${note(first)}${note(second)}`;
}

const WEEKDAY: readonly Said[] = [say`日`, say`月`, say`火`, say`水`, say`木`, say`金`, say`土`];
/** 相手の呼び方：今日を基準にするときは「昨日・先週」、ほかの日を基準にするときは「1日前・1週前」（11/29）。日付は曜日つき（年は違う年だけ）。 */
export function versusSaid(v: DiffVersus): Said {
  if (v.kind === "date") {
    const { date } = v;
    const md = say`${+date.slice(5, 7)}/${+date.slice(8, 10)}（${WEEKDAY[v.weekday]!}）`;
    return v.otherYear ? say`’${+date.slice(2, 3)}${+date.slice(3, 4)}/${md}` : md;
  }
  switch (v.mode) {
    case "sameDate":
    case "sameWeekday":
      return say`前年`;
    case "yesterday":
      return v.fromToday ? say`昨日` : say`1日前`;
    case "lastWeek":
      return v.fromToday ? say`先週` : say`1週前`;
    case "nextWeek":
      return v.fromToday ? say`来週` : say`1週後`;
  }
}

/** 差の 1 文。 */
export function dayDiffSaid({ unit, scope, result: r }: DayDiff, itemName: Said, who: Said): Said {
  const name = scopedName(scope, itemName);
  const u = UNIT[unit];
  const rest = scope.target === "soFar" && scope.rest ? restSaid(scope.rest) : null;
  const note = rest ? say`（${rest}）` : say``;
  const tail = scope.target === "forecast" ? say`見込み` : note;
  switch (r.kind) {
    case "insufficient":
      return say`${name}は資料不足の値があるため、差は出せません`;
    case "missing":
      return say`${r.side === "partner" ? who : say`この日`}の${name}を確認できず、差は出せません`;
    case "apart":
      return say`${name}は、観測の方法が違う日どうしなので比べません`;
    case "bothCapped":
      return say`${name}は両日とも${r.cap} ${u}以上。差は分かりません`;
    case "wayOnly":
      return say`${name}は${who}より${WAY[unit][r.way]}（差は分かりません）${tail}`;
    case "atLeast":
      return say`${name}は、${who}より少なくとも${sayNumber(r.by, r.digits)} ${u}${WAY[unit][r.way]}${tail}`;
    case "same":
      return say`${name}はどちらも ${sayNumber(r.value, r.digits)}${u}${note}`;
    case "differs":
      return say`${name}は${who}より ${sayNumber(r.by, r.digits)}${u} ${WAY[unit][r.way]}${tail}`;
  }
}
