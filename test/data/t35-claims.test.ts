// @vitest-environment jsdom
// 試験の中の照合（T35、12/15 意味の鍵の再審査 MK-12・修正 5）：同じ問い（同じ鍵）・同じ入力（同じ店）なら、画面のどこで描いても、
// 使った日・組の数・確定前・出どころ・値・向き・保証・印が同じ。別の問いなら別の鍵、同じ問いでも訂正の前と後は別の入力（未照合）。
// 照らす所は今ある所に限る：月の雨（タイル・PairNote・ReviewTrial）、年の雨のタイル（暦の差）、月の日のカード、今日の最高・最低・雨。
// 月の表から外している雨の合計の行は登録しない（K2-09：MonthReview は表の rows から temp・rain・sun を外す）。
// ReviewTrial（AI のふりかえり）は、日を選ばず 1 日まるごとのときだけ描く。注記（PairNote）の雨は組が欠けたときだけ言う。
// 照合の決まりと、失敗にするもの（拾えない・重複・同じ予定なのに別の鍵・照合 0・食い違い）は test/support/t35.ts。
// 数（対象数・取得数・照合数・別の鍵・別の入力・矛盾・未接続）は記録（t35-counts.json）と比べる：照らす所や組を黙って減らすと落ちる。
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { WeatherRow } from "../../shared/types";
import type { Tapped } from "../../src/claimTap";
import type { WeatherStore } from "../../src/data/store";
import { overlayObserved } from "../../src/data/observed";
import { DayDetail } from "../../src/ui/DayDetail";
import { DayGlance } from "../../src/ui/DayGlance";
import { DaySummaryCard } from "../../src/ui/DaySummaryCard";
import { MonthReview } from "../../src/ui/MonthReview";
import { YearReview } from "../../src/ui/YearReview";
import { mayWrite } from "../support/golden";
import { renderPart } from "../support/renderPart";
import { FIXED, storeWith } from "../support/store";
import { day, MONTH, monthRows, STATION, yearRows } from "../support/stage2Examples";
import { capture, compare, type Kind, type Required, type Seen, seenOf } from "../support/t35";

const noop = () => undefined;
const press = (label: string) => (b: HTMLElement) => [...b.querySelectorAll("button")].find((x) => x.textContent?.trim() === label)!.click();

// 入力：月は 2025/11（11/8 の雨が無い：雨の組は 29/30）と前年同曜日。年は 2023・2024 年（2024/3/10 の雨が無い）。今日は予報に 13 時までの観測を重ねた行。
const monthStore = storeWith(FIXED, monthRows("2025-11-08"));
const yearStore = storeWith(FIXED, { ...yearRows(), "2024-03-10": day("2024-03-10", "actual", 20, 12, null as never) });
const TODAY = "2026-12-13";
const OTHER = "2026-12-06";
const obs = (n: number, temp: number) => ({ ...day(TODAY, "actual", 0, 0, 0), n, temp, provider: "JMA-amedas" }) as unknown as WeatherRow;
const hours = [obs(9, 8.1), obs(13, 16.4)];
const todayRow = overlayObserved(day(TODAY, "forecast", 15, 5, 3), hours)!;
const todayRows = { [TODAY]: todayRow, [OTHER]: day(OTHER, "actual", 12, 4, 0), "2026-12-14": day("2026-12-14", "forecast", 11, 3, 0) };
const todayStore = storeWith(FIXED, todayRows, { [TODAY]: hours });
// 訂正のあと：同じ問いの別の入力（今日の雨の予報が 3 → 5mm、訂正の版 1）。前の店は書き換えない。
const corrected = storeWith(FIXED, { ...todayRows, [TODAY]: { ...todayRow, rain: 5, rev: 1 } as WeatherRow }, { [TODAY]: hours });
const STORES: WeatherStore[] = [monthStore, yearStore, todayStore, corrected];
/** 入力の店：店ならそのまま、日の行ならその行を持つ店（月の日のカードは日の行を入力に描く）。 */
const inputOf = (x: unknown): WeatherStore | null =>
  STORES.includes(x as WeatherStore) ? (x as WeatherStore) : (STORES.find((s) => s.getDay(STATION, (x as WeatherRow)?.date ?? "").row === x) ?? null);

const draws = {
  month: () => renderPart(MonthReview, { store: monthStore, station: STATION, month: MONTH, today: TODAY, onClose: noop }),
  monthDays: () => renderPart(MonthReview, { store: monthStore, station: STATION, month: MONTH, today: TODAY, onClose: noop }, press("日ごと")),
  year: () => renderPart(YearReview, { store: yearStore, station: STATION, year: "2024", today: TODAY, onClose: noop, onMonth: noop }),
  detail: (store: WeatherStore, date: string) => renderPart(DayDetail, { store, station: STATION, date, today: TODAY, metric: null as never, summary: true, onPickItem: noop, onPickSummary: noop, onPickAirq: noop, onOpenFeel: noop, onToggleSun: noop }),
  glance: (store: WeatherStore) => renderPart(DayGlance as never, { store, station: STATION, date: TODAY, today: TODAY, kind: "確定" } as never),
  summary: (store: WeatherStore) => renderPart(DaySummaryCard, { store, station: STATION, ask: { date: TODAY, other: OTHER }, typhoons: [] as never, onClose: noop }),
};
const tapsOf = (...fs: (() => unknown)[]): Tapped[] => fs.flatMap((f) => capture(f).tapped);
const seen = (ts: Tapped[]): Seen[] => ts.map((t) => seenOf(t, inputOf));

// 期待の鍵（手で書いた）。
const M = "v3|47893|rain|month|2025-11-01..2025-11-30|||";
const MONTH_VALUE = `${M}value|||period.rainTotal@1|pair.plan@1`;
const MONTH_DIFF = `${M}diff|2024-11-02..2024-12-01|||sameWeekday|period.rainTotal@1|pair.plan@1`;
const YEAR_VALUE = "v3|47893|rain|year|2024-01-01..2024-12-31|||value|||period.rainTotal@1|pair.plan@1";
const YEAR_DIFF = "v3|47893|rain|year|2024-01-01..2024-12-31|||diff|2023-01-01..2023-12-31|||calendar|period.rainTotal@1|pair.plan@1";
const dayKey = (item: string, date: string, def: string) => `v3|47893|${item}|day|${date}..${date}|||value|||${def}@1|day.target@1`;

const main = {
  required: [
    { site: "month.rainTile.a", key: MONTH_VALUE },
    { site: "month.rainTile.diff", key: MONTH_DIFF },
    { site: "month.pairNote", key: MONTH_DIFF },
    { site: "month.reviewTrial", key: MONTH_DIFF },
    { site: "year.rainTile.a", key: YEAR_VALUE },
    { site: "year.rainTile.diff", key: YEAR_DIFF },
    { site: "year.pairNote", key: YEAR_DIFF },
    { site: "month.dayCard.2025-11-30.max", key: dayKey("max", "2025-11-30", "day.max") },
    { site: "month.dayCard.2025-11-30.min", key: dayKey("min", "2025-11-30", "day.min") },
    { site: "dayDetail.2025-11-30.max", key: dayKey("max", "2025-11-30", "day.max") },
    { site: "dayDetail.2025-11-30.min", key: dayKey("min", "2025-11-30", "day.min") },
    { site: `dayDetail.${TODAY}.max`, key: dayKey("max", TODAY, "day.max.soFar") },
    { site: `dayDetail.${TODAY}.min`, key: dayKey("min", TODAY, "day.min.forecast") },
    { site: `glance.${TODAY}.max`, key: dayKey("max", TODAY, "day.max.soFar") },
    { site: `glance.${TODAY}.min`, key: dayKey("min", TODAY, "day.min.forecast") },
    { site: `glance.${TODAY}.rain`, key: dayKey("rain", TODAY, "day.rain.forecast") },
    { site: `summary.${TODAY}.max`, key: dayKey("max", TODAY, "day.max.soFar") },
    { site: `summary.${TODAY}.min`, key: dayKey("min", TODAY, "day.min.forecast") },
    { site: `summary.${TODAY}.rain`, key: dayKey("rain", TODAY, "day.rain.forecast") },
  ] as Required[],
  pairs: [
    ["month.rainTile.diff", "month.pairNote", "compared"],
    ["month.rainTile.diff", "month.reviewTrial", "compared"],
    ["month.rainTile.a", "month.rainTile.diff", "otherKey"],
    ["year.rainTile.a", "year.rainTile.diff", "otherKey"],
    ["year.rainTile.diff", "year.pairNote", "compared"],
    ["month.dayCard.2025-11-30.max", "dayDetail.2025-11-30.max", "compared"],
    ["month.dayCard.2025-11-30.min", "dayDetail.2025-11-30.min", "compared"],
    [`dayDetail.${TODAY}.max`, `glance.${TODAY}.max`, "compared"],
    [`dayDetail.${TODAY}.max`, `summary.${TODAY}.max`, "compared"],
    [`dayDetail.${TODAY}.min`, `glance.${TODAY}.min`, "compared"],
    [`dayDetail.${TODAY}.min`, `summary.${TODAY}.min`, "compared"],
    [`glance.${TODAY}.rain`, `summary.${TODAY}.rain`, "compared"],
    [`glance.${TODAY}.max`, `glance.${TODAY}.min`, "otherKey"],
  ] as [string, string, Kind][],
};
const mainSeen = () => seen(tapsOf(draws.month, draws.monthDays, draws.year, () => draws.detail(monthStore, "2025-11-30"), () => draws.detail(todayStore, TODAY), () => draws.glance(todayStore), () => draws.summary(todayStore)));

/** 訂正の前（店 1）と後（店 2）：同じ鍵、別の入力。値は違ってよい（照合しない）。 */
const fix = {
  required: [
    { site: `summary.${TODAY}.rain`, key: dayKey("rain", TODAY, "day.rain.forecast") },
    { site: `glance.${TODAY}.rain`, key: dayKey("rain", TODAY, "day.rain.forecast") },
    { site: `dayDetail.${TODAY}.max`, key: dayKey("max", TODAY, "day.max.soFar") },
    { site: `glance.${TODAY}.max`, key: dayKey("max", TODAY, "day.max.soFar") },
  ] as Required[],
  pairs: [
    [`summary.${TODAY}.rain`, `glance.${TODAY}.rain`, "otherInput"],
    [`dayDetail.${TODAY}.max`, `glance.${TODAY}.max`, "compared"],
  ] as [string, string, Kind][],
};
// 1 日の画面は、中にひと目も描く（ひと目の所は 1 日の画面の入口からも拾える）。訂正のあとの店で 1 日の画面を、前の店で日のまとめを描く。
const fixSeen = () => seen(tapsOf(() => draws.summary(todayStore), () => draws.detail(corrected, TODAY)));

const COUNTS = join(__dirname, "t35-counts.json");

describe("T35：今ある所の照合", () => {
  const out = compare(main.required, mainSeen(), main.pairs);
  // 知らせ 1 つずつ比べる（並べると知らせの中で切れる）。
  it("食い違い・未接続・重複・登録の鍵との違いが無い", () => {
    for (const e of out.errors) expect(e, "T35").toBe("");
    expect(out.ok).toBe(true);
  });
  const fixed = compare(fix.required, fixSeen(), fix.pairs);
  it("データの訂正の前と後は、同じ鍵の別の入力（未照合）。食い違いにしない", () => {
    for (const e of fixed.errors) expect(e, "T35 訂正").toBe("");
    expect(fixed.ok).toBe(true);
  });
  it("数は記録と同じ（対象数・取得数・照合数・別の鍵・別の入力・矛盾・未接続）", () => {
    const now = { main: out.count, correction: fixed.count };
    if (mayWrite(COUNTS, "T35_WRITE")) writeFileSync(COUNTS, `${JSON.stringify(now, null, 1)}\n`);
    expect(now).toEqual(JSON.parse(readFileSync(COUNTS, "utf8")));
  });
});

describe("T35 の照合そのものが落とすもの（どれも失敗。答えは手で書いた）", () => {
  const base = mainSeen();
  const run = (s: Seen[], pairs = main.pairs, req = main.required) => compare(req, s, pairs);
  const swap = (site: string, f: (s: Seen) => Seen) => base.map((s) => (s.site === site ? f(s) : s));
  const has = (out: ReturnType<typeof compare>, part: string) => out.errors.some((e) => e.includes(part));
  it("取得できない（描かなかった所）→ 未接続", () => {
    const out = run(base.filter((s) => s.site !== "month.pairNote"));
    expect([out.ok, out.count.missing, has(out, "未接続 month.pairNote")]).toEqual([false, 1, true]);
  });
  it("重複（同じ所が別の中身で 2 回）", () => expect(has(run([...base, { ...base.find((s) => s.site === "month.pairNote")!, evidence: { pairs: 28 } }]), "重複")).toBe(true));
  it("同じ予定なのに別の鍵 → 区分が違う・登録の鍵と違う", () => {
    const out = run(swap("month.pairNote", (s) => ({ ...s, key: MONTH_VALUE })));
    expect([out.ok, has(out, "区分が予定と違う month.rainTile.diff month.pairNote：otherKey"), has(out, "登録の鍵と違う month.pairNote")]).toEqual([false, true, true]);
  });
  it("必要な照合が 0（組を全部外す）", () => expect(has(run(base, []), "照合が 0")).toBe(true));
  it("条件の食い違い（同じ鍵・同じ入力で組の数が違う）", () => {
    const out = run(swap("month.pairNote", (s) => ({ ...s, evidence: { ...s.evidence, pairs: 28 } })));
    expect([out.ok, out.count.conflict]).toEqual([false, 1]);
  });
  it("同じ 29 組の数でも、使った日が違えば食い違い", () => {
    const out = run(swap("month.pairNote", (s) => ({ ...s, evidence: { ...s.evidence, used: JSON.stringify({ from: "2025-11-02", to: "2025-11-30" }) } })));
    expect(has(out, "食い違い month.rainTile.diff month.pairNote：used")).toBe(true);
  });
  it("別の入力を同じ入力と取り違えない（偽の別入力は区分が違う）", () => expect(has(run(swap("month.pairNote", (s) => ({ ...s, input: corrected }))), "区分が予定と違う month.rainTile.diff month.pairNote：otherInput")).toBe(true));
  it("読めない（根拠が空）", () => expect(has(run(swap("month.pairNote", (s) => ({ ...s, evidence: {} }))), "読めない")).toBe(true));
  it("登録が空なら失敗（照らさずに通さない）", () => expect(run(base, main.pairs, []).ok).toBe(false));
});
