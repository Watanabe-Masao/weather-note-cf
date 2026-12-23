// 今日の最高の予報が、今日ここまでの観測に越えられていないか（shared/claims/todayMaxHeld.ts、12/23 外部レビュー 必須 4）。
// 越えたあとは「明日の最高気温は、今日より X℃ 高くなる予報」を言わない（今日の側が古い予報になる）。言葉の側の試験は test/words/maxNear.test.ts。
import { describe, expect, it } from "vitest";
import { todayMaxHeld } from "../../shared/claims/todayMaxHeld";
import { MAX_NEAR_BY_ID } from "../../shared/words/maxNear";
import { sayOneOf } from "../../shared/words/rule";
import { type Compared, combine, question } from "../../shared/x1/question";
import { nearState } from "../../shared/x1/state";
import type { Got, Quantity, X1Value } from "../../shared/x1/types";

const S = "47893";
const TODAY = "2026-12-23";
const at = (hm: string) => Date.parse(`${TODAY}T${hm}:00+09:00`);
const val = (date: string, v: number, quantity: Quantity, how: "observed" | "forecast", T?: number): X1Value => ({
  meaning: { station: S, item: "max", quantity, date, ...(T === undefined ? {} : { T }) },
  knowing: { v, digits: 1, kind: "fixed", how },
  basis: { maker: how === "forecast" ? "VPFW50" : "amedas", readAt: at("15:30") },
});
const ok = (v: X1Value): Got => ({ state: "ok", value: v });
/** 今日と昨日：今日 15 時までの観測 today、昨日の同じ時刻まで 10.0。 */
const soFar = (today: Got): Compared => combine(question(S, TODAY, -1, TODAY, at("15:30")), today, ok(val("2026-12-22", 10, "upToT", "observed", 15)));
const obs = (v: number) => ok(val(TODAY, v, "upToT", "observed", 15));
/** 明日と今日：明日の予報 tmrw、今日の予報 today。 */
const ahead = (tmrw: number, today: number): Compared =>
  combine(question(S, TODAY, 1, TODAY, at("15:30")), ok(val("2026-12-24", tmrw, "dayForecast", "forecast")), ok(val(TODAY, today, "dayForecast", "forecast")));

describe("今日の最高の予報が越えられたか", () => {
  it("観測が予報以下なら held、越えたら exceeded（見せる桁で比べる）", () => {
    expect(todayMaxHeld(soFar(obs(12.0)), ahead(14, 12))).toBe("held");
    expect(todayMaxHeld(soFar(obs(12.04)), ahead(14, 12))).toBe("held"); // 見せる値 12.0
    expect(todayMaxHeld(soFar(obs(12.1)), ahead(14, 12))).toBe("exceeded");
  });
  it("今日の観測がまだ無い（none）は held：越えたと示す観測が無いので、今までどおり予報どうしで言う", () => {
    expect(todayMaxHeld(soFar({ state: "none", why: "無い" }), ahead(14, 12))).toBe("held");
  });
  it("読み込み中・断られた・予報の比べが無いは unknown", () => {
    expect(todayMaxHeld(soFar({ state: "wait", why: "まだ" }), ahead(14, 12))).toBe("unknown");
    expect(todayMaxHeld(soFar({ state: "refused", why: "断る" }), ahead(14, 12))).toBe("unknown");
    const none = combine(question(S, TODAY, 1, TODAY, at("15:30")), { state: "none", why: "無い" }, ok(val(TODAY, 12, "dayForecast", "forecast")));
    expect(todayMaxHeld(soFar(obs(11)), none)).toBe("unknown");
  });
  it("昨日の側が無くても（今日と昨日の比べが成り立たなくても）、今日の観測だけで決める", () => {
    const c = combine(question(S, TODAY, -1, TODAY, at("15:30")), obs(13), { state: "none", why: "無い" });
    expect(c.state).toBe("no");
    expect(todayMaxHeld(c, ahead(14, 12))).toBe("exceeded");
  });
  it("違う日どうしの組は unknown", () => {
    const other = combine(question(S, "2026-12-22", 1, TODAY, at("15:30")), ok(val(TODAY, 14, "dayForecast", "forecast")), ok(val("2026-12-22", 12, "dayForecast", "forecast")));
    expect(todayMaxHeld(soFar(obs(11)), other)).toBe("unknown");
  });
});

describe("必須 4 の場面：今日の観測 14.3℃ が予報 12℃ を越えたあと、明日の予報 14℃", () => {
  const ids = ["higher", "lower", "same"].map((w) => `temp.max.tomorrowVsToday.${w}`);
  const say = (s: Compared, a: Compared) => sayOneOf(ids, MAX_NEAR_BY_ID, { ...nearState(a), todayHeld: todayMaxHeld(s, a) }, { baseDate: TODAY });
  it("前は「明日の最高気温は、今日より 2.0℃ 高くなる予報」と言った。今は言わない", () => {
    expect(sayOneOf(ids, MAX_NEAR_BY_ID, { ...nearState(ahead(14, 12)), todayHeld: "held" }, { baseDate: TODAY })).toMatchObject({ kind: "accepted", text: "明日の最高気温は、今日より 2.0℃ 高くなる予報" });
    expect(say(soFar(obs(14.3)), ahead(14, 12)).kind).toBe("suppressed");
  });
  it("越える前（観測 11.0℃）は今までどおり言う", () => {
    expect(say(soFar(obs(11)), ahead(14, 12))).toMatchObject({ kind: "accepted", text: "明日の最高気温は、今日より 2.0℃ 高くなる予報" });
  });
});
