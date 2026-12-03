// 正本管理の不変条件の試験（構造と正本管理の見直し A・段階2 の始め、外部レビュー第3回 R3-07・R3-08・R3-09・R3-10・R3-13）。
// 計画：Project「構造と正本管理の見直し_計画」v0.3 の 3.4・3.6、「不変条件の試験の設計」。
//
// 1. 参照の実装（R3-09）：候補をまとめて受け取り、仕様から欄ごとの答えを選ぶ。本番の verdict・fillFrom は使わない。
//    いまの範囲：同じ地点・同じ日・同じ時刻の観測の候補（取得元・版・依頼の時刻・欄の値）。品質・未公表・予報の借りは次の PR で足す。
// 2. 性質の試験（fast-check）：本番がいま守れている範囲だけで、参照と同じ答えになるかを確かめる。範囲の外に出る反例は、
//    3 の「既知の違反」に1つずつ書く（性質の試験全体を「既知の失敗」にしない：R3-10）。
// 3. 既知の違反（R3-10）：反例ごとに、不変条件の ID・入力・期待・実際・直す段階を持つ。本番の答えが「実際」と違ったら落とす
//    （直ったなら一覧から外す・別の誤りに変わったなら調べる）。新しく見つかった反例は、ここに足すまで試験が落ちる。
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { decideDay, decideHours, fillFrom, type Origin } from "../../src/data/authority";
import type { DayRecord, HourRecord } from "../../src/data/db";
import type { WeatherRow } from "../../shared/types";

// ---- 候補と参照の実装 --------------------------------------------------------------------------------

/** 1つの候補：取得元・版・依頼の時刻と、欄の値（null は値なし）。 */
interface Cand {
  origin: Extract<Origin, "jma-fixed" | "jma" | "amedas">;
  rev: number;
  fetchedAt: number;
  values: Record<string, number | null>;
}

/** 仕様の順位（計画 3.4 a）：取得元 → 版 → 依頼の時刻。本番の RANK は読まずに、仕様から別に書く（R3-05・R3-09）。 */
const SPEC_RANK = { "jma-fixed": 3, jma: 2, amedas: 1 } as const;

/**
 * 参照の実装：欄ごとに、値のある候補のうち、取得元がいちばん上、同じなら版が新しい、同じなら依頼の時刻が新しいものの値。
 * どの候補にも値が無ければ null。候補の届いた順は見ない（不変条件 b）。
 */
export function reference(cands: readonly Cand[], fields: readonly string[]): Record<string, number | null> {
  const out: Record<string, number | null> = {};
  for (const f of fields) {
    const has = cands.filter((c) => c.values[f] != null);
    has.sort((a, b) => SPEC_RANK[b.origin] - SPEC_RANK[a.origin] || b.rev - a.rev || b.fetchedAt - a.fetchedAt);
    out[f] = has[0]?.values[f] ?? null;
  }
  return out;
}

// ---- 本番に渡す形 ------------------------------------------------------------------------------------

const DATE = "2026-11-10";
const FIELDS = ["temp", "humidity", "wind"] as const;
const row = (c: Cand, n?: number): WeatherRow =>
  ({ date: DATE, ...(n ? { n } : {}), type: "actual", provider: c.origin === "amedas" ? "AMeDAS" : "JMA", raw: {}, quality: {}, ...c.values }) as WeatherRow;
const source = (c: Cand) => (c.origin === "amedas" ? "current" : "jma");
const kind = (c: Cand) => (c.origin === "jma-fixed" ? "fixed" : "variable");

/**
 * 時間の記録：候補を、届いた順に decideHours で合わせ、1時の行を見る。気象庁の表は1日の 24 行がそろった写し
 * （実際の取得と同じ。確定の写しは、そろった表でしか置き換わらない）、アメダスの速報は1時の行だけ。
 */
function viaHours(cands: readonly Cand[]): Record<string, number | null> {
  let held: HourRecord | undefined;
  for (const c of cands) {
    const rows = c.origin === "amedas" ? [row(c, 1)] : Array.from({ length: 24 }, (_, i) => row(c, i + 1));
    const next: HourRecord = { key: `47893/${DATE}`, station: "47893", date: DATE, rows, kind: kind(c), source: source(c) as HourRecord["source"], savedAt: c.fetchedAt, fetchedAt: c.fetchedAt, ...(c.rev ? { rev: c.rev } : {}) };
    held = decideHours(held, next);
  }
  const r = held?.rows.find((x) => x.n === 1);
  return Object.fromEntries(FIELDS.map((f) => [f, (r?.[f] as number | null | undefined) ?? null]));
}

/** 日の記録：候補を、届いた順に decideDay で合わせる。 */
function viaDay(cands: readonly Cand[]): Record<string, number | null> {
  let held: DayRecord | undefined;
  for (const c of cands) {
    const next: DayRecord = { key: `47893/${DATE}`, station: "47893", date: DATE, row: row(c), kind: kind(c), source: c.origin === "amedas" ? "recent" : "jma", savedAt: c.fetchedAt, fetchedAt: c.fetchedAt, ...(c.rev ? { rev: c.rev } : {}) };
    held = decideDay(held, next);
  }
  return Object.fromEntries(FIELDS.map((f) => [f, (held?.row?.[f] as number | null | undefined) ?? null]));
}

const c = (origin: Cand["origin"], fetchedAt: number, values: Cand["values"], rev = 0): Cand => ({ origin, rev, fetchedAt, values });

// ---- 3. 既知の違反（反例ごと） ----------------------------------------------------------------------

interface Known {
  id: string;
  /** 不変条件の ID（計画 3.4）。 */
  invariant: string;
  what: string;
  via: "hours" | "day";
  /** 届いた順の候補。 */
  input: Cand[];
  /** 参照の実装の答え（仕様）。 */
  expected: Record<string, number | null>;
  /** 本番のいまの答え。 */
  actual: Record<string, number | null>;
  /** 直す段階（計画 5章）。 */
  fixIn: string;
}

const KNOWN: Known[] = [
  {
    id: "KV-01",
    invariant: "a・b（R3-07）",
    what: "欄ごとの版が失われる（時間）：A（気温 10、10:00）→ B（湿度 60、10:10）で記録の時刻が 10:10 になり、あとから届いた C（気温 12、10:05）の気温が「古い」として入らない",
    via: "hours",
    input: [c("amedas", 1000, { temp: 10, humidity: null, wind: 2 }), c("amedas", 1010, { temp: null, humidity: 60, wind: 2 }), c("amedas", 1005, { temp: 12, humidity: null, wind: 2 })],
    expected: { temp: 12, humidity: 60, wind: 2 },
    actual: { temp: 10, humidity: 60, wind: 2 },
    fixIn: "受け入れ（同じ取得元の写しが依頼と逆の順に届いたときだけ。DS-01 に記録。12/3 渡辺さん 案2、外部レビュー第4回のあと範囲を絞り直し。依頼の順に届く場合は R4-01 で直し、試験群 A で見張る）",
  },
  {
    id: "KV-02",
    invariant: "a・b（R3-07）",
    what: "欄ごとの版が失われる（日）：KV-01 と同じ形が日の記録でも起きる",
    via: "day",
    input: [c("jma", 1000, { temp: 10, humidity: null, wind: 2 }), c("jma", 1010, { temp: null, humidity: 60, wind: 2 }), c("jma", 1005, { temp: 12, humidity: null, wind: 2 })],
    expected: { temp: 12, humidity: 60, wind: 2 },
    actual: { temp: 10, humidity: 60, wind: 2 },
    fixIn: "受け入れ（KV-01 と同じ）",
  },
];

describe("正本管理の既知の違反（反例ごと：R3-10）", () => {
  it.each(KNOWN)("$id $invariant：$what", (k) => {
    // 参照の実装が「期待」を出すこと（参照そのものの確かめ）。
    expect(reference(k.input, FIELDS)).toEqual(k.expected);
    // 本番はいま「実際」を出す。違ったら：直ったなら一覧から外す。別の答えに変わったなら調べる。
    const got = k.via === "hours" ? viaHours(k.input) : viaDay(k.input);
    expect(got, `${k.id} の本番の答えが変わった（直ったなら KNOWN から外す）`).toEqual(k.actual);
    expect(k.actual).not.toEqual(k.expected);
  });

  it("どの違反にも、不変条件・入力・期待・実際・直す段階がある", () => {
    for (const k of KNOWN) expect(k.invariant && k.input.length && k.fixIn && k.what).toBeTruthy();
    expect(new Set(KNOWN.map((k) => k.id)).size).toBe(KNOWN.length);
  });
});

// ---- 直した違反（回帰の試験） --------------------------------------------------------------------------
// 既知の違反から直したもの（cx-3、2026-12-03）。同じ反例で、本番が仕様どおりの答えを出し続けることを確かめる。

describe("直した違反：KV-03 訂正のあとに古い版へ戻らない（不変条件 l）", () => {
  const input = [c("jma-fixed", 1000, { temp: 9.8, humidity: 60, wind: 2 }, 1), c("jma-fixed", 1100, { temp: 10.1, humidity: 60, wind: 2 }, 0)];
  const want = { temp: 9.8, humidity: 60, wind: 2 };
  it("時間：版 1 で訂正された確定のあとに、版 0 の写しが新しい依頼の時刻で届いても、訂正後の値のまま", () => {
    expect(reference(input, FIELDS)).toEqual(want);
    expect(viaHours(input)).toEqual(want);
  });
  it("日：同じ形でも、訂正後の値のまま", () => {
    expect(viaDay(input)).toEqual(want);
  });
  it("逆の順（古い版が先、訂正があと）では、訂正の値になる", () => {
    expect(viaHours([...input].reverse())).toEqual(want);
    expect(viaDay([...input].reverse())).toEqual(want);
  });
  it("同じ版どうしなら、今までどおり新しい依頼の時刻の写しが入る", () => {
    const same = [c("jma-fixed", 1000, { temp: 9.8, humidity: 60, wind: 2 }, 1), c("jma-fixed", 1100, { temp: 10.1, humidity: 60, wind: 2 }, 1)];
    expect(viaHours(same).temp).toBe(10.1);
    expect(viaDay(same).temp).toBe(10.1);
  });
});

describe("直した違反：KV-04 欠けを埋めた値の付属の情報（不変条件 g）", () => {
  it("気象庁の行の日照が欠測（×、品質 missing）のところに速報の 6.2 を埋めると、品質と元の文字は埋めた候補のもの（無ければ消える）", () => {
    const base = { date: DATE, type: "actual", provider: "JMA", sun: null, raw: { sun: "×" }, quality: { sun: "missing" } } as unknown as WeatherRow;
    const fill = { date: DATE, type: "actual", provider: "AMeDAS", raw: {}, quality: {}, sun: 6.2 } as unknown as WeatherRow;
    const out = fillFrom(base, "jma", fill, "amedas");
    expect({ sun: out.sun, quality: out.quality?.sun, raw: out.raw?.sun, origin: (out.origin as Record<string, string> | undefined)?.sun }).toEqual({ sun: 6.2, quality: undefined, raw: undefined, origin: "amedas" });
  });
  it("埋めた候補に品質があれば、それを持つ", () => {
    const base = { date: DATE, type: "actual", provider: "JMA", sun: null, raw: { sun: "×" }, quality: { sun: "missing" } } as unknown as WeatherRow;
    const fill = { date: DATE, type: "actual", provider: "AMeDAS", raw: { sun: "6.2" }, quality: { sun: "normal" }, sun: 6.2 } as unknown as WeatherRow;
    const out = fillFrom(base, "jma", fill, "amedas");
    expect({ quality: out.quality?.sun, raw: out.raw?.sun }).toEqual({ quality: "normal", raw: "6.2" });
  });
});

// ---- 2. 性質の試験（本番がいま守れている範囲） -------------------------------------------------------

/** 値：観測の範囲の数か、値なし。 */
const val = fc.option(fc.integer({ min: -50, max: 400 }).map((x) => x / 10), { nil: null, freq: 3 });
const values = fc.record({ temp: val, humidity: val, wind: val });

describe("正本管理の性質（いま守れている範囲：取得元がそれぞれ違う候補）", () => {
  // 範囲：取得元が候補ごとに違い、版はどれも 0。確定の写しは値がそろっている。
  // 同じ取得元の写しどうし・版の違い・確定の欠測（×）は、下の 5（試験群 A〜D）で見る。
  // この範囲では、上の取得元の値が残ることだけが効くので、届く順に依らず参照と同じになるはず。
  const present = fc.integer({ min: -50, max: 400 }).map((x) => x / 10);
  const full = fc.record({ temp: present, humidity: present, wind: present });
  // 取得元の組はでたらめに選ぶ（確定がいつもあると、確定の値だけで答えが決まり、試験が何も確かめなくなる：わざと壊して見つけた）。
  const distinct = fc
    .tuple(full, values, values, fc.uniqueArray(fc.integer({ min: 1, max: 5000 }), { minLength: 3, maxLength: 3 }), fc.subarray([0, 1, 2], { minLength: 2 }))
    .map(([a, b, x, ts, pick]) => pick.map((i) => [c("jma-fixed", ts[0], a), c("jma", ts[1], b), c("amedas", ts[2], x)][i]));

  it("b・c：届く順（2〜6通り）を入れ替えても、時間の記録は参照と同じ（下の取得元が上の値を消さない）", () => {
    fc.assert(
      fc.property(distinct, (cands) => {
        const want = reference(cands, FIELDS);
        for (const order of permutations(cands)) expect(viaHours(order)).toEqual(want);
      }),
      { numRuns: 200 },
    );
  });

  it("f：同じ候補を2回受けても、答えは変わらない（時間・日）", () => {
    fc.assert(
      fc.property(distinct, (cands) => {
        const twice = cands.flatMap((x) => [x, x]);
        expect(viaHours(twice)).toEqual(viaHours(cands));
        expect(viaDay(twice)).toEqual(viaDay(cands));
      }),
      { numRuns: 200 },
    );
  });
});

function permutations<T>(xs: readonly T[]): T[][] {
  if (xs.length <= 1) return [xs.slice()];
  return xs.flatMap((x, i) => permutations([...xs.slice(0, i), ...xs.slice(i + 1)]).map((p) => [x, ...p]));
}

// ---- 4. 参照の実装を事実の軸へ広げる（計画 v0.3 3.3：存在・品質・出どころ。R3-02・R3-03） -------------------
// 値だけでなく、「どの取得元の値か（出どころ）」「品質」「まだ出ていない（未公表）」まで、参照と本番を比べる（不変条件 a・g）。
// 範囲：取得元が候補ごとに違う候補。未公表は気象庁の暫定の写しだけに付ける（確定は「すべて出た」写しなので付けない）。
// 取得元が欠測とした値（「×」）は、ここでは生成しない（埋めない決まりは 5 の試験群 C・D で見る：外部レビュー第4回 R4-06）。

type Quality = "normal" | "partial" | "insufficient";
interface FactCand {
  origin: Cand["origin"];
  fetchedAt: number;
  /** 欄ごと：値と品質。値が無い欄は、pending なら「まだ出ていない」。 */
  fields: Record<string, { v: number | null; q?: Quality; pending?: boolean }>;
}
interface Fact {
  v: number | null;
  /** 値の出どころ（値が無ければ null）。 */
  from: Cand["origin"] | null;
  q: Quality | null;
  /** 値が無く、いちばん上の取得元がまだ出していない。 */
  pending: boolean;
}

/** 参照：欄ごとに、値のある候補のうち仕様の順位がいちばん上の候補の、値・出どころ・品質。品質は選ぶ条件に使わない（R3-03：用途ごとに使う側が決める）。 */
export function referenceFacts(cands: readonly FactCand[], fields: readonly string[]): Record<string, Fact> {
  const out: Record<string, Fact> = {};
  for (const f of fields) {
    const has = cands.filter((c) => c.fields[f]?.v != null).sort((a, b) => SPEC_RANK[b.origin] - SPEC_RANK[a.origin] || b.fetchedAt - a.fetchedAt);
    const best = has[0];
    out[f] = best
      ? { v: best.fields[f].v, from: best.origin, q: best.fields[f].q ?? null, pending: false }
      : { v: null, from: null, q: null, pending: cands.some((c) => c.fields[f]?.pending) };
  }
  return out;
}

const factRow = (c: FactCand, n: number): WeatherRow => {
  const r: Record<string, unknown> = { date: DATE, n, type: "actual", provider: c.origin === "amedas" ? "AMeDAS" : "JMA", raw: {}, quality: {}, unpublished: [] };
  for (const [f, x] of Object.entries(c.fields)) {
    r[f] = x.v;
    if (x.v != null && x.q) (r.quality as Record<string, string>)[f] = x.q;
    if (x.v == null && x.pending) (r.unpublished as string[]).push(f);
  }
  return r as WeatherRow;
};

/** 本番：候補を届いた順に decideHours で合わせ、1時の行の事実を読む。出どころは欄の origin、無ければ行の from。 */
function factsViaHours(cands: readonly FactCand[]): Record<string, Fact> {
  let held: HourRecord | undefined;
  for (const c of cands) {
    const rows = c.origin === "amedas" ? [factRow(c, 1)] : Array.from({ length: 24 }, (_, i) => factRow(c, i + 1));
    held = decideHours(held, { key: `47893/${DATE}`, station: "47893", date: DATE, rows, kind: c.origin === "jma-fixed" ? "fixed" : "variable", source: c.origin === "amedas" ? "current" : "jma", savedAt: c.fetchedAt, fetchedAt: c.fetchedAt });
  }
  const r = held?.rows.find((x) => x.n === 1);
  const out: Record<string, Fact> = {};
  for (const f of FIELDS) {
    const v = (r?.[f] as number | null | undefined) ?? null;
    const own = (r?.from as Cand["origin"] | undefined) ?? null;
    const from = v == null ? null : (((r?.origin as Record<string, string> | undefined)?.[f] as Cand["origin"] | undefined) ?? own);
    const pending = v == null && ((r?.unpublished as string[] | undefined) ?? []).includes(f);
    out[f] = { v, from, q: (v == null ? null : ((r?.quality as Record<string, Quality> | undefined)?.[f] ?? null)), pending };
  }
  return out;
}

/** 本番：候補を届いた順に decideDay で合わせ、日の行の事実を読む（日の記録は取得元ごとに source が決まる：気象庁 jma、速報 recent）。 */
function factsViaDay(cands: readonly FactCand[]): Record<string, Fact> {
  let held: DayRecord | undefined;
  for (const c of cands) {
    const r = factRow(c, 1);
    delete (r as Record<string, unknown>).n;
    held = decideDay(held, { key: `47893/${DATE}`, station: "47893", date: DATE, row: r, kind: c.origin === "jma-fixed" ? "fixed" : "variable", source: c.origin === "amedas" ? "recent" : "jma", savedAt: c.fetchedAt, fetchedAt: c.fetchedAt });
  }
  const r = held?.row;
  const own: Cand["origin"] | null = !held ? null : held.source === "recent" ? "amedas" : held.kind === "fixed" ? "jma-fixed" : "jma";
  const out: Record<string, Fact> = {};
  for (const f of FIELDS) {
    const v = (r?.[f] as number | null | undefined) ?? null;
    const from = v == null ? null : (((r?.origin as Record<string, string> | undefined)?.[f] as Cand["origin"] | undefined) ?? own);
    const pending = v == null && ((r?.unpublished as string[] | undefined) ?? []).includes(f);
    out[f] = { v, from, q: v == null ? null : ((r?.quality as Record<string, Quality> | undefined)?.[f] ?? null), pending };
  }
  return out;
}

describe("正本管理の事実の軸（出どころ・品質・未公表：取得元がそれぞれ違う候補）", () => {
  const q = fc.constantFrom<Quality | undefined>(undefined, "normal", "partial", "insufficient");
  const present = fc.integer({ min: -50, max: 400 }).map((x) => x / 10);
  const cell = (allowPending: boolean) =>
    fc.oneof(
      fc.record({ v: present, q }),
      fc.record({ v: fc.constant(null), pending: allowPending ? fc.boolean() : fc.constant(false) }),
    );
  const fieldsOf = (allowPending: boolean, full = false) =>
    full ? fc.record({ temp: fc.record({ v: present, q }), humidity: fc.record({ v: present, q }), wind: fc.record({ v: present, q }) }) : fc.record({ temp: cell(allowPending), humidity: cell(allowPending), wind: cell(allowPending) });
  const cands = fc
    .tuple(fieldsOf(false, true), fieldsOf(true), fieldsOf(false), fc.uniqueArray(fc.integer({ min: 1, max: 5000 }), { minLength: 3, maxLength: 3 }), fc.subarray([0, 1, 2], { minLength: 1 }))
    .map(([a, b, x, ts, pick]) =>
      pick.map((i) => [{ origin: "jma-fixed" as const, fetchedAt: ts[0], fields: a }, { origin: "jma" as const, fetchedAt: ts[1], fields: b }, { origin: "amedas" as const, fetchedAt: ts[2], fields: x }][i] as FactCand),
    );

  it("a・g：値・出どころ・品質・未公表が、届く順に依らず参照と同じ（時間の記録）", () => {
    fc.assert(
      fc.property(cands, (cs) => {
        const want = referenceFacts(cs, FIELDS);
        for (const order of permutations(cs)) expect(factsViaHours(order)).toEqual(want);
      }),
      { numRuns: 300 },
    );
  });

  it("a・g：日の記録でも同じ", () => {
    fc.assert(
      fc.property(cands, (cs) => {
        const want = referenceFacts(cs, FIELDS);
        for (const order of permutations(cs)) expect(factsViaDay(order)).toEqual(want);
      }),
      { numRuns: 300 },
    );
  });
});

// ---- 5. 同じ取得元の写しどうし・訂正の版・確定の欠測（外部レビュー第4回 R4-01〜06、2026-12-03） -------------------
// 仕様（第4回で決めたこと）：
// - 同じ取得元では、依頼が新しい写しの値を採り、その写しに値の無い欄は前の写しの値を残す（欄の数では比べない：R4-01）。
// - 訂正の版は気象庁の表の写しだけが持つ。確定の写しは「写しまるごと」：版が上の写しが勝ち、同じ版なら依頼が新しい写し（R4-02）。
//   版の古い写しは、依頼の時刻が新しくても使わない。訂正で取り消された値（空）を、取り消しの前の値で埋め直さない（R4-03）。
// - 確定の写しが欠測（「×」）とした欄は、下の取得元で埋めない（R4-06）。確定があれば下の取得元の値は答えに出ない。
// 範囲：確定の写しの欄は、値・×・空欄・欄なしの 4 つ（再審査 R4R-04 で空欄と欄なしを足した）。暫定（気象庁）と速報の版は、
//       性質の試験ではいつも 0（版の付いた暫定・速報は、下の「再審査」の固定の反例で見る）。
// 受け入れた差（KV-01・02）：同じ取得元・同じ版の写しが、依頼と逆の順に届いたときだけ、その取得元の別の写しの値になってよい。

/** 第4回の仕様の候補：確定の写しの × の欄（x）を持つ。 */
interface SpecCand extends Cand {
  x?: string[];
  /** 確定の写しで、欄そのものが無い（対象外）。 */
  absent?: string[];
  /** 値のある欄の品質（外部レビュー第6回 R6-04：保存・復元の試験に付属の情報を持つ候補を入れる）。 */
  quality?: Record<string, string>;
  /** まだ出ていない欄（暫定の写しだけ）。 */
  pending?: string[];
}
interface Pick1 {
  v: number | null;
  from: Cand["origin"] | null;
}

/** 参照（第4回の仕様）。本番の関数・RANK は使わない。 */
export function spec(cands: readonly SpecCand[], fields: readonly string[]): Record<string, Pick1> {
  const out: Record<string, Pick1> = {};
  const fixed = cands.filter((c) => c.origin === "jma-fixed");
  if (fixed.length) {
    const top = Math.max(...fixed.map((c) => c.rev));
    const best = fixed.filter((c) => c.rev === top).sort((a, b) => b.fetchedAt - a.fetchedAt)[0];
    for (const f of fields) {
      const v = best.x?.includes(f) ? null : (best.values[f] ?? null);
      out[f] = { v, from: v == null ? null : "jma-fixed" };
    }
    return out;
  }
  for (const f of fields) {
    const has = cands.filter((c) => c.values[f] != null).sort((a, b) => SPEC_RANK[b.origin] - SPEC_RANK[a.origin] || b.fetchedAt - a.fetchedAt);
    out[f] = has[0] ? { v: has[0].values[f], from: has[0].origin } : { v: null, from: null };
  }
  return out;
}

const specRow = (c: SpecCand, n?: number): WeatherRow => {
  const r = row(c, n) as Record<string, unknown>;
  for (const f of c.x ?? []) {
    r[f] = null;
    (r.raw as Record<string, string>)[f] = "×";
  }
  for (const f of c.absent ?? []) delete r[f];
  for (const [f, q] of Object.entries(c.quality ?? {})) if (r[f] != null) (r.quality as Record<string, string>)[f] = q;
  const pending = (c.pending ?? []).filter((f) => r[f] == null);
  if (pending.length) r.unpublished = pending;
  return r as WeatherRow;
};
const hourRec = (c: SpecCand): HourRecord => ({
  key: `47893/${DATE}`,
  station: "47893",
  date: DATE,
  rows: c.origin === "amedas" ? [specRow(c, 1)] : Array.from({ length: 24 }, (_, i) => specRow(c, i + 1)),
  kind: kind(c),
  source: source(c) as HourRecord["source"],
  savedAt: c.fetchedAt,
  fetchedAt: c.fetchedAt,
  ...(c.rev ? { rev: c.rev } : {}),
});
const dayRec = (c: SpecCand): DayRecord => ({
  key: `47893/${DATE}`,
  station: "47893",
  date: DATE,
  row: specRow(c),
  kind: kind(c),
  source: c.origin === "amedas" ? "recent" : "jma",
  savedAt: c.fetchedAt,
  fetchedAt: c.fetchedAt,
  ...(c.rev ? { rev: c.rev } : {}),
});
/** 保存して読み戻したのと同じ形（IndexedDB の写しの代わり。関数・undefined の欄は落ちる）。 */
const reread = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

function readHours(rec: HourRecord | undefined): Record<string, Pick1> {
  const r = rec?.rows.find((x) => x.n === 1);
  return Object.fromEntries(
    FIELDS.map((f) => {
      const v = (r?.[f] as number | null | undefined) ?? null;
      const from = v == null ? null : ((((r?.origin as Record<string, string> | undefined)?.[f] ?? r?.from) as Cand["origin"] | undefined) ?? null);
      return [f, { v, from }];
    }),
  );
}
function readDay(rec: DayRecord | undefined): Record<string, Pick1> {
  const own: Cand["origin"] | null = !rec ? null : rec.source === "recent" ? "amedas" : rec.kind === "fixed" ? "jma-fixed" : "jma";
  return Object.fromEntries(
    FIELDS.map((f) => {
      const v = (rec?.row?.[f] as number | null | undefined) ?? null;
      const from = v == null ? null : ((((rec?.row?.origin as Record<string, string> | undefined)?.[f]) as Cand["origin"] | undefined) ?? own);
      return [f, { v, from }];
    }),
  );
}

/** 届いた順に1つずつ合わせる（store の saveHours・saveDays と同じ道）。roundtrip なら、合わせるたびに保存して読み戻す。 */
const foldHours = (cs: readonly SpecCand[], roundtrip = false) =>
  cs.reduce<HourRecord | undefined>((held, c) => {
    const out = decideHours(held, hourRec(c));
    return roundtrip ? reread(out) : out;
  }, undefined);
const foldDay = (cs: readonly SpecCand[], roundtrip = false) =>
  cs.reduce<DayRecord | undefined>((held, c) => {
    const out = decideDay(held, dayRec(c));
    return roundtrip ? reread(out) : out;
  }, undefined);
const sHours = (cs: readonly SpecCand[]) => readHours(foldHours(cs));
const sDay = (cs: readonly SpecCand[]) => readDay(foldDay(cs));

/**
 * 受け入れた差（KV-01・02）だけを許して比べる：出どころは参照と同じで、値は参照の値か、同じ取得元・同じ版の別の写しの値。
 * 参照に値が無ければ、本番にも無い（値を作らない）。参照に値があれば、本番にもある（値を失わない）。
 */
/**
 * 本番の答え got が、参照 want から、承認済みの限界（KV-01・02）の分だけ違ってよいかを調べる。違反なら説明を返す（よければ null）。
 * 外部レビュー第5回 R5-04・05：許すかどうかは取得元ごと・欄ごとに決める（ある取得元の逆の順で、別の取得元の差まで許さない）。
 * - 出どころは参照と同じ。参照に値が無ければ値を作らない、あれば失わない。確定の写しは写しまるごとの決まりと厳密に同じ。
 * - 値が違ってよいのは、同じ取得元・同じ版の別の写し X の値で、しかも X より依頼の新しい値の写し Y がどれも
 *   「X のあとに、Y より依頼の新しい・その欄の無い写し Z のあとで届いた」とき（KV-01・02 の形）。届いた順が依頼の順なら、これは起きない。
 * - arrived が null（合わせ済みの記録を合わせ直す道。届いた順が1つに決まらない）なら、届いた順の条件は見ない（R4R-01-E）。
 */
function allowedDiff(cands: readonly SpecCand[], arrived: readonly SpecCand[] | null, got: Record<string, Pick1>, want: Record<string, Pick1>): string | null {
  for (const f of FIELDS) {
    const w = want[f];
    const g = got[f];
    if (g.from !== w.from) return `${f}：出どころ ${g.from}（参照は ${w.from}）`;
    if (w.v == null) {
      if (g.v != null) return `${f}：値 ${g.v} を作った`;
      continue;
    }
    if (g.v == null) return `${f}：値を失った（参照は ${w.v}）`;
    if (g.v === w.v) continue;
    if (w.from === "jma-fixed") return `${f}：確定の写しは写しまるごと（${g.v}、参照は ${w.v}）`;
    const same = cands.filter((c) => c.origin === w.from);
    const rev = same.find((c) => c.values[f] === w.v)?.rev;
    const xs = same.filter((c) => c.rev === rev && c.values[f] === g.v);
    if (!xs.length) return `${f}：${g.v} は同じ取得元・同じ版の写しの値でない（参照は ${w.v}）`;
    if (!arrived) {
      // 外部レビュー第6回 R6-01：届いた順が決まらない道でも、古い値が残ってよいのは情報が失われうるときだけ。X より依頼の新しい値の写し
      // Y のどれにも、さらに依頼の新しい・その欄の無い同じ取得元・同じ版の写し Z があること（その Z が取得元の時刻を先に進めうる）。
      const lossy = xs.some((x) =>
        same.filter((y) => y.values[f] != null && y.fetchedAt > x.fetchedAt).every((y) => same.some((z) => z.rev === rev && z.fetchedAt > y.fetchedAt && z.values[f] == null)),
      );
      if (!lossy) return `${f}：${g.v} は合わせ直しでも情報が失われない形なのに古い値（参照は ${w.v}）`;
      continue;
    }
    const pos = (c: SpecCand) => arrived.indexOf(c);
    const kv = xs.some((x) =>
      same
        .filter((y) => y.values[f] != null && y.fetchedAt > x.fetchedAt)
        .every((y) => pos(y) > pos(x) && same.some((z) => pos(z) < pos(y) && z.fetchedAt > y.fetchedAt && z.values[f] == null)),
    );
    if (!kv) return `${f}：${g.v} は承認済みの限界の外（依頼の新しい値 ${w.v} を受け取れたのに古い値）`;
  }
  return null;
}

function expectAllowed(arrived: readonly SpecCand[], got: Record<string, Pick1>, want: Record<string, Pick1>) {
  expect(allowedDiff(arrived, arrived, got, want)).toBeNull();
}

/** 届いた順が1つに決まらない道（合わせ済みの記録を合わせ直す）。 */
function expectAllowedSplit(cands: readonly SpecCand[], got: Record<string, Pick1>, want: Record<string, Pick1>) {
  expect(allowedDiff(cands, null, got, want)).toBeNull();
}

const present1 = fc.integer({ min: -50, max: 400 }).map((x) => x / 10);
/**
 * 確定の写しの欄の 4 つの状態（再審査 R4R-04）：有効な値／明示の欠測（×）／空欄（値も記号も無い。夜の日照など、意味を特定できない）／
 * 欄が無い（対象外）。確定は写しまるごとで採るので、どの空も下の取得元で埋めない。
 */
type FixedState = "value" | "x" | "blank" | "absent";
const fixedCell = fc.oneof(
  { arbitrary: present1.map((v) => ({ v, s: "value" as FixedState })), weight: 3 },
  { arbitrary: fc.constantFrom<FixedState>("x", "blank", "absent").map((s) => ({ v: null, s })), weight: 2 },
);
const fixedCand = (fetchedAt: number, rev: number) =>
  fc.record({ temp: fixedCell, humidity: fixedCell, wind: fixedCell }).map((cells): SpecCand => ({
    origin: "jma-fixed",
    rev,
    fetchedAt,
    values: Object.fromEntries(FIELDS.map((f) => [f, cells[f].v])),
    x: FIELDS.filter((f) => cells[f].s === "x"),
    absent: FIELDS.filter((f) => cells[f].s === "absent"),
  }));
const times = (n: number) => fc.uniqueArray(fc.integer({ min: 1, max: 5000 }), { minLength: n, maxLength: n });
/** 同じ取得元（暫定の気象庁か速報）の写し 2〜4 枚。依頼の順に並べたもの。 */
const sameSource = fc
  .tuple(fc.constantFrom<"jma" | "amedas">("jma", "amedas"), fc.integer({ min: 2, max: 4 }))
  .chain(([origin, n]) => fc.tuple(times(n), fc.array(values, { minLength: n, maxLength: n })).map(([ts, vs]) => ts.sort((a, b) => a - b).map((t, i) => c(origin, t, vs[i]) as SpecCand)));

describe("試験群 A：同じ取得元の写しが依頼の順に届く（R4-01・R4-04）", () => {
  it("時間・日とも、参照と同じ（値と出どころ）", () => {
    fc.assert(
      fc.property(sameSource, (cs) => {
        const want = spec(cs, FIELDS);
        expect(sHours(cs)).toEqual(want);
        expect(sDay(cs)).toEqual(want);
      }),
      { numRuns: 300 },
    );
  });
  it("R4-01 の反例：10:00（気温 10・湿度 60）→ 10:05（気温 12・湿度まだ）で、気温 12・湿度 60", () => {
    const cs = [c("jma", 1000, { temp: 10, humidity: 60, wind: 2 }), c("jma", 1005, { temp: 12, humidity: null, wind: 2 })];
    expect(sHours(cs)).toEqual(spec(cs, FIELDS));
    expect(sDay(cs)).toEqual(spec(cs, FIELDS));
    expect(sDay(cs).temp.v).toBe(12);
    expect(sDay(cs).humidity.v).toBe(60);
    const am = cs.map((x) => ({ ...x, origin: "amedas" as const }));
    expect(sHours(am).temp.v).toBe(12);
    expect(sDay(am)).toEqual(spec(am, FIELDS));
  });
});

describe("試験群 B：同じ取得元の写しが、どの順でも届く（受け入れた差 KV-01・02 だけを許す）", () => {
  it("値を失わず、作らず、ほかの取得元の値にならない", () => {
    fc.assert(
      fc.property(sameSource, (cs) => {
        const want = spec(cs, FIELDS);
        for (const order of permutations(cs)) {
          expectAllowed(order, sHours(order), want);
          expectAllowed(order, sDay(order), want);
        }
      }),
      { numRuns: 200 },
    );
  });
});

describe("試験群 C：版が違う確定の写し（R4-02・R4-03）", () => {
  const cands = fc
    .tuple(times(4), fc.array(fc.integer({ min: 0, max: 2 }), { minLength: 2, maxLength: 3 }), values, values, fc.boolean(), fc.boolean())
    .chain(([ts, revs, jv, av, withJ, withA]) =>
      fc.tuple(...revs.map((r, i) => fixedCand(ts[i], r))).map((fixed) => [...fixed, ...(withJ ? [c("jma", ts[2], jv)] : []), ...(withA ? [c("amedas", ts[3], av)] : [])] as SpecCand[]),
    );
  it("どの順でも、版のいちばん上（同じ版なら依頼の新しい）確定の写しが、そのまま答え（× も下で埋めない）", () => {
    fc.assert(
      fc.property(cands, (cs) => {
        const want = spec(cs, FIELDS);
        for (const order of permutations(cs)) {
          expect(sHours(order)).toEqual(want);
          expect(sDay(order)).toEqual(want);
        }
      }),
      { numRuns: 150 },
    );
  });
  it("R4-03：訂正で取り消された値は、あとから古い版や速報が届いても戻らない", () => {
    const before = c("jma-fixed", 1000, { temp: 10, humidity: 60, wind: 2 }, 0);
    const withdrawn = c("jma-fixed", 1100, { temp: null, humidity: 60, wind: 2 }, 1);
    const late = c("jma-fixed", 1200, { temp: 10, humidity: 60, wind: 2 }, 0);
    const amedas = c("amedas", 1300, { temp: 11, humidity: 61, wind: 3 });
    for (const order of permutations([before, withdrawn, late, amedas])) {
      expect(sHours(order).temp, order.map((x) => x.fetchedAt).join("→")).toEqual({ v: null, from: null });
      expect(sDay(order).temp, order.map((x) => x.fetchedAt).join("→")).toEqual({ v: null, from: null });
    }
  });
  it("R4-02：速報の写しに版の数が付いていても、版としては使わない", () => {
    const fixed = c("jma-fixed", 1000, { temp: 9.8, humidity: 60, wind: 2 }, 1);
    const am = c("amedas", 1100, { temp: 11, humidity: 61, wind: 3 }, 5);
    for (const order of permutations([fixed, am])) {
      expect(sHours(order).temp.v).toBe(9.8);
      expect(sDay(order).temp.v).toBe(9.8);
    }
  });
});

describe("試験群 D：取得元が混ざる（同じ取得元が2枚あってもよい）", () => {
  const nonFixed = fc.tuple(fc.constantFrom<"jma" | "amedas">("jma", "amedas"), values);
  const cands = fc
    .tuple(times(5), fc.array(nonFixed, { minLength: 1, maxLength: 3 }), fc.option(fc.integer({ min: 0, max: 1 }), { nil: undefined }))
    .chain(([ts, rest, fixedRev]) =>
      (fixedRev == null ? fc.constant([] as SpecCand[]) : fixedCand(ts[4], fixedRev).map((f) => [f])).map((fx) => [...fx, ...rest.map(([o, v], i) => c(o, ts[i], v) as SpecCand)]),
    );
  it("どの順でも、受け入れた差のほかは参照と同じ（時間・日）", () => {
    fc.assert(
      fc.property(cands, (cs) => {
        const want = spec(cs, FIELDS);
        for (const order of permutations(cs)) {
          expectAllowed(order, sHours(order), want);
          expectAllowed(order, sDay(order), want);
        }
      }),
      { numRuns: 150 },
    );
  });
  it("R4-06 の反例：速報 10℃ と確定の欠測（×）は、どちらの順でも欠測", () => {
    const am = c("amedas", 1000, { temp: 10, humidity: 60, wind: 2 });
    const fixed: SpecCand = { ...c("jma-fixed", 1100, { temp: null, humidity: 61, wind: 2 }), x: ["temp"] };
    const jma = c("jma", 1050, { temp: 10.2, humidity: 60, wind: 2 });
    for (const order of permutations([am, fixed, jma])) {
      expect(sHours(order).temp).toEqual({ v: null, from: null });
      expect(sDay(order).temp).toEqual({ v: null, from: null });
    }
  });
});

// 何を保証する試験か（再審査 R4R-06）：純関数（decideHours・decideDay）だけの試験。保存して読み戻すのは JSON で模したもので、
// IndexedDB の構造化複製・旧保存形式・複数タブ・Service Worker の更新・画面の一致は保証しない（段階4）。「別々に合わせてから
// 合わせ直す」は、合わせ済みの記録を次の写しとして渡す道で、ふだんの取得（新しい写しを1つずつ渡す）とは意味が違いうる。
describe("まとめ方の道（R4-05、不変条件 k）：保存して読み戻す・別々に合わせてから合わせ直す", () => {
  const meta = fc.record({ q: fc.constantFrom<string | undefined>(undefined, "normal", "partial", "insufficient"), pending: fc.subarray([...FIELDS]) });
  const cands = fc
    .tuple(times(4), fc.array(fc.tuple(fc.constantFrom<"jma" | "amedas">("jma", "amedas"), values, meta), { minLength: 2, maxLength: 3 }), fc.option(fc.integer({ min: 0, max: 1 }), { nil: undefined }))
    .chain(([ts, rest, fixedRev]) =>
      (fixedRev == null ? fc.constant([] as SpecCand[]) : fixedCand(ts[3], fixedRev).map((f) => [f])).map((fx) => [
        ...rest.map(([o, v, m], i) => ({ ...c(o, ts[i], v), ...(m.q ? { quality: Object.fromEntries(FIELDS.map((f) => [f, m.q!])) } : {}), ...(o === "jma" ? { pending: m.pending } : {}) }) as SpecCand),
        ...fx,
      ]),
    );
  it("合わせるたびに保存して読み戻しても、記録の中身（値・出どころ・元の文字・品質・未公表・版・確定か・取得元ごとの時刻）も、次の判定も変わらない（R5-01）", () => {
    const nextCand = fc.tuple(fc.constantFrom<"jma" | "amedas">("jma", "amedas"), values, fc.integer({ min: 1, max: 6000 })).map(([o, v, t]) => c(o, t, v) as SpecCand);
    fc.assert(
      fc.property(cands, nextCand, (cs, more) => {
        for (const order of permutations(cs)) {
          const h = foldHours(order);
          const hr = foldHours(order, true);
          expect(hr).toEqual(reread(h));
          expect(hr?.fetchedAtByOrigin).toEqual(h?.fetchedAtByOrigin);
          expect(reread(decideHours(hr, hourRec(more)))).toEqual(reread(decideHours(h, hourRec(more))));
          const d = foldDay(order);
          const dr = foldDay(order, true);
          expect(dr).toEqual(reread(d));
          expect(dr?.fetchedAtByOrigin).toEqual(d?.fetchedAtByOrigin);
          expect(reread(decideDay(dr, dayRec(more)))).toEqual(reread(decideDay(d, dayRec(more))));
        }
      }),
      { numRuns: 100 },
    );
  });
  it("後ろの写しどうしを先に合わせてから、前の記録と合わせ直しても、受け入れた差のほかは参照と同じ", () => {
    fc.assert(
      fc.property(cands, (cs) => {
        const want = spec(cs, FIELDS);
        for (const order of permutations(cs)) {
          const [first, ...rest] = order;
          const restH = foldHours(rest);
          const restD = foldDay(rest);
          // 合わせ済みの記録を合わせ直す道は、届いた順が1つに決まらない（R4R-01-E：取得元ごとの時刻だけでは欄ごとの新しさが分からない）ので、
          // 受け入れた差を許す。
          expectAllowedSplit(cs, readHours(restH ? decideHours(foldHours([first]), restH) : foldHours([first])), want);
          expectAllowedSplit(cs, readDay(restD ? decideDay(foldDay([first]), restD) : foldDay([first])), want);
        }
      }),
      { numRuns: 100 },
    );
  });
});


describe("直した違反：KV-05 暫定の記録に入った確定の写しが、暫定の依頼の時刻を持ち越す（試験群 C で見つけた）", () => {
  it("暫定（10:03）→ 確定 A（10:01）→ 確定 B（10:02、同じ版）で、依頼の新しい B になる（時間・日）", () => {
    const j = c("jma", 1003, { temp: 9, humidity: 59, wind: 1 });
    const a = c("jma-fixed", 1001, { temp: 10, humidity: 60, wind: 2 });
    const b = c("jma-fixed", 1002, { temp: 10.4, humidity: 60, wind: 2 });
    const want = spec([j, a, b], FIELDS);
    expect(want.temp.v).toBe(10.4);
    expect(sHours([j, a, b])).toEqual(want);
    expect(sDay([j, a, b])).toEqual(want);
  });
});

// ---- 6. 外部レビュー第4回・再審査（R4R、2026-12-03）の固定の反例 ------------------------------------------------
// 本番を直す前に落ちることを確かめてから、直した（R4R-07：試験と意味の変更を別のコミットに）。

describe("再審査 R4R-03：記録の版は気象庁の表の写しの版（速報の版が混ざらない・失われない）", () => {
  it("訂正後の暫定（版 1）→ 速報（版なし）→ 古い表（版 0、依頼は新しい）で、訂正の値のまま（時間・日）", () => {
    const cs = [c("jma", 1000, { temp: 9.8, humidity: null, wind: 2 }, 1), c("amedas", 1010, { temp: 11, humidity: 70, wind: 3 }), c("jma", 1020, { temp: 10.1, humidity: null, wind: 2 }, 0)];
    expect(sHours(cs).temp.v).toBe(9.8);
    expect(sDay(cs).temp.v).toBe(9.8);
    expect(foldHours(cs.slice(0, 2))?.rev).toBe(1);
    expect(foldDay(cs.slice(0, 2))?.rev).toBe(1);
  });
  it("速報に大きな版の数が付いていても、記録の版にならず、あとの気象庁の新しい写し（版 1）が入る（時間・日）", () => {
    const cs = [c("jma", 1000, { temp: 9.8, humidity: null, wind: 2 }, 1), c("amedas", 1010, { temp: 11, humidity: 70, wind: 3 }, 5), c("jma", 1020, { temp: 9.9, humidity: null, wind: 2 }, 1)];
    expect(foldHours(cs.slice(0, 2))?.rev).toBe(1);
    expect(foldDay(cs.slice(0, 2))?.rev ?? 1).toBe(1);
    expect(sHours(cs).temp.v).toBe(9.9);
    expect(sDay(cs).temp.v).toBe(9.9);
  });
  it("速報だけの記録には版を持たせない", () => {
    expect(foldHours([c("amedas", 1010, { temp: 11, humidity: 70, wind: 3 }, 5)])?.rev ?? 0).toBe(0);
  });
});

describe("再審査 R4R-04：確定の写しの空欄・欄なしを、速報で埋めない（届く順に依らない）", () => {
  const am = c("amedas", 1000, { temp: 11, humidity: 61, wind: 3 });
  const blank: SpecCand = c("jma-fixed", 1100, { temp: 10, humidity: 60, wind: null });
  const absent: SpecCand = { ...c("jma-fixed", 1100, { temp: 10, humidity: 60, wind: null }), absent: ["wind"] };
  it.each([
    ["空欄", blank],
    ["欄なし", absent],
  ])("%s：速報 → 確定 と 確定 → 速報 で同じ（値なし）", (_, fixed) => {
    for (const order of permutations([am, fixed])) {
      expect(sHours(order).wind, "時間").toEqual({ v: null, from: null });
      expect(sDay(order).wind, "日").toEqual({ v: null, from: null });
    }
  });
});

// ---- 7. 再審査 R4R-01：取得元ごとの依頼の時刻（R4R-T02 の詳細 01〜12、2026-12-03 渡辺さん承認） -------------------------
// 記録の単位で、取得元ごとの依頼の時刻を持つ。比べるのは、その欄が実際に持っている取得元の時刻（fieldOrigin）。
// 保証するのは「同じ取得元の写しが依頼の順に、1つずつ届くとき」。逆の順・合わせ済みの記録の合わせ直しは、受け入れた差（KV-01・02）が残る（R4R-01-E）。

describe("R4R-T02 詳細：取得元ごとの依頼の時刻", () => {
  const both = (cs: SpecCand[]) => ({ hours: sHours(cs), day: sDay(cs) });
  it("01 KV-06：別の取得元を挟んでも、気象庁の依頼の新しい値が入る", () => {
    const cs = [c("jma", 1000, { temp: 10, humidity: null, wind: 2 }), c("amedas", 1010, { temp: null, humidity: 60, wind: 2 }), c("jma", 1005, { temp: 12, humidity: null, wind: 2 })];
    const want = spec(cs, FIELDS);
    expect(both(cs)).toEqual({ hours: want, day: want });
    expect(want.temp.v).toBe(12);
  });
  it("02・03 KV-07・08：気象庁の行の欠けを埋めた速報の値が、依頼の新しい速報で置き換わる（時間・日）", () => {
    const cs = [c("jma", 1000, { temp: 10, humidity: null, wind: 2 }), c("amedas", 1010, { temp: null, humidity: 60, wind: 2 }), c("amedas", 1020, { temp: null, humidity: 62, wind: 2 })];
    const want = spec(cs, FIELDS);
    expect(want.humidity).toEqual({ v: 62, from: "amedas" });
    expect(both(cs)).toEqual({ hours: want, day: want });
  });
  it("04 気象庁の値は、依頼の新しい速報でも置き換わらない", () => {
    const cs = [c("jma", 1000, { temp: 10, humidity: 60, wind: 2 }), c("amedas", 1100, { temp: 11, humidity: 61, wind: 3 })];
    expect(both(cs).hours.temp).toEqual({ v: 10, from: "jma" });
    expect(both(cs).day.temp).toEqual({ v: 10, from: "jma" });
  });
  it("05 遅れて届いた古い速報は、新しい速報の値を置き換えない", () => {
    const cs = [c("jma", 1000, { temp: 10, humidity: null, wind: 2 }), c("amedas", 1020, { temp: null, humidity: 62, wind: 2 }), c("amedas", 1010, { temp: null, humidity: 60, wind: 2 })];
    expect(both(cs).hours.humidity.v).toBe(62);
    expect(both(cs).day.humidity.v).toBe(62);
  });
  it("06 新しい写しの空欄で、持っている値を失わない", () => {
    const cs = [c("jma", 1000, { temp: 10, humidity: null, wind: 2 }), c("amedas", 1010, { temp: null, humidity: 60, wind: 2 }), c("amedas", 1020, { temp: null, humidity: null, wind: 2 })];
    expect(both(cs).hours.humidity).toEqual({ v: 60, from: "amedas" });
    expect(both(cs).day.humidity).toEqual({ v: 60, from: "amedas" });
  });
  it("07 置き換えた値の元の文字・品質・出どころは、新しい写しのもの（無ければ消える）", () => {
    const withMeta = (cand: SpecCand, raw: Record<string, string>, quality: Record<string, string>) => {
      const h = hourRec(cand);
      h.rows = h.rows.map((r) => ({ ...r, raw: { ...raw }, quality: { ...quality } }) as WeatherRow);
      return h;
    };
    const jma = hourRec(c("jma", 1000, { temp: 10, humidity: null, wind: 2 }));
    const a1 = withMeta(c("amedas", 1010, { temp: null, humidity: 60, wind: 2 }), { humidity: "60" }, { humidity: "partial" });
    const a2 = withMeta(c("amedas", 1020, { temp: null, humidity: 62, wind: 2 }), { humidity: "62" }, {});
    const r = [jma, a1, a2].reduce<HourRecord | undefined>((h, x) => decideHours(h, x), undefined)!.rows.find((x) => x.n === 1)!;
    expect({ v: r.humidity, raw: r.raw?.humidity, q: r.quality?.humidity, from: (r.origin as Record<string, string>).humidity }).toEqual({ v: 62, raw: "62", q: undefined, from: "amedas" });
  });
  it("08 取得元ごとの時刻が無い旧い記録：取得元が1つなら記録の時刻を使い、混ざっていれば分からないとして、次の取得でそろう", () => {
    // 取得元が1つの旧い記録（気象庁 10:10）に、依頼の古い気象庁（10:05）が届いても置き換えない。
    const single: HourRecord = { ...hourRec(c("jma", 1010, { temp: 10, humidity: 60, wind: 2 })), rows: hourRec(c("jma", 1010, { temp: 10, humidity: 60, wind: 2 })).rows.map((r) => ({ ...r, from: "jma" }) as WeatherRow) };
    expect(readHours(decideHours(single, hourRec(c("jma", 1005, { temp: 12, humidity: 60, wind: 2 })))).temp.v).toBe(10);
    // 混ざった旧い記録（気象庁の行に速報の湿度、記録の時刻 10:10）：気象庁の時刻は分からないので、気象庁の新しい取得（10:05）を採る。
    const mixedRows = hourRec(c("jma", 1000, { temp: 10, humidity: 60, wind: 2 })).rows.map((r) => ({ ...r, from: "jma", origin: { humidity: "amedas" } }) as WeatherRow);
    const mixed: HourRecord = { ...hourRec(c("jma", 1010, { temp: 10, humidity: 60, wind: 2 })), rows: mixedRows };
    const got = decideHours(mixed, hourRec(c("jma", 1005, { temp: 12, humidity: null, wind: 2 })));
    expect(readHours(got)).toEqual({ temp: { v: 12, from: "jma" }, humidity: { v: 60, from: "amedas" }, wind: { v: 2, from: "jma" } });
    expect(got.fetchedAtByOrigin?.jma).toBe(1005);
    // 日の記録も同じ。
    const mixedDay: DayRecord = { ...dayRec(c("jma", 1010, { temp: 10, humidity: 60, wind: 2 })), row: { ...specRow(c("jma", 1000, { temp: 10, humidity: 60, wind: 2 })), origin: { humidity: "amedas" } } as WeatherRow };
    expect(readDay(decideDay(mixedDay, dayRec(c("jma", 1005, { temp: 12, humidity: null, wind: 2 })))).temp.v).toBe(12);
  });
  it("09 値が同じでも、取得元ごとの時刻は新しくなる（保存の判定は store の試験）", () => {
    const first = foldHours([c("jma", 1000, { temp: 10, humidity: null, wind: 2 }), c("amedas", 1010, { temp: null, humidity: 60, wind: 2 })]);
    const again = decideHours(first, hourRec(c("amedas", 1020, { temp: null, humidity: 60, wind: 2 })));
    expect(again.fetchedAtByOrigin).toMatchObject({ jma: 1000, amedas: 1020 });
  });
  it("10 同じ取得元・同じ依頼の時刻で値が違う写し：届いた順では決めず、持っている値を残す（欠けだけ埋める）", () => {
    const a = c("jma", 1000, { temp: 10, humidity: null, wind: 2 });
    const b = c("jma", 1000, { temp: 12, humidity: 60, wind: 2 });
    for (const [x, y] of [
      [a, b],
      [b, a],
    ]) {
      const h = sHours([x, y]);
      const d = sDay([x, y]);
      expect(h.temp.v, "時間").toBe(x.values.temp);
      expect(d.temp.v, "日").toBe(x.values.temp);
      expect(h.humidity.v).toBe(60);
      expect(d.humidity.v).toBe(60);
    }
  });
});

// ---- 8. 再審査 R4R-05：境界の反例（品質だけ違う・予報から借りた値・24時間の途中から別の取得元） -----------------------------

describe("R4R-05：境界の反例", () => {
  const D8 = DATE;
  const r = (n: number, v: Record<string, unknown>, type = "actual") => ({ date: D8, n, type, provider: "x", raw: {}, quality: {}, ...v }) as unknown as WeatherRow;
  const rec = (source: HourRecord["source"], t: number, rows: WeatherRow[]): HourRecord => ({ key: `47893/${D8}`, station: "47893", date: D8, rows, kind: "variable", source, savedAt: t, fetchedAt: t });
  const fold = (rs: HourRecord[]) => rs.reduce<HourRecord | undefined>((h, x) => decideHours(h, x), undefined)!;
  const at = (h: HourRecord, n: number) => h.rows.find((x) => x.n === n)!;
  const dayR = (source: DayRecord["source"], t: number, v: Record<string, unknown>): DayRecord => ({ key: `47893/${D8}`, station: "47893", date: D8, row: { date: D8, type: "actual", provider: "x", raw: {}, quality: {}, ...v } as unknown as WeatherRow, kind: "variable", source, savedAt: t, fetchedAt: t });
  const foldD = (rs: DayRecord[]) => rs.reduce<DayRecord | undefined>((h, x) => decideDay(h, x), undefined)!;

  describe("値が同じで品質だけ違う", () => {
    it("同じ取得元の依頼の新しい写しの品質になる（時間・日）", () => {
      const h = fold([rec("jma", 1000, [r(1, { humidity: 60, quality: { humidity: "partial" } })]), rec("jma", 1010, [r(1, { humidity: 60, quality: { humidity: "normal" } })])]);
      expect(at(h, 1).quality?.humidity).toBe("normal");
      const d = foldD([dayR("jma", 1000, { humidity: 60, quality: { humidity: "partial" } }), dayR("jma", 1010, { humidity: 60, quality: { humidity: "normal" } })]);
      expect(d.row?.quality?.humidity).toBe("normal");
    });
    it("上の取得元の行の欠けを埋めた値も、依頼の新しい写しの品質になる", () => {
      const h = fold([rec("jma", 1000, [r(1, { temp: 10, humidity: null })]), rec("current", 1010, [r(1, { humidity: 60, quality: { humidity: "partial" } })]), rec("current", 1020, [r(1, { humidity: 60, quality: { humidity: "normal" } })])]);
      expect([at(h, 1).humidity, at(h, 1).quality?.humidity]).toEqual([60, "normal"]);
    });
    it("下の取得元の写しは、同じ値でも上の取得元の品質を変えない", () => {
      const h = fold([rec("jma", 1000, [r(1, { humidity: 60, quality: { humidity: "normal" } })]), rec("current", 1100, [r(1, { humidity: 60, quality: { humidity: "partial" } })])]);
      expect([at(h, 1).quality?.humidity, (at(h, 1).origin as Record<string, string> | undefined)?.humidity]).toEqual(["normal", undefined]);
    });
  });

  describe("予報から借りた値（日射・天気）", () => {
    const obs = rec("current", 1000, [r(1, { temp: 9 })]);
    const fc1 = rec("forecast", 1010, [r(1, { temp: 30, solar: 100 }, "forecast")]);
    const fc2 = rec("forecast", 1020, [r(1, { temp: 31, solar: 120 }, "forecast")]);
    const fcOld = rec("forecast", 990, [r(1, { temp: 29, solar: 80 }, "forecast")]);
    it("観測の時間に借りた日射は、依頼の新しい予報で新しくなり、古い予報では戻らない", () => {
      for (const first of [
        [obs, fc1],
        [fc1, obs],
      ]) {
        const h = fold([...first, fc2, fcOld]);
        expect({ temp: at(h, 1).temp, solar: at(h, 1).solar, from: (at(h, 1).origin as Record<string, string>).solar }).toEqual({ temp: 9, solar: 120, from: "forecast" });
      }
    });
    it("予報は、観測の値（気温）も、借りてよい欄の外も埋めない（不変条件 d・h）", () => {
      const h = fold([rec("current", 1000, [r(1, { temp: 9, humidity: null })]), rec("forecast", 1010, [r(1, { temp: 30, humidity: 80, solar: 100 }, "forecast")])]);
      expect([at(h, 1).temp, at(h, 1).humidity, at(h, 1).type]).toEqual([9, null, "actual"]);
    });
  });

  describe("24時間の途中から別の取得元が入る", () => {
    const rows = (from: number, to: number, base: number) => Array.from({ length: to - from + 1 }, (_, i) => r(from + i, { temp: base + from + i }));
    const jma14 = rec("jma", 1000, rows(1, 14, 0));
    const am = rec("current", 1010, rows(13, 20, 100));
    const fromOf = (h: HourRecord) => h.rows.map((x) => `${x.n}:${x.from}:${x.temp}`);
    it("時間ごとに上の取得元が残り、届く順に依らない", () => {
      const a = fold([jma14, am]);
      const b = fold([am, jma14]);
      expect(fromOf(a)).toEqual(fromOf(b));
      expect(at(a, 14)).toMatchObject({ from: "jma", temp: 14 });
      expect(at(a, 15)).toMatchObject({ from: "amedas", temp: 115 });
      expect(a.rows).toHaveLength(20);
    });
    it("気象庁の表が進むと、その時間だけ気象庁になり、残りの速報は依頼の新しい速報で新しくなる", () => {
      const h = fold([jma14, am, rec("jma", 1020, rows(1, 16, 0)), rec("current", 1030, rows(15, 21, 200))]);
      expect(at(h, 16)).toMatchObject({ from: "jma", temp: 16 });
      expect(at(h, 17)).toMatchObject({ from: "amedas", temp: 217 });
      expect(at(h, 21)).toMatchObject({ from: "amedas", temp: 221 });
      expect(h.fetchedAtByOrigin).toMatchObject({ jma: 1020, amedas: 1030 });
    });
  });
});

// ---- 9. 外部レビュー第5回（R5、2026-12-04） ---------------------------------------------------------------------

describe("R5-06：許す差の判定器そのものが、誤った答えを拒む", () => {
  const judge = (arrived: SpecCand[], fake: Partial<Record<string, Pick1>>, split = false) => {
    const want = spec(arrived, FIELDS);
    return allowedDiff(arrived, split ? null : arrived, { ...want, ...fake } as Record<string, Pick1>, want);
  };
  it("正順で届いた速報の古い値は拒む", () => {
    expect(judge([c("amedas", 1000, { temp: null, humidity: 60, wind: 2 }), c("amedas", 1010, { temp: null, humidity: 62, wind: 2 })], { humidity: { v: 60, from: "amedas" } })).not.toBeNull();
  });
  it("逆の順が起きた取得元とは別の取得元の古い値は拒む", () => {
    const cs = [c("jma", 1010, { temp: 12, humidity: null, wind: 2 }), c("jma", 1005, { temp: 10, humidity: null, wind: 2 }), c("amedas", 1015, { temp: null, humidity: 60, wind: 2 }), c("amedas", 1020, { temp: null, humidity: 62, wind: 2 })];
    expect(judge(cs, { humidity: { v: 60, from: "amedas" } })).not.toBeNull();
  });
  it("同じ版の別の確定の写しの値は拒む（合わせ直しの道でも：確定は写しまるごと）", () => {
    const cs = [c("jma-fixed", 1000, { temp: 10, humidity: 60, wind: 2 }), c("jma-fixed", 1010, { temp: 12, humidity: 60, wind: 2 })];
    expect(judge(cs, { temp: { v: 10, from: "jma-fixed" } })).not.toBeNull();
    expect(judge(cs, { temp: { v: 10, from: "jma-fixed" } }, true)).not.toBeNull();
  });
  it("訂正の前の版の値は拒む", () => {
    expect(judge([c("jma-fixed", 1000, { temp: 10, humidity: 60, wind: 2 }, 0), c("jma-fixed", 900, { temp: 9.8, humidity: 60, wind: 2 }, 1)], { temp: { v: 10, from: "jma-fixed" } })).not.toBeNull();
  });
  it("元の候補に無い値・値を作る・値を失うのは拒む", () => {
    const cs = [c("jma", 1000, { temp: 10, humidity: null, wind: 2 }), c("jma", 1010, { temp: 12, humidity: null, wind: 2 })];
    expect(judge(cs, { temp: { v: 99, from: "jma" } })).not.toBeNull();
    expect(judge(cs, { humidity: { v: 50, from: "jma" } })).not.toBeNull();
    expect(judge(cs, { temp: { v: null, from: null } })).not.toBeNull();
    // 合わせ直しの道でも、欄の無い新しい写しが無ければ情報は失われないので、古い値は拒む（外部レビュー第6回 R6-01）。
    expect(judge(cs, { temp: { v: 10, from: "jma" } }, true)).not.toBeNull();
    // 欄の無い、さらに新しい写しがあれば、合わせ直しで古い値が残りうる（承認済みの限界）。
    const lossy = [...cs, c("jma", 1020, { temp: null, humidity: 60, wind: 2 })];
    expect(judge(lossy, { temp: { v: 10, from: "jma" } }, true)).toBeNull();
    // 欄の無い写しが、新しい値の写しより古ければ、情報は失われない。
    const notLossy = [...cs, c("jma", 1005, { temp: null, humidity: 60, wind: 2 })];
    expect(judge(notLossy, { temp: { v: 10, from: "jma" } }, true)).not.toBeNull();
  });
  it("下の取得元への逆戻りは拒む（合わせ直しの道でも）", () => {
    const cs = [c("jma", 1000, { temp: 10, humidity: 60, wind: 2 }), c("amedas", 1010, { temp: 11, humidity: 61, wind: 3 })];
    expect(judge(cs, { temp: { v: 11, from: "amedas" } })).not.toBeNull();
    expect(judge(cs, { temp: { v: 11, from: "amedas" } }, true)).not.toBeNull();
  });
  it("承認済みの限界（KV-01：新しい欄の無い写しのあとに、依頼の古い値の写しが届く）だけは許す", () => {
    const kv01 = [c("jma", 1000, { temp: 10, humidity: null, wind: 2 }), c("jma", 1010, { temp: null, humidity: 60, wind: 2 }), c("jma", 1005, { temp: 12, humidity: null, wind: 2 })];
    expect(judge(kv01, { temp: { v: 10, from: "jma" } })).toBeNull();
    // 欄の無い写し（10:10）が無ければ、同じ逆の順でも許さない。
    const noBlank = [c("jma", 1000, { temp: 10, humidity: null, wind: 2 }), c("jma", 1010, { temp: 11, humidity: 60, wind: 2 }), c("jma", 1005, { temp: 12, humidity: null, wind: 2 })];
    expect(judge(noBlank, { temp: { v: 10, from: "jma" } })).not.toBeNull();
    // 新しい値を受け取ったあとに古い値へ戻るのは許さない。
    const regress = [c("jma", 1005, { temp: 12, humidity: null, wind: 2 }), c("jma", 1000, { temp: 10, humidity: null, wind: 2 })];
    expect(judge(regress, { temp: { v: 10, from: "jma" } })).not.toBeNull();
  });
});

describe("R5-02：同じ版・同じ依頼の時刻の確定の写しは、時間・日とも持っている方を残す", () => {
  const a = c("jma-fixed", 1000, { temp: 10, humidity: 60, wind: 2 });
  const b = c("jma-fixed", 1000, { temp: 12, humidity: 60, wind: 2 });
  it.each([
    ["A→B", [a, b], 10],
    ["B→A", [b, a], 12],
  ] as const)("%s", (_, order, first) => {
    expect(sHours([...order]).temp.v, "時間").toBe(first);
    expect(sDay([...order]).temp.v, "日").toBe(first);
  });
  it("依頼の時刻が分からない（0）どうしは、今までどおりあとから届いた写し（時間・日）", () => {
    const a0 = c("jma-fixed", 0, { temp: 10, humidity: 60, wind: 2 });
    const b0 = c("jma-fixed", 0, { temp: 12, humidity: 60, wind: 2 });
    expect(sHours([a0, b0]).temp.v).toBe(12);
    expect(sDay([a0, b0]).temp.v).toBe(12);
  });
});

describe("R5-07：予報から借りた値を持つ行から埋めるときも、予報の補完の決まりを欄の実際の出どころで守る", () => {
  const r = (n: number, v: Record<string, unknown>, type = "actual") => ({ date: DATE, n, type, provider: "x", raw: {}, quality: {}, ...v }) as unknown as WeatherRow;
  const rec = (source: HourRecord["source"], t: number, rows: WeatherRow[]): HourRecord => ({ key: `47893/${DATE}`, station: "47893", date: DATE, rows, kind: "variable", source, savedAt: t, fetchedAt: t });
  const am = rec("current", 1000, [r(1, { temp: 9, solar: null })]);
  const fc1 = rec("forecast", 1010, [r(1, { temp: 30, solar: 100, humidity: 80 }, "forecast")]);
  const jma = rec("jma", 1020, Array.from({ length: 24 }, (_, i) => r(i + 1, { temp: 10, solar: null, humidity: null, unpublished: ["solar"] })));
  it("気象庁がまだ出していない日射は、どの順でも埋めない", () => {
    for (const order of permutations([am, fc1, jma])) {
      const row1 = order.reduce<HourRecord | undefined>((h, x) => decideHours(h, x), undefined)!.rows.find((x) => x.n === 1)!;
      expect({ solar: row1.solar ?? null, unpublished: row1.unpublished, temp: row1.temp }, order.map((x) => x.source).join("→")).toEqual({ solar: null, unpublished: ["solar"], temp: 10 });
      expect(row1.humidity ?? null, "予報の湿度は借りない").toBeNull();
    }
  });
});

describe("R6-01 の判定器で見つけた合わせ直しの道の反例：合わせ済みの記録が新しい写しとして来ても、持っている依頼の新しい値を残す", () => {
  // 速報 A（10:00 気温 0）と気象庁 J（10:01、値なし）を先に合わせた記録 M（気温は A の 0、速報の時刻 10:00）を、速報 C（10:02 気温 0.1）を
  // 持っている所へ合わせる。M は気象庁の行なので行ごと置き換えるが、気温は C の方が依頼が新しい。
  const a = c("amedas", 1000, { temp: 0, humidity: null, wind: null });
  const j = c("jma", 1001, { temp: null, humidity: null, wind: null });
  const cc = c("amedas", 1002, { temp: 0.1, humidity: null, wind: null });
  it("時間", () => {
    expect(readHours(decideHours(foldHours([cc]), foldHours([a, j])!)).temp).toEqual({ v: 0.1, from: "amedas" });
  });
  it("日", () => {
    expect(readDay(decideDay(foldDay([cc]), foldDay([a, j])!)).temp).toEqual({ v: 0.1, from: "amedas" });
  });
});
