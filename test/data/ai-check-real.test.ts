// AI の文の検査を、文を作る所の実際の出力と、それを機械的に壊した言い換えで確かめる（段3 の最初の条件 3、SA-C-07）。
// 1 文の検査（verifyLine）は、日・比較日の気づき（AI に渡す決まりの文、src/data/summaryAi.ts）を、画面と同じ入口（dayInputOf・pairInputOf）から作る。
// 月のふりかえりの検査（verifyReview）は、AI に渡す事実（reviewChosen(reviewFacts(…))）を、画面と同じ集計（statsOf・pairsOf → reviewWireOf）から作る。
// どの文も「そのままなら通す」「向き・数・相手のどれを 1 つ入れ替えても断る」。壊し方の種類ごとに、当たった件数が 0 でないことも確かめる。
import { noonOf } from "../support/x1";
import { describe, it } from "vitest";
import { addDays } from "../../shared/dates";
import { dayInsights } from "../../shared/insightText";
import { pairInsights } from "../../shared/insights";
import { verifyLine } from "../../shared/insights/verify";
import { sameWeekdayBack } from "../../shared/prevYear";
import { reviewChosen, reviewFacts, verifyReview } from "../../shared/reviewText";
import type { WeatherRow } from "../../shared/types";
import { dayInputOf, pairInputOf } from "../../src/data/insightInput";
import { standoutsOf } from "../../src/monthReport";
import { reviewWireOf } from "../../src/monthWire";
import { pairsOf, statsOf } from "../../src/ui/MonthReview";
import { type SwapKind, swapsOf } from "../support/aiSwaps";
import { FIXED, fakeStore, storeWith } from "../support/store";

const ST = "47893";
const TODAY = "2026-12-13";
const R = (date: string, type: "actual" | "forecast", o: Record<string, unknown> = {}) =>
  ({ date, n: +date.slice(8), type, provider: "JMA", raw: {}, quality: {}, max: 20.04, min: 12.06, temp: 16.04, rain: 0, sun: 4.04, ...o }) as unknown as WeatherRow;
function rows(from: string, n: number, over: (d: string, i: number) => Record<string, unknown> = () => ({})): Record<string, WeatherRow> {
  const out: Record<string, WeatherRow> = {};
  for (let i = 0; i < n; i++) {
    const d = addDays(from, i);
    out[d] = R(d, d > TODAY ? "forecast" : "actual", over(d, i));
  }
  return out;
}
// 日ごとに少しずつ違う値（向き・順位・週の差の文が出るように）。
const wavy = (d: string, i: number) => ({ max: 18.04 + ((i * 7) % 11) * 0.6, min: 9.06 + ((i * 5) % 9) * 0.5, rain: i % 6 === 0 ? 4.04 + i / 10 : 0, sun: 2.04 + (i % 5) });
const base = { ...rows("2025-10-20", 90, wavy), ...rows("2026-10-20", 70, wavy) };

/** AI に渡す決まりの文（日・比較日の気づき）。 */
function ruleLines(): string[] {
  const store = storeWith(FIXED, base);
  const cold = storeWith(FIXED, { ...base, "2026-12-12": R("2026-12-12", "actual", { max: 5.04 }) });
  const out = [
    ...["2026-12-10", "2026-12-12", TODAY, "2026-12-16"].flatMap((d) => dayInsights(dayInputOf(store as never, ST, d, TODAY, null, noonOf(TODAY))).map((i) => i.text)),
    ...dayInsights(dayInputOf(cold as never, ST, "2026-12-12", TODAY, null, noonOf(TODAY))).map((i) => i.text),
    ...pairInsights(pairInputOf(store as never, ST, "2026-12-10", "2025-12-10", null, TODAY)).map((i) => i.text),
    ...pairInsights(pairInputOf(store as never, ST, "2026-12-10", "2026-12-03", null, TODAY)).map((i) => i.text),
  ];
  return [...new Set(out)].filter((t) => /\d/.test(t));
}

/** AI に渡す月の事実（画面と同じ集計から）。 */
function monthFacts(): string[][] {
  const days = Array.from({ length: 30 }, (_, i) => `2026-11-${String(i + 1).padStart(2, "0")}`);
  const daysB = days.map((d) => sameWeekdayBack(d));
  const row = (d: string, o: Partial<WeatherRow>) => ({ date: d, n: +d.slice(8), type: "actual", provider: "JMA", raw: {}, quality: {}, temp: 15, max: 20, min: 10, rain: 0, sun: 6, ...o }) as WeatherRow;
  const make = (a: (d: string, i: number) => WeatherRow | null, b: (d: string, i: number) => WeatherRow | null) => {
    const store = fakeStore({ days: Object.fromEntries([...days.map((d, i) => [d, a(d, i)]), ...daysB.map((d, i) => [d, b(d, i)])]), other: "ready", kind: "fixed", fetchedAt: Date.parse("2026-12-05T00:00:00Z") });
    const sa = statsOf(store, ST, days);
    const sb = statsOf(store, ST, daysB);
    const w = reviewWireOf({ month: "2026-11", sel: days, a: sa, b: sb, pr: pairsOf(store, ST, days, daysB), recent: undefined, standouts: standoutsOf(sa.rows, days) });
    return reviewChosen(reviewFacts(w!));
  };
  return [
    // そろった月：今年は雨が多く、雨の日も多い
    make((d, i) => row(d, { rain: i % 4 === 0 ? 8.5 : 0, max: 20 + i / 10, min: 9 + i / 20 }), (d, i) => row(d, { rain: i % 7 === 0 ? 5 : 0, max: 19, min: 10 })),
    // 今年は雨が少ない月
    make((d, i) => row(d, { rain: i % 10 === 0 ? 3 : 0 }), (d, i) => row(d, { rain: i % 3 === 0 ? 6 : 0 })),
    // 欠けた日がある月（雨の量は下限）
    make((d, i) => (i === 5 ? null : row(d, { rain: i % 5 === 0 ? 7 : 0 })), (d, i) => row(d, { rain: i % 4 === 0 ? 2 : 0 })),
  ];
}

function tally(cases: { kind: SwapKind; ok: boolean; msg: string }[], kinds: SwapKind[] = ["向き", "数", "相手"]) {
  const errors = cases.filter((c) => !c.ok).map((c) => c.msg);
  for (const k of kinds) if (!cases.some((c) => c.kind === k)) errors.push(`壊し方「${k}」が 1 件も当たらない（場面が種類を踏んでいない）`);
  if (errors.length) throw new Error(errors.join("\n"));
}

describe("1 文の検査（日・比較日の気づき）：実際の決まりの文と、機械的に壊した言い換え", () => {
  const lines = ruleLines();
  it("決まりの文はそのまま通す", () => {
    if (lines.length < 8) throw new Error(`場面から文が少ない：${lines.length}`);
    const bad = lines.filter((l) => verifyLine(l, l) != null).map((l) => `誤って断った：${l}（${verifyLine(l, l)}）`);
    if (bad.length) throw new Error(bad.join("\n"));
  });
  it("向き・数・相手を 1 つ入れ替えた文は、すべて断る", () =>
    tally(lines.flatMap((l) => swapsOf(l).map((s) => ({ kind: s.kind, ok: verifyLine(l, s.text) != null, msg: `誤って通した［${s.kind} ${s.what}］：${s.text}` })))));
});

describe("月のふりかえりの検査：実際の事実と、機械的に壊した言い換え", () => {
  const sets = monthFacts();
  it("事実をつないだ文はそのまま通す", () => {
    const bad = sets.filter((f) => verifyReview(f, f.join("")).length).map((f) => `誤って断った：${f.join("")}（${verifyReview(f, f.join("")).join("・")}）`);
    if (bad.length) throw new Error(bad.join("\n"));
  });
  // AI に渡す事実（reviewChosen）の比べの相手は前年同曜日だけなので、相手の言葉どうしの入れ替えは起きない（数えない）。
  // 今年と前年同曜日の数の入れ替え（審査 A の「側」）は「数」の壊し方に入る。
  it("向き・数を 1 つ入れ替えた文は、すべて断る", () =>
    tally(
      sets.flatMap((f) => swapsOf(f.join("")).map((s) => ({ kind: s.kind, ok: verifyReview(f, s.text).length > 0, msg: `誤って通した［${s.kind} ${s.what}］：${s.text}` }))),
      ["向き", "数"],
    ));
});
