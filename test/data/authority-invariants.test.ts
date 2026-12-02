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
    fixIn: "S2（保存する版の情報の最小限を反例から決める）",
  },
  {
    id: "KV-02",
    invariant: "a・b（R3-07）",
    what: "欄ごとの版が失われる（日）：KV-01 と同じ形が日の記録でも起きる",
    via: "day",
    input: [c("jma", 1000, { temp: 10, humidity: null, wind: 2 }), c("jma", 1010, { temp: null, humidity: 60, wind: 2 }), c("jma", 1005, { temp: 12, humidity: null, wind: 2 })],
    expected: { temp: 12, humidity: 60, wind: 2 },
    actual: { temp: 10, humidity: 60, wind: 2 },
    fixIn: "S2",
  },
  {
    id: "KV-03",
    invariant: "l（R3-13）",
    what: "訂正のあとに古い版へ戻る：台帳の版 1 で訂正された確定の値（気温 9.8）のあとに、版 0 の写しが新しい依頼の時刻で届くと、訂正前の値（10.1）に戻る",
    via: "hours",
    input: [c("jma-fixed", 1000, { temp: 9.8, humidity: 60, wind: 2 }, 1), c("jma-fixed", 1100, { temp: 10.1, humidity: 60, wind: 2 }, 0)],
    expected: { temp: 9.8, humidity: 60, wind: 2 },
    actual: { temp: 10.1, humidity: 60, wind: 2 },
    fixIn: "S2（版の古い写しを断る）",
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

// 付属の情報（品質）の食い違い（不変条件 g）。値の組だけでは書けないので、1行の入出力で書く（形は KNOWN と同じ項目）。
const KNOWN_ROWS = [
  {
    id: "KV-04",
    invariant: "g（#715 R2-01 の持ち越し）",
    what: "欠けを埋めたとき、品質の印が古いまま残る：気象庁の行の日照が欠測（×、品質 missing）のところに速報の 6.2 を埋めると、値は 6.2 なのに品質は missing のまま",
    input: { base: { sun: null, raw: { sun: "×" }, quality: { sun: "missing" } }, fill: { sun: 6.2 } },
    expected: { sun: 6.2, quality: undefined, origin: "amedas" },
    actual: { sun: 6.2, quality: "missing", origin: "amedas" },
    fixIn: "S2（埋めた値の品質を、埋めた候補のものにする。欠けの状態の軸と合わせて）",
  },
] as const;

describe("正本管理の既知の違反（1行の付属の情報）", () => {
  it.each(KNOWN_ROWS)("$id $invariant：$what", (k) => {
    const base = { date: DATE, type: "actual", provider: "JMA", ...k.input.base } as unknown as WeatherRow;
    const fill = { date: DATE, type: "actual", provider: "AMeDAS", raw: {}, quality: {}, ...k.input.fill } as unknown as WeatherRow;
    const out = fillFrom(base, "jma", fill, "amedas");
    const got = { sun: out.sun, quality: out.quality?.sun, origin: (out.origin as Record<string, string> | undefined)?.sun };
    expect(got, `${k.id} の本番の答えが変わった（直ったなら KNOWN_ROWS から外す）`).toEqual(k.actual);
    expect(k.actual).not.toEqual(k.expected);
  });
});

// ---- 2. 性質の試験（本番がいま守れている範囲） -------------------------------------------------------

/** 値：観測の範囲の数か、値なし。 */
const val = fc.option(fc.integer({ min: -50, max: 400 }).map((x) => x / 10), { nil: null, freq: 3 });
const values = fc.record({ temp: val, humidity: val, wind: val });

describe("正本管理の性質（いま守れている範囲：取得元がそれぞれ違う候補）", () => {
  // 範囲：取得元が候補ごとに違い（同じ取得元の写しどうしは KV-01・02 の範囲外）、版はどれも 0。
  // 確定の写しは値がそろっている（確定は「気象庁がすべての値を出した」写し。確定の空の欄＝取得元の欠測を下で埋めないことは、
  // 欠けの状態を参照に入れる次の PR で扱う）。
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
