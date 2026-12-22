// 期間の集計（shared/wpe/ops/agg.ts）・公開の入口（public.ts の aggregateOf）・意味の台帳（shared/wpe/ledger.ts）の試験
// （WPE M6 Phase 7 P0c、集計の契約 設計 第3版 2-3・2-5・2-8・3・4 章）。
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { WeatherRow } from "../../shared/types";
import { DATA_MEANINGS, MEANINGS, PLANNED } from "../../shared/wpe/ledger";
import { opName, run } from "../../shared/wpe/op";
import { aggCount, aggMean, aggSum } from "../../shared/wpe/ops/agg";
import { type AggDay, aggregateOf } from "../../shared/wpe/publicPeriod";
import { OPS } from "../../shared/wpe/registry";
import { seriesOfDayRows } from "../../shared/wpe/series";
import type { Finding, Outcome, Shortage } from "../../shared/wpe/types";
import { opUsers } from "./opSources";

const fin = (o?: Outcome) => (o && "finding" in o ? o.finding : undefined);
/** 結果の両方の形（finding・short）を読むための型（試験だけ）。 */
const runA = run as unknown as (...a: Parameters<typeof run>) => { finding?: Finding; short?: Shortage };

const FETCHED = Date.parse("2026-12-07T00:00:00Z");
const NOW = "2026-12-07T10:00";
const row = (date: string, o: Partial<WeatherRow> = {}): WeatherRow => ({ date, n: 0, type: "actual", provider: "JMA", raw: {}, quality: {}, temp: 10, max: 15, min: 5, rain: 2, sun: 5, ...o });
const dates = (from: string, n: number) => Array.from({ length: n }, (_, i) => new Date(Date.parse(`${from}T00:00:00Z`) + i * 864e5).toISOString().slice(0, 10));
/** 11 月（30 日）。missing の日は行が無い。 */
const month = (missing: string[] = [], o: (d: string) => Partial<WeatherRow> = () => ({})): AggDay[] =>
  dates("2026-11-01", 30)
    .filter((d) => !missing.includes(d))
    .map((d) => ({ date: d, row: row(d, o(d)), fixed: true, fetchedAt: FETCHED }));
const NOV = { from: "2026-11-01", to: "2026-12-01" };
const series = (varId: string, days: AggDay[]) =>
  seriesOfDayRows(varId, days.map((d) => ({ date: d.date, row: d.row, fixed: d.fixed, fetchedAt: "2026-12-07T09:00" })), NOV).series;

describe("期間の平均（agg.mean@1、集計の契約 Q7 B2）", () => {
  it("そろっていれば平均。推定の印も札も無い", () => {
    const f = runA(aggMean, series("day.temp", month())).finding!;
    expect(f.claim).toMatchObject({ v: 10, expected: 30, used: 30, missing: 0, over: 0 });
    expect(f.estimated).toBeUndefined();
  });
  it("欠けが予定の日数の 10% まで（30 日なら 3 日）なら推定の印、超えたら値は出して札（over）", () => {
    const three = runA(aggMean, series("day.temp", month(["2026-11-02", "2026-11-03", "2026-11-04"]))).finding!;
    expect([three.claim.over, three.estimated]).toEqual([0, ["v"]]);
    const four = runA(aggMean, series("day.temp", month(["2026-11-02", "2026-11-03", "2026-11-04", "2026-11-05"]))).finding!;
    expect([four.claim.v, four.claim.over, four.estimated]).toEqual([10, 1, ["v"]]);
  });
  it("2 日に満たなければ足りない（出さない）。資料不足の日は外して数える", () => {
    expect(runA(aggMean, series("day.temp", month(dates("2026-11-02", 29)))).short).toMatchObject({ have: 1, need: 2 });
    const ins = runA(aggMean, series("day.max", month([], (d) => (d === "2026-11-05" ? { max: 40, quality: { max: "insufficient" } } : {})))).finding!;
    expect([ins.claim.v, ins.claim.used, ins.excluded]).toEqual([15, 29, [{ t: "2026-11-05", why: "insufficient" }]]);
  });
});

describe("期間の合計（agg.sum@1、集計の契約 Q2）", () => {
  it("そろっていれば合計。欠けがあれば下限（「少なくとも」）。下限が 0 でも事実を返す（「—」と言うのは見せ方）", () => {
    expect(runA(aggSum, series("day.rain", month())).finding!).toMatchObject({ claim: { v: 60, missing: 0 } });
    expect(runA(aggSum, series("day.rain", month())).finding!.lower).toBeUndefined();
    const part = runA(aggSum, series("day.rain", month(["2026-11-10"]))).finding!;
    expect([part.claim.v, part.lower]).toEqual([58, ["v"]]);
    const dry = runA(aggSum, series("day.rain", month(["2026-11-10"], () => ({ rain: 0 })))).finding!;
    expect([dry.claim.v, dry.lower]).toEqual([0, ["v"]]);
  });
  it("負になりうる量の合計は材料にしない（気温の合計は登録で断る）", () => {
    expect(() => runA(aggSum, series("day.temp", month()))).toThrow(/sum の値だけ|材料に day.temp は無い/);
  });
});

describe("線を満たす日の数（agg.count@2、集計の契約 2-5 の 3 値）", () => {
  it("欠けた日は不明として数え、成立の日数は下限", () => {
    const wet = (d: string) => ({ rain: d <= "2026-11-05" ? 3 : 0 });
    expect(runA(aggCount, series("day.rain", month([], wet))).finding!).toMatchObject({ claim: { n: 5, unknownDays: 0 } });
    const part = runA(aggCount, series("day.rain", month(["2026-11-20"], wet))).finding!;
    expect([part.claim.n, part.claim.unknownDays, part.lower]).toEqual([5, 1, ["n"]]);
    expect(runA(aggCount, series("day.max", month()), { value: 30 }).finding!.params.value).toBe(30);
  });
  it("線の向き：below 0 は以上（ちょうどの値も数える）、below 1 は未満（ちょうどの値は数えない。冬日 0℃ 未満）", () => {
    const lows = (d: string) => ({ min: d === "2026-11-03" ? -0.1 : d === "2026-11-04" ? 0 : 5 });
    expect(runA(aggCount, series("day.min", month([], lows)), { value: 0, below: 1 }).finding!.claim.n).toBe(1);
    expect(runA(aggCount, series("day.min", month([], lows)), { value: 0, below: 0 }).finding!.claim.n).toBe(29);
  });
});

describe("公開の入口 aggregateOf（意味の台帳の名前だけ）", () => {
  it("台帳の意味で集計する。今月の途中でも、終わった日だけを渡せば過去の観測として通る", () => {
    const r = aggregateOf("period.rainTotal", "47893", month(), NOV, { now: NOW });
    expect(r.answer).toMatchObject({ ok: true, asset: "agg.sum@1" });
    expect(fin(r.result)?.claim.v).toBe(60);
    expect(r.facts?.fixed.length).toBe(30);
  });
  it("台帳に無い名前は断る（変数と集め方を自由に受けない）", () => {
    expect(aggregateOf("period.tempSum", "47893", month(), NOV, { now: NOW }).answer).toMatchObject({ ok: false, refused: "unknown-meaning" });
  });
  it("予報の行（今日）は使わない。確定前の観測の日は使い、どの日かを返す", () => {
    const days = month([], () => ({}));
    days[29] = { date: "2026-11-30", row: row("2026-11-30", { type: "forecast", provider: "Open-Meteo", rain: 30 }), fixed: false, fetchedAt: FETCHED };
    days[28] = { ...days[28], fixed: false };
    const r = aggregateOf("period.rainTotal", "47893", days, NOV, { now: NOW });
    expect([fin(r.result)?.claim.v, fin(r.result)?.lower]).toEqual([58, ["v"]]);
    expect([r.facts?.provisional, r.facts?.excluded]).toEqual([["2026-11-29"], [{ date: "2026-11-30", why: "予報の行" }]]);
  });
  it("冬日の数は、台帳の線（0℃ 未満）で数える。ちょうど 0.0℃ は冬日でない（12/20：前は月の概要が自前で数えていた）", () => {
    const r = aggregateOf("period.winterDays", "47893", month([], (d) => ({ min: d === "2026-11-03" ? -0.1 : d === "2026-11-04" ? 0 : 5 })), NOV, { now: NOW });
    expect([fin(r.result)?.claim.n, fin(r.result)?.params.value, fin(r.result)?.params.below]).toEqual([1, 0, 1]);
  });
  it("雨の日の数は、台帳の閾値（1 mm）で数え、結果の params に残る", () => {
    const r = aggregateOf("period.rainDays", "47893", month([], (d) => ({ rain: d === "2026-11-03" ? 0.5 : d === "2026-11-04" ? 1 : 0 })), NOV, { now: NOW });
    expect([fin(r.result)?.claim.n, fin(r.result)?.params.value, fin(r.result)?.params.below]).toEqual([1, 1, 0]);
  });
});

describe("意味の台帳と見張り（集計の契約 4 章：照らし 1・2、3 章の見張り）", () => {
  const calc = JSON.parse(readFileSync(join(__dirname, "calc-sites.json"), "utf8")) as Record<string, { cls: string }>;
  const weather = Object.keys(calc).filter((k) => calc[k].cls === "weather");
  it("照らし 1：calc-sites の気象の計算の識別子は、どれも台帳（移す段・残す理由・対象外の理由、か移した意味）にある。台帳に calc-sites に無い識別子は残らない", () => {
    const moved = new Set(MEANINGS.flatMap((m) => m.movedFrom));
    expect(weather.filter((k) => !(k in PLANNED) && !moved.has(k))).toEqual([]);
    expect(Object.keys(PLANNED).filter((k) => !(k in calc))).toEqual([]);
  });
  it("照らし 2：台帳の意味の演算は登録にあり、材料に変数がある。名前は重ならない", () => {
    for (const m of MEANINGS) {
      const op = OPS.find((o) => opName(o) === m.op);
      expect(op, m.id).toBeDefined();
      expect(op!.needs, m.id).toContain(m.var);
    }
    expect(new Set([...MEANINGS, ...DATA_MEANINGS].map((m) => m.id)).size).toBe(MEANINGS.length + DATA_MEANINGS.length);
  });
  it("照らし 2（データの層の正本、K2・K3）：正本の export が実在し、移し替え前の場所は calc-sites から消えている（移した）", () => {
    for (const m of DATA_MEANINGS) {
      const [file, name] = m.at.split("#");
      expect(readFileSync(join(__dirname, "../..", file), "utf8"), m.id).toMatch(new RegExp(`export (function|const) ${name}\\b`));
      expect(m.movedFrom.filter((k) => k in calc), m.id).toEqual([]);
      expect(m.movedFrom.filter((k) => k in PLANNED), m.id).toEqual([]);
    }
  });
  it("見張り：画面・文（src）は集計の演算（agg.*）を直に使わない（公開の入口 aggregateOf だけ）", () => {
    const users = opUsers();
    expect(Object.keys(users).filter((n) => n.startsWith("agg."))).toEqual([]);
  });
});
