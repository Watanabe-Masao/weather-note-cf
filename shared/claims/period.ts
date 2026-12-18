// 実例 2：月（と年）の雨の合計の主張（段2 工程2、移すだけ）。月・年の集計の結果（src/ui/MonthReview.tsx statsOf）と、
// 組でそろえた差（公開の入口 pairDiffOf・pairDiffWithOnlyOf の PairDiff）から作る。新しい計算はしない（集計は入口のまま）。
// 単独の値（今年・前年）と組の差は別の主張（SA-02）。向きは組の差からだけ、見せる桁の差で決める（N9、L2）。
// 年の差は 2 つ（R3-01）：共通の日だけの差（common、PairDiff.only.matched）と、片側にしかない日（相手の無い日。暦の決まり）を足した暦の差（calendar）。
import type { PairDiff } from "../wpe/publicPeriod";
import { meaningOf } from "../wpe/ledger";
import { validDay } from "../wpe/op";
import { SUN_BANDS } from "../timeBands";
import { roundJma } from "../numbers";
import { checkedPlan, type ComparePlan } from "./plan";
import { rulesOf } from "./rules";
import { CLAIM_DIGITS, type Claim, type ClaimKey, type ClaimSet, type Direction, type Partner } from "./types";

/** 期間の集計の片側（MonthStats の要るところだけ）。 */
export interface PeriodSide {
  rain: number | null;
  /** 読み込み中の日があるか（MonthStats の loading）。 */
  loading?: boolean;
  q: { rain?: { lower?: true; prov?: true } };
  /** 集計が実際に値を使った日（MK-02）。 */
  usedDays?: { rain?: string[] };
  /** 演算が使わなかった日とわけ（12/15 再審査 3 回目 K4-04：演算の採否 adoption.excluded を運ぶ。帯の日は帯のわけ）。 */
  excluded?: { rain?: { date: string; why: string }[] };
  /** 計算の入口が単独の値を断ったわけ（K4-04 (a)：組の差の refused と同じ形）。 */
  refused?: { code: string; why: string };
}
export interface PeriodInput {
  place: string;
  grain: "month" | "year";
  /** 比べ方の計画（shared/claims/plan.ts planOf）。組の差の計算に渡したものと同じものを渡す。鍵の集まりはここから作る。 */
  plan: ComparePlan;
  a: PeriodSide;
  b: PeriodSide;
  /** 組の差。undefined＝読み込み中で差を作っていない、null＝組が足りない（short）。 */
  pair: PairDiff | null | undefined;
  /** 組が足りないときの実際の組の数と予定の数（MK-08：不明でも数えた組を残す）。 */
  short?: { pairs: number; expected: number };
  /** 計算の入口が断ったときのわけ（MK-08：組が足りないのと分ける）。 */
  refused?: { code: string; why: string };
}

const DEF = "period.rainTotal";
/** 定義の版は意味の台帳から（MK-07：台帳の rev を上げれば鍵が変わる）。 */
const REV = meaningOf(DEF)!.rev;

const DAY_MS = 86_400_000;
const BAND_IDS: ReadonlySet<string> = new Set(SUN_BANDS.map((x) => x.id));
const dayNum = (d: string) => Date.parse(`${d}T00:00:00Z`) / DAY_MS;

/**
 * 選んだ日々と時間帯から、鍵の対象の集まりを作る（段3 の最初の条件 2、SA-C-10）。
 * 日々は並べて重なりを外し、続きの区間にまとめる。from〜to の日が全部そろっていれば days を持たない（期間そのもの）。
 * 時間帯は id を並べてつなぐ。無い（1 日まるごと）か空なら bands を持たない。全部の帯を並べたもの（時間ごとの値から足し直す）は、
 * 1 日まるごと（日の行の値）とは別の定義なので、そのまま持つ（画面は全部の帯を選ぶと null にそろえ、日の行を使う）。
 * 入口で確かめる（MK-09）：暦に無い日・知らない時間帯の名前・空の日々は、集まりにしないで投げる。
 */
export function setOf(days: readonly string[], bands?: Iterable<string> | null): ClaimSet {
  const bad = days.find((d) => !validDay(d));
  if (bad != null) throw new Error(`集まり：暦に無い日 ${bad}`);
  if (!days.length) throw new Error("集まり：日が無い");
  const s = [...new Set(days)].sort();
  const from = s[0] ?? "";
  const to = s[s.length - 1] ?? "";
  const runs: string[] = [];
  let start = 0;
  for (let i = 1; i <= s.length; i++) {
    if (i < s.length && dayNum(s[i]!) === dayNum(s[i - 1]!) + 1) continue;
    if (s.length) runs.push(start === i - 1 ? s[start]! : `${s[start]}..${s[i - 1]}`);
    start = i;
  }
  const b = bands ? [...new Set(bands)].sort() : [];
  const unknown = b.find((x) => !BAND_IDS.has(x));
  if (unknown != null) throw new Error(`集まり：知らない時間帯 ${unknown}`);
  return { from, to, ...(runs.length > 1 ? { days: runs.join(",") } : {}), ...(b.length ? { bands: b.join("+") } : {}) };
}

const setText = (sp: ClaimSet) => [`${sp.from}..${sp.to}`, sp.days ?? "", sp.bands ?? ""].join("|");

/**
 * 鍵を 1 本の文字にする（同じ鍵＝同じ文字）。食い違い 0 を鍵で確かめるときの比べ方。書式の版 v3（12/15 意味の鍵の再審査 MK-07）：
 * 差は相手の集まりと比べ方を持ち、定義は版つき、最後に決まりの版（rules）。前の書式（v1・v2）の文字とは比べない（まだ保存していない）。
 */
export function claimKeyText(k: ClaimKey): string {
  const tail = k.side === "diff" ? [setText(k.against), k.partner] : ["", ""];
  // 1〜T 時の T（X1）は、持つ鍵だけ最後に足す（持たない鍵の文字は v3 のまま変わらない）。
  return ["v3", k.place, k.item, k.grain, setText(k.span), k.side, ...tail, `${k.def}@${k.rev}`, k.rules, ...(k.upTo === undefined ? [] : [`T${k.upTo}`])].join("|");
}

/** 期間の主張の決まり：比べ方の計画はいつも、時間帯の決まりは帯を選んだときだけ。 */
const periodRules = (pl: ComparePlan) => rulesOf(pl.partner === "sameWeekday" ? "pair.weekday" : "pair.calendar", pl.bands && "band.complete");

/** 計画の両側の集まり（相手の無い日も入れる。審査の判断 3）。 */
const setsOf = (pl: ComparePlan) => ({ a: setOf([...pl.a, ...pl.onlyA], pl.bands), b: setOf([...pl.b, ...pl.onlyB], pl.bands) });

/** 主張の入口で確かめる（12/15 再審査 R18）：計画は planOf を通った物、地点は空でない。 */
function checked(p: PeriodInput) {
  checkedPlan(p.plan);
  if (!p.place) throw new Error("期間の主張：地点が無い");
}

function single(p: PeriodInput, side: "a" | "b", partner: Partner): Claim {
  const s = p[side];
  const lower = !!s.q.rain?.lower;
  return {
    key: { place: p.place, item: "rain", grain: p.grain, span: setsOf(p.plan)[side], side: "value", def: DEF, rev: REV, rules: periodRules(p.plan) },
    role: { side, partner },
    // 値が無いとき：読み込み中なら loading（前は missing で、同じ組の差の loading と食い違っていた。段2 完了審査 A の SA-C-09）、そうでなければ判定できない。
    // 断ったときは refused とわけ（K4-04 (a)。組の差の主張と同じ形）。
    value: s.rain == null ? { kind: "unknown", v: null, unit: "mm", why: s.loading ? "loading" : s.refused ? "refused" : "undetermined" } : { kind: lower ? "lower" : "fixed", v: s.rain, unit: "mm" },
    marks: s.q.rain?.prov ? { provisional: true } : {},
    // 使った日（12/15 意味の鍵の再審査 MK-02）：集計が実際に値を使った日。差の組で代わりにしない（単独の値は欠けた組の日も使う。R14）。
    // 外した日とわけ（K4-04 (b)）：演算の採否から。断ったわけ（K4-04 (a)）。
    conds: {
      ...(s.usedDays?.rain?.length ? { used: setOf(s.usedDays.rain, p.plan.bands) } : {}),
      ...(s.loading || !s.excluded?.rain?.length ? {} : { excluded: s.excluded.rain }),
      ...(s.refused ? { refused: s.refused } : {}),
    },
    guarantee: "observed",
    source: "月・年の雨の入口（shared/claims/periodRain.ts periodRainOf → 意味の台帳 period.rainTotal。12/15 K4-08 (a)）",
  };
}

/** 見せる桁の差の向き（N9）：それぞれを見せる桁に丸めてからの差。0 は「同じ」。 */
export function shownDirection(a: number, b: number, digits: number): Direction {
  const d = roundJma(roundJma(a, digits) - roundJma(b, digits), digits);
  return d > 0 ? ">" : d < 0 ? "<" : "=";
}

function diff(p: PeriodInput, partner: Partner, a: number | undefined, b: number | undefined): Claim {
  const sets = setsOf(p.plan);
  const key: ClaimKey = { place: p.place, item: "rain", grain: p.grain, span: sets.a, side: "diff", against: sets.b, partner, def: DEF, rev: REV, rules: periodRules(p.plan) };
  const base = { key, marks: {}, guarantee: "observed" as const, source: "組でそろえた差（shared/wpe/public.ts pairDiffOf・pairDiffWithOnlyOf の PairDiff）" };
  const pr = p.pair;
  if (pr === undefined) return { ...base, value: { kind: "unknown", v: null, unit: "mm", why: "loading" }, conds: {}, answer: { dir: "unknown", why: "読み込み中" } };
  if (pr === null && p.refused)
    return { ...base, value: { kind: "unknown", v: null, unit: "mm", why: "refused" }, conds: { refused: p.refused }, answer: { dir: "unknown", why: "比べられない入力" } };
  if (pr === null || a === undefined || b === undefined)
    return { ...base, value: { kind: "unknown", v: null, unit: "mm", why: "short" }, conds: p.short ? { pairs: p.short.pairs, expectedPairs: p.short.expected } : {}, answer: { dir: "unknown", why: "比べられる組が足りない" } };
  const only = pr.only;
  const cal = partner === "calendar";
  // 確定前の日（K2-05・R07）：共通の日の差は組の日だけ、暦の差は足した相手の無い日も。
  const prov = [...pr.used.provisional, ...(cal && only ? only.provisional : [])].sort();
  return {
    ...base,
    marks: prov.length ? { provisional: true } : {},
    value: { kind: "fixed", v: a - b, unit: "mm" },
    conds: {
      pairs: pr.pairs,
      expectedPairs: pr.expected,
      pairA: a,
      pairB: b,
      ...(pr.used?.a.length ? { used: setOf(pr.used.a, p.plan.bands) } : {}),
      ...(prov.length ? { provisional: prov } : {}),
      ...(cal && only ? { onlyUsed: [...only.a, ...only.b].filter((x) => x.used).map((x) => x.date), onlyUnused: [...only.a, ...only.b].filter((x) => !x.used).map((x) => x.date) } : {}),
    },
    answer: { dir: shownDirection(a, b, CLAIM_DIGITS.rain) },
  };
}

/** 月の雨の合計：今年・前年同曜日の単独の値と、組の差（3 つ）。 */
export function monthRainClaims(p: PeriodInput): Claim[] {
  checked(p);
  if (p.plan.partner !== "sameWeekday") throw new Error(`月の雨の主張：比べ方は前年同曜日（${p.plan.partner}）`);
  return [single(p, "a", "sameWeekday"), single(p, "b", "sameWeekday"), diff(p, "sameWeekday", p.pair?.a, p.pair?.b)];
}

/**
 * 年の雨の合計：今年・前年の単独の値と、共通の日の差・暦の差（4 つ、R3-01）。
 * 相手の無い日が無い年どうしは、共通の日の差と暦の差が同じ値になる（別の主張のまま持つ）。
 */
export function yearRainClaims(p: PeriodInput): Claim[] {
  checked(p);
  if (p.plan.partner !== "calendar") throw new Error(`年の雨の主張：計画は暦の前年（${p.plan.partner}）`);
  const m = p.pair?.only?.matched;
  return [
    single(p, "a", "calendar"),
    single(p, "b", "calendar"),
    diff(p, "common", m ? m.a : p.pair?.a, m ? m.b : p.pair?.b),
    diff(p, "calendar", p.pair?.a, p.pair?.b),
  ];
}
