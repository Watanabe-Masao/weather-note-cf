// 月・年の雨の主張の入口（12/15 再審査 2 回目のあとの「月・年の雨の実装計画」PR 2、渡辺さんの方針 14:44）。
// 前は、主張を作る入口（monthRainClaims・yearRainClaims）が、確かめた計画と、別に計算した単独の値・組の差を、別々の引数で受けていた。
// 同じ計画から出た結果かを確かめないので、11/1〜2 の計画に 11/5〜6 で計算した差を渡すと、11/1〜2 の鍵にその値が付いた（K3-02・R05）。
// ここでは、計画と、計画の日ごとの入力だけを受け、計算（WPE の公開の入口）と主張を 1 か所で続けて作る。出来合いの差や集計は受けない。
//   1. 計画が問いを決める（鍵）：選んだ日・相手・相手の無い日・時間帯。
//   2. 演算が答えと根拠を返す：単独の値（aggregateOf と採否 adoption）と組の差（pairDiffOf・pairDiffWithOnlyOf と使った組）。
//   3. 主張はその結果からだけ作る（期間の主張の決まり shared/claims/period.ts）。
// 入力の確かめ：側ごとの日が計画の日と同じ並びで同じ日（足りない・余る・別の日・別の時間帯は断る）。行の無い日も、その日の入力として渡す（row: null）。
import { type AggDay, aggregateOf, pairDiffOf, pairDiffWithOnlyOf, type PairDiff, type PairShort } from "../wpe/publicPeriod";
import { addDays } from "../dates";
import { checkedPlan, type ComparePlan } from "./plan";
import { monthRainClaims, type PeriodSide, yearRainClaims } from "./period";
import type { Claim } from "./types";

const MEANING = "period.rainTotal";

/** 計画の日ごとの入力（側ごと）。並びは計画と同じ。帯は計画と同じもの。 */
export interface PeriodRainInput {
  a: readonly AggDay[];
  b: readonly AggDay[];
  onlyA: readonly AggDay[];
  onlyB: readonly AggDay[];
  /** 帯（計画の帯と同じ。1 日まるごとなら null）。 */
  bands: readonly string[] | null;
  /** 読み込み中の日がある側（店の状態から呼ぶ側が決める）。 */
  loading: { a: boolean; b: boolean };
  /** 試験の「今」（取得の時刻の確かめに使う）。 */
  now?: string;
  /**
   * 時間帯で絞った日の雨を値にしなかったわけ（日付ごと。src/bandRow.ts bandDayOf の missing.rain をそのまま運ぶ。12/15 再審査 3 回目 K4-04 (c)）。
   * 帯の日は行を作り直すので、演算には「その項目の値が無い」としか見えない。外した日のわけを、ここで帯のわけに替える。
   */
  bandMiss?: Readonly<Record<string, { why: string; hours?: readonly { hour: number; why: string }[] }>>;
}

/** 計画と結び付いた雨の答え。主張と、主張を作った結果（画面の注記や AI に渡す数が使う）を一緒に持つ。 */
export interface PeriodRain {
  readonly plan: ComparePlan;
  readonly claims: Claim[];
  readonly a: PeriodSide;
  readonly b: PeriodSide;
  /** 組の差。undefined＝読み込み中、null＝組が足りない・断った。 */
  readonly pair: PairDiff | null | undefined;
  readonly short?: PairShort;
  readonly refused?: { code: string; why: string };
}

const same = (x: readonly string[], y: readonly string[]) => x.length === y.length && x.every((d, i) => d === y[i]);
const frameOf = (ds: readonly AggDay[]) => {
  const s = ds.map((d) => d.date).sort();
  return { from: s[0]!, to: addDays(s[s.length - 1]!, 1) };
};

function checkInput(plan: ComparePlan, input: PeriodRainInput) {
  for (const [side, want] of [["a", plan.a], ["b", plan.b], ["onlyA", plan.onlyA], ["onlyB", plan.onlyB]] as const) {
    if (!same(input[side].map((d) => d.date), want)) throw new Error(`雨の入口：${side} の日が計画の日と違う`);
    // 行そのものもその日の物か（12/15 再審査 3 回目 K4-07 (a)：札が 11/1 で行が 11/5 の物でも、11/1 の鍵に値が付いた）。
    // 帯の行は入力を作る所（src/periodRainInput.ts rainInputOf → bandDayOf）が、その日の時間ごとの記録から作る。行の日付は同じ。
    const wrong = input[side].find((d) => d.row != null && d.row.date !== d.date);
    if (wrong) throw new Error(`雨の入口：${side} の ${wrong.date} の行が別の日（${wrong.row!.date}）`);
  }
  if (!same(input.bands ?? [], plan.bands ?? [])) throw new Error("雨の入口：時間帯が計画と違う");
}

const bandWhy = (m: NonNullable<PeriodRainInput["bandMiss"]>[string]) => (m.hours?.length ? `${m.why}（${m.hours.map((h) => `${h.hour}時：${h.why}`).join("・")}）` : m.why);

/**
 * 単独の値の側：演算の答えと採否から（使った日・確定前の印・下限・外した日とわけ）。
 * 入口が断ったら、断ったわけを持つ（12/15 再審査 3 回目 K4-04 (a)：前は「判定できない」になり、わけが消えた）。
 * 外した日とわけは演算の採否（adoption.excluded）から。帯の日は bandMiss のわけに替える（K4-04 (b)(c)）。
 */
function sideOf(place: string, days: readonly AggDay[], loading: boolean, now?: string, bandMiss?: PeriodRainInput["bandMiss"]): PeriodSide {
  if (!days.length) return { rain: null, q: {} };
  if (loading) return { rain: null, loading: true, q: {} };
  const r = aggregateOf(MEANING, place, [...days].sort((x, y) => (x.date < y.date ? -1 : 1)), frameOf(days), now ? { now } : {});
  if (!r.answer.ok) return { rain: null, q: {}, refused: { code: String(r.answer.refused), why: r.answer.why } };
  const excluded = (r.adoption?.excluded ?? []).map((x) => (bandMiss?.[x.date] ? { date: x.date, why: bandWhy(bandMiss[x.date]!) } : x));
  const ex = excluded.length ? { excluded: { rain: excluded } } : {};
  if (!(r.result && "finding" in r.result)) return { rain: null, q: {}, ...ex };
  const f = r.result.finding;
  const used = r.adoption?.used ?? [];
  return {
    ...ex,
    rain: f.claim.v as number,
    q: { rain: { ...(f.lower?.length ? { lower: true as const } : {}), ...(used.some((u) => !u.fixed) ? { prov: true as const } : {}) } },
    usedDays: { rain: used.map((u) => u.date) },
  };
}

/** 月・年の雨の主張を、計画と計画の日ごとの入力から作る。 */
export function periodRainOf(p: { place: string; grain: "month" | "year"; plan: ComparePlan }, input: PeriodRainInput): PeriodRain {
  const plan = checkedPlan(p.plan);
  checkInput(plan, input);
  const cal = plan.partner === "calendar";
  if ((p.grain === "year") !== cal) throw new Error("雨の入口：粒度と比べ方が合わない（月は前年同曜日、年は暦の前年）");
  const req = input.now ? { now: input.now } : {};
  const a = sideOf(p.place, [...input.a, ...input.onlyA], input.loading.a, input.now, input.bandMiss);
  const b = sideOf(p.place, [...input.b, ...input.onlyB], input.loading.b, input.now, input.bandMiss);
  let pair: PairDiff | null | undefined;
  let short: PairShort | undefined;
  let refused: { code: string; why: string } | undefined;
  if (input.loading.a || input.loading.b || !input.a.length) pair = undefined;
  else {
    const r = cal
      ? pairDiffWithOnlyOf(MEANING, p.place, { a: input.a, b: input.b }, { a: input.onlyA, b: input.onlyB }, req)
      : pairDiffOf(MEANING, p.place, { a: input.a, b: input.b }, { a: frameOf(input.a), b: frameOf(input.b) }, req);
    pair = r.result && "d" in r.result ? r.result : null;
    if (r.result && "short" in r.result) short = r.result.short;
    else if (!r.answer.ok) refused = { code: String(r.answer.refused), why: r.answer.why };
  }
  const claimsIn = { place: p.place, grain: p.grain, plan, a, b, pair, ...(short ? { short: { pairs: short.pairs, expected: short.expected } } : {}), ...(refused ? { refused } : {}) };
  const claims = cal ? yearRainClaims(claimsIn) : monthRainClaims(claimsIn);
  return Object.freeze({ plan, claims, a, b, pair, ...(short ? { short } : {}), ...(refused ? { refused } : {}) });
}
