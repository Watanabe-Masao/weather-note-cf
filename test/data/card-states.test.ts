// 札の状態（shared/claims/cardStates.ts）と、それを受け取る言葉（shared/words の 〜Said）：Worker の札が通る道。
// 同じ事実から、今の画面が作る文と同じ文になるかを、札の台帳の全部で照らす（道が 2 本になって別のことを言わないため）。
// 天気は種を決めた乱数で作る。1 年分の基準日を回すので、言う日と言わない日の両方がある（どちらも 1 回も無ければ落とす）。
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { lastYearMaxState, maxStates, minLowState, monthRainState, rainDryState, seasonTempState, solsticeState, usualMaxState, usualMinState } from "../../shared/claims/cardStates";
import { dayValueClaim } from "../../shared/claims/day";
import { lastYearDates } from "../../shared/claims/lastYearMax";
import { monthRainDates } from "../../shared/claims/monthRain";
import { seasonNormalsOf } from "../../shared/claims/seasonTemp";
import { solsticeClaimOf } from "../../shared/claims/solstice";
import { usualTempClaimOf } from "../../shared/claims/usualTemp";
import { addDays } from "../../shared/dates";
import { dayOf, stationIdOf } from "../../shared/facts";
import { readSaid, type Said } from "../../shared/said";
import { stated } from "../../shared/stated";
import { TODAY_CARDS, type TodayCardId } from "../../shared/todaySelect";
import type { WeatherRow } from "../../shared/types";
import { lastYearMaxSaid } from "../../shared/words/lastYearMax";
import { maxFlowSaid } from "../../shared/words/maxFlow";
import { maxNearSaid } from "../../shared/words/maxNear";
import { MIN_LOW, MIN_LOW_BY_ID, minLowSaid } from "../../shared/words/minLow";
import { MONTH_RAIN_BY_ID, MONTH_RAIN_MAIN, monthRainSaid } from "../../shared/words/monthRainDays";
import { RAIN_DRY_BY_ID, RAIN_DRY_LAST, RAIN_DRY_STREAK, rainDryLastSaid, rainDrySaid } from "../../shared/words/rainDry";
import { sayOneOf, type WordResult } from "../../shared/words/rule";
import { seasonTempSaid } from "../../shared/words/seasonTemp";
import { SOLSTICE_MAIN, SOLSTICE_WORDS_BY_ID, solsticeSaid } from "../../shared/words/solstice";
import { USUAL_TEMP_BY_ID, USUAL_TEMP_MAIN, usualTempSaid } from "../../shared/words/usualTemp";
import { aggDayOf } from "../../src/bandRow";
import { x1InputOf } from "../../src/data/x1/input";
import { lastYearCardOf } from "../../src/ui/todayAnswer/lastYearCard";
import { maxCardOf } from "../../src/ui/todayAnswer/maxLines";
import { minLowDates, minLowInputOf } from "../../src/ui/todayAnswer/minLowInput";
import { monthRainInputOf } from "../../src/ui/todayAnswer/monthRainInput";
import { RAIN_DAYS, rainInputOf } from "../../src/ui/todayAnswer/NearWords";
import { seasonCardOf } from "../../src/ui/todayAnswer/seasonCard";
import { monthRainWeighed, monthRainWeightOf } from "../../shared/weight/monthRain";
import { seasonTempWeighed } from "../../shared/weight/seasonTemp";
import { usualTempWeighed, usualWeightOf } from "../../shared/weight/usualTemp";
import { day, STATION } from "../support/stage2Examples";
import { fakeStore } from "../support/store";

const PLACE = stationIdOf(STATION)!;
const NORMALS = {
  period: "1991-2020",
  days: new Map(
    readFileSync("research/standing-normal/data/kochi_normals_1991-2020.csv", "utf8")
      .trim()
      .split("\n")
      .slice(1)
      .map((l) => l.split(","))
      .map(([md, , max]) => [md!, { md: md!, max: Number(max) }] as const),
  ),
};
/** 種を決めた乱数（mulberry32）。 */
function random(seed: number) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const r = random(20261224);
const tenth = (v: number) => Math.round(v * 10) / 10;
const rows = new Map<string, WeatherRow>();
for (let d = "2025-06-01"; d <= "2027-01-31"; d = addDays(d, 1)) {
  const max = tenth(NORMALS.days.get(d.slice(5))!.max! + (r() - 0.5) * 14);
  rows.set(d, day(d, "actual", max, tenth(max - 6 - r() * 6), r() < 0.25 ? tenth(1 + r() * 20) : 0));
}
const hour = (date: string, n: number, temp: number) => ({ ...day(date, "actual", 0, 0, 0), n, temp, provider: "JMA-amedas" }) as unknown as WeatherRow;
const hours = (date: string, peak: number, upTo: number) => Array.from({ length: upTo }, (_, i) => hour(date, i + 1, i + 1 === 14 ? peak : tenth(peak - 4)));
const forecast = (date: string, today: string, v: number) => ({ date, weather: null, min: null, popDay: null, pop6: [], reliability: null, max: { v, from: { kind: "VPFW50", issuedAt: `${today}T11:00:00+09:00`, issueId: "x", place: "390010", placeName: "中部" } } });

/** 基準日 today の 15 時半の店：今日と明日は予報、昨日までは確定の観測。 */
function scene(today: string) {
  const [yday, tmrw] = [addDays(today, -1), addDays(today, 1)];
  const maxOf = (d: string) => Number(rows.get(d)!.max);
  const fc = { [today]: Math.round(maxOf(today)), [tmrw]: Math.round(maxOf(tmrw)) };
  const days: Record<string, WeatherRow | null> = Object.fromEntries([...rows].filter(([d]) => d < today));
  for (const d of [today, tmrw]) days[d] = day(d, "forecast", fc[d]!, Number(rows.get(d)!.min), 0);
  const store = fakeStore({
    days,
    other: "ready",
    kind: "fixed",
    fetchedAt: (d) => Date.parse(`${addDays(d, 3)}T00:00:00+09:00`),
    hours: { [today]: hours(today, tenth(maxOf(today) - 0.4), 15), [yday]: hours(yday, maxOf(yday), 24) },
    hoursAsked: [today, yday],
    official: { [today]: forecast(today, today, fc[today]!), [tmrw]: forecast(tmrw, today, fc[tmrw]!) },
  });
  const now = Date.parse(`${today}T15:30:00+09:00`);
  const agg = (d: string) => aggDayOf(store, STATION, d, store.getDay(STATION, d).row ?? null);
  return { store, now, agg, yday, row: store.getDay(STATION, today).row! };
}
const text = (s: Said | null | undefined) => (s == null ? null : readSaid(s));
const old = (w: WordResult | null | undefined) => (w?.kind === "accepted" ? w.text : null);

/** はじめから Worker だけが作る札（照らす画面の道が無い）。文と値は test/data/season-first-card.test.ts と since-rank-card.test.ts・rain-shape-card.test.ts・edge-time-card.test.ts・night-fall-card.test.ts・spread-card.test.ts・month-rain-rank.test.ts が手で数えた答えと照らす。 */
const WORKER_ONLY = ["firstCold", "firstWarm", "edgeMax", "edgeMin", "nightFall", "spreadRange", "spreadSun", "spreadDew", "rainShape", "sinceMax", "sinceMin", "sinceRain", "monthRainRank"] as const satisfies readonly TodayCardId[];
type OnScreen = Exclude<TodayCardId, (typeof WORKER_ONLY)[number]>;
const onScreen = (id: TodayCardId): id is OnScreen => !(WORKER_ONLY as readonly TodayCardId[]).includes(id);
/** 札ごとの [Worker の道の文, 今の画面の文]。台帳に札が増えたら、ここに書くまで型が合わない。 */
const PATHS: Record<OnScreen, (today: string, s: ReturnType<typeof scene>) => [(string | null)[], (string | null)[]]> = {
  rainDry: (t, { store, agg }) => {
    const st = rainDryState(dayOf(t), PLACE, Array.from({ length: RAIN_DAYS }, (_, i) => agg(addDays(t, i - RAIN_DAYS))));
    const i = rainInputOf(store, STATION, t);
    if (i === "loading") throw new Error("loading");
    return [[text(st && rainDrySaid(st)), text(st && rainDryLastSaid(st))], [RAIN_DRY_STREAK, RAIN_DRY_LAST].map((ids) => old(i && sayOneOf(ids, RAIN_DRY_BY_ID, i, { baseDate: t })))];
  },
  minLow: (t, { store, agg, yday }) => {
    const ds = [t, yday];
    const st = ds.map((d) => minLowState(dayOf(t), PLACE, store.getDay(STATION, d).row!, minLowDates(d).filter((x) => x < d).map(agg)));
    return [
      st.map((s) => text(s && minLowSaid(s))),
      ds.map((d) => {
        const i = minLowInputOf(store, STATION, d);
        if (i === "loading") throw new Error("loading");
        return old(i && sayOneOf(MIN_LOW.map((x) => x.id), MIN_LOW_BY_ID, i, { baseDate: t }));
      }),
    ];
  },
  lastYearMax: (t, { store, agg, row }) => {
    const st = lastYearMaxState(dayOf(t), PLACE, row, lastYearDates(t).map(agg), { soFar: tenth(Number(rows.get(t)!.max) - 0.4) });
    return [[text(st && lastYearMaxSaid(st))], [old(lastYearCardOf(store, STATION, t)?.result)]];
  },
  seasonTemp: (t, { row }) => {
    const st = seasonTempState(dayOf(t), PLACE, row, seasonNormalsOf(STATION, NORMALS.period, [...NORMALS.days.values()]));
    return [[text(st && seasonTempSaid(seasonTempWeighed(st)))], [old(seasonCardOf(t, STATION, row, NORMALS)?.result)]];
  },
  usualMax: (t, { row }) => usual(t, row, "max"),
  usualMin: (t, { row }) => usual(t, row, "min"),
  monthRainDays: (t, { store, agg }) => {
    const { a, b } = monthRainDates(t);
    const st = monthRainState(dayOf(t), PLACE, [...a, ...b].map(agg));
    const i = monthRainInputOf(store, STATION, t);
    if (i === "loading") throw new Error("loading");
    return [[text(st && monthRainSaid(monthRainWeighed(st)))], [old(i && sayOneOf(MONTH_RAIN_MAIN, MONTH_RAIN_BY_ID, { ...i, weight: monthRainWeightOf(i) }, { baseDate: t }))]];
  },
  maxFlow: (t, { store, now, yday }) => {
    const s = maxStates(dayOf(t), x1InputOf(store, STATION, t, t, now), x1InputOf(store, STATION, yday, t, now));
    const card = maxCardOf(store, STATION, t, now);
    const said = [maxFlowSaid(s.flow) ?? maxNearSaid(s.ahead), maxNearSaid(s.soFar), maxNearSaid(s.past)].map(text).filter((x) => x != null);
    return [said, card ? [card.say, ...card.basis] : []];
  },
  solstice: (t) => {
    const st = solsticeState(dayOf(t), PLACE);
    const c = solsticeClaimOf(t, STATION);
    return [[text(st && solsticeSaid(st))], [c.kind === "ok" ? old(sayOneOf(SOLSTICE_MAIN, SOLSTICE_WORDS_BY_ID, c, { baseDate: t })) : null]];
  },
};
function usual(t: string, row: WeatherRow, item: "max" | "min"): [(string | null)[], (string | null)[]] {
  const st = (item === "max" ? usualMaxState : usualMinState)(dayOf(t), PLACE, row);
  const c = usualTempClaimOf(t, dayValueClaim(row, STATION, item));
  return [[text(st && usualTempSaid(usualTempWeighed(st)))], [c.kind === "ok" ? old(sayOneOf(USUAL_TEMP_MAIN, USUAL_TEMP_BY_ID, { ...c, weight: usualWeightOf(c) }, { baseDate: t })) : null]];
}

describe("Worker の札の道は、今の画面と同じ文を作る", () => {
  const DAYS = Array.from({ length: 365 }, (_, i) => addDays("2026-01-20", i));
  const scenes = DAYS.map((t) => [t, scene(t)] as const);
  /** どの日も言う札（言わない日が無くてよい）。 */
  const ALWAYS = new Set<TodayCardId>(["maxFlow", "usualMax", "usualMin"]);
  for (const id of TODAY_CARDS.map((c) => c.id).filter(onScreen))
    it(`${id}：365 日の全部で同じ`, () => {
      let [said, quiet] = [0, 0];
      for (const [t, s] of scenes) {
        const [worker, screen] = PATHS[id](t, s);
        expect(worker, t).toEqual(screen);
        if (worker.some((x) => x != null)) said++;
        else quiet++;
      }
      expect(said, "言う日がある").toBeGreaterThan(0);
      if (!ALWAYS.has(id)) expect(quiet, "言わない日がある").toBeGreaterThan(0);
    });
});

describe("状態の型を通らない物は、言葉に渡せない", () => {
  const t = "2026-12-24";
  const c = solsticeClaimOf(t, STATION);
  if (c.kind !== "ok") throw new Error("no");
  it("主張をそのまま渡すと、型が合わず、偽っても落ちる", () => {
    // @ts-expect-error 状態の型を通していない
    expect(() => solsticeSaid({ day: t, of: c })).toThrow(TypeError);
  });
  it("別の札の状態は、型が合わない", () => {
    const s = solsticeState(dayOf(t), PLACE)!;
    // @ts-expect-error 冬至の状態を、最高気温の言葉へ渡した
    expect(() => maxFlowSaid(s)).toThrow();
  });
  it("基準日の違う状態では言わない（今日の札が、きのう決めた状態から「今日」と言わない）", () => {
    expect(solsticeSaid(stated({ day: addDays(t, 1), of: c }))).toBeNull();
  });
});
