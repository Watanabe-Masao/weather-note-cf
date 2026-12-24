// X1 PR 4「Worker」（shared/x1/wire.ts と shared/insights/wire.ts の版 3）。構想書 第4.1版の 7 章、完了の条件 C10。
// 壊し方の一覧のうち PR 4 の分：送っても意味を保つ（Worker への送りから下限の印を外す）、公開の途中でも食い違わない（古い形の送りで
// X1 だけ止まる、ほかの気づきは同じ）。期待値は手で書いた。
import { describe, expect, it } from "vitest";
import { dayInsights } from "../../shared/insightText";
import { fromWire } from "../../shared/insights/wire";
import type { OfficialDay } from "../../shared/jmaOfficial";
import type { WeatherRow } from "../../shared/types";
import { claimText, nearClaims, sideKey, sidesWanted, type X1Input } from "../../shared/x1/near";
import type { Got } from "../../shared/x1/types";
import { toWireX1 } from "../../shared/x1/wire";
import { type SideStuff, sideValue } from "../../src/data/x1/compare";
import { question } from "../../shared/x1/question";

const S = "47893";
const TODAY = "2026-12-17";
const at = (hm: string, date = TODAY) => Date.parse(`${date}T${hm}:00+09:00`);
const hr = (date: string, n: number, temp: number) => ({ date, n, type: "actual", provider: "JMA-amedas", raw: {}, quality: {}, temp }) as unknown as WeatherRow;
const dayRow = (date: string, type: "actual" | "forecast", max: number, extra: Record<string, unknown> = {}) =>
  ({ date, n: +date.slice(8), type, provider: "JMA", raw: {}, quality: {}, max, min: 5, rain: 0, ...extra }) as unknown as WeatherRow;
const official = (date: string, kind: "VPFD51" | "VPFW50", v: number): OfficialDay =>
  ({ date, weather: null, min: null, popDay: null, pop6: [], reliability: null, max: { v, from: { kind, issuedAt: "2026-12-17T11:00:00+09:00", issueId: "x", place: "390010", placeName: "中部" } } }) as unknown as OfficialDay;

/** 店の代わり：日ごとの材料。過ぎた日は観測、今日は 1〜T 時の観測と府県の予報、明日以降は府県・週間の予報。 */
function stuffOf(date: string): SideStuff {
  const hours = { state: "ready" as const, rows: Array.from({ length: 24 }, (_, i) => hr(date, i + 1, 10 + (+date.slice(8) % 5) + (i === 13 ? 3 : 0))), coming: false, requested: true };
  if (date < TODAY) {
    const early = date === "2026-12-16" ? { provider: "JMA-recent", quality: { max: "partial" } } : {};
    return { raw: { state: "ready", rec: { row: dayRow(date, "actual", 17.5 - (+date.slice(8) % 3), early), kind: date === "2026-12-16" ? "variable" : "fixed", source: "jma", fetchedAt: 1 } }, official: null, hours, liveAt: null };
  }
  const off = date === TODAY || date === "2026-12-18" ? official(date, "VPFD51", 15) : date <= "2026-12-24" ? official(date, "VPFW50", 12) : null;
  return { raw: { state: "ready", rec: { row: dayRow(date, "forecast", 14.3), kind: "variable", source: "forecast", fetchedAt: 1 } }, official: off, hours: { ...hours, rows: hours.rows.filter((r) => date === TODAY && r.n <= 15) }, liveAt: null };
}
/** 端末の側：見ている日の比べに要る答えを、店の材料から作る（PR 5 で店から作る所の見本）。 */
function inputOf(seen: string, now: number): X1Input {
  const sides = new Map<string, Got>();
  for (const { date, ask } of sidesWanted(S, seen, TODAY, now)) {
    const q = [-7, -1, 1, 7].map((o) => question(S, seen, o as -7, TODAY, now)).find((x) => (x.later === date || x.earlier === date) && (ask === "F" ? x.how === "forecast" : ask === "T" ? x.quantity.q === "upToT" : x.quantity.q === "day"))!;
    sides.set(sideKey(date, ask), sideValue(q, date, TODAY, stuffOf(date), now));
  }
  return { station: S, now, readAt: now, sides };
}
const body = (seen: string, x1: unknown, v = 3) => ({ v, scope: "day", date: seen, today: TODAY, days: [dayRow(seen, "actual", 15)].map((r) => ({ d: r.date, t: "a", max: r.max })), ...(x1 === undefined ? {} : { x1 }) });
const roundTrip = (seen: string, x: X1Input) => {
  const back = fromWire(JSON.parse(JSON.stringify(body(seen, toWireX1(x)))));
  if (back.scope !== "day" || !back.input.x1) throw new Error("戻らない");
  return back.input.x1;
};

describe("X1 送って戻しても、同じ主張になる（C10）", () => {
  it("15時半、今日を見る：4 つの比べ（7 日前・昨日・明日・7 日後）の鍵・値・向きが、送る前と同じ", () => {
    const x = inputOf(TODAY, at("15:30"));
    const before = nearClaims(x, TODAY, TODAY).map(claimText);
    expect(nearClaims(roundTrip(TODAY, x), TODAY, TODAY).map(claimText)).toEqual(before);
    expect(before.filter((t) => t.includes("#fixed:"))).toHaveLength(3);
  });
  it("0時半、昨日（締めの前の速報、下限）を見る：下限の印が送りで落ちない", () => {
    const x = inputOf("2026-12-16", at("00:30"));
    const claims = nearClaims(roundTrip("2026-12-16", x), "2026-12-16", TODAY);
    expect(claims.map(claimText)).toEqual(nearClaims(x, "2026-12-16", TODAY).map(claimText));
    expect(claims[1]!.value.kind).toBe("lower");
  });
  it("根拠のうち、発表の時刻・読み取りの時点・使った時刻は戻る。取得時刻は送らない", () => {
    const back = roundTrip(TODAY, inputOf(TODAY, at("15:30")));
    const c = nearClaims(back, TODAY, TODAY);
    expect([c[2]!.conds.near?.later?.issuedAt, c[1]!.conds.near?.readAt, c[1]!.conds.near?.earlier?.hours?.length, c[1]!.conds.near?.earlier?.fetchedAt]).toEqual(["2026-12-17T11:00:00+09:00", at("15:30"), 15, undefined]);
  });
});

describe("X1 古い形の送りでは、X1 の比べだけが止まる（C10、R6-19）", () => {
  it("版 2（古い端末）：比べの材料は null で、前後の比べだけ言わない。ほかの気づきは、版 3 で材料を付けたときと同じ", () => {
    const old = fromWire(body(TODAY, undefined, 2));
    const neu = fromWire(body(TODAY, toWireX1(inputOf(TODAY, at("15:30")))));
    if (old.scope !== "day" || neu.scope !== "day") throw new Error("日でない");
    expect(old.input.x1).toBeNull();
    expect(neu.input.x1).not.toBeNull();
    const X1_KINDS = ["day.flowBack", "day.flowAhead"];
    const others = (x: Parameters<typeof dayInsights>[0]) => dayInsights(x).filter((i) => !X1_KINDS.includes(i.kind)).map((i) => [i.kind, i.text]);
    expect(dayInsights(old.input).some((i) => X1_KINDS.includes(i.kind))).toBe(false);
    expect(dayInsights(neu.input).filter((i) => X1_KINDS.includes(i.kind)).length).toBeGreaterThan(0);
    expect(others(old.input)).toEqual(others(neu.input));
  });
  it("版 2 で比べの材料を付けてきたら断る（版と中身が食い違う）", () => {
    expect(() => fromWire(body(TODAY, toWireX1(inputOf(TODAY, at("15:30"))), 2))).toThrow("この版では比べの材料を送れません。");
  });
});

describe("X1 外れた材料を断る（決まった一覧の値と、組み合わせ、H-05）", () => {
  const good = () => toWireX1(inputOf(TODAY, at("15:30")));
  const withSide = (edit: (s: Record<string, unknown>) => Record<string, unknown>, pick: (s: { q?: string; s: string }) => boolean) => {
    const w = good();
    const i = w.sides.findIndex(pick as never);
    w.sides[i] = edit(w.sides[i] as never) as never;
    return w;
  };
  const refuse = (w: unknown) => () => fromWire(body(TODAY, w));
  const cases: [string, () => unknown, string][] = [
    ["予報に下限", () => withSide((s) => ({ ...s, k: "l" }), (s) => s.q === "daytime"), "下限になれない量です。"],
    ["1〜T 時に下限", () => withSide((s) => ({ ...s, k: "l" }), (s) => s.q === "upToT"), "下限になれない量です。"],
    ["T が時計と違う", () => withSide((s) => ({ ...s, T: 12 }), (s) => s.q === "upToT"), "T が時計と合いません。"],
    ["府県の予報に小数", () => withSide((s) => ({ ...s, v: 15.4 }), (s) => s.q === "daytime"), "整数の予報に小数があります。"],
    ["週間の発表で日中の最高", () => withSide((s) => ({ ...s, m: "VPFW50" }), (s) => s.q === "daytime"), "作った人と量が合いません。"],
    ["観測に発表の時刻", () => withSide((s) => ({ ...s, i: "2026-12-17T11:00:00+09:00" }), (s) => s.q === "upToT"), "発表の時刻が正しくありません。"],
    ["予報に確定前の印", () => withSide((s) => ({ ...s, p: 1 }), (s) => s.q === "daytime"), "確定前の印が正しくありません。"],
    ["値が範囲の外", () => withSide((s) => ({ ...s, v: 99 }), (s) => s.q === "upToT"), "値が範囲の外です。"],
    ["知らない欄（文を送る）", () => withSide((s) => ({ ...s, why: "好きな文" }), (s) => s.q === "upToT"), "比べの材料に知らない欄があります。"],
    ["値の無い材料に値", () => withSide((s) => ({ ...s, s: "n" }), (s) => s.q === "upToT"), "値の無い材料に値があります。"],
    ["量と頼んだ種類が違う", () => withSide((s) => ({ ...s, q: "day" }), (s) => s.q === "upToT"), "量と頼んだ種類が合いません。"],
    ["時計が今日でない", () => ({ ...good(), now: at("15:30", "2026-12-18") }), "比べの時計が今日ではありません。"],
    ["同じ日の材料が 2 つ", () => ((w) => ({ ...w, sides: [...w.sides, w.sides[0]] }))(good()), "同じ日の材料が 2 つあります。"],
    ["地点が無い", () => ({ ...good(), st: "" }), "地点が正しくありません。"],
  ];
  for (const [name, make, why] of cases) {
    it(`断る：${name}`, () => {
      expect(refuse(make())).toThrow(why);
    });
  }
  it("正しい材料は通る（上の断りが、正しい材料を断っているのではない）", () => {
    expect(refuse(good())).not.toThrow();
  });
});
