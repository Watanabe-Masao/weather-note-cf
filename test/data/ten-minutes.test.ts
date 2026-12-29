// 10 分ごとの表の、続き・始まりと終わり・回数（shared/claims/tenMinutes.ts、12/28）。値は作り物で、期待の数は手で数えた。
import { describe, expect, it } from "vitest";
import { edgeHoursOf, edgeTimeOf, rainMarksOf, sunMarksOf, type TenRow, tenRowOf, windRunsOf } from "../../shared/claims/tenMinutes";

const clock = (i: number) => `${String(Math.floor(i / 6)).padStart(2, "0")}:${(i % 6) * 10 || "00"}`;
/** 何もない日（雨なし・日照は空欄・静穏）に、時刻ごとの値を重ねる。 */
const day = (over: Record<string, Partial<TenRow>> = {}): TenRow[] =>
  Array.from({ length: 144 }, (_, i) => ({ time: clock(i + 1), temp: 10, rain: "dry" as const, sun: "night" as const, direction: "calm" as const, ...over[clock(i + 1)] }));
/** from の行から n 行に、同じ値を置く。 */
const fill = (from: string, n: number, v: Partial<TenRow>) => {
  const at = +from.slice(0, 2) * 6 + +from.slice(3) / 10;
  return Object.fromEntries(Array.from({ length: n }, (_, i) => [clock(at + i), v]));
};

describe("表の字から 1 行", () => {
  const row = (x: Partial<Record<"temp" | "rain" | "sun" | "direction", string>>) => tenRowOf({ time: "00:10", temp: "9.1", rain: "--", sun: "", direction: "北", ...x });
  it("TM1 降っていない「--」と、0.5mm に届かない「0.0」を分ける。日照の空欄は夜。知らない字は欠け", () => {
    expect(row({})).toEqual({ time: "00:10", temp: 9.1, rain: "dry", sun: "night", direction: "n" });
    expect(row({ rain: "0.0", sun: "0", direction: "静穏" })).toMatchObject({ rain: 0, sun: 0, direction: "calm" });
    expect(row({ rain: "×", sun: "×", temp: "8.0 ]", direction: "×" })).toEqual({ time: "00:10", temp: null, rain: null, sun: null, direction: null });
  });
});

describe("雨の記録", () => {
  it("TM2 0.5mm に届かない雨も続きに入れ、時刻は 10 分の始まりから終わりまで", () => {
    const c = rainMarksOf(day({ "01:00": { rain: 0 }, "01:10": { rain: 0.5 }, "01:20": { rain: 1.5 }, "03:00": { rain: 0 }, "24:00": { rain: 0.5 } }));
    expect(c).toEqual({ kind: "ok", spans: [{ from: "00:50", to: "01:20", n: 3 }, { from: "02:50", to: "03:00", n: 1 }, { from: "23:50", to: "24:00", n: 1 }], trace: 2, wet: { n: 3, mm: 2.5, from: "01:00", to: "24:00" }, unknown: 0 });
  });
  it("TM3 欠けた 10 分で続きを切り、分からない回数に残す。降らない日は 0 回", () => {
    expect(rainMarksOf(day({ "01:00": { rain: 0 }, "01:10": { rain: null }, "01:20": { rain: 0 } }))).toMatchObject({ spans: [{ to: "01:00", n: 1 }, { from: "01:10", n: 1 }], trace: 2, wet: null, unknown: 1 });
    expect(rainMarksOf(day())).toEqual({ kind: "ok", spans: [], trace: 0, wet: null, unknown: 0 });
  });
  it("TM4 144 行そろわない表・全部欠けた表は断る", () => {
    expect(rainMarksOf(day().slice(1))).toEqual({ kind: "none", why: "rows" });
    expect(rainMarksOf([...day().slice(1), day()[0]!])).toEqual({ kind: "none", why: "rows" });
    expect(rainMarksOf(day().map((r) => ({ ...r, rain: null })))).toEqual({ kind: "none", why: "noValue" });
  });
});

describe("日が差した時間", () => {
  it("TM5 1 分でも差せば続きに入れ、10 分に足りない所と、10 分とも差したいちばん長い続きを返す", () => {
    const c = sunMarksOf(day({ "07:00": { sun: 0 }, "07:10": { sun: 4 }, ...fill("07:20", 3, { sun: 10 }), "07:50": { sun: 9 }, "08:00": { sun: 10 }, "08:10": { sun: 0 }, "08:20": { sun: 1 } }));
    expect(c).toEqual({
      kind: "ok",
      spans: [{ from: "07:00", to: "08:00", n: 6, min: 53, short: [{ to: "07:10", min: 4 }, { to: "07:50", min: 9 }] }, { from: "08:10", to: "08:20", n: 1, min: 1, short: [{ to: "08:20", min: 1 }] }],
      min: 54,
      n: 7,
      longest: [{ from: "07:10", to: "07:40", n: 3 }],
      unknown: 0,
    });
  });
  it("TM6 欠けた 10 分があれば、いちばん長い続きは言わない。夜の空欄は欠けに数えない", () => {
    expect(sunMarksOf(day({ "10:00": { sun: 10 }, "10:10": { sun: null }, "10:20": { sun: 10 } }))).toMatchObject({ n: 2, longest: null, unknown: 1 });
    expect(sunMarksOf(day({ "10:00": { sun: 0 } }))).toEqual({ kind: "ok", spans: [], min: 0, n: 0, longest: [], unknown: 0 });
  });
});

describe("風向の続き", () => {
  it("TM7 同じ寄りが 1 時間（6 回）以上続いた所だけ。1 回でも外れたら切る", () => {
    const c = windRunsOf(day({ ...fill("01:00", 4, { direction: "w" }), ...fill("01:40", 2, { direction: "wnw" }), ...fill("02:00", 6, { direction: "nw" }), "03:00": { direction: "se" }, ...fill("03:10", 5, { direction: "n" }) }));
    expect(c).toEqual({
      kind: "ok",
      runs: [{ from: "00:50", to: "01:50", n: 6, side: "west", dirs: [{ id: "w", n: 4 }, { id: "wnw", n: 2 }] }, { from: "01:50", to: "02:50", n: 6, side: "north", dirs: [{ id: "nw", n: 6 }] }],
      loose: 132,
      unknown: 0,
    });
  });
  it("TM8 欠けは静穏に数えず、続きを切る", () => {
    expect(windRunsOf(day({ ...fill("01:00", 7, { direction: "s" }), "01:30": { direction: null } }))).toEqual({ kind: "ok", runs: [], loose: 143, unknown: 1 });
  });
});

describe("最高・最低が出た時刻", () => {
  const edge = (item: "max" | "min", minute: string | null, rows: TenRow[] | null = null, v: number | null = 5) => edgeTimeOf({ item, v, minute, rows });
  it("TM9 予報の時間帯は最高 9〜18 時・最低 0〜9 時。端の時刻は中", () => {
    expect([edgeHoursOf("max"), edgeHoursOf("min")]).toEqual([{ from: 9, to: 18 }, { from: 0, to: 9 }]);
    const out = (item: "max" | "min", t: string) => (edge(item, t) as { outside: boolean }).outside;
    expect(["08:59", "09:00", "18:00", "18:01"].map((t) => out("max", t))).toEqual([true, false, false, true]);
    expect(["00:01", "09:00", "09:01", "23:50"].map((t) => out("min", t))).toEqual([false, false, true, true]);
  });
  it("TM10 分までの時刻が無ければ、10 分ごとの表で日の値と同じ値の時刻を使う。中と外の両方にあれば断る", () => {
    expect(edge("min", null, day({ "23:40": { temp: 5 }, "24:00": { temp: 5 } }))).toEqual({ kind: "ok", item: "min", v: 5, by: "ten", at: ["23:40", "24:00"], outside: true });
    expect(edge("min", null, day({ "06:00": { temp: 5 }, "24:00": { temp: 5 } }))).toEqual({ kind: "none", why: "both" });
    expect(edge("min", null, day())).toEqual({ kind: "none", why: "noTime" });
    expect(edge("min", null)).toEqual({ kind: "none", why: "noTime" });
    // 並びのそろわない表からは、時刻を拾わない
    expect(edge("min", null, day({ "23:40": { temp: 5 } }).slice(1))).toEqual({ kind: "none", why: "noTime" });
  });
  it("TM11 00:00 は、始まりか終わりか分からないので断る。日の値が無ければ断る", () => {
    expect(edge("min", "00:00")).toEqual({ kind: "none", why: "midnight" });
    expect(edge("max", "12:00", null, null)).toEqual({ kind: "none", why: "noValue" });
  });
  it("TM12 一日の中に無い時刻は、時刻が無いのと同じに断る。24:00 は一日の終わりとして使う", () => {
    for (const t of ["25:99", "24:01", "12:60", "9:00"]) expect(edge("max", t), t).toEqual({ kind: "none", why: "noTime" });
    expect(edge("min", "24:00")).toMatchObject({ kind: "ok", outside: true });
  });
});
