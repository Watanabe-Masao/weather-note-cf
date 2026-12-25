// X1 PR 2「問い・成立・演算」（src/data/x1/compare.ts）。構想書 第4.1版の 3・4 章、完了の条件 C3・C5・C6 と「決まりから導かれること」の場面。
// 期待値は手で書いた（差を作る入口を写していない）。壊し方の一覧のうち PR 2 の分：正しい量（日中の最高を 1 日の最高と偽る）・正しい日
// （昨日をおとといに）・T の意味（T を資料から決める、12 時と 15 時を同じにする）・相手を見ずに作る・分かっている程度を保つ・差の向き。
import { describe, expect, it } from "vitest";
import type { OfficialDay } from "../../shared/jmaOfficial";
import type { WeatherRow } from "../../shared/types";
import { CHECKED_MEANING, check, type Diff, type DiffKind, diff, diffKind, flip, question, roundDiff, shiftDate } from "../../shared/x1/question";
import type { SideStuff } from "../../src/data/x1/compare";
import { compare } from "../support/x1Compare";
import type { X1Value } from "../../shared/x1/types";

const S = "47893";
const TODAY = "2026-12-17";
const YDAY = "2026-12-16";
const TMRW = "2026-12-18";
const at = (hm: string, date = TODAY) => Date.parse(`${date}T${hm}:00+09:00`);
const READ = at("15:30");

const hr = (date: string, n: number, type: "actual" | "forecast", temp: number | null) => ({ date, n, type, provider: "JMA-amedas", raw: {}, quality: {}, temp }) as unknown as WeatherRow;
const fullDay = (date: string, peak: number, at14 = 0) => Array.from({ length: 24 }, (_, i) => hr(date, i + 1, "actual", i + 1 === 14 ? peak : i + 1 === 20 ? peak + 3 + at14 : 10));
const official = (date: string, kind: "VPFD51" | "VPFW50", v: number, issued = "2026-12-17T11:00:00+09:00"): OfficialDay =>
  ({ date, weather: null, min: null, popDay: null, pop6: [], reliability: null, max: { v, from: { kind, issuedAt: issued, issueId: "x", place: "390010", placeName: "中部" } } }) as unknown as OfficialDay;
const omRow = (date: string, max: number) => ({ date, n: 1, type: "forecast", provider: "open-meteo", raw: {}, quality: {}, max, min: 5, rain: 0 }) as unknown as WeatherRow;
const side = (o: Partial<SideStuff> = {}): SideStuff => ({
  raw: { state: "ready", rec: { row: null, kind: "variable", source: "forecast", fetchedAt: 1 } },
  official: null,
  hours: { state: "ready", rows: [], coming: false, requested: true },
  liveAt: null,
  ...o,
});
const hoursSide = (rows: WeatherRow[], liveAt: number | null = null) => side({ hours: { state: "ready", rows, coming: false, requested: true }, liveAt });

const val = (date: string, v: number, over: { quantity?: X1Value["meaning"]["quantity"]; T?: number; kind?: "fixed" | "lower"; how?: "observed" | "forecast"; digits?: 0 | 1 } = {}): X1Value => ({
  meaning: { station: S, item: "max", quantity: over.quantity ?? "upToT", date, ...(over.T === undefined && (over.quantity ?? "upToT") !== "upToT" ? {} : { T: over.T ?? 15 }) },
  knowing: { v, digits: over.digits ?? 1, kind: over.kind ?? "fixed", how: over.how ?? "observed" },
  basis: { maker: "amedas", readAt: READ },
});

describe("X1 問い：日付から知り方、知り方と日と時計から量（C3）", () => {
  it("15時半、今日を見て昨日と：観測、1〜15時どうし、向きは今日 − 昨日", () => {
    expect(question(S, TODAY, -1, TODAY, at("15:30"))).toEqual({ station: S, seen: TODAY, partner: YDAY, later: TODAY, earlier: YDAY, how: "observed", quantity: { q: "upToT", T: 15 } });
  });
  it("昨日を見て 1 日後（今日）と：片側が今日なので 1〜T 時どうし。向きは見ている日に寄らず後の日 − 前の日", () => {
    const q = question(S, YDAY, 1, TODAY, at("12:10"));
    expect([q.later, q.earlier, q.how, q.quantity]).toEqual([TODAY, YDAY, "observed", { q: "upToT", T: 12 }]);
  });
  it("T は時計で決める：12 時と 15 時は別の問い（同じにしない）", () => {
    expect(question(S, TODAY, -1, TODAY, at("12:00")).quantity).not.toEqual(question(S, TODAY, -1, TODAY, at("15:00")).quantity);
  });
  it("両側とも過ぎた日なら、日の最高どうし（昨日とおととい、先週の今日と昨日も）", () => {
    expect(question(S, YDAY, -1, TODAY, at("00:30")).quantity).toEqual({ q: "day" });
    expect(question(S, "2026-12-10", -7, TODAY, at("15:30")).quantity).toEqual({ q: "day" });
  });
  it("片側でも明日以降なら予報。どの量かは決めず、同じ量であることだけ", () => {
    const q = question(S, TODAY, 1, TODAY, at("14:00"));
    expect([q.later, q.earlier, q.how, q.quantity]).toEqual([TMRW, TODAY, "forecast", { q: "sameForecast" }]);
  });
  it("昨日を見て 7 日後と：過去と未来をまたぐ組は予報（R6-10）", () => {
    expect(question(S, YDAY, 7, TODAY, at("15:30")).how).toBe("forecast");
  });
  it("日付は暦で数える：年をまたぐ・うるう日", () => {
    expect([shiftDate("2026-12-31", 1), shiftDate("2028-03-01", -1), shiftDate("2027-01-03", -7)]).toEqual(["2027-01-01", "2028-02-29", "2026-12-27"]);
  });
});

describe("X1 成立：作った 2 つの値が問いのとおりか（C5）", () => {
  const q = question(S, TODAY, -1, TODAY, at("15:30"));
  const L = val(TODAY, 18.2);
  const E = val(YDAY, 17.0);
  it("問いのとおりなら通る", () => {
    expect(check(q, L, E).state).toBe("ok");
  });
  // 欄ごとに 1 つずつ違えた値を、どれも断る。欄の一覧（CHECKED_MEANING）は値の意味の欄と同じでなければならない。
  const broken: Record<(typeof CHECKED_MEANING)[number], [X1Value, X1Value]> = {
    station: [{ ...L, meaning: { ...L.meaning, station: "44132" } }, E],
    item: [{ ...L, meaning: { ...L.meaning, item: "min" as "max" } }, E],
    quantity: [val(TODAY, 18.2, { quantity: "day" }), val(YDAY, 17.0, { quantity: "day" })],
    date: [L, val("2026-12-15", 17.0)],
    T: [val(TODAY, 18.2, { T: 12 }), val(YDAY, 17.0, { T: 12 })],
  };
  it("意味の欄の一覧は、値の意味の欄と同じ（欄を足したら確かめも足す）", () => {
    expect([...CHECKED_MEANING].sort()).toEqual(Object.keys({ ...L.meaning, T: 1 }).sort());
  });
  for (const k of CHECKED_MEANING) {
    it(`意味の欄 ${k} が問いと違えば断る`, () => {
      const [a, b] = broken[k];
      expect(check(q, a, b).state).toBe("refused");
    });
  }
  it("両側で T が違えば断る（12 時までと 15 時までを比べない）", () => {
    expect(check(q, L, val(YDAY, 17.0, { T: 12 }))).toEqual({ state: "refused", why: "T が違う" });
  });
  it("日中の最高と 1 日の最高を比べようとしたら断る（量を偽らない）", () => {
    const fq = question(S, TODAY, 1, TODAY, at("02:00"));
    const a = val(TMRW, 12, { quantity: "dayForecast", how: "forecast", digits: 0 });
    const b = val(TODAY, 15, { quantity: "daytime", how: "forecast", digits: 0 });
    expect(check(fq, a, b)).toEqual({ state: "refused", why: "量が違う" });
  });
  it("引く側と引かれる側を逆に渡したら断る（向きを守る）", () => {
    expect(check(q, E, L)).toEqual({ state: "refused", why: "日が問いと違う" });
  });
  it("観測の問いに予報の値を渡したら断る", () => {
    expect(check(q, val(TODAY, 18, { how: "forecast" }), E)).toEqual({ state: "refused", why: "知り方が問いと違う" });
  });
  it("予報の下限は受けない（予報で観測の保証を言わない）", () => {
    const fq = question(S, TODAY, 1, TODAY, at("14:00"));
    const a = val(TMRW, 12, { quantity: "daytime", how: "forecast", kind: "lower", digits: 0 });
    expect(check(fq, a, val(TODAY, 15, { quantity: "daytime", how: "forecast", digits: 0 }))).toEqual({ state: "refused", why: "予報が幅なしでない" });
  });
});

describe("X1 演算：言い直しの表・裏返し・丸め（C6）", () => {
  const K: DiffKind[] = ["fixed", "lower", "upper", "unknown"];
  // 構想書 4 章の表（行 a、列 b）。不明の行と列は手で足した（片側でも不明なら不明）。
  const table: Record<DiffKind, DiffKind[]> = {
    fixed: ["fixed", "upper", "lower", "unknown"],
    lower: ["lower", "unknown", "lower", "unknown"],
    upper: ["upper", "upper", "unknown", "unknown"],
    unknown: ["unknown", "unknown", "unknown", "unknown"],
  };
  for (const a of K) {
    it(`言い直しの表：${a} − ○ の行`, () => {
      expect(K.map((b) => diffKind(a, b))).toEqual(table[a]);
    });
  }
  it("裏返すと符号が逆になり、下限と上限が入れ替わる。2 回裏返すと元に戻る", () => {
    const x: Diff = { d: 1.4, kind: "lower", digits: 1 };
    expect(flip(x)).toEqual({ d: -1.4, kind: "upper", digits: 1 });
    expect(flip(flip(x))).toEqual(x);
  });
  it("差は丸める前の値で取り、細かさは粗いほうにそろえる", () => {
    const d = diff(val(TMRW, 16.3, { quantity: "dayOpenMeteo", how: "forecast" }), val(TODAY, 15, { quantity: "dayOpenMeteo", how: "forecast", digits: 0 }));
    expect([d.d.toFixed(6), d.kind, d.digits]).toEqual(["1.300000", "fixed", 0]);
  });
  it("締めの前の昨日（下限）と確定のおととい：昨日 − おととい は下限、おととい側から見ると上限", () => {
    const d = diff(val(YDAY, 17.5, { quantity: "day", kind: "lower" }), val("2026-12-15", 16.1, { quantity: "day" }));
    expect([d.kind, roundDiff(d), flip(d).kind, roundDiff(flip(d))]).toEqual(["lower", 1.4, "upper", -1.4]);
  });
  it("下限は切り下げ、上限は切り上げ（保証を強めない）。引き算の誤差で 1 桁落とさない（18.9 − 17.5）", () => {
    expect(roundDiff({ d: 18.9 - 17.5, kind: "lower", digits: 1 })).toBe(1.4);
    expect(roundDiff({ d: 1.46, kind: "lower", digits: 1 })).toBe(1.4);
    expect(roundDiff({ d: 1.41, kind: "upper", digits: 1 })).toBe(1.5);
    expect(roundDiff({ d: -1.46, kind: "upper", digits: 1 })).toBe(-1.4);
  });
  it("幅なしは気象庁の四捨五入（ちょうど半分は正の向き）。−0 は 0。不明は数を出さない", () => {
    expect([roundDiff({ d: 1.25, kind: "fixed", digits: 1 }), roundDiff({ d: -1.25, kind: "fixed", digits: 1 }), roundDiff({ d: -0.04, kind: "fixed", digits: 1 }), roundDiff({ d: 2, kind: "unknown", digits: 1 })]).toEqual([1.3, -1.2, 0, null]);
  });
});

describe("X1 比べ：決まりから導かれる場面（C9 のうち値と演算まで）", () => {
  it("15時半、今日と昨日：両側がそろえば 1〜15 時どうしの幅なしの差（昨日の 20 時の高い値は入らない）", () => {
    const q = question(S, TODAY, -1, TODAY, at("15:30"));
    const today = [...fullDay(TODAY, 18.2).slice(0, 15), hr(TODAY, 16, "forecast", 18)];
    const c = compare(q, TODAY, hoursSide(today), hoursSide(fullDay(YDAY, 17.0)), READ);
    expect(c.state === "ok" ? [c.later.knowing.v, c.earlier.knowing.v, roundDiff(c.diff), c.diff.kind] : c).toEqual([18.2, 17.0, 1.2, "fixed"]);
  });
  it("15時5分、15 時の観測がまだ：差は無く、わけはまだ。昨日の値は在る（相手の値を出せる）", () => {
    const q = question(S, TODAY, -1, TODAY, at("15:05"));
    const today = [...fullDay(TODAY, 18.2).slice(0, 14), hr(TODAY, 15, "forecast", 18)];
    const c = compare(q, TODAY, hoursSide(today, at("15:02")), hoursSide(fullDay(YDAY, 17.0)), at("15:05"));
    expect(c.state === "no" ? [c.why.state, c.earlier.state] : c.state).toEqual(["wait", "ok"]);
  });
  it("今日の 10 時の観測が欠けた：今日は無い。昨日は 10 時も含めて 1〜15 時で作る（相手を見ずに作る）", () => {
    const q = question(S, TODAY, -1, TODAY, at("15:30"));
    const today = fullDay(TODAY, 18.2).slice(0, 15).map((r) => (r.n === 10 ? hr(TODAY, 10, "actual", null) : r));
    const c = compare(q, TODAY, hoursSide(today), hoursSide(fullDay(YDAY, 17.0)), READ);
    expect(c.state === "no" ? [c.why.state, c.earlier.state === "ok" ? c.earlier.value.basis.hours : null] : c.state).toEqual(["none", [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]]);
  });
  it("14時、明日と今日（同じ府県天気予報）：日中の最高どうしの差。表の今日ここまでの観測は使わない", () => {
    const q = question(S, TODAY, 1, TODAY, at("14:00"));
    const c = compare(q, TODAY, side({ official: official(TMRW, "VPFD51", 12) }), side({ official: official(TODAY, "VPFD51", 15) }), at("14:00"));
    expect(c.state === "ok" ? [c.later.meaning.quantity, c.diff.d, c.diff.digits] : c).toEqual(["daytime", -3, 0]);
  });
  it("2時、明日は週間（1 日の最高）、今日は府県（日中の最高）：量が違うので断る。明日の値は在る", () => {
    const q = question(S, TODAY, 1, TODAY, at("02:00"));
    const c = compare(q, TODAY, side({ official: official(TMRW, "VPFW50", 12) }), side({ official: official(TODAY, "VPFD51", 15) }), at("02:00"));
    expect(c.state === "no" ? [c.why.state, c.later.state] : c.state).toEqual(["refused", "ok"]);
  });
  it("気象庁に今日の値が無い日、明日と今日：今日は Open-Meteo（別の量）なので断る。明日を Open-Meteo に切り替えない", () => {
    const q = question(S, TODAY, 1, TODAY, at("14:00"));
    const today = side({ raw: { state: "ready", rec: { row: omRow(TODAY, 15.4), kind: "variable", source: "forecast", fetchedAt: 1 } } });
    const c = compare(q, TODAY, side({ official: official(TMRW, "VPFD51", 12) }), today, at("14:00"));
    expect(c.state === "no" ? [c.why.state, c.later.state === "ok" ? c.later.value.meaning.quantity : null] : c.state).toEqual(["refused", "daytime"]);
  });
  it("3日後を見て 2 日後と（どちらも週間）：1 日の最高どうしの差", () => {
    const q = question(S, "2026-12-20", -1, TODAY, at("14:00"));
    const c = compare(q, TODAY, side({ official: official("2026-12-20", "VPFW50", 11) }), side({ official: official("2026-12-19", "VPFW50", 13) }), at("14:00"));
    expect(c.state === "ok" ? [c.later.meaning.quantity, c.diff.d] : c).toEqual(["dayForecast", -2]);
  });
  it("昨日を見て 7 日後と：昨日の予報は無いので差は無い。7 日後の値だけ在る", () => {
    const q = question(S, YDAY, 7, TODAY, at("14:00"));
    const c = compare(q, TODAY, side({ official: official("2026-12-23", "VPFW50", 11) }), side(), at("14:00"));
    expect(c.state === "no" ? [c.why.state, c.later.state, c.earlier.state] : c.state).toEqual(["none", "ok", "none"]);
  });
  it("時間の行を頼まずに比べたら断る（無い・まだと読まない）", () => {
    const q = question(S, TODAY, -1, TODAY, at("15:30"));
    const notAsked = side({ hours: { state: "empty", rows: [], coming: true, requested: false } });
    const c = compare(q, TODAY, hoursSide(fullDay(TODAY, 18).slice(0, 15)), notAsked, READ);
    expect(c.state === "no" ? c.why : c.state).toEqual({ state: "refused", why: "notAsked" });
  });
});
