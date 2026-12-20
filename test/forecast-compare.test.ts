// 予報どうし・予報と実績を「比べてよいか」の決まり（shared/forecastCompare.ts）。外部レビューの反例（FH01〜03・05）と
// 再審査の反証試験（CT の番号を題に書く）。画面・文に関わる CT（11 の言い方・14〜20・29・30）は、寄せる段階の PR で足す。
import { describe, expect, it } from "vitest";
import { actualRange, compare, compatibility, forecastFact, issueDayGroups, normalSpans, observedTempFact, previousDay, previousIssue, type ValueFact } from "../shared/forecastCompare";
import type { Slot, SlotState, V } from "../shared/forecastHistoryModel";
import type { WeatherRow } from "../shared/types";

const AT = { day: "2026-12-20", station: "47893" };
const val = (v: number | string): V => ({ s: "value", v, entry: {} as never });
const NONE: V = { s: "none", entry: {} as never };
type Vals = { max?: V; min?: V; pop6?: (V | null)[]; popDay?: V };
function slot(lead: number, hour: number, kind: Slot["kind"], values: Vals | null, state: SlotState = "ok", info: string[] = []): Slot {
  const at = `2026-12-${String(20 - lead).padStart(2, "0")}T${String(hour).padStart(2, "0")}:00:00+09:00`;
  const full = values && { weather: { s: "absent" }, popDay: values.popDay ?? null, pop6: values.pop6 ?? null, max: values.max ?? { s: "absent" }, min: values.min ?? { s: "absent" }, reliability: null };
  return { key: `${kind}|${at}`, kind, at, regular: true, lead, state, shown: null, copies: info.map((info_type) => ({ info_type })), values: full, changed: new Set(), failures: [] } as unknown as Slot;
}
const pops = (...n: (number | null)[]) => n.map((x) => (x == null ? null : val(x)));
const hour = (n: number, temp: number | null, over: Partial<WeatherRow> = {}): WeatherRow => ({ date: AT.day, n, type: "actual", provider: "jma", raw: {}, quality: {}, temp, ...over });
const dayRow = (over: Partial<WeatherRow>): WeatherRow => ({ date: AT.day, n: 20, type: "actual", provider: "jma", raw: {}, quality: {}, ...over });
const fact = (over: Partial<ValueFact>): ValueFact => ({ v: 10, why: null, ...AT, stat: "temp.max", unit: "degC", spans: [[0, 1440]], grain: "continuous", quality: "normal", origin: { from: "observed", table: "daily" }, ...over });

describe("値の札（発表）", () => {
  it("府県の降水確率は、対象の時間帯の集まりと、その最大。発表より前の時間帯は集まりに入らない（FH02）", () => {
    const all = forecastFact(slot(1, 17, "VPFD51", { pop6: pops(80, 20, 20, 20) }), "pop", AT);
    const late = forecastFact(slot(0, 17, "VPFD51", { pop6: pops(null, null, null, 20) }), "pop", AT);
    expect(all).toMatchObject({ v: 80, stat: "pop.6h.max", spans: [[0, 360], [360, 720], [720, 1080], [1080, 1440]] });
    expect(late).toMatchObject({ v: 20, spans: [[1080, 1440]] });
    expect(compare(late, all)).toEqual({ state: "incomparable", reason: "different-period" });
  });
  it("CT04・CT05：降水確率 −10・110 は不正な値、0 は有効な値", () => {
    expect(forecastFact(slot(1, 17, "VPFW50", { popDay: val(-10) }), "pop", AT)).toMatchObject({ v: null, why: "invalid" });
    expect(forecastFact(slot(1, 17, "VPFD51", { pop6: pops(110, 20, 20, 20) }), "pop", AT)).toMatchObject({ v: null, why: "invalid" });
    const zero = forecastFact(slot(1, 17, "VPFW50", { popDay: val(0) }), "pop", AT);
    expect(zero).toMatchObject({ v: 0, why: null });
    expect(compare(zero, zero)).toEqual({ state: "comparable", delta: 0, direction: "same" });
  });
  it("対象の時間帯に値なしが 1 つでもあれば、最大は言わない", () => {
    expect(forecastFact(slot(1, 17, "VPFD51", { pop6: [val(30), NONE, val(20), val(20)] }), "pop", AT)).toMatchObject({ v: null, why: "none" });
  });
  it("週間の日の確率と、府県の 6 時間ごとの最大は、別の統計量（比べない）", () => {
    const week = forecastFact(slot(1, 17, "VPFW50", { popDay: val(80) }), "pop", AT);
    const pref = forecastFact(slot(1, 17, "VPFD51", { pop6: pops(80, 20, 20, 20) }), "pop", AT);
    expect(compare(pref, week)).toEqual({ state: "incomparable", reason: "different-statistic" });
  });
  it("気温：週間は 0〜24時、府県は最高 9〜18時・最低 0〜9時。同じ項目でも時間帯が違えば比べない", () => {
    const week = forecastFact(slot(1, 17, "VPFW50", { max: val(20) }), "max", AT);
    const pref = forecastFact(slot(1, 17, "VPFD51", { max: val(18), min: val(8) }), "max", AT);
    expect(week.spans).toEqual([[0, 1440]]);
    expect(pref.spans).toEqual([[540, 1080]]);
    expect(forecastFact(slot(1, 17, "VPFD51", { min: val(8) }), "min", AT).spans).toEqual([[0, 540]]);
    expect(compare(pref, week)).toEqual({ state: "incomparable", reason: "different-period" });
  });
  it("CT09・CT22：取り消された発表・記録なし・取れなかった発表からは数を出さない", () => {
    expect(forecastFact(slot(1, 17, "VPFD51", { max: val(18) }, "cancelled"), "max", AT)).toMatchObject({ v: null, why: "cancelled" });
    expect(forecastFact(slot(1, 17, "VPFD51", null, "missing"), "max", AT)).toMatchObject({ v: null, why: "missing" });
    expect(forecastFact(slot(1, 17, "VPFD51", null, "failed"), "max", AT)).toMatchObject({ v: null, why: "failed" });
    const ok = forecastFact(slot(2, 17, "VPFD51", { max: val(18) }), "max", AT);
    expect(compare(forecastFact(slot(1, 17, "VPFD51", { max: val(18) }, "cancelled"), "max", AT), ok)).toEqual({ state: "unknown", reason: "cancelled" });
  });
  it("訂正のある発表は、由来に印が付く", () => {
    expect(forecastFact(slot(1, 11, "VPFD51", { max: val(18) }, "ok", ["発表", "訂正"]), "max", AT).origin).toMatchObject({ from: "forecast", revised: true });
  });
});

describe("成立の判定と比べの答え", () => {
  it("CT01：同じ範囲・同じ値は、比べられて「同じ」（比べられないとは別）", () => {
    expect(compare(fact({ v: 18 }), fact({ v: 18 }))).toEqual({ state: "comparable", delta: 0, direction: "same" });
  });
  it("CT28：差は 第 1 引数 − 第 2 引数。引数を逆にすると、差と向きが返る", () => {
    expect(compare(fact({ v: 18.4 }), fact({ v: 20 }))).toEqual({ state: "comparable", delta: -1.6, direction: "down" });
    expect(compare(fact({ v: 20 }), fact({ v: 18.4 }))).toEqual({ state: "comparable", delta: 1.6, direction: "up" });
  });
  it("CT02・CT26：同じ種類で時間帯が違う／時間帯の数は同じで集まりが違う、は比べられない", () => {
    expect(compare(fact({ spans: [[540, 1080]] }), fact({ spans: [[0, 1440]] }))).toEqual({ state: "incomparable", reason: "different-period" });
    expect(compare(fact({ spans: [[0, 360], [360, 720]] }), fact({ spans: [[720, 1080], [1080, 1440]] }))).toEqual({ state: "incomparable", reason: "different-period" });
  });
  it("CT07：時間帯の集まりは、並びが逆でも同じ判定", () => {
    expect(compare(fact({ spans: [[1080, 1440], [720, 1080]] }), fact({ spans: [[720, 1080], [1080, 1440]] })).state).toBe("comparable");
  });
  it("CT06：同じ時間帯が重なっていれば、集まりとして読めない（比べない）", () => {
    expect(normalSpans([[720, 1080], [720, 1080]])).toBeNull();
    expect(normalSpans([[0, 720], [360, 1080]])).toBeNull();
    expect(compare(fact({ spans: [[720, 1080], [720, 1080]] }), fact({ spans: [[720, 1080]] })).state).toBe("incomparable");
  });
  it("CT25：地点の番号が違えば、同じ地点とは見ない。日・単位・統計量が違っても比べない", () => {
    expect(compare(fact({ station: "47893" }), fact({ station: "74182" }))).toEqual({ state: "incomparable", reason: "different-target" });
    expect(compare(fact({ day: "2026-12-19" }), fact({}))).toEqual({ state: "incomparable", reason: "different-target" });
    expect(compatibility(fact({ unit: "percent" }), fact({}))).toEqual({ same: false, reason: "different-unit" });
    expect(compatibility(fact({ stat: "temp.min" }), fact({}))).toEqual({ same: false, reason: "different-statistic" });
  });
  it("値が無ければ「分からない」（0 とは別）", () => {
    expect(compare(fact({ v: null, why: "none" }), fact({ v: 0 }))).toEqual({ state: "unknown", reason: "missing" });
    expect(compare(fact({ v: 0 }), fact({ v: null, why: "invalid" }))).toEqual({ state: "unknown", reason: "invalid" });
  });
  it("CT27：資料不足でも数と印は札に残り、比べは「分からない」", () => {
    const ins = observedTempFact(fact({}), dayRow({ max: 18, quality: { max: "insufficient" } }), []);
    expect(ins).toMatchObject({ v: 18, why: null, quality: "insufficient" });
    expect(compare(ins, fact({ v: 20 }))).toEqual({ state: "unknown", reason: "insufficient-quality" });
  });
  it("CT11：毎正時の値から数えた実績と予報は「参考だけ」。差も向きも持たない", () => {
    const forecast = forecastFact(slot(1, 17, "VPFD51", { max: val(18) }), "max", AT);
    const hours = [10, 11, 12, 13, 14, 15, 16, 17, 18].map((n) => hour(n, 17));
    const actual = observedTempFact(forecast, null, hours);
    expect(actual).toMatchObject({ v: 17, grain: "hourly" });
    expect(compare(actual, forecast)).toEqual({ state: "reference", reason: "sampled-extreme" });
  });
  it("週間の予報と日の統計値は、同じ定義の値として比べられる", () => {
    const forecast = forecastFact(slot(3, 17, "VPFW50", { max: val(20) }), "max", AT);
    const actual = observedTempFact(forecast, dayRow({ max: 18.4 }), []);
    expect(compare(actual, forecast)).toEqual({ state: "comparable", delta: -1.6, direction: "down" });
  });
});

describe("値の札（実績）", () => {
  const like = fact({ spans: [[540, 1080]] });
  const full = [10, 11, 12, 13, 14, 15, 16, 17, 18];
  it("9〜18時の最高は 10〜18時の毎正時の値、0〜9時の最低は 1〜9時の値から", () => {
    expect(observedTempFact(like, null, full.map((n) => hour(n, n))).v).toBe(18);
    expect(observedTempFact(fact({ stat: "temp.min", spans: [[0, 540]] }), null, [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => hour(n, n))).v).toBe(1);
  });
  it("FH05：同じ時刻が重なり 1 つ欠けた並びは、そろっていない", () => {
    const rows = [10, 10, 12, 13, 14, 15, 16, 17, 18].map((n) => hour(n, 12));
    expect(observedTempFact(like, null, rows)).toMatchObject({ v: null, why: "incomplete" });
    expect(observedTempFact(like, null, [...full, 10].map((n) => hour(n, 12)))).toMatchObject({ v: null, why: "incomplete" });
  });
  it("CT13：予報の行が混ざっていれば、実績にしない", () => {
    expect(observedTempFact(like, null, full.map((n) => hour(n, 12, n === 18 ? { type: "forecast" } : {})))).toMatchObject({ v: null, why: "incomplete" });
    expect(observedTempFact(fact({}), dayRow({ type: "forecast", max: 18 }), [])).toMatchObject({ v: null, why: "missing" });
  });
  it("CT12：時刻はそろっていても、資料不足の時刻があれば質は資料不足", () => {
    const rows = full.map((n) => hour(n, 12, n === 13 ? { quality: { temp: "insufficient" } } : {}));
    const f = observedTempFact(like, null, rows);
    expect(f).toMatchObject({ v: 12, quality: "insufficient" });
    expect(compare(f, fact({ spans: [[540, 1080]] })).state).toBe("unknown");
  });
});

describe("相手の選び方", () => {
  it("CT03：間の発表が欠けても値は比べられる。続いた変化でないことは、選び方が持つ", () => {
    const a = slot(3, 17, "VPFD51", { max: val(17) });
    const gone = slot(2, 17, "VPFD51", null, "missing");
    const b = slot(1, 17, "VPFD51", { max: val(19) });
    const sel = previousIssue([b, gone, a], b);
    expect(sel).toMatchObject({ how: "previous-issue", gap: true });
    expect(sel.partner?.key).toBe(a.key);
    expect(compare(forecastFact(b, "max", AT), forecastFact(sel.partner!, "max", AT))).toEqual({ state: "comparable", delta: 2, direction: "up" });
    expect(previousIssue([a, b], b).gap).toBe(false);
    expect(previousIssue([a, b], a).partner).toBeNull();
  });
  it("FH08：入力の順が逆でも同じ答え", () => {
    const s = [slot(2, 17, "VPFD51", { max: val(17) }), slot(1, 11, "VPFD51", { max: val(18) }), slot(1, 17, "VPFD51", { max: val(19) })];
    const fwd = issueDayGroups(s, AT);
    const rev = issueDayGroups([...s].reverse(), AT);
    expect(rev.map((g) => [g.lead, g.cells.max?.fact.v])).toEqual(fwd.map((g) => [g.lead, g.cells.max?.fact.v]));
    expect(fwd.map((g) => [g.lead, g.cells.max?.fact.v])).toEqual([[2, 17], [1, 19]]);
  });
  it("FH01・CT08：後の発表で項目が対象外になったら、前の発表の値を由来つきで残す", () => {
    const am = slot(0, 11, "VPFD51", { max: val(18), min: val(8), pop6: pops(null, null, 20, 20) });
    const pm = slot(0, 17, "VPFD51", { max: NONE, min: val(9), pop6: pops(null, null, null, 20) });
    const [g] = issueDayGroups([am, pm], AT);
    expect(g.cells.max).toMatchObject({ fact: { v: 18, origin: { at: am.at } }, carried: { later: "ok" } });
    expect(g.cells.min).toMatchObject({ fact: { v: 9, origin: { at: pm.at } }, carried: null });
    expect(g.last?.key).toBe(pm.key);
  });
  it("FH03・CT20：記録の無い日も列として残り、その次の日は「隣の日」と比べたことにならない", () => {
    const groups = issueDayGroups([slot(2, 17, "VPFD51", { max: val(17) }), slot(1, 17, "VPFD51", null, "missing"), slot(0, 5, "VPFD51", { max: val(18) })], AT);
    expect(groups.map((g) => [g.lead, g.last != null])).toEqual([[2, true], [1, false], [0, true]]);
    expect(groups[1].cells.max).toBeNull();
    expect(groups[1].slots.map((s) => s.state)).toEqual(["missing"]);
    const p = previousDay(groups, 2, "max");
    expect(p.selection).toEqual({ how: "previous-day", gap: true, adjacent: false });
    expect(compare(groups[2].cells.max!.fact, p.partner!.fact)).toEqual({ state: "comparable", delta: 1, direction: "up" });
    const near = issueDayGroups([slot(2, 17, "VPFD51", { max: val(17) }), slot(1, 17, "VPFD51", { max: val(18) })], AT);
    expect(previousDay(near, 1, "max").selection).toEqual({ how: "previous-day", gap: false, adjacent: true });
  });
  it("回が 1 つも無い日（日が丸ごと抜けた並び）も、列を作る", () => {
    const groups = issueDayGroups([slot(3, 17, "VPFW50", { max: val(17) }), slot(1, 17, "VPFW50", { max: val(18) })], AT);
    expect(groups.map((g) => g.lead)).toEqual([3, 2, 1]);
    expect(groups[1]).toMatchObject({ slots: [], last: null });
    expect(previousDay(groups, 2, "max").selection.adjacent).toBe(false);
  });
  it("CT21・CT23：後の別の発表が取り消されても、前の発表の値は消さない。ただし「いちばん新しい」とは言わない印が付く", () => {
    const am = slot(1, 11, "VPFD51", { max: val(18) });
    const pm = slot(1, 17, "VPFD51", { max: val(25) }, "cancelled");
    const [g] = issueDayGroups([am, pm], AT);
    expect(g.cells.max).toMatchObject({ fact: { v: 18, origin: { at: am.at } }, carried: { later: "cancelled" } });
    const [f] = issueDayGroups([am, slot(1, 17, "VPFD51", null, "failed")], AT);
    expect(f.cells.max?.carried).toEqual({ later: "failed" });
  });
});

describe("予報の気温と比べる実績（幅ではさむ、段階 3）", () => {
  const hours = (peak: number, low: number) => Array.from({ length: 24 }, (_, i) => hour(i + 1, i + 1 === 14 ? peak : i + 1 === 6 ? low : 10));
  const pref = (f: "max" | "min") => forecastFact(slot(1, 17, "VPFD51", { max: val(14), min: val(3) }), f, AT);
  const week = (f: "max" | "min") => forecastFact(slot(3, 11, "VPFW50", { max: val(14), min: val(3) }), f, AT);
  it("週間（1 日の値）は、日の統計値とそのまま比べられる", () => {
    expect(actualRange(week("max"), dayRow({ max: 12.9, min: 2.8 }), hours(12.4, 3.1))).toEqual({ state: "exact", v: 12.9 });
  });
  it("府県の最高は 毎正時の最高〜日の最高、最低は 日の最低〜毎正時の最低", () => {
    const d = dayRow({ max: 12.9, min: 2.8 });
    expect(actualRange(pref("max"), d, hours(12.4, 3.1))).toEqual({ state: "bounded", lo: 12.4, hi: 12.9 });
    expect(actualRange(pref("min"), d, hours(12.4, 3.1))).toEqual({ state: "bounded", lo: 2.8, hi: 3.1 });
  });
  it("毎正時の値が欠ける・日の値が無い・資料不足・予報の行は、幅を作らない", () => {
    const d = dayRow({ max: 12.9, min: 2.8 });
    expect(actualRange(pref("max"), d, hours(12.4, 3.1).filter((r) => r.n !== 11))).toEqual({ state: "unknown", reason: "missing" });
    expect(actualRange(pref("max"), null, hours(12.4, 3.1))).toEqual({ state: "unknown", reason: "missing" });
    expect(actualRange(pref("max"), dayRow({ max: 12.9, quality: { max: "insufficient" } }), hours(12.4, 3.1))).toEqual({ state: "unknown", reason: "insufficient-quality" });
    expect(actualRange(pref("max"), dayRow({ max: 12.9, type: "forecast" }), hours(12.4, 3.1))).toEqual({ state: "unknown", reason: "missing" });
    expect(actualRange(week("max"), dayRow({ max: 12.9, quality: { max: "insufficient" } }), null)).toEqual({ state: "unknown", reason: "insufficient-quality" });
  });
  it("毎正時の最高が日の最高を上回る（食い違う記録）は、幅にしない", () => {
    expect(actualRange(pref("max"), dayRow({ max: 12.0 }), hours(12.4, 3.1))).toEqual({ state: "unknown", reason: "invalid" });
    expect(actualRange(pref("min"), dayRow({ min: 3.5 }), hours(12.4, 3.1))).toEqual({ state: "unknown", reason: "invalid" });
  });
  it("気温でない札・取り消された発表の札からは作らない", () => {
    expect(actualRange(forecastFact(slot(1, 17, "VPFW50", { popDay: val(30) }), "pop", AT), dayRow({ max: 12 }), null)).toEqual({ state: "incomparable", reason: "different-statistic" });
    expect(actualRange(forecastFact(slot(1, 17, "VPFD51", { max: val(14) }, "cancelled"), "max", AT), dayRow({ max: 12 }), hours(12.4, 3.1))).toEqual({ state: "unknown", reason: "cancelled" });
  });
});
