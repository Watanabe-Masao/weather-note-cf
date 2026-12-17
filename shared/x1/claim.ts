// 12/17 PR 4 で src/data/x1/claim.ts から移した。
// X1 PR 3「主張」（Project『X1_引き渡し_01_構想書第4.1版』5 章、完了の条件 C7）。画面はまだ読まない。
// 比べの答え（compare.ts の Compared）を、今の主張の形（shared/claims/types.ts の Claim）につなぐ。3 つの同一性を分ける：
// - 問い（見ている日・相手の日・向き）：向きは鍵の span（後の日）と against（前の日）の並びで持つ。見ている日は表示の側の話で鍵の外。
// - 意味（鍵）：地点・項目・量（定義の id。知り方は量で決まる）・T（upTo）・定義の版・両側の日・向き・決まりの版（near.x1）。
// - 根拠（鍵の外）：両側の値・作った人・発表・取得時刻・使った時刻、読み取りの時点（conds.near）。
// 12/17 渡辺さん（E2）：前年の比べは決定①のまま。ここの主張は相手を "near" とし、前年の比べ（Partner）と同じ鍵にならない。
import { roundJma } from "../numbers";
import { rulesOf } from "../claims/rules";
import type { Claim, ClaimKey, Direction, NearSide, ValueKind } from "../claims/types";
import { type Compared, type Diff, roundDiff, shownDiff } from "./question";
import type { Got, Quantity, X1Value } from "./types";

/** 定義の版（x1.max.*）。量の作り方（values.ts）を変えたら上げる。 */
export const X1_REV = 1;
export const x1Def = (q: Quantity): string => `x1.max.${q}`;
const RULES = rulesOf("near.x1");
const SOURCE = "前後の日との比べ（shared/x1/question.ts combine → shared/x1/claim.ts。X1 構想書 第4.1版）";

const sideOf = (x: X1Value): NearSide => ({
  date: x.meaning.date,
  v: x.knowing.v,
  kind: x.knowing.kind,
  maker: x.basis.maker,
  ...(x.basis.issuedAt === undefined ? {} : { issuedAt: x.basis.issuedAt }),
  ...(x.basis.fetchedAt === undefined ? {} : { fetchedAt: x.basis.fetchedAt }),
  ...(x.basis.hours === undefined ? {} : { hours: x.basis.hours }),
  ...(x.knowing.provisional ? { provisional: true as const } : {}),
});

const one = (d: string) => ({ from: d, to: d });

/**
 * 差の向き（問いへの答え）：見せる桁に丸めた差から決める（MK-11 と同じく、出す数と向きが食い違わない）。丸めは出し方の決まり
 * （roundDiff：下限は切り下げ、上限は切り上げ）なので、保証を強めない。向きが分からない幅（負の下限、正の上限）は unknown。
 */
export function directionOf(x: Diff): Direction {
  const r = roundDiff(x);
  if (r === null) return "unknown";
  if (x.kind === "fixed") return r > 0 ? ">" : r < 0 ? "<" : "=";
  if (x.kind === "lower") return r > 0 ? ">" : r === 0 ? ">=" : "unknown";
  return r < 0 ? "<" : r === 0 ? "<=" : "unknown";
}

/** 単独の値の主張（相手の値を出すため、D3・D4）。同じ日・同じ量・同じ T の値は、どの比べから見ても同じ鍵。 */
export function x1ValueClaim(x: X1Value): Claim {
  const m = x.meaning;
  const key: ClaimKey = { place: m.station, item: "max", grain: "day", span: one(m.date), side: "value", def: x1Def(m.quantity), rev: X1_REV, rules: RULES, ...(m.T === undefined ? {} : { upTo: m.T }) };
  return {
    key,
    value: { kind: x.knowing.kind, v: x.knowing.v, unit: "℃" },
    marks: { ...(x.knowing.how === "forecast" ? { forecast: true as const } : {}), ...(x.knowing.provisional ? { provisional: true as const } : {}) },
    conds: { near: { later: sideOf(x), readAt: x.basis.readAt } },
    guarantee: x.knowing.how,
    source: SOURCE,
  };
}

/** 差を作れなかったときの、値の無いわけ（主張の言葉）。まだ → 読み込み中、断る → 断った、無い → 判定できない。 */
const whyOf = (state: "wait" | "none" | "refused") => (state === "wait" ? "loading" : state === "refused" ? "refused" : "undetermined") as "loading" | "refused" | "undetermined";

/** 量が決まらない（予報の量が両側で違う・片側が無い）ときの鍵の定義の id。差を作らないので、量の代わりに「無い」の印。 */
const sideQuantity = (g: Got): Quantity | null => (g.state === "ok" ? g.value.meaning.quantity : null);

/**
 * 比べの主張（差）。鍵は、両側の日・向き・量（両側が同じ量のときはその量、違えば "x1.max.mixed"）・T。
 * 差が作れないときも主張は作り、値は unknown とわけ。根拠には、在る側の値を残す（相手の値を出すため）。
 */
export function x1DiffClaim(c: Compared): Claim {
  const q = c.q;
  const quantity: string =
    c.state === "ok"
      ? x1Def(c.later.meaning.quantity)
      : q.quantity.q === "sameForecast"
        ? ((a, b) => (a && a === b ? x1Def(a) : "x1.max.forecast"))(sideQuantity(c.later), sideQuantity(c.earlier))
        : x1Def(q.quantity.q);
  const T = q.quantity.q === "upToT" ? q.quantity.T : undefined;
  const key: ClaimKey = { place: q.station, item: "max", grain: "day", span: one(q.later), side: "diff", against: one(q.earlier), partner: "near", def: quantity, rev: X1_REV, rules: RULES, ...(T === undefined ? {} : { upTo: T }) };
  const guarantee = q.how;
  const forecast = q.how === "forecast" ? { forecast: true as const } : {};
  if (c.state !== "ok") {
    const later = c.later.state === "ok" ? sideOf(c.later.value) : undefined;
    const earlier = c.earlier.state === "ok" ? sideOf(c.earlier.value) : undefined;
    const readAt = c.later.state === "ok" ? c.later.value.basis.readAt : c.earlier.state === "ok" ? c.earlier.value.basis.readAt : 0;
    return {
      key,
      value: { kind: "unknown", v: null, unit: "℃", why: whyOf(c.why.state) },
      marks: forecast,
      conds: { near: { ...(later ? { later } : {}), ...(earlier ? { earlier } : {}), readAt, why: { state: c.why.state, why: c.why.why } } },
      guarantee,
      source: SOURCE,
      answer: { dir: "unknown", why: c.why.why },
    };
  }
  const kind: ValueKind = c.diff.kind;
  const provisional = c.later.knowing.provisional || c.earlier.knowing.provisional;
  return {
    key,
    value: kind === "unknown" ? { kind, v: null, unit: "℃", why: "undetermined" } : { kind, v: c.diff.d, unit: "℃" },
    marks: { ...forecast, ...(provisional ? { provisional: true as const } : {}) },
    conds: {
      // 見せる桁の両側の値（N9 の pairA・pairB と同じ置き場所）。差はこの 2 つの差ではなく、丸める前の差を丸めたもの（構想書 4 章）。
      pairA: roundJma(c.later.knowing.v, c.diff.digits),
      pairB: roundJma(c.earlier.knowing.v, c.diff.digits),
      near: { later: sideOf(c.later), earlier: sideOf(c.earlier), readAt: c.later.basis.readAt },
    },
    guarantee,
    source: SOURCE,
    // 向きは見せる差から（N9・MK-11：出す数と向きを食い違わせない）。
    answer: { dir: directionOf(shownDiff(c.later, c.earlier)), ...(kind === "unknown" ? { why: "両側とも幅がある" } : {}) },
  };
}
