// 月・年の雨の入口（shared/claims/periodRain.ts periodRainOf）に渡す、計画の日ごとの入力を店から作る（実装計画 PR 3）。
// 画面は、選んだ日と時間帯から計画を 1 つ作り（planFor）、その計画からこの入力を 1 回だけ作って入口に渡す。
// 単独の値・組の差・主張・注記・AI に渡す数は、どれも入口の 1 つの答え（PeriodRain）から取る（別々に計算し直さない）。
// 読み込み中：日の記録がまだ（state empty）か、時間帯で絞るとき時間ごとの記録がこれから届く日がある側（月・年の集計の statsOf と同じ決まり）。
import type { ComparePlan } from "../shared/claims/plan";
import type { PeriodRain, PeriodRainInput } from "../shared/claims/periodRain";
import type { AggDay } from "../shared/wpe/publicPeriod";
import type { SunBandId } from "../shared/timeBands";
import { aggDayOf, bandDayOf } from "./bandRow";
import type { BandMiss } from "../shared/claims/bandMiss";
import type { WeatherStore } from "./data/store";
import type { MonthStats, Pairs } from "./ui/MonthReview";

export function rainInputOf(store: WeatherStore | null, station: string, plan: ComparePlan): PeriodRainInput {
  const parts: ReadonlySet<SunBandId> | null = plan.bands ? new Set(plan.bands as SunBandId[]) : null;
  // 帯の日は bandDayOf のわけも一緒に持つ（12/15 再審査 3 回目 K4-04 (c)：前は rowIn で行だけを取り、わけを捨てた）。
  const bandMiss: Record<string, BandMiss> = {};
  const side = (ds: readonly string[]): AggDay[] =>
    ds.map((d) => {
      const bd = bandDayOf(store, station, d, parts);
      if (bd.missing.rain) bandMiss[d] = bd.missing.rain;
      return aggDayOf(store, station, d, bd.row, parts);
    });
  const loadingOf = (ds: readonly string[]) => ds.some((d) => store?.getDay(station, d).state === "empty" || (parts != null && store?.getDay(station, d).row != null && store.hoursComing(station, d)));
  const a = side(plan.a);
  const b = side(plan.b);
  const onlyA = side(plan.onlyA);
  const onlyB = side(plan.onlyB);
  return {
    a,
    b,
    onlyA,
    onlyB,
    bands: plan.bands,
    ...(Object.keys(bandMiss).length ? { bandMiss } : {}),
    loading: { a: loadingOf([...plan.a, ...plan.onlyA]), b: loadingOf([...plan.b, ...plan.onlyB]) },
  };
}

/**
 * 月・年の集計（statsOf・pairsOf、雨を数えずに作ったもの）に、入口の雨の答えを入れる。表の行・寄りの言葉・注記・AI に渡す数が、
 * どれも同じ雨の答えを読むように。雨の答えが無い（選んだ日が 0）ときは、雨を値なしにする（数え直さない）。
 */
export function withRain(a: MonthStats, b: MonthStats, pr: Pairs, rain: PeriodRain | null): { a: MonthStats; b: MonthStats; pr: Pairs } {
  const side = (s: MonthStats, r: PeriodRain["a"] | null): MonthStats => {
    const { rain: _q, ...q } = s.q;
    const { rain: _u, ...usedDays } = s.usedDays;
    return { ...s, rain: r?.rain ?? null, q: { ...q, ...(r?.q.rain && Object.keys(r.q.rain).length ? { rain: r.q.rain } : {}) }, usedDays: { ...usedDays, ...(r?.usedDays?.rain ? { rain: r.usedDays.rain } : {}) } };
  };
  const { short, refused, ...rest } = pr;
  const { rain: _s, ...shortRest } = short ?? {};
  const { rain: _r, ...refusedRest } = refused ?? {};
  const p: Pairs = { ...rest };
  if (rain && rain.pair !== undefined) p.rain = rain.pair;
  else delete p.rain;
  const sh = { ...shortRest, ...(rain?.short ? { rain: { pairs: rain.short.pairs, expected: rain.short.expected } } : {}) };
  const rf = { ...refusedRest, ...(rain?.refused ? { rain: rain.refused } : {}) };
  if (Object.keys(sh).length) p.short = sh;
  if (Object.keys(rf).length) p.refused = rf;
  return { a: side(a, rain?.a ?? null), b: side(b, rain?.b ?? null), pr: p };
}
