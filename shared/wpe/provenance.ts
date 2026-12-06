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
 * - reproducible：当時の入力と条件で計算し直せる。入力の実体が手元にある（固定の fixture、版と実体を保存した研究のデータ）。
 * - traceable：入力の識別と計算の根拠をたどれる。再現は保証しない（本番の日々のデータ。古い版の実体は残らない）。
 * - not-reproducible：再現に要る物が無い・使えないと確かめた（理由つき）。追跡の情報は残す。
 * 指紋があるだけでは reproducible にしない（指紋はデータが同じかを確かめる物で、失われたデータは戻せない）。
 */
export type Reproducibility =
  | { kind: "reproducible"; basis: "fixture" | "saved-research"; ref: string }
  | { kind: "traceable" }
  | { kind: "not-reproducible"; why: string };

/** 入力の出どころ（呼ぶ側が言う）。 */
export type InputOrigin =
  | { kind: "fixture"; ref: string }
  /**
   * 保存した研究のデータ（中間審査 MI-11：呼ぶ側の申告だけにしない）。保存を確かめた側が、保存した入力の指紋（入力の名前 → 全体の指紋）と
   * コードの版（コミット）を根拠として渡す。今の入力の指紋と1つでも違えば、再現できるとは言わない。
   */
  | { kind: "saved-research"; ref: string; saved: boolean; commit?: string; digests?: Readonly<Record<string, string>>; why?: string }
  | { kind: "production" }
  | { kind: "lost"; why: string };

export function reproducibilityOf(o: InputOrigin, inputs?: readonly Pick<InputRef, "name" | "digest">[]): Reproducibility {
  switch (o.kind) {
    case "fixture":
      return { kind: "reproducible", basis: "fixture", ref: o.ref };
    case "saved-research": {
      if (!o.saved) return { kind: "not-reproducible", why: o.why ?? `研究のデータの実体が保存されていない（${o.ref}）` };
      if (!o.commit) return { kind: "not-reproducible", why: `コードの版（コミット）が分からない（${o.ref}）` };
      if (!o.digests || !inputs?.length) return { kind: "not-reproducible", why: `保存した入力の指紋が無く、今の入力と同じか確かめられない（${o.ref}）` };
      const differ = inputs.filter((i) => o.digests![i.name] !== i.digest.digest).map((i) => i.name);
      if (differ.length) return { kind: "not-reproducible", why: `保存した入力と、今の入力の指紋が違う（${differ.join("・")}）` };
      return { kind: "reproducible", basis: "saved-research", ref: `${o.ref}@${o.commit}` };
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
    ...(s.asOf ? { asOf: { ...s.asOf } } : {}),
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
    reproducibility: reproducibilityOf(origin, refs),
  };
}

/** 演算を走らせ、結果の外側に由来を付ける（結果は run と同じ）。 */
export function runTraced<P extends string>(op: Op<P>, s: Series, origin: InputOrigin, over: Partial<Record<P, number>> = {}, fetched?: FetchState[]): Traced<Outcome> {
  const result = run(op, s, over);
  const params = Object.fromEntries(Object.entries(op.params).map(([k, v]) => [k, (over as Record<string, number>)[k] ?? (v as { value: number }).value]));
  return { result, provenance: provenanceOf(opName(op as Op<string>), params, { series: s }, origin, fetched ? { series: fetched } : {}) };
}
