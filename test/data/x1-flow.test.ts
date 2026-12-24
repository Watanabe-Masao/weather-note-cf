// @vitest-environment jsdom
// （画面の部品を描くので test/data に置く：tsconfig.apptest が見る所）
// X1 PR 5b：1 日の画面の前後の日の比べ（shared/insights/day.ts dayFlow）を、X1 の主張から作る。
// 12/17 渡辺さんの決定（E1〜E5）と 19:05 の言い方の案：昨日・先週とは片側が今日なら 1〜T 時どうし、明日・来週とは予報どうし。
// 短い形の数は差の 1 つ（その日 − 見ている日）、差が出せないときは相手の値。何時までの値かを名前に添える。
// 前の試験（test/data/flow-so-far.test.ts・flow-many-partners.test.ts）は、今日ここまでの最高と比べる決まり（決定 ①）を 1 日の画面の比べに
// 当てていた。E2 で 1 日の画面の比べは X1 に寄せたので、ここに置き換えた。期待は手で書いた。
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { dayFlow } from "../../shared/insights/day";
import type { DayInput } from "../../shared/insights";
import type { WeatherRow } from "../../shared/types";
import { overlayObserved } from "../../src/data/observed";
import { DayDetail } from "../../src/ui/DayDetail";
import { renderPart } from "../support/renderPart";
import { day, STATION } from "../support/stage2Examples";
import { FIXED, storeWith } from "../support/store";
import { x1Of } from "../support/x1";

const TODAY = "2026-12-13"; // 日曜
const PREV = "2026-12-12";
const PREV_WEEK = "2026-12-06";
const NEXT = "2026-12-14";
const at = (hm: string, d = TODAY) => Date.parse(`${d}T${hm}:00+09:00`);
const hr = (date: string, n: number, temp: number, type: "actual" | "forecast" = "actual") => ({ ...day(date, type, 0, 0, 0), n, temp, provider: "JMA-amedas" }) as unknown as WeatherRow;
/** その日の 1〜24 時：14 時に peak、20 時に late（20 時の値は 15 時までには入らない）。 */
const hours = (date: string, peak: number, late = peak) => Array.from({ length: 24 }, (_, i) => hr(date, i + 1, i + 1 === 14 ? peak : i + 1 === 20 ? late : 8));
const official = (date: string, kind: "VPFD51" | "VPFW50", v: number) => ({ date, weather: null, min: null, popDay: null, pop6: [], reliability: null, max: { v, from: { kind, issuedAt: `${TODAY}T11:00:00+09:00`, issueId: "x", place: "390010", placeName: "中部" } } });

const rows: Record<string, WeatherRow> = {
  [TODAY]: day(TODAY, "forecast", 15, 8, 3),
  [PREV]: day(PREV, "actual", 21, 4, 0), // 表の昨日は 21.0（20 時）。15 時までは 17.0
  [PREV_WEEK]: day(PREV_WEEK, "actual", 16, 4, 0),
  [NEXT]: day(NEXT, "forecast", 24, 9, 1),
};
const input = (x1: DayInput["x1"], row: WeatherRow = rows[TODAY]!): DayInput => ({ date: TODAY, today: TODAY, row, prev: rows[PREV]!, prevWeek: rows[PREV_WEEK]!, next: rows[NEXT]!, nextWeek: null, before: [], after: [], rest: null, x1 });
const of = (x: DayInput, kind: string) => dayFlow(x).find((i) => i.kind === kind);
const at1530 = () => x1Of(rows, TODAY, TODAY, { now: at("15:30"), hours: { [TODAY]: hours(TODAY, 18.9).slice(0, 15), [PREV]: hours(PREV, 17.0, 21.0), [PREV_WEEK]: hours(PREV_WEEK, 16.0) } });

describe("前との比べ：15 時までどうし（1〜T 時、T は時計）", () => {
  it("文：主語は「15時までの最高気温は」、2 つ目の文は主語を引き継ぐ。表の昨日 21.0 ではなく 15 時までの 17.0 と比べる", () => {
    expect(of(input(at1530()), "day.flowBack")?.text).toBe("15時までの最高気温は昨日より1.9℃高い。先週の日曜（12/6）より2.9℃高い。");
  });
  it("見出し：差の大きい相手 1 つ", () => {
    expect(of(input(at1530()), "day.flowBack")?.head).toBe("15時までの最高気温は、先週の日曜（12/6）より2.9℃高い。");
  });
  it("行：その日 − 今日 の差 1 つ。何時までの値かを名前に添え、日付の括弧は二重にしない", () => {
    expect(of(input(at1530()), "day.flowBack")?.rows?.map((r) => r.k).join("／")).toBe("昨日（15時まで）／先週の日曜（12/6・15時まで）");
    expect(of(input(at1530()), "day.flowBack")?.rows).toEqual([
      { k: "昨日（15時まで）", v: "今日より 1.9℃低い", fc: false },
      { k: "先週の日曜（12/6・15時まで）", v: "今日より 2.9℃低い", fc: false },
    ]);
  });
  it("今日の最高が今日ここまでの観測に替わっていても、比べは同じ（表の行の値を使わない）", () => {
    const soFar = overlayObserved(rows[TODAY]!, [hr(TODAY, 9, 20)])!;
    expect(of(input(at1530(), soFar), "day.flowBack")?.text).toBe(of(input(at1530()), "day.flowBack")?.text);
  });
});

describe("差が出せないとき：相手の値（E4）", () => {
  it("15時5分、15 時の観測がまだ：昨日の 15 時までの値を言う（差は言わない）", () => {
    const x = x1Of(rows, TODAY, TODAY, { now: at("15:05"), hours: { [TODAY]: [...hours(TODAY, 18.9).slice(0, 14), hr(TODAY, 15, 15, "forecast")], [PREV]: hours(PREV, 17.0, 21.0), [PREV_WEEK]: hours(PREV_WEEK, 16.0) } });
    const f = of(input(x), "day.flowBack");
    expect(f?.text).toBe("昨日の15時までの最高気温は17.0℃。先週の日曜（12/6）の15時までの最高気温は16.0℃。");
    expect(f?.rows?.[0]).toEqual({ k: "昨日（15時まで）", v: "17.0℃", fc: false });
  });
  it("見ている日の主語は、差の言える文の前に言い直す（相手の値の文のあと）", () => {
    const x = x1Of(rows, TODAY, TODAY, { now: at("15:30"), hours: { [TODAY]: hours(TODAY, 18.9).slice(0, 15), [PREV]: hours(PREV, 17.0, 21.0).map((r) => (r.n === 3 ? hr(PREV, 3, null as never) : r)), [PREV_WEEK]: hours(PREV_WEEK, 16.0) } });
    expect(of(input(x), "day.flowBack")?.text).toBe("15時までの最高気温は先週の日曜（12/6）より2.9℃高い。");
  });
  it("時間の行が無い（頼んでいない）と、今日を含む比べは言わない。表の日の最高どうしで代わりにしない", () => {
    expect(of(input(x1Of(rows, TODAY, TODAY, { now: at("15:30") })), "day.flowBack")).toBeUndefined();
  });
  it("比べの材料が無い（古い形の送り）ときは、前後の比べだけ言わない（X1 だけ止まる）", () => {
    expect([of(input(null), "day.flowBack"), of(input(null), "day.flowAhead")]).toEqual([undefined, undefined]);
  });
});

describe("先との比べ：予報どうし（量が同じときだけ）", () => {
  it("今日・明日とも府県天気予報：明日 − 今日の予報。今日ここまでの観測とは比べない", () => {
    const x = x1Of(rows, TODAY, TODAY, { now: at("15:30"), official: { [TODAY]: official(TODAY, "VPFD51", 15), [NEXT]: official(NEXT, "VPFD51", 19) } });
    const f = of(input(x, overlayObserved(rows[TODAY]!, [hr(TODAY, 9, 20)])!), "day.flowAhead");
    expect(f?.text).toBe("明日（12/14）の最高気温は、今日の予報より4.0℃高い見込み。");
    expect(f?.rows?.[0]).toEqual({ k: "明日（12/14）", v: "今日の予報より 4.0℃高い", fc: true });
  });
  it("量が違う（明日は週間＝1 日の最高、今日は府県＝日中の最高）：差は言わず、明日の値の見込み", () => {
    const x = x1Of(rows, TODAY, TODAY, { now: at("02:00"), official: { [TODAY]: official(TODAY, "VPFD51", 15), [NEXT]: official(NEXT, "VPFW50", 19) } });
    expect(of(input(x), "day.flowAhead")?.text).toBe("明日（12/14）の最高気温は19.0℃の見込み。");
  });
});

describe("過ぎた日どうし：日の最高（締めの前の速報は下限）", () => {
  it("0時半に昨日（12/12、締めの前）を見る：1 日前との差は「以上」、行は「以下」（向きをそろえて言う）", () => {
    const early = { ...rows, [PREV]: day(PREV, "actual", 18.5, 4, 0, { provider: "JMA-recent", quality: { max: "partial" } }), "2026-12-11": day("2026-12-11", "actual", 17.0, 4, 0) };
    const x = x1Of(early, PREV, TODAY, { now: at("00:30") });
    const f = dayFlow({ date: PREV, today: TODAY, row: early[PREV]!, prev: early["2026-12-11"]!, prevWeek: null, next: null, nextWeek: null, before: [], after: [], rest: null, x1: x }).find((i) => i.kind === "day.flowBack");
    expect([f?.text, f?.rows?.[0]]).toEqual(["最高気温は1日前より1.5℃以上高い。", { k: "1日前", v: "この日より 1.5℃以上低い", fc: false }]);
  });
  // 12/25 渡辺さん「正しい向きに直す」：前は「1日前より0.0℃以上低い」「1日前より1.5℃以下低い」と、短い行と逆の向き・逆の幅を言っていた。
  it.each([
    { name: "見ている日が締めの前で、差 0", seen: 17, prev: 17, pending: "seen", text: "最高気温は1日前と同じか高い。", row: "この日と同じか低い" },
    { name: "相手が締めの前で、差 0", seen: 17, prev: 17, pending: "prev", text: "最高気温は1日前と同じか低い。", row: "この日と同じか高い" },
    { name: "相手が締めの前で、相手が高い", seen: 17, prev: 18.5, pending: "prev", text: "最高気温は1日前より1.5℃以上低い。", row: "この日より 1.5℃以上高い" },
  ])("$name：文と短い行が同じことを言う", ({ seen, prev, pending, text, row }) => {
    const late = (on: boolean) => (on ? { provider: "JMA-recent", quality: { max: "partial" } } : {});
    const days = { [PREV]: day(PREV, "actual", seen, 4, 0, late(pending === "seen")), "2026-12-11": day("2026-12-11", "actual", prev, 4, 0, late(pending === "prev")) };
    const x = x1Of(days, PREV, TODAY, { now: at("00:30") });
    const f = dayFlow({ date: PREV, today: TODAY, row: days[PREV]!, prev: days["2026-12-11"]!, prevWeek: null, next: null, nextWeek: null, before: [], after: [], rest: null, x1: x }).find((i) => i.kind === "day.flowBack");
    expect([f?.text, f?.head, f?.rows?.[0]?.v]).toEqual([text, text.replace("最高気温は", "この日の最高気温は、"), row]);
  });
  it("先の日が締めの前で、差 0：「同じか高い」", () => {
    const days = { [PREV]: day(PREV, "actual", 17, 4, 0, { provider: "JMA-recent", quality: { max: "partial" } }), "2026-12-11": day("2026-12-11", "actual", 17, 4, 0) };
    const x = x1Of(days, "2026-12-11", TODAY, { now: at("00:30") });
    const f = dayFlow({ date: "2026-12-11", today: TODAY, row: days["2026-12-11"]!, prev: null, prevWeek: null, next: days[PREV]!, nextWeek: null, before: [], after: [], rest: null, x1: x }).find((i) => i.kind === "day.flowAhead");
    expect(f?.text).toBe("1日後（12/12）の最高気温は、この日と同じか高い。");
  });
});

describe("1 日の画面の文字のまとめ（親を描く。時計は 15 時半）", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(at("15:30")));
  });
  afterEach(() => vi.useRealTimers());
  it("まとめの気温の欄の読み上げ：明日は今日の予報との差（今日ここまでの観測との差ではない）。昨日の行は気温の面に（11/30 の置き場所）", () => {
    const store = storeWith(FIXED, rows, { [TODAY]: hours(TODAY, 18.9).slice(0, 15), [PREV]: hours(PREV, 17.0, 21.0), [PREV_WEEK]: hours(PREV_WEEK, 16.0) }, { hoursAsked: [TODAY, PREV, PREV_WEEK] });
    const noop = () => undefined;
    const aria = renderPart(
      DayDetail,
      { store, station: STATION, date: TODAY, today: TODAY, metric: null as never, summary: true, onPickItem: noop, onPickSummary: noop, onPickAirq: noop, onOpenFeel: noop, onToggleSun: noop },
      (b) => (b.querySelector(".dg-lead-btn") as HTMLElement | null)?.click(),
      (b) => [...b.querySelectorAll(".dd-sum-line")].map((x) => b.querySelector(`[id="${x.getAttribute("aria-labelledby")}"]`)?.textContent ?? "").find((x) => x.startsWith("気温：")) ?? "",
    );
    expect([aria.includes("明日（12/14） 今日の予報より 9.0℃高い見込み"), aria.includes("今日ここまで"), aria.includes("今日の今日")], aria.slice(0, 80)).toEqual([true, false, false]);
  });
});
