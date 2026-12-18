// 試験の中だけの照合（T35、12/15 意味の鍵の再審査 MK-12・01 の修正 5）。製品には照合の決まりを置かない（src/claimTap.ts は拾う口だけ）。
// 進め方（見本：再審査の evidence/t35_example.mjs）：
// 1. 照らす所（site）・期待の鍵を先に登録する（required）。
// 2. 画面を描き、描くのに使った値を拾う（src/claimTap.ts tap）。同じ所が同じ中身で何度か描かれる（描き直し）のは 1 件、違う中身なら重複で失敗。
// 3. 拾った値を、鍵・入力・根拠（使った日・数・確定前・相手の無い日・出どころ）・結果（種類・値・単位・向き・保証・印）にそろえる。
// 4. 組ごとに区分を決める：鍵が違う→別の鍵、鍵が同じで入力が違う→別の入力（未照合）、鍵も入力も同じ→照合。照合では、両方が持つ欄が同じでなければ矛盾。
// 知らせは短く（試験の知らせは 40 字ほどで切れる。組の右側の所の名前と、違った欄だけ）。
// 失敗にするもの：拾えない（未接続）・読めない・重複・予定外・登録の鍵と違う・必ず持つ欄が無い・予定した区分と違う・照合が 0・矛盾。
// 入力の同じ・違うは、店（WeatherStore）の物で決める（試験は店を作ったら書き換えない。訂正は別の店を作る）。日の行を入力に渡す所は、その行を持つ店に直す。
import { setOf, claimKeyText } from "../../shared/claims/period";
import type { Claim } from "../../shared/claims/types";
import type { WeatherStore } from "../../src/data/store";
import type { PairDiff } from "../../shared/wpe/publicPeriod";
import { setClaimTap, type Tapped } from "../../src/claimTap";

export type Kind = "compared" | "otherKey" | "otherInput";
/**
 * 照らす所の登録。need は、その所と状態で必ず持つ欄（根拠 ev・結果 res）。照合は両方が持つ欄で比べるので、片方から欄が消えると
 * 前は通ってしまった（12/15 再審査 2 回目 K3-04）。登録した欄が無ければ「欄が無い」で失敗にする。need の無い登録も失敗（登録し忘れ）。
 */
export interface Required {
  site: string;
  key: string;
  need: { ev: string[]; res?: string[] };
}
export interface Seen {
  site: string;
  key: string | undefined;
  input: WeatherStore | null;
  evidence: Record<string, unknown> | null;
  result: Record<string, unknown> | null;
}
export interface Count {
  /** 対象数（登録した所） */
  expected: number;
  /** 取得数（拾えて読めた所） */
  captured: number;
  /** 予定した組 */
  planned: number;
  /** 照合数 */
  compared: number;
  /** 別の鍵 */
  otherKey: number;
  /** 別の入力（未照合） */
  otherInput: number;
  /** 矛盾 */
  conflict: number;
  /** 未接続（登録したのに拾えない） */
  missing: number;
  /** 読めない（根拠や結果が無い） */
  unreadable: number;
  /** 必ず持つ欄が無い所（1 つの所で何欄欠けても 1） */
  lacking: number;
}

const isClaim = (x: unknown): x is Claim => !!x && typeof x === "object" && "key" in x && "value" in x && "conds" in x;
const sorted = (xs: readonly string[] | undefined) => (xs ? [...xs].sort() : undefined);
const clean = (o: Record<string, unknown>) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));

/** 主張の根拠と結果。 */
function ofClaim(c: Claim) {
  const k = c.conds;
  return {
    evidence: clean({ used: k.used && JSON.stringify(k.used), pairs: k.pairs, expectedPairs: k.expectedPairs, pairA: k.pairA, pairB: k.pairB, provisional: sorted(k.provisional), onlyUsed: sorted(k.onlyUsed), onlyUnused: sorted(k.onlyUnused), refused: k.refused && JSON.stringify(k.refused), source: c.source }),
    result: clean({ kind: c.value.kind, v: c.value.v, unit: c.value.unit, why: c.value.why, dir: c.answer?.dir, guarantee: c.guarantee, marks: JSON.stringify(c.marks) }),
  };
}
/** 組の差（PairNote が言う組の数と、その組）。前年同曜日の差なので、確定前は組の日だけ。 */
function ofPair(p: PairDiff, bands: string[] | null) {
  // 相手の無い日（暦の差の 2/29）：足した日と、値が無くて足さなかった日（主張の conds と同じ形。年の注記も 2/29 を言う。再審査 2 回目 3 の順 3）。
  const only = p.only ? [...p.only.a, ...p.only.b] : null;
  return {
    evidence: clean({
      used: p.used.a.length ? JSON.stringify(setOf(p.used.a, bands)) : undefined,
      pairs: p.pairs,
      expectedPairs: p.expected,
      pairA: p.a,
      pairB: p.b,
      provisional: p.used.provisional.length ? sorted(p.used.provisional) : undefined,
      onlyUsed: only ? sorted(only.filter((x) => x.used).map((x) => x.date)) : undefined,
      onlyUnused: only ? sorted(only.filter((x) => !x.used).map((x) => x.date)) : undefined,
    }),
    result: null,
  };
}

/** 拾った 1 件を、そろえた形にする。読めなければ evidence が null。 */
export function seenOf(t: Tapped, inputOf: (x: unknown) => WeatherStore | null, bands: string[] | null = null): Seen {
  const v = t.value as Record<string, unknown> | null;
  const input = inputOf(t.input);
  if (isClaim(v)) return { site: t.site, key: claimKeyText(v.key), input, ...ofClaim(v) };
  if (t.site.endsWith("pairNote")) {
    const p = (v as { rain?: PairDiff | null } | null)?.rain;
    // 注記に雨の組の数が出るのは、組が欠けたときだけ（PairNote）。出ていなければ読めない。
    return { site: t.site, key: t.key, input, ...(p && p.pairs < p.expected ? ofPair(p, bands) : { evidence: null, result: null }) };
  }
  if (t.site.endsWith("reviewTrial")) {
    const p = (v as { rain?: { pair?: { a: number; b: number; days: number; of: number } } } | null)?.rain?.pair;
    return { site: t.site, key: t.key, input, evidence: p ? { pairs: p.days, expectedPairs: p.of, pairA: p.a, pairB: p.b } : null, result: null };
  }
  return { site: t.site, key: t.key, input, evidence: null, result: null };
}

/** 両方が持つ欄だけで比べる（所によって言う欄が違う：注記は組の数、AI に渡す数は組の値）。違った欄の名前を返す。 */
function differ(a: Record<string, unknown> | null, b: Record<string, unknown> | null): string[] | null {
  if (!a || !b) return [];
  const both = Object.keys(a).filter((k) => k in b);
  if (!both.length) return null;
  return both.filter((k) => JSON.stringify(a[k]) !== JSON.stringify(b[k]));
}

export function compare(required: readonly Required[], seen: readonly Seen[], pairs: readonly [string, string, Kind][]) {
  const count: Count = { expected: required.length, captured: 0, planned: pairs.length, compared: 0, otherKey: 0, otherInput: 0, conflict: 0, missing: 0, unreadable: 0, lacking: 0 };
  const errors: string[] = [];
  const want = new Map(required.map((r) => [r.site, r]));
  if (!required.length || want.size !== required.length) errors.push("登録が空か、同じ所が 2 つある");
  const got = new Map<string, Seen>();
  for (const s of seen) {
    if (!want.has(s.site)) continue; // 登録していない所（照らす対象の外）は数えない
    const was = got.get(s.site);
    if (was && JSON.stringify(was) !== JSON.stringify({ ...s, input: was.input }) ) errors.push(`重複（同じ所が別の中身で 2 回） ${s.site}`);
    else if (was && was.input !== s.input) errors.push(`重複（同じ所が別の入力で 2 回） ${s.site}`);
    got.set(s.site, was ?? s);
  }
  const ok = new Map<string, Seen>();
  for (const r of required) {
    const s = got.get(r.site);
    if (!s) {
      count.missing++;
      errors.push(`未接続 ${r.site}`);
      continue;
    }
    if (!s.key || !s.input || !s.evidence || !Object.keys(s.evidence).length) {
      count.unreadable++;
      errors.push(`読めない ${r.site}`);
      continue;
    }
    count.captured++;
    if (s.key !== r.key) errors.push(`登録の鍵と違う ${r.site}：${s.key}`);
    if (!r.need?.ev?.length) errors.push(`必ず持つ欄の登録が無い ${r.site}`);
    const lack = [...(r.need?.ev ?? []).filter((f) => !(f in s.evidence!)), ...(r.need?.res ?? []).filter((f) => !s.result || !(f in s.result)).map((f) => `結果の ${f}`)];
    if (lack.length) {
      count.lacking++;
      errors.push(`欄が無い ${r.site}：${lack.join("・")}`);
    }
    ok.set(r.site, s);
  }
  for (const [l, r, plan] of pairs) {
    const a = ok.get(l);
    const b = ok.get(r);
    if (l === r || !a || !b) {
      errors.push(`照合できない ${l} ${r}`);
      continue;
    }
    const kind: Kind = a.key !== b.key ? "otherKey" : a.input !== b.input ? "otherInput" : "compared";
    count[kind]++;
    if (kind !== plan) errors.push(`区分違い ${r}：${kind}`);
    if (kind === "compared") {
      const de = differ(a.evidence, b.evidence);
      const dr = differ(a.result, b.result);
      if (de === null) errors.push(`照らせる根拠の欄が無い ${l} ${r}`);
      const bad = [...(de ?? []), ...(dr ?? []).map((x) => `結果の ${x}`)];
      if (bad.length) {
        count.conflict++;
        errors.push(`食い違い ${r}：${bad.join("・")}`);
      }
    }
  }
  if (!count.compared) errors.push("照合が 0");
  return { ok: !errors.length, count, errors };
}

/** 描いているあいだ拾う。 */
export function capture<T>(draw: () => T): { out: T; tapped: Tapped[] } {
  const tapped: Tapped[] = [];
  setClaimTap((t) => tapped.push(t));
  try {
    return { out: draw(), tapped };
  } finally {
    setClaimTap(null);
  }
}
