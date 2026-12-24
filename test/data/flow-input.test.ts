// 続きの部品に渡す並びを日ごとの値から作る（shared/claims/flowInput.ts、再レビュー必須 4・12/24 渡辺さんの札 2 つ）。
import { describe, expect, it } from "vitest";
import { FLOW_LOOKBACK, flowSayOf, TODAY_SETTLED_HOUR } from "../../shared/claims/dayFlow";
import { dueIssueMs, type FlowDay, type FlowSource, flowEdgeOf, flowInputOf } from "../../shared/claims/flowInput";
import { MAX_RUN_BY_ID, MAX_RUN_IDS } from "../../shared/words/maxRun";
import { sayOneOf } from "../../shared/words/rule";

const B = "2026-12-14";
const ST = "47893";
// 17 時の定時の発表（夕方の試しでも古くない。朝の試しでは、出ているはずの発表より新しい）
const ISSUED = "2026-12-14T17:00:00+09:00";
const day = (n: number) => new Date(Date.parse(B + "T00:00:00Z") + n * 86400000).toISOString().slice(0, 10);
const ob = (n: number, v: number | null, extra: Partial<FlowDay> = {}): FlowDay => ({ station: ST, item: "max", date: day(n), v, digits: 1, how: "observed", of: "day", ...extra });
const fc = (n: number, v: number, extra: Partial<FlowDay> = {}): FlowDay => ({ station: ST, item: "max", date: day(n), v, digits: 0, how: "forecast", of: "day", issuedAt: ISSUED, ...extra });
// 一昨日まで 3 日続けて上がり、昨日 14.4℃
const rising = [ob(-5, 9), ob(-4, 9.2), ob(-3, 11), ob(-2, 12.5), ob(-1, 14.4)];
const src = (o: Partial<FlowSource> = {}): FlowSource => ({ station: ST, item: "max", baseDate: B, hour: 9, observed: rising, todayHeld: "held", ...o });
const input = (o: Partial<FlowSource> = {}) => {
  const r = flowInputOf(src(o));
  if (r.status !== "ok") throw new Error(r.why);
  return r.input;
};
const say = (o: Partial<FlowSource> = {}) => {
  const r = sayOneOf(MAX_RUN_IDS, MAX_RUN_BY_ID, flowSayOf(input(o)), { baseDate: B });
  return r.kind === "accepted" ? r.text : null;
};

describe("並びを作る部品（flowInputOf）", () => {
  it("観測は丸めずに予報と比べる（12/24 札）：昨日 14.4℃・今日の予報 15℃ は +0.6＝同じくらい。丸めれば +1＝上がる、と言ってしまう", () => {
    const i = input({ todayFc: fc(0, 15) });
    expect(i.todayFc).toEqual({ from: day(-1), to: B, d: 0.6, basis: "forecast" });
    expect(say({ todayFc: fc(0, 15) })).toBe("昨日まで4日間連続で最高気温が上がりました。今日の予報は昨日と同じくらいです。");
    expect(say({ todayFc: fc(0, 16) })).toBe("昨日まで4日間連続で最高気温が上がりました。今日も上がる見込みです。");
    expect(flowEdgeOf(ob(-1, 14.5), fc(0, 15), day(-1), B, "forecast").d).toBe(0.5);
  });
  it("観測どうしは 0.1℃ の差、予報どうしは 1℃ の差（浮動小数のくずは残さない）", () => {
    const i = input({ todayFc: fc(0, 15), tomorrowFc: fc(1, 17) });
    expect(i.past.at(-1)!.d).toBe(1.9);
    expect(i.past.at(-2)!.d).toBe(1.5);
    expect(i.tomorrowFc!.d).toBe(2);
    expect(flowEdgeOf(ob(0, 0.3), ob(1, 0.1), day(0), day(1), "observed").d).toBe(-0.2);
  });
  it("昨日から 7 つのつなぎを 1 日ずつ置く。値の無い日は、そこのつなぎだけ分からない（並びは断らない）", () => {
    const i = input();
    expect(i.past).toHaveLength(FLOW_LOOKBACK);
    expect(i.past.at(-1)!.to).toBe(day(-1));
    expect(i.past.map((e) => e.from)).toEqual([...Array(FLOW_LOOKBACK)].map((_, k) => day(-FLOW_LOOKBACK - 1 + k)));
    expect(i.past[0]).toMatchObject({ d: null });
    // 4 日前が欠けても、それより新しい 3 回の上がりは言える（数えは「少なくとも」）
    const gap = rising.filter((d) => d.date !== day(-4));
    expect(say({ observed: gap })).toBe("昨日まで少なくとも3日間連続で最高気温が上がりました。");
    const g = input({ observed: gap }).past.find((e) => e.to === day(-4))!;
    expect(g).toMatchObject({ d: null, why: `${day(-4)} の値が無い` });
  });
  it("観測の並びに予報が混ざれば、そこは分からない。今日の値が観測でない・予報が観測：分からない", () => {
    const mixed = rising.map((d) => (d.date === day(-2) ? { ...d, how: "forecast" as const } : d));
    expect(input({ observed: mixed }).past.at(-1)).toMatchObject({ d: null, why: `${day(-2)} の値が観測でない` });
    expect(say({ observed: mixed })).toBeNull();
    expect(input({ today: fc(0, 20) }).soFar).toMatchObject({ d: null });
    expect(input({ todayFc: ob(0, 20) }).todayFc).toMatchObject({ d: null, why: "予報でない" });
  });
  it(`夕方の切り替え（12/24 札）：今日の観測が ${TODAY_SETTLED_HOUR} 時までそろうまでは今日ここまで（下限）、そろったら出そろった今日の値`, () => {
    const at = (upTo: number, v = 16.5) => ob(0, v, { upTo });
    const fcs = { todayFc: fc(0, 16), tomorrowFc: fc(1, 18) };
    const before = input({ hour: 17, today: at(17), ...fcs });
    expect(before.soFar).toEqual({ from: day(-1), to: B, d: 2.1, bound: "atLeast", basis: "soFar" });
    expect(before.today).toBeUndefined();
    const after = input({ hour: 18, today: at(18), ...fcs });
    expect(after.today).toEqual({ from: day(-1), to: B, d: 2.1, basis: "observed" });
    expect(after.soFar).toBeUndefined();
    expect(say({ hour: 20, today: at(20), ...fcs })).toBe("5日間連続で最高気温が上がりました。明日も上がる見込みです。");
    // 今日で切れた夕方は言わない（朝の形に戻らない）
    expect(say({ hour: 20, today: at(20, 14.0), ...fcs })).toBeNull();
    // 同じ値でも 17 時までの観測なら今日ここまで（下限）なので、下がったとは言わず昨日までで言う
    expect(say({ hour: 17, today: at(17, 14.0), ...fcs })).toBe("昨日まで4日間連続で最高気温が上がりました。今日も上がる見込みです。");
  });
  it(`夕方なのに今日の観測がそろっていない・無い：言わない（再レビュー 2 回目 必須 2。夜に「今日も上がる見込み」と言わない）`, () => {
    const fcs = { todayFc: fc(0, 16), tomorrowFc: fc(1, 18) };
    for (const today of [undefined, ob(0, 13.0, { upTo: 10 }), ob(0, 16.5)]) {
      expect(say({ hour: 20, today, ...fcs })).toBeNull();
      expect(input({ hour: 20, today, ...fcs }).today).toMatchObject({ d: null });
    }
    // 18 時の観測を待つ間も、もう確かめた上がりは残す（12/24 外部レビュー、PR 1285）。明日は言わない。今日の見込みにも戻らない
    const waits = { hour: 18, today: ob(0, 16.5, { upTo: 17 }), ...fcs };
    expect(say(waits)).toBe("5日間連続で最高気温が上がりました。");
    expect(input(waits).soFar).toMatchObject({ d: 2.1, bound: "atLeast" });
    expect(input(waits).tomorrowFc).toMatchObject({ d: null });
    // 10 分ごとの値の極値・昨日までが下がり（今日上がって切れた）・まだ 1℃ 上がっていない：待つ間も言わない
    expect(say({ ...waits, today: ob(0, 16.5, { upTo: 17, of: "sampled" }) })).toBeNull();
    expect(say({ ...waits, observed: [ob(-4, 19), ob(-3, 17), ob(-2, 15), ob(-1, 13)] })).toBeNull();
    expect(say({ ...waits, today: ob(0, 15.3, { upTo: 17 }) })).toBeNull();
    // 日付が変わった直後に時刻だけ前の 23 のまま（今日の観測は 0 時の 1 つだけ）：数えない
    expect(say({ hour: 23, today: ob(0, 11.0, { upTo: 0 }), ...fcs })).toBeNull();
    // 朝は今日の観測が無くても昨日までで言う（いままでどおり）
    expect(say({ hour: 9, ...fcs })).toBe("昨日まで4日間連続で最高気温が上がりました。今日も上がる見込みです。");
  });
  it("出そろったあとの明日の向きは、今日の観測（丸めない）と明日の予報で決める（再レビュー 2 回目 必須 1、12/24 渡辺さん「それでよろしくお願いします」）", () => {
    // 今日の観測 16.0・今日の予報 19・明日の予報 18：予報どうしなら −1（下がる）だが、観測と比べれば +2（上がる）
    const fcs = { todayFc: fc(0, 19), tomorrowFc: fc(1, 18) };
    const i = input({ hour: 20, today: ob(0, 16.0, { upTo: 20 }), ...fcs });
    expect(i.tomorrowFc).toEqual({ from: B, to: day(1), d: 2, basis: "forecast" });
    expect(say({ hour: 20, today: ob(0, 16.0, { upTo: 20 }), ...fcs })).toBe("5日間連続で最高気温が上がりました。明日も上がる見込みです。");
    // 観測は丸めない：17.4 → 18 は +0.6＝同じくらい（丸めて 17 なら +1＝上がる）
    expect(input({ hour: 20, today: ob(0, 17.4, { upTo: 20 }), ...fcs }).tomorrowFc!.d).toBe(0.6);
    // 今日の観測に速報の印が付いても（Worker の今日の行はいつも付く）、夕方の「明日」は消えない。印は続きの側に残る（再レビュー 3 回目 必須 1）
    const p = { hour: 20, today: ob(0, 16.0, { upTo: 20, provisional: true as const }), ...fcs };
    expect(say(p)).toBe("5日間連続で最高気温が上がりました。明日も上がる見込みです。");
    expect(flowSayOf(input(p)).seen).toMatchObject({ provisional: true });
    expect(flowSayOf(input(p)).ahead).toMatchObject({ status: "ok", provisional: false });
    // 今日の観測の速報の印は、明日のつなぎの前の側へ
    expect(input({ hour: 20, today: ob(0, 16.0, { upTo: 20, provisional: true }), ...fcs }).tomorrowFc).toMatchObject({ fromProvisional: true });
    // 発表の違いは、予報どうしを比べないので響かない
    expect(input({ hour: 20, today: ob(0, 16.0, { upTo: 20 }), todayFc: fc(0, 19, { issuedAt: "2026-12-14T11:00:00+09:00" }), tomorrowFc: fc(1, 18) }).tomorrowFc!.d).toBe(2);
    // 今日の観測が今日の予報を越えた夕方も、明日は今日の観測と比べるので言う（丸めの外部レビュー：昨日 14・今日 16・今日の予報 15・明日の予報 18）
    const over = [ob(-3, 11), ob(-2, 12.5), ob(-1, 14.0)];
    expect(say({ observed: over, hour: 20, today: ob(0, 16.0, { upTo: 20 }), todayFc: fc(0, 15), tomorrowFc: fc(1, 18), todayHeld: "exceeded" })).toBe("少なくとも4日間連続で最高気温が上がりました。明日も上がる見込みです。");
    // そろう前（今日ここまで）は、いままでどおり予報を越えたら予報の部品を言わない
    expect(flowSayOf(input({ observed: over, hour: 15, today: ob(0, 16.0, { upTo: 15 }), todayFc: fc(0, 15), tomorrowFc: fc(1, 18), todayHeld: "exceeded" })).ahead).toMatchObject({ status: "unknown" });
    // 夕方に観測がそろっていなければ、明日のつなぎも分からない（予報どうしに戻さない）
    for (const today of [undefined, ob(0, 13.0, { upTo: 10 })]) expect(input({ hour: 20, today, ...fcs }).tomorrowFc).toMatchObject({ d: null, basis: "forecast" });
    // そろう前（17 時）は、いままでどおり今日の予報 → 明日の予報
    expect(input({ hour: 17, today: ob(0, 16.0, { upTo: 17 }), ...fcs }).tomorrowFc!.d).toBe(-1);
  });
  it("最低は 18 時で切り替えない（18 時より後に出る日が 19.0%。最低の札を作る段で決める）。印は上限", () => {
    const mn = { item: "min" as const };
    const down = [ob(-4, 9, mn), ob(-3, 7, mn), ob(-2, 5.5, mn), ob(-1, 4, mn)];
    const i = input({ item: "min", observed: down, hour: 20, today: ob(0, 2.0, { upTo: 20, ...mn }) });
    expect(i.soFar).toEqual({ from: day(-1), to: B, d: -2, bound: "atMost", basis: "soFar" });
    expect(i.today).toBeUndefined();
  });
  it("速報・確定前の印は、その日の値からつなぎの前の側・後の側へ分けて写す", () => {
    const obsP = rising.map((d) => (d.date === day(-1) ? { ...d, provisional: true as const } : d));
    const i = input({ observed: obsP, todayFc: fc(0, 16) });
    expect(i.past.at(-1)).toMatchObject({ toProvisional: true });
    expect(i.past.at(-1)!.fromProvisional).toBeUndefined();
    expect(i.todayFc).toMatchObject({ fromProvisional: true });
    expect(i.todayFc!.toProvisional).toBeUndefined();
    const t = input({ todayFc: fc(0, 16, { provisional: true }), tomorrowFc: fc(1, 18) });
    expect(t.tomorrowFc).toMatchObject({ fromProvisional: true });
  });
  it("日付の確かめ（必須 3）：今日の観測・今日の予報は基準日、明日の予報は次の日でなければ断る", () => {
    for (const o of [{ today: ob(-1, 16) }, { today: ob(1, 16) }, { todayFc: fc(-1, 16) }, { todayFc: fc(1, 16) }, { tomorrowFc: fc(0, 18) }, { tomorrowFc: fc(2, 18) }])
      expect(flowInputOf(src(o)).status).toBe("refused");
    expect(flowInputOf(src({ today: ob(0, 16), todayFc: fc(0, 16), tomorrowFc: fc(1, 18) })).status).toBe("ok");
    // 観測の時刻が今より先
    expect(flowInputOf(src({ hour: 9, today: ob(0, 16, { upTo: 15 }) })).status).toBe("refused");
    expect(flowInputOf(src({ hour: 9, today: ob(0, 16, { upTo: 25 }) })).status).toBe("refused");
  });
  it("値が数でない（NaN・無限大）はその日が分からない。桁の印と値が合わない（14.4 に 1℃ 単位）は断る", () => {
    for (const v of [Number.NaN, Number.POSITIVE_INFINITY]) {
      const r = flowInputOf(src({ todayFc: fc(0, v) }));
      expect(r.status === "ok" && r.input.todayFc).toMatchObject({ d: null, why: "値が数でない" });
    }
    expect(flowInputOf(src({ observed: rising.map((d) => (d.date === day(-1) ? { ...d, digits: 0 as const } : d)) })).status).toBe("refused");
    expect(flowInputOf(src({ todayFc: fc(0, 15.5) })).status).toBe("refused");
  });
  it("今日と明日の予報の発表が違えば（17 時の発表には今日が無い）、今日→明日は分からない。明日の値が予報でなくても分からない", () => {
    const t = input({ todayFc: fc(0, 16, { issuedAt: "2026-12-14T11:00:00+09:00" }), tomorrowFc: fc(1, 18, { issuedAt: "2026-12-14T17:00:00+09:00" }) });
    expect(t.tomorrowFc).toMatchObject({ d: null, why: "今日と明日の予報の発表が違う" });
    const same = input({ todayFc: fc(0, 16, { issuedAt: "2026-12-14T11:00:00+09:00" }), tomorrowFc: fc(1, 18, { issuedAt: "2026-12-14T11:00:00+09:00" }) });
    expect(same.tomorrowFc!.d).toBe(2);
    expect(input({ todayFc: fc(0, 16), tomorrowFc: ob(1, 18) }).tomorrowFc).toMatchObject({ d: null, why: "予報でない" });
    // どちらかの発表の時刻が無ければ、同じ発表か確かめられないので分からない（丸めの外部レビュー）
    for (const [x, y] of [[undefined, ISSUED], [ISSUED, undefined], [undefined, undefined]] as const)
      expect(input({ todayFc: fc(0, 16, { issuedAt: x }), tomorrowFc: fc(1, 18, { issuedAt: y }) }).tomorrowFc).toMatchObject({ d: null, why: expect.stringContaining("発表の時刻が無い") });
  });
  it("予報の古さ（再レビュー 3 回目の勧め）：いまの時刻までに出ているはずのいちばん新しい定時の発表（5・11・17 時、猶予 1 時間）より古い予報は使わない", () => {
    expect(new Date(dueIssueMs(B, 20)).toISOString()).toBe("2026-12-14T08:00:00.000Z"); // 17 時
    expect(new Date(dueIssueMs(B, 17)).toISOString()).toBe("2026-12-14T02:00:00.000Z"); // 17 時の猶予の間は 11 時
    expect(new Date(dueIssueMs(B, 5)).toISOString()).toBe("2026-12-13T08:00:00.000Z"); // 5 時台は前の日の 17 時
    const evening = (iss: string) => ({ hour: 20, today: ob(0, 16.0, { upTo: 20, of: "running" as const }), tomorrowFc: fc(1, 18, { issuedAt: iss }) });
    // 10 日前の発表で「明日も上がる見込み」と言っていた（再レビューの見本）
    expect(say(evening("2026-12-04T05:00:00+09:00"))).toBe("5日間連続で最高気温が上がりました。");
    expect(input(evening("2026-12-04T05:00:00+09:00")).tomorrowFc).toMatchObject({ d: null, why: expect.stringContaining("予報の発表が古い") });
    expect(say({ ...evening(ISSUED), tomorrowFc: fc(1, 18, { issuedAt: undefined }) })).toBe("5日間連続で最高気温が上がりました。"); // 発表の時刻が無ければ古さを確かめられない
    expect(say(evening("2026-12-14T11:00:00+09:00"))).toBe("5日間連続で最高気温が上がりました。");
    expect(say(evening("2026-12-14T17:00:00+09:00"))).toBe("5日間連続で最高気温が上がりました。明日も上がる見込みです。");
    expect(say(evening("2026-12-14T21:00:00+09:00"))).toBe("5日間連続で最高気温が上がりました。明日も上がる見込みです。"); // 臨時の発表は新しいだけ
    // 朝も同じ：今日の予報が前の日の 11 時の発表なら、今日の見込みは言わない
    expect(input({ todayFc: fc(0, 16, { issuedAt: "2026-12-13T11:00:00+09:00" }) }).todayFc).toMatchObject({ d: null, why: expect.stringContaining("予報の発表が古い") });
    expect(input({ todayFc: fc(0, 16, { issuedAt: "2026-12-14T05:00:00+09:00" }) }).todayFc!.d).toBe(1.6);
  });
  it("何の最高か（再レビュー 3 回目 必須 2、12/24 札）：18 時で出そろったとするのは気象庁のその時点の最高だけ。10 分ごと・毎正時の極値は夕方も下限", () => {
    const fcs = { todayFc: fc(0, 15), tomorrowFc: fc(1, 18) };
    const running = { hour: 20, today: ob(0, 16.0, { upTo: 20, of: "running" }), ...fcs };
    expect(say(running)).toBe("5日間連続で最高気温が上がりました。明日も上がる見込みです。");
    const sampled = { hour: 20, today: ob(0, 16.0, { upTo: 20, of: "sampled" }), ...fcs };
    expect(say(sampled)).toBeNull();
    expect(input(sampled).today).toMatchObject({ d: null, why: expect.stringContaining("10 分ごと・毎正時") });
    expect(input(sampled).tomorrowFc).toMatchObject({ d: null, why: expect.stringContaining("明日の予報と比べられない") });
    // 高知 2026-08-01 の形：昨日まで 2 日下がり、今日の毎正時の極値 35.6℃（本当は 37.2℃）。前は「3日間連続で…下がりました」と言った
    const aug = [ob(-3, 37.0), ob(-2, 37.8), ob(-1, 36.6)];
    const fall = (of: "running" | "sampled", v: number) => say({ observed: aug, hour: 20, today: ob(0, v, { upTo: 20, of }), todayFc: fc(0, 36), tomorrowFc: fc(1, 37) });
    expect(fall("sampled", 35.6)).toBeNull();
    expect(fall("running", 37.2)).toBeNull();
    expect(fall("running", 35.6)).toBe("3日間連続で最高気温が下がりました。明日は上がる見込みです。");
    // 18 時より前は、どれも今日ここまで（下限）のまま
    expect(input({ hour: 15, today: ob(0, 16.0, { upTo: 15, of: "sampled" }), ...fcs }).soFar).toMatchObject({ d: 1.6, bound: "atLeast" });
    // 昨日までは締めた日の値だけを数える（0 時の締めの前の昨日は下限）
    const early = input({ observed: rising.map((d) => (d.date === day(-1) ? { ...d, of: "running" as const } : d)) });
    expect(early.past.at(-1)).toMatchObject({ d: null, why: expect.stringContaining("締めた日の値でない") });
    // 予報は日の値でなければ断る
    expect(flowInputOf(src({ todayFc: fc(0, 15, { of: "sampled" }) })).status).toBe("refused");
  });
  it("断る：基準日の形・同じ日の観測が 2 つ・時刻が 0〜23 の整数でない", () => {
    expect(flowInputOf(src({ baseDate: "2026/12/14" })).status).toBe("refused");
    // 暦に無い日（Date.parse は通してしまう）
    for (const baseDate of ["2026-02-29", "2026-02-30", "2026-04-31"]) {
      expect(flowInputOf(src({ baseDate })).status).toBe("refused");
      expect(flowSayOf({ item: "max", baseDate, past: [], todayHeld: "held" }).status).toBe("refused");
    }
    // 別の地点・別の項目の値を混ぜない
    expect(flowInputOf(src({ observed: rising.map((d) => (d.date === day(-2) ? { ...d, station: "47662" } : d)) })).status).toBe("refused");
    expect(flowInputOf(src({ todayFc: fc(0, 16, { item: "min" }) })).status).toBe("refused");
    expect(flowInputOf(src({ today: ob(0, 16, { station: "47662" }) })).status).toBe("refused");
    expect(flowInputOf(src({ observed: [...rising, ob(-1, 13)] })).status).toBe("refused");
    for (const hour of [-1, 24, 9.5]) expect(flowInputOf(src({ hour })).status).toBe("refused");
  });
  it("作った並びは、どの組み合わせでも部品に断られない（入口の決まりと食い違わない）", () => {
    const todays = [undefined, ob(0, 16), ob(0, 16, { upTo: 0 }), ob(0, null), fc(0, 16), ob(0, 16, { upTo: 18, of: "running" }), ob(0, 16, { upTo: 18, of: "sampled" })];
    const fcs = [undefined, fc(0, 15), fc(0, 16, { provisional: true })];
    for (const hour of [0, 9, 17, 18, 23]) for (const today of todays) for (const todayFc of fcs) for (const tomorrowFc of [undefined, fc(1, 18)])
      if ((today?.upTo ?? 0) <= hour) expect(flowSayOf(input({ hour, today, todayFc, tomorrowFc })).status).toBe("ok");
  });
});
