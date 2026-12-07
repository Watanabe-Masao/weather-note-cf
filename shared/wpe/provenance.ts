// 解析の由来と再現の区分（WPE M1a PR 2、設計 第3版 6章、設計審査 MD-11〜13・MD-18、2026-12-06）。
// 結果（Outcome・CombinedOutcome）は変えず、その外側に由来を足す：{ result, provenance }。
//   - 今の演算の結果の JSON（golden）を弱めないため（MD-18：計算の値の golden と、出力の契約を分けて確かめる）。
//   - 不成立・不明・データ不足のときも、何を使って判断したかが残る（MD-13）。
// 入力の根拠（観測の点ごと）は今の Evidence が持つ。解析の根拠（資産の名前と版・実際のパラメータ・入力ごとの取得の仕様と指紋・再現の区分）は、
//   ここに1回だけ持つ（点ごとに繰り返さない）。
// 入力の版：正本管理には値ごとの版の識別子が無い（12/6 確かめた）。取得の状態（取得の時刻・確定・速報）と、入力の指紋（shared/wpe/digest.ts）で
//   「何で計算したか」と「あとで変わったか（どの日か）」までをたどる（12/6 渡辺さん「A」）。古い値は残らない。
import { type InputDigest, inputDigest } from "./digest";
import { type Op, opName, run } from "./op";
import { OP_REFS } from "./opRefs";
import { OPS } from "./registry";
import type { Outcome, Series } from "./types";
import { sourceOf } from "./vars";

/** 出力の契約の版（由来の形を変えたら上げる）。計算の値の版（演算の版）とは別。 */
export const PROVENANCE_CONTRACT = 2;

/** 取得の状態（呼ぶ側が、正本管理の応答から渡す）。 */
export interface FetchState {
  /** 気象庁の1日（YYYY-MM-DD）か月（YYYY-MM）。 */
  period: string;
  fetchedAt?: string;
  /** その日・月の値がもう変わらない（気象庁の確定）。 */
  fixed?: boolean;
  /** 速報の値を含む。 */
  provisional?: boolean;
}

/** 入力1つの由来。 */
export interface InputRef {
  /** 材料の名前（演算は "series"、組み合わせは "rain"・"temp" …）。 */
  name: string;
  var: string;
  source?: { id: string; spec: number };
  where?: string;
  origin?: Series["origin"];
  frame?: Series["frame"];
  asOf?: Series["asOf"];
  digest: InputDigest;
  fetched?: FetchState[];
}

/**
 * 再現の区分（設計審査 MD-11・12）。
 * - reproducible：当時の入力と条件で計算し直せる。確かめる側（research/wpe-common/verify.ts）が保存物の実体を読んで作った証拠があり、
 *     その入力の指紋が今の入力と同じとき（固定の fixture も、保存した研究のデータも、同じ道を通す。完了審査 MC-04・MF-01）。
 * - traceable：入力の識別と計算の根拠をたどれる。再現は保証しない（本番の日々のデータ。古い版の実体は残らない）。
 * - not-reproducible：再現に要る物が無い・使えないと確かめた（理由つき）。追跡の情報は残す。
 *     「どんな方法でも再現できない」ではなく、「今回の証拠では再現を保証できない」の意味（12/7 M1a 補修 7 の確認）。
 * 指紋があるだけ・「保存した」と言うだけでは reproducible にしない。
 */
export type Reproducibility =
  | { kind: "reproducible"; basis: "fixture" | "saved-research"; ref: string }
  | { kind: "traceable" }
  | { kind: "not-reproducible"; why: string };

/**
 * 再現の証拠（完了審査 MC-04・MF-01）。作れるのは確かめる側（research/wpe-common/verify.ts）だけ：
 *   ここで作った物を、この中の見えない一覧に入れ、reproducibilityOf は一覧に無い物（呼ぶ側が同じ形で書いた物）を証拠としない。
 *   issueEvidence を import してよいのは verify.ts だけ（試験 test/wpe/provenance.test.ts が見張る）。
 */
export interface ReproEvidence {
  basis: "fixture" | "saved-research";
  /** 保存物のパス（リポジトリの相対）。 */
  ref: string;
  /** 保存物のファイルの SHA-256。 */
  sha256: string;
  /** 確かめたときに、リポジトリにあると確かめたコードの版（コミット）。 */
  commit: string;
  /** 保存物から読んだ入力の名前 → 全体の指紋。 */
  digests: Readonly<Record<string, string>>;
  /** 計算に使う資産（演算・パターン・組み合わせ・基準）の名前と版。今の台帳にあり、構成資産・参照値も全部書いてあると確かめた。 */
  assets: readonly string[];
  /** 演算の名前 → 指紋。記録と今の実行コードが同じと確かめた（限定の確認 MR-02）。 */
  prints: Readonly<Record<string, string>>;
  /** 保存物から読んだ計算の条件（実際のパラメータ）。 */
  params: Readonly<Record<string, number>>;
}
const ISSUED = new WeakSet<object>();
/** 証拠を作る（確かめる側だけが呼ぶ）。中身は凍らせる（あとで書き換えられないように）。 */
export function issueEvidence(e: ReproEvidence): ReproEvidence {
  const frozen = Object.freeze({ ...e, digests: Object.freeze({ ...e.digests }), assets: Object.freeze([...e.assets]), prints: Object.freeze({ ...e.prints }), params: Object.freeze({ ...e.params }) });
  ISSUED.add(frozen);
  return frozen;
}

/** 入力の出どころ（呼ぶ側が言う）。再現できると言えるのは、確かめる側の証拠がある verified だけ。 */
export type InputOrigin = { kind: "verified"; evidence: ReproEvidence } | { kind: "production" } | { kind: "lost"; why: string };

/** 資産の既定のパラメータ（演算は登録の値）。演算でなければ空（呼ぶ側が全部の値を渡す）。 */
function defaultParams(asset: string): Record<string, number> {
  const op = OPS.find((o) => opName(o) === asset);
  return op ? Object.fromEntries(Object.entries(op.params).map(([k, v]) => [k, (v as { value: number }).value])) : {};
}

/** 実効のパラメータ（既定に、書いてある値を重ねる）。{} と既定の値を全部書いたものは同じ条件（最終確認 最終-01）。 */
export function effectiveParams(asset: string, params: Readonly<Record<string, number>>): Record<string, number> {
  return { ...defaultParams(asset), ...params };
}

/** 実効のパラメータの違い（名前の並び）。片方にしか無い名前も違いとする。 */
function paramsDiffer(asset: string, a: Readonly<Record<string, number>>, b: Readonly<Record<string, number>>): string[] {
  const ea = effectiveParams(asset, a);
  const eb = effectiveParams(asset, b);
  return [...new Set([...Object.keys(ea), ...Object.keys(eb)])].filter((k) => !Object.is(ea[k], eb[k])).sort();
}

/**
 * 再現の区分を決める。components：この実行で使った構成資産（演算・パターン・参照値）。証拠が確かめていない物が1つでもあれば、
 * 入力と計算の根拠はたどれるが、当時と同じ条件での再現は言えないので traceable（限定の確認 MR-02）。
 */
export function reproducibilityOf(
  o: InputOrigin,
  inputs?: readonly Pick<InputRef, "name" | "digest">[],
  asset?: string,
  components?: readonly Pick<ComponentRef, "asset">[],
  params?: Readonly<Record<string, number>>,
): Reproducibility {
  switch (o.kind) {
    case "verified": {
      const e = o.evidence;
      if (!e || !ISSUED.has(e)) return { kind: "not-reproducible", why: "確かめる側（research/wpe-common/verify.ts）の証拠ではない" };
      if (!inputs?.length) return { kind: "not-reproducible", why: `入力が無く、保存物（${e.ref}）と同じか確かめられない` };
      const differ = inputs.filter((i) => e.digests[i.name] !== i.digest.digest).map((i) => i.name);
      if (differ.length) return { kind: "not-reproducible", why: `保存物（${e.ref}）の入力と、今の入力の指紋が違う（${differ.join("・")}）` };
      if (asset && !e.assets.includes(asset)) return { kind: "not-reproducible", why: `証拠は ${asset} を確かめていない（${e.assets.join("・")}）` };
      if (components?.some((c) => !e.assets.includes(c.asset))) return { kind: "traceable" };
      // 実際に使った条件が、保存物の条件と同じか（最終確認 最終-01）。既定を補ってから比べる（{} と { win: 1, x: 2 } は同じ）。
      if (asset) {
        const differ = paramsDiffer(asset, e.params, params ?? {});
        if (differ.length) return { kind: "not-reproducible", why: `保存物（${e.ref}）の条件と、実際に使った条件が違う（${differ.join("・")}）` };
      }
      return { kind: "reproducible", basis: e.basis, ref: `${e.ref}@${e.commit}` };
    }
    case "production":
      return { kind: "traceable" };
    case "lost":
      return { kind: "not-reproducible", why: o.why };
  }
}

/** 使った構成資産（演算・研究済みのパターン・参照値）と、その時の条件（中間審査 MI-12）。台帳が変わっても、当時の名前と版が残る。 */
export interface ComponentRef {
  asset: string;
  kind: "op" | "pattern" | "reference";
  /** その構成資産に実際に効いた値（研究で選んだ閾値など）。 */
  params?: Record<string, number>;
}

/** 解析の由来（結果の外側に1回だけ）。契約 2（M1a PR 4）：components を足した。 */
export interface Provenance {
  contract: number;
  /** 資産の名前（id@版）。台帳は shared/wpe/assets.ts。 */
  asset: string;
  /** 使った構成資産（演算・パターン・参照値）。演算だけの解析では無い。 */
  components?: ComponentRef[];
  /** 実際に使ったパラメータ（登録の値に呼ぶ側の上書きを重ねたもの）。研究で選んだ値と同じかは、公開の入口が確かめる（PR 5）。 */
  params: Record<string, number>;
  inputs: InputRef[];
  reproducibility: Reproducibility;
}

export interface Traced<T> {
  result: T;
  provenance: Provenance;
}

/** 入力1つの由来を作る。 */
export function inputRef(name: string, s: Series, fetched?: FetchState[]): InputRef {
  const src = s.source ? sourceOf(s.source) : undefined;
  return {
    name,
    var: s.var,
    ...(src ? { source: { id: src.id, spec: src.spec } } : {}),
    ...(s.where !== undefined ? { where: s.where } : {}),
    ...(s.origin !== undefined ? { origin: s.origin } : {}),
    ...(s.frame ? { frame: { ...s.frame } } : {}),
    ...(s.asOf ? { asOf: { ...s.asOf, ...(s.asOf.receipts ? { receipts: [...s.asOf.receipts] } : {}) } } : {}),
    digest: inputDigest(s),
    ...(fetched?.length ? { fetched: fetched.map((f) => ({ ...f })) } : {}),
  };
}

/** 由来を付ける（演算・パターン・組み合わせで共通）。 */
export function provenanceOf(asset: string, params: Record<string, number>, inputs: Record<string, Series>, origin: InputOrigin, fetched: Record<string, FetchState[]> = {}, components?: ComponentRef[]): Provenance {
  const refs = Object.entries(inputs).map(([name, s]) => inputRef(name, s, fetched[name]));
  return {
    contract: PROVENANCE_CONTRACT,
    asset,
    ...(components?.length ? { components: components.map((c) => ({ ...c, ...(c.params ? { params: { ...c.params } } : {}) })) } : {}),
    params: { ...params },
    inputs: refs,
    reproducibility: reproducibilityOf(origin, refs, asset, components, params),
  };
}

/** 演算を走らせ、結果の外側に由来を付ける（結果は run と同じ）。 */
export function runTraced<P extends string>(op: Op<P>, s: Series, origin: InputOrigin, over: Partial<Record<P, number>> = {}, fetched?: FetchState[]): Traced<Outcome> {
  const result = run(op, s, over);
  const params = Object.fromEntries(Object.entries(op.params).map(([k, v]) => [k, (over as Record<string, number>)[k] ?? (v as { value: number }).value]));
  const name = opName(op as Op<string>);
  // 演算が使う基準（MC-05）：名前と版を由来に残す（台帳が変わっても、当時の基準が分かる）
  const refs = (OP_REFS[name] ?? []).map((r): ComponentRef => ({ asset: r, kind: "reference" }));
  return { result, provenance: provenanceOf(name, params, { series: s }, origin, fetched ? { series: fetched } : {}, refs) };
}
