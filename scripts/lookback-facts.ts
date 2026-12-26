// きのうの振り返りの材料に入れる「型の事実」（docs/lookback.md 9-2章「WPE の型を使う」）。
// 計算はアプリの正本（shared/claims・shared/wpe・shared/words）を呼ぶだけで、ここでは数えない・判定しない。
// 型が「分からない」と返した物は、わけを付けてそのまま出す（言わない物を黙って落とさない）。
// 渡してよいのはその日までの値だけ（後の日を混ぜない）。後の日の行が混ざっていたら止まる。
import { dayValueClaim } from "../shared/claims/day";
import { FLOW_LOOKBACK, flowStateOf } from "../shared/claims/dayFlow";
import { dayRangeOf } from "../shared/claims/dayRange";
import { type FlowDay, flowEdgeOf } from "../shared/claims/flowInput";
import { mostKindStateOf } from "../shared/claims/mostKind";
import { rainShapeOf } from "../shared/claims/rainShape";
import { seasonNormalsOf, seasonTempClaimOf } from "../shared/claims/seasonTemp";
import { type CountClaim, shareOf, shareStateOf } from "../shared/claims/share";
import { usualTempClaimOf } from "../shared/claims/usualTemp";
import { addDays, daysBetween } from "../shared/dates";
import { DAY_KIND_NAME, DAY_KINDS, dayKindsOf, tallyKinds } from "../shared/dayKinds";
import { isFixedDay } from "../shared/fixed";
import type { NormalsResponse } from "../shared/normals";
import type { WeatherRow } from "../shared/types";
import { seasonWeightOf } from "../shared/weight/seasonTemp";
import { usualWeightOf } from "../shared/weight/usualTemp";
import { MOST_KIND_BY_ID, MOST_KIND_MAIN } from "../shared/words/mostKind";
import { RAIN_LEAN_BY_ID, RAIN_LEAN_ORDER, RAIN_SHAPE_BY_ID } from "../shared/words/rainShape";
import { sayOneOf, type WordResult } from "../shared/words/rule";
import { SEASON_TEMP_BY_ID, SEASON_TEMP_MAIN } from "../shared/words/seasonTemp";
import { SHARE_BY_ID, SHARE_MAIN } from "../shared/words/share";
import { USUAL_TEMP_BY_ID, USUAL_TEMP_MAIN } from "../shared/words/usualTemp";
import { opName, run } from "../shared/wpe/op";
import { seriesFeatures } from "../shared/wpe/ops/features";
import { standingRank } from "../shared/wpe/ops/standing";
import { tempChange } from "../shared/wpe/ops/tempChange";
import { type AggDay, aggregateOf, dayDeltaOf } from "../shared/wpe/publicPeriod";
import { seriesOfDayRows, seriesOfHours } from "../shared/wpe/series";
import type { Outcome } from "../shared/wpe/types";

export interface FactsInput {
  station: string;
  date: string;
  /** その日までの日ごとの行（古い順。前の月の 1 日から）。 */
  days: readonly WeatherRow[];
  /** その日と前の日の、1 時間ごとの行。 */
  hours: readonly WeatherRow[];
  /** 値を取った時刻（ミリ秒）。 */
  fetchedAt: number;
  /** 日ごとの平年値（無ければ null。季節の中の最高気温だけが使う）。 */
  normals: NormalsResponse | null;
}
/** 型の事実 1 つ。type は型の名前、ok でなければ why にわけ。said は言葉の層の文（言える文が無ければ無い）。 */
export type Fact = { type: string; of: string; from?: string } & ({ ok: true; claim: unknown; lower?: readonly string[]; upper?: readonly string[]; unknown?: unknown; said?: string[] } | { ok: false; why: string });

const jstMinute = (ms: number) => new Date(ms + 9 * 3_600_000).toISOString().slice(0, 16);
const saidOf = (...r: WordResult[]) => {
  const said = r.flatMap((x) => (x.kind === "accepted" ? [x.text] : []));
  return said.length ? { said } : {};
};
function factOf(type: string, of: string, o: Outcome, from?: string): Fact {
  const head = { type, of, ...(from ? { from } : {}) };
  if (!("finding" in o)) return { ...head, ok: false, why: `足りない（${JSON.stringify(o.short)}）` };
  const f = o.finding;
  return { ...head, ok: true, claim: f.claim, ...(f.lower?.length ? { lower: f.lower } : {}), ...(f.upper?.length ? { upper: f.upper } : {}), ...(f.unknown && Object.keys(f.unknown).length ? { unknown: f.unknown } : {}) };
}

/** この月のここまでの、10mm以上の雨の日の割合と、いちばん多かった天気。月の初めの日は、期間がその日だけなので文にしない。 */
function monthSharesOf(station: string, date: string, days: readonly AggDay[], now: string): Fact[] {
  const from = days[0]!.date;
  const span = { where: station, from, to: date };
  const meaning = "period.rain10Days";
  const share = { type: "shareOf", of: "この月のここまでの、10mm以上の雨の日の割合", from };
  const r = aggregateOf(meaning, station, days, { from, to: addDays(date, 1) }, { now });
  const f = r.result && "finding" in r.result ? r.result.finding : null;
  const count = f?.claim as CountClaim | undefined;
  const most = mostKindStateOf({ ...span, tally: tallyKinds(dayKindsOf(days)) });
  const { counts, unknownDays, expected } = most.tally;
  const kind = saidOf(sayOneOf(MOST_KIND_MAIN, MOST_KIND_BY_ID, most, { baseDate: date }));
  return [
    count
      ? { ...share, ok: true, claim: { ...count, ...shareOf(count) }, ...(from < date ? saidOf(sayOneOf(SHARE_MAIN, SHARE_BY_ID, shareStateOf({ ...span, meaning, count, provisional: r.facts?.provisional ?? [] }), { baseDate: date })) : {}) }
      : { ...share, ok: false, why: "why" in r.answer ? r.answer.why : "断られた" },
    // いちばんは、言葉の層が言えるときだけ文に出る。言えない日（7 日より短い・分からない日で決まらない）も、日数は出す
    { type: "tallyKinds", of: "この月のここまでの、昼の概況の初めの言葉で分けた天気の日数（文の無い日は、いちばんを言わない）", from, ok: true, claim: { ...Object.fromEntries(DAY_KINDS.map((k) => [DAY_KIND_NAME[k], counts[k]])), unknownDays, expected }, ...kind },
  ];
}

export function factsOf(x: FactsInput): Fact[] {
  const { station, date } = x;
  const late = [...x.days, ...x.hours].find((r) => r.date > date);
  if (late) throw new Error(`後の日（${late.date}）の値が混ざっている`);
  const next = addDays(date, 1);
  const now = jstMinute(x.fetchedAt);
  const today = now.slice(0, 10);
  const byDate = new Map(x.days.map((r) => [r.date, r]));
  const first = x.days[0]?.date ?? date;
  const month = `${date.slice(0, 7)}-01`;
  /** 期間の日を全部並べる（行の無い日は欠けのまま渡す）。 */
  const daysFrom = (from: string): AggDay[] => daysBetween(from, date).map((d) => ({ date: d, row: byDate.get(d) ?? null, fixed: isFixedDay(byDate.get(d), today), fetchedAt: x.fetchedAt }));
  const out: Fact[] = [];

  // 雨の降り方（後の日の行は渡さない：24 時まで降っていた日は「少なくとも24時まで」になる）
  const rain = rainShapeOf({ station, date, frame: { s: 0, e: 24 }, nowH: 24, rows: x.hours });
  out.push(
    rain.kind === "ok"
      ? { type: "rainShapeOf", of: "雨の降り方", ok: true, claim: rain, ...saidOf(sayOneOf([...RAIN_SHAPE_BY_ID.keys()], RAIN_SHAPE_BY_ID, rain, { baseDate: date }), sayOneOf(RAIN_LEAN_ORDER, RAIN_LEAN_BY_ID, rain, { baseDate: date })) }
      : { type: "rainShapeOf", of: "雨の降り方", ok: false, why: rain.why },
  );

  // 台帳の意味（shared/wpe/ledger.ts）で数える物
  const agg = (meaning: string, of: string, from: string) => {
    const r = aggregateOf(meaning, station, daysFrom(from), { from, to: next }, { now });
    out.push(r.result ? factOf(meaning, of, r.result, from) : { type: meaning, of, from, ok: false, why: "why" in r.answer ? r.answer.why : "断られた" });
  };
  for (const [k, name] of [["max", "最高気温"], ["min", "最低気温"]] as const) {
    const d = dayDeltaOf(`delta.${k}`, station, daysFrom(first), { from: date, to: next }, { now });
    const v = d.viewed;
    out.push(v && v.d !== null ? { type: `delta.${k}`, of: `${name}の前の日との差`, ok: true, claim: v } : { type: `delta.${k}`, of: `${name}の前の日との差`, ok: false, why: v && v.d === null ? v.why : "why" in d.answer ? d.answer.why : "分からない" });
  }
  agg("run.maxUp", "最高気温が前の日より上がった日の続き", first);
  agg("run.maxDown", "最高気温が前の日より下がった日の続き", first);
  agg("streak.dryDays", "1mm以上の雨が無い日の続き", first);
  agg("period.highestMax", "この月のここまででいちばん高い最高気温", month);
  agg("period.lowestMax", "この月のここまででいちばん低い最高気温", month);
  agg("period.lowestMin", "この月のここまででいちばん低い最低気温", month);
  out.push(...monthSharesOf(station, date, daysFrom(month), now));
  for (const [k, name] of [["max", "最高気温"], ["min", "最低気温"]] as const) {
    const rows = daysFrom(month).map((d) => ({ date: d.date, row: d.row, fixed: d.fixed, fetchedAt: now }));
    out.push(factOf(opName(standingRank), `${name}の、この月のここまでの中の順位（high＝高い方から・low＝低い方から）`, run(standingRank, seriesOfDayRows(`day.${k}`, rows, { from: month, to: next }, { where: station }).series), month));
    // 上がり下がりの流れ
    const flow = (d: string): FlowDay | undefined => {
      const r = byDate.get(d);
      if (!r) return undefined;
      return { station, item: k, date: d, v: typeof r[k] === "number" && r.quality[k] !== "insufficient" ? (r[k] as number) : null, digits: 1, how: "observed", of: "day" };
    };
    const edges = Array.from({ length: FLOW_LOOKBACK }, (_, i) => addDays(date, i + 1 - FLOW_LOOKBACK)).map((to) => flowEdgeOf(flow(addDays(to, -1)), flow(to), addDays(to, -1), to, "observed"));
    out.push({ type: "flowStateOf", of: `${name}の上がり下がりの流れ（前の${FLOW_LOOKBACK}日）`, ok: true, claim: flowStateOf(edges) });
  }

  // この時季としての段・季節の中の位置・寒暖差
  const row = byDate.get(date);
  if (row) {
    for (const k of ["max", "min"] as const) {
      const c = usualTempClaimOf(date, dayValueClaim(row, station, k));
      const of = `${k === "max" ? "最高" : "最低"}気温の、この時季の中の段`;
      out.push(c.kind === "ok" ? { type: "usualOf", of, ok: true, claim: { side: c.side, ...c.answer }, ...saidOf(sayOneOf(USUAL_TEMP_MAIN, USUAL_TEMP_BY_ID, { ...c, weight: usualWeightOf(c) }, { baseDate: date })) } : { type: "usualOf", of, ok: false, why: c.why });
    }
    const n = x.normals?.days ? seasonNormalsOf(station, x.normals.period ?? null, x.normals.days) : null;
    const s = seasonTempClaimOf(date, dayValueClaim(row, station, "max"), n);
    // 図のための並び（series）は日ごとの平年値なので、材料には入れない
    if (s.kind === "ok") {
      const { series: _, ...claim } = s;
      out.push({ type: "seasonTempClaimOf", of: "最高気温の、季節の中の位置", ok: true, claim, ...saidOf(sayOneOf(SEASON_TEMP_MAIN, SEASON_TEMP_BY_ID, { ...s, weight: seasonWeightOf(s) }, { baseDate: date })) });
    } else out.push({ type: "seasonTempClaimOf", of: "最高気温の、季節の中の位置", ok: false, why: !n || s.kind === "loading" ? "平年値が無い" : s.why });
    const num = (v: unknown) => (typeof v === "number" ? v : null);
    const range = dayRangeOf(num(row.max), num(row.min));
    out.push(range == null ? { type: "dayRangeOf", of: "一日の寒暖差", ok: false, why: "最高か最低が無い" } : { type: "dayRangeOf", of: "一日の寒暖差", ok: true, claim: { d: range } });
  } else out.push({ type: "usualOf", of: "この時季の中の段", ok: false, why: "その日の行が無い" });

  // 1 時間ごとの並びから
  const hourDays = [{ date, rows: x.hours.filter((r) => r.date === date) }];
  const frame = { from: `${date}T00:00`, to: `${next}T00:00` };
  const hours = (v: string) => seriesOfHours(v, hourDays, frame, { where: station, fetchedAt: now });
  out.push(factOf(opName(seriesFeatures), "1時間ごとの雨の特徴", run(seriesFeatures, hours("hour.rain"))));
  for (const win of [1, 3]) out.push(factOf(opName(tempChange), `気温の${win}時間の変化でいちばん大きい物（毎正時の値）`, run(tempChange, hours("hour.temp"), { win })));
  return out;
}
