// @vitest-environment jsdom
// ひと目の最高気温の差の棒（src/ui/nearBars/NearBars.tsx、X1 PR 5c。12/17 渡辺さん 21:09「C で。後、スライダーで時間を変えれるように」）。
// 今日（この日）を真ん中にした差の棒。数は 1 日の画面の比べの行と同じ（その日 − 今日）。スライダーで T を変えると、昨日・先週との比べだけが変わる。
// 期待は手で書いた（test/data/x1-flow.test.ts と同じ材料：今日の 15 時までの最高 18.9、昨日 15 時まで 17.0（20 時に 21.0）、先週の日曜 16.0）。
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { WeatherRow } from "../../shared/types";
import { accName } from "../support/accName";
import { renderPart } from "../support/renderPart";
import { day, STATION } from "../support/stage2Examples";
import { FIXED, storeWith } from "../support/store";

vi.mock("../../src/data/air", async (orig) => ({ ...(await orig<Record<string, unknown>>()), useAir: () => ({ r: null, unsupported: false }) }));
const { DayGlance } = await import("../../src/ui/DayGlance");

const TODAY = "2026-12-13"; // 日曜
const PREV = "2026-12-12";
const PREV_WEEK = "2026-12-06";
const NEXT = "2026-12-14";
const at = (hm: string) => Date.parse(`${TODAY}T${hm}:00+09:00`);
const hr = (date: string, n: number, temp: number) => ({ ...day(date, "actual", 0, 0, 0), n, temp, provider: "JMA-amedas" }) as unknown as WeatherRow;
/** 1〜24 時：11 時に a、14 時に peak、20 時に late。12 時までの最高は a（ほかは 8）。 */
const hours = (date: string, a: number, peak: number, late = peak) => Array.from({ length: 24 }, (_, i) => hr(date, i + 1, i + 1 === 11 ? a : i + 1 === 14 ? peak : i + 1 === 20 ? late : 8));
const rows: Record<string, WeatherRow> = {
  [TODAY]: day(TODAY, "forecast", 15, 8, 3),
  [PREV]: day(PREV, "actual", 21, 4, 0),
  [PREV_WEEK]: day(PREV_WEEK, "actual", 16, 4, 0),
  [NEXT]: day(NEXT, "forecast", 24, 9, 1),
  // 先週の日曜（12/6）を見るときの前後の日
  "2026-12-05": day("2026-12-05", "actual", 14.5, 4, 0),
  "2026-11-29": day("2026-11-29", "actual", 18.0, 4, 0),
  "2026-12-07": day("2026-12-07", "actual", 17.0, 4, 0),
};
const store = () =>
  storeWith(FIXED, rows, { [TODAY]: hours(TODAY, 12.0, 18.9).slice(0, 15), [PREV]: hours(PREV, 14.0, 17.0, 21.0), [PREV_WEEK]: hours(PREV_WEEK, 13.5, 16.0) }, { hoursAsked: [TODAY, PREV, PREV_WEEK] });
/** 読み上げのラベル（相手ごと）と、スライダーの横の言葉。then でスライダーを動かす。 */
const read = (then?: (b: HTMLElement) => void) =>
  renderPart(DayGlance as never, { store: store(), station: STATION, date: TODAY, today: TODAY, kind: "weekly" } as never, then ?? null, (b) =>
    [accName(b.querySelector(".nb svg")) ?? "（差の棒が無い）", b.querySelector(".nb-t-v")?.textContent ?? "（スライダーが無い）"].join("｜"),
  );
/** スライダーを v にする（React の入力の値は、ネイティブの setter を通してから input を送る）。 */
const slide = (v: number) => (b: HTMLElement) => {
  const el = b.querySelector(".nb-t input[type=range]") as HTMLInputElement;
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(el, String(v));
  el.dispatchEvent(new Event("input", { bubbles: true }));
};

describe("ひと目の最高気温の差の棒（15 時半）", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(at("15:30")));
  });
  afterEach(() => vi.useRealTimers());
  it("相手ごとに、何と比べたかと差 1 つ：昨日・先週とは 15 時までどうし、明日とは今日の予報どうし。表の昨日（21.0）とは比べない", () => {
    expect(read()).toBe("先週の日曜（15時まで） 今日より 2.9℃低い、昨日（15時まで） 今日より 1.9℃低い、明日（予報どうし） 今日の予報より 9.0℃高い｜15時まで");
  });
  it("スライダーで 12 時までにすると、昨日・先週との比べは 12 時までどうし（明日との比べは変わらない）", () => {
    expect(read(slide(12))).toBe("先週の日曜（12時まで） 今日より 1.5℃高い、昨日（12時まで） 今日より 2.0℃高い、明日（予報どうし） 今日の予報より 9.0℃高い｜12時まで");
  });
});

// 12/18 渡辺さん 案A「差の棒にそろえる」：真ん中の線の上に見ている日の値（前の日との比べの側。スライダーの T に合わせて変わる）。最低・平均の差の棒と同じ形。
describe("真ん中の線の上の、見ている日の値（案A）", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(at("15:30")));
  });
  afterEach(() => vi.useRealTimers());
  const here = (then?: (b: HTMLElement) => void, date = TODAY) =>
    renderPart(DayGlance as never, { store: store(), station: STATION, date, today: TODAY, kind: "weekly" } as never, then ?? null, (b) =>
      [...b.querySelectorAll(".nb svg text.nb-here")].map((t) => t.textContent?.trim()).join(" "),
    );
  it("今日：15 時までの最高 18.9", () => expect(here()).toBe("今日 15時まで 18.9"));
  it("スライダーで 12 時までにすると 12 時までの最高 12.0", () => expect(here(slide(12))).toBe("今日 12時まで 12.0"));
  it("過ぎた日（先週の日曜）：日の最高 16.0", () => expect(here(undefined, PREV_WEEK)).toBe("この日 最高 16.0"));
  // 12/18 19:59 渡辺さん ①：真ん中の値は 1〜T 時の観測なので、明日の行に比べた今日の予報（15.0）を書く（書かないと、差 9.0 が真ん中の 18.9 と合わないように見える）。
  it("明日の行は予報どうし：比べた今日の予報の値も書く", () => {
    const t = renderPart(DayGlance as never, { store: store(), station: STATION, date: TODAY, today: TODAY, kind: "weekly" } as never, null, (b) => {
      const g = b.querySelector('.nb svg g[data-who="next"]');
      const ts = [...(g?.querySelectorAll("text") ?? [])].map((x) => x.textContent?.trim());
      return `${ts[1]}｜${ts.at(-1)}`;
    });
    expect(t).toBe("予報 24.0（今日の予報 15.0）｜9.0℃高い");
  });
});

describe("過ぎた日どうしの比べには、スライダーを出さない", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(at("15:30")));
  });
  afterEach(() => vi.useRealTimers());
  it("先週の日曜（12/6、16.0）を見る：前後の日は日の最高どうしで、スライダーは無い", () => {
    const t = renderPart(DayGlance as never, { store: store(), station: STATION, date: PREV_WEEK, today: TODAY, kind: "fixed" } as never, null, (b) => `${accName(b.querySelector(".nb svg")) ?? "（差の棒が無い）"}｜${b.querySelector(".nb-t") ? "スライダーあり" : "スライダーなし"}`);
    expect(t).toBe("前週の日曜（日の最高） この日より 2.0℃高い、前日（日の最高） この日より 1.5℃低い、翌日（日の最高） この日より 1.0℃高い｜スライダーなし");
  });
});

// 表示の矛盾の審査 V12（12/18）：スライダーを動かしたら、同じ画面の見出しの文の比べも同じ T で言う（前は時計の T のままで、棒と食い違った）。
// 要約のカード（1 日の形）は、ひと目（DayGlance、差の棒）と見出しの文（.dg-lead）を同じ画面に出す。
const { DaySummaryCard } = await import("../../src/ui/DaySummaryCard");
// 雨の無い今日（見出しの文が前後の日の比べになるように。ほかの材料は上と同じ）。
const dryStore = () =>
  storeWith(FIXED, { ...rows, [TODAY]: day(TODAY, "forecast", 15, 8, 0) }, { [TODAY]: hours(TODAY, 12.0, 18.9).slice(0, 15), [PREV]: hours(PREV, 14.0, 17.0, 21.0), [PREV_WEEK]: hours(PREV_WEEK, 13.5, 16.0) }, { hoursAsked: [TODAY, PREV, PREV_WEEK] });
describe("スライダーの T を見出しの文も読む（V12）", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(at("15:30")));
  });
  afterEach(() => vi.useRealTimers());
  const card = (then: ((b: HTMLElement) => void) | null) =>
    renderPart(DaySummaryCard as never, { store: dryStore(), station: STATION, ask: { date: TODAY, other: null }, typhoons: { state: "ok", typhoons: [], at: null }, onClose: () => {} } as never, then, (b) => {
      const all = b.textContent ?? "";
      const ts = [...new Set([...all.matchAll(/(\d+)時までの最高気温/g)].map((m) => `${m[1]}時まで`))];
      return `見出し ${ts.join("・") || "（比べの文が無い）"}｜棒 ${b.querySelector(".nb-t-v")?.textContent ?? "（スライダーが無い）"}`;
    });
  // 読む物：見出しの文に出る「◯時までの最高気温」の◯（重ねずに並べる）と、スライダーの横の言葉。
  it("時計のまま：見出しも棒も 15 時まで", () => {
    expect(card(null)).toBe("見出し 15時まで｜棒 15時まで");
  });
  it("12 時にすると、見出しの文の比べも 12 時まで（15 時までの文が残らない）", () => {
    expect(card(slide(12))).toBe("見出し 12時まで｜棒 12時まで");
  });
});
