// X1 PR 3「主張」（src/data/x1/claim.ts）。構想書 第4.1版の 5 章（3 つの同一性）、完了の条件 C7。期待値は手で書いた。
// 壊し方の一覧のうち PR 3 の分：意味の鍵を守る（相手の量を鍵から外す・12 時と 15 時を同じ鍵にする）、根拠を保つ（予報の発表や読み取りの時点を落とす）。
import { describe, expect, it } from "vitest";
import { claimKeyText } from "../../shared/claims/period";
import type { OfficialDay } from "../../shared/jmaOfficial";
import type { WeatherRow } from "../../shared/types";
import { directionOf, x1DiffClaim, x1ValueClaim } from "../../shared/x1/claim";
import { type Compared, question } from "../../shared/x1/question";
import type { SideStuff } from "../../src/data/x1/compare";
import { compare } from "../support/x1Compare";
import { upToTMax } from "../../src/data/x1/values";

const S = "47893";
const TODAY = "2026-12-17";
const YDAY = "2026-12-16";
const TMRW = "2026-12-18";
const at = (hm: string) => Date.parse(`${TODAY}T${hm}:00+09:00`);
const hr = (date: string, n: number, temp: number, type: "actual" | "forecast" = "actual") => ({ date, n, type, provider: "JMA-amedas", raw: {}, quality: {}, temp }) as unknown as WeatherRow;
const day24 = (date: string, f: (n: number) => number) => Array.from({ length: 24 }, (_, i) => hr(date, i + 1, f(i + 1)));
const hoursSide = (rows: WeatherRow[], o: Partial<SideStuff> = {}): SideStuff => ({ raw: { state: "ready", rec: null }, official: null, hours: { state: "ready", rows, coming: false, requested: true }, liveAt: null, ...o });
const official = (date: string, kind: "VPFD51" | "VPFW50", v: number, issuedAt: string): OfficialDay =>
  ({ date, weather: null, min: null, popDay: null, pop6: [], reliability: null, max: { v, from: { kind, issuedAt, issueId: "x", place: "390010", placeName: "中部" } } }) as unknown as OfficialDay;
const fc = (date: string, kind: "VPFD51" | "VPFW50", v: number, issued = "2026-12-17T11:00:00+09:00"): SideStuff => ({ ...hoursSide([]), official: official(date, kind, v, issued) });

/** 今日と昨日を、時計 hm で比べる（今日は hm の時までの観測、昨日は 24 時間。昨日の 14 時が 17.0、20 時が 20.0）。 */
const todayVsYday = (hm: string, readAt = at(hm)): Compared => {
  const q = question(S, TODAY, -1, TODAY, at(hm));
  const T = q.quantity.q === "upToT" ? q.quantity.T : 0;
  const today = day24(TODAY, (n) => (n === 11 ? 18.2 : 12)).filter((r) => r.n <= T);
  return compare(q, TODAY, hoursSide(today), hoursSide(day24(YDAY, (n) => (n === 14 ? 17.0 : n === 20 ? 20.0 : 10))), readAt);
};
const keyOf = (c: Compared) => claimKeyText(x1DiffClaim(c).key);

describe("X1 主張の意味の鍵：T や量が変わると変わる（C7）", () => {
  it("12 時までの比べと 15 時までの比べは別の主張（T を鍵に入れる、I-03）", () => {
    expect(keyOf(todayVsYday("12:30"))).not.toBe(keyOf(todayVsYday("15:30")));
  });
  it("鍵の文字：後の日・前の日・相手 near・量・決まりの版・T", () => {
    expect(keyOf(todayVsYday("15:30"))).toBe(`v3|${S}|max|day|${TODAY}..${TODAY}|||diff|${YDAY}..${YDAY}|||near|x1.max.upToT@1|near.x1@1|T15`);
  });
  it("日中の最高どうしと 1 日の最高どうしは別の鍵（相手の量を鍵から外さない）", () => {
    const q = question(S, TODAY, 1, TODAY, at("14:00"));
    const daytime = compare(q, TODAY, fc(TMRW, "VPFD51", 12), fc(TODAY, "VPFD51", 15), at("14:00"));
    const week = compare(question(S, "2026-12-20", -1, TODAY, at("14:00")), TODAY, fc("2026-12-20", "VPFW50", 12), fc("2026-12-19", "VPFW50", 15), at("14:00"));
    expect([keyOf(daytime).includes("x1.max.daytime@1"), keyOf(week).includes("x1.max.dayForecast@1")]).toEqual([true, true]);
  });
  it("向きを入れ替えた組（昨日 − 今日）は別の鍵。見ている日は鍵に入らない（今日から見ても昨日から見ても同じ主張）", () => {
    const fromToday = keyOf(todayVsYday("15:30"));
    const q = question(S, YDAY, 1, TODAY, at("15:30"));
    const today = day24(TODAY, (n) => (n === 11 ? 18.2 : 12)).filter((r) => r.n <= 15);
    const fromYday = keyOf(compare(q, TODAY, hoursSide(today), hoursSide(day24(YDAY, () => 10)), at("15:30")));
    expect(fromYday).toBe(fromToday);
  });
  it("前年の同じ日付の比べ（決定①）とは相手が違うので、同じ鍵にならない", () => {
    expect(keyOf(todayVsYday("15:30"))).toContain("|near|");
    expect(keyOf(todayVsYday("15:30"))).not.toContain("|sameDate|");
  });
});

describe("X1 主張の根拠：発表や資料が新しくなっても鍵は変わらず、根拠が変わる（C7）", () => {
  it("11 時の発表と 17 時の発表：鍵は同じ、根拠の発表の時刻が違う", () => {
    const q = question(S, TODAY, 1, TODAY, at("20:00"));
    const a = x1DiffClaim(compare(q, TODAY, fc(TMRW, "VPFD51", 12, "2026-12-17T11:00:00+09:00"), fc(TODAY, "VPFD51", 15), at("20:00")));
    const b = x1DiffClaim(compare(q, TODAY, fc(TMRW, "VPFD51", 13, "2026-12-17T17:00:00+09:00"), fc(TODAY, "VPFD51", 15), at("20:00")));
    expect(claimKeyText(a.key)).toBe(claimKeyText(b.key));
    expect([a.conds.near?.later?.issuedAt, b.conds.near?.later?.issuedAt]).toEqual(["2026-12-17T11:00:00+09:00", "2026-12-17T17:00:00+09:00"]);
  });
  it("読み取りの時点が違っても鍵は同じ。根拠に読み取りの時点が残る", () => {
    const a = x1DiffClaim(todayVsYday("15:30", at("15:31")));
    const b = x1DiffClaim(todayVsYday("15:30", at("15:58")));
    expect(claimKeyText(a.key)).toBe(claimKeyText(b.key));
    expect([a.conds.near?.readAt, b.conds.near?.readAt]).toEqual([at("15:31"), at("15:58")]);
  });
  it("根拠から両側の値と使った時刻を取り出せる（差を後から確かめられる）", () => {
    const c = x1DiffClaim(todayVsYday("15:30"));
    const n = c.conds.near;
    expect([n?.later?.v, n?.earlier?.v, n?.later?.hours?.length, n?.earlier?.hours?.at(-1), c.value.kind, c.answer?.dir]).toEqual([18.2, 17.0, 15, 15, "fixed", ">"]);
    expect(c.value.v?.toFixed(6)).toBe("1.200000");
  });
  it("差が作れないとき（15 時の観測がまだ）：値は不明・読み込み中、根拠に昨日の値（相手の値を出すため）とわけ", () => {
    const q = question(S, TODAY, -1, TODAY, at("15:05"));
    const today = [...day24(TODAY, () => 12).filter((r) => r.n <= 14), hr(TODAY, 15, 15, "forecast")];
    const c = x1DiffClaim(compare(q, TODAY, hoursSide(today, { liveAt: at("15:02") }), hoursSide(day24(YDAY, () => 10)), at("15:05")));
    expect([c.value.kind, c.value.why, c.conds.near?.earlier?.v, c.conds.near?.later, c.conds.near?.why?.state, c.answer?.dir]).toEqual(["unknown", "loading", 10, undefined, "wait", "unknown"]);
  });
});

describe("X1 単独の値の主張と、差の向き", () => {
  it("同じ日・同じ量・同じ T の値は、どこから作っても同じ鍵（15 時までの昨日の値）", () => {
    const rows = day24(YDAY, () => 10);
    const hours = { state: "ready" as const, rows, coming: false, requested: true };
    const a = upToTMax(S, YDAY, TODAY, 15, hours, null, at("15:30"));
    const b = upToTMax(S, YDAY, TODAY, 15, hours, null, at("15:45"));
    const c = upToTMax(S, YDAY, TODAY, 12, hours, null, at("15:45"));
    if (a.state !== "ok" || b.state !== "ok" || c.state !== "ok") throw new Error("値が作れない");
    expect(claimKeyText(x1ValueClaim(a.value).key)).toBe(claimKeyText(x1ValueClaim(b.value).key));
    expect(claimKeyText(x1ValueClaim(a.value).key)).not.toBe(claimKeyText(x1ValueClaim(c.value).key));
  });
  it("向き：幅なしは符号、下限は正なら「>」・0 なら「>=」・負なら分からない、上限はその逆", () => {
    const dir = (d: number, kind: "fixed" | "lower" | "upper" | "unknown") => directionOf({ d, kind, digits: 1 });
    expect([dir(1.2, "fixed"), dir(-0.04, "fixed"), dir(1.4, "lower"), dir(0.04, "lower"), dir(-0.3, "lower"), dir(-1.4, "upper"), dir(-0.04, "upper"), dir(0.3, "upper"), dir(2, "unknown")]).toEqual([">", "=", ">", ">=", "unknown", "<", "<=", "unknown", "unknown"]);
  });
});
