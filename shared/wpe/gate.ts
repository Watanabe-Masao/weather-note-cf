// 公開の入口と用途の制御（WPE M1a PR 5、設計 第3版 5章、設計審査 MD-06・09・10・14・15、中間審査 MI-13・14、反証 T18〜T20、2026-12-06）。
//
// 解析の資産を、利用者に結果を出す経路（公開：Worker の API・将来の MCP・名前での実行）から使うときは、ここを通す。
// 研究と内部の試験からの実行は、別の経路として残す（channel: "internal"。断らないが、検証状態は実際の条件で下げる）。
// 画面（src）は今、段 1 の公開した演算を直接 import している。それが公開したものだけかは、試験（assets.test.ts の届く範囲）が見張る。
//   画面からこの入口を呼ぶには、台帳（assets.ts）が段 2 のコードまで import しないよう分ける必要がある（M3a で画面につなぐときに）。
//
// 答えは、気象の3値（成立・不成立・不明）の外側に置く（MD-06・M1A-06：使えないことを「不成立」にしない）：
//   - refused（断る）：許していないデータの用途・主張の用途、公開の経路で未公開の資産（とその依存）、研究済みの資産を確かめた範囲の外で公開に使う。
//   - ok：使ってよい。effective は、実際の条件での検証状態（確かめた範囲の外・研究で選んだ閾値と違う値なら provisional に下げる）。
//   - 登録に無い資産：呼ぶ側の誤りとして投げる。
import { type Asset, type AssetMeta, assetsOf, type ClaimUse, type DataUse, depsClosure, type Verification } from "./assets";
import { opName, run } from "./op";
import { OPS } from "./registry";
import type { Outcome, Series } from "./types";
import { sourceOf } from "./vars";

export interface UseRequest {
  /** public：利用者に出す（Worker・MCP・名前での実行）。internal：研究・内部の試験。 */
  channel: "public" | "internal";
  dataUse: DataUse;
  claimUse: ClaimUse;
  /** 入力の地点（ブロック番号）と取得の仕様（vars.ts の SOURCES の id）。研究済みの資産の確かめた範囲と照らす。 */
  where?: string;
  source?: string;
  /** 実際に使うパラメータ（研究で選んだ閾値と照らす）。 */
  params?: Readonly<Record<string, number>>;
}

export type UseRefusal = "data-use" | "claim-use" | "unpublished" | "unpublished-dependency" | "out-of-scope";

export type UseAnswer =
  | { ok: true; asset: string; verification: Verification; effective: Verification; notes: string[] }
  | { ok: false; asset: string; refused: UseRefusal; why: string };

const ASSETS = (): Asset[] => assetsOf();

/** 研究済みの資産が、確かめた範囲（地点・取得の仕様とその版）の中で使われるか。範囲が無い資産は true。 */
function inScope(m: AssetMeta, req: UseRequest): { ok: boolean; why?: string } {
  if (!m.scope) return { ok: true };
  if (req.where === undefined || !m.scope.where.includes(req.where)) return { ok: false, why: `地点 ${req.where ?? "（無し）"} は確かめた範囲（${m.scope.where.join("・")}）の外` };
  if (req.source !== m.scope.source) return { ok: false, why: `取得の仕様 ${req.source ?? "（無し）"} は確かめた範囲（${m.scope.source}）の外` };
  const spec = sourceOf(m.scope.source)?.spec;
  if (spec !== m.scope.spec) return { ok: false, why: `取得の仕様 ${m.scope.source} の版が、確かめた版（${m.scope.spec}）から変わった（今 ${spec}）` };
  return { ok: true };
}

/** 研究で選んだ閾値と、実際の値が同じか（渡さなかった値は登録の値＝研究の値とみなす）。 */
function sameParams(m: AssetMeta, req: UseRequest): { ok: boolean; why?: string } {
  for (const [k, v] of Object.entries(m.researchParams ?? {})) {
    const got = req.params?.[k];
    if (got !== undefined && got !== v) return { ok: false, why: `${k}=${got} は研究で選んだ値（${v}）と違う` };
  }
  return { ok: true };
}

/** 資産をこの用途で使ってよいか。登録に無い資産は投げる。 */
export function checkUse(asset: string, req: UseRequest, list: readonly Asset[] = ASSETS()): UseAnswer {
  const a = list.find((x) => x.name === asset);
  if (!a?.meta) throw new Error(`登録に無い資産：${asset}`);
  const m = a.meta;
  if (req.channel !== "public" && req.channel !== "internal") throw new Error(`経路が分からない：${String(req.channel)}`);
  if (!m.dataUses.includes(req.dataUse)) return { ok: false, asset, refused: "data-use", why: `データの用途 ${req.dataUse} は許していない（${m.dataUses.join("・")}）` };
  if (!m.claimUses.includes(req.claimUse)) return { ok: false, asset, refused: "claim-use", why: `主張の用途 ${req.claimUse} は許していない（${m.claimUses.join("・")}）` };
  const scope = inScope(m, req);
  const params = sameParams(m, req);
  if (req.channel === "public") {
    if (!m.published) return { ok: false, asset, refused: "unpublished", why: "公開の承認が無い" };
    const hidden = depsClosure(list, asset).filter((d) => !list.find((x) => x.name === d)?.meta?.published);
    if (hidden.length) return { ok: false, asset, refused: "unpublished-dependency", why: `公開していない資産を使う（${hidden.join("・")}）` };
    if (m.verification === "validated" && !scope.ok) return { ok: false, asset, refused: "out-of-scope", why: scope.why! };
  }
  const notes = [scope.why, params.why].filter((x): x is string => !!x);
  const effective: Verification = m.verification === "validated" && (!scope.ok || !params.ok) ? "provisional" : m.verification;
  return { ok: true, asset, verification: m.verification, effective, notes };
}

/** 名前で演算を実行する公開の入口：用途・公開・依存を確かめてから走らせる。断ったら結果を返さない（気象の答えにしない）。 */
export function runPublic(name: string, s: Series, req: Omit<UseRequest, "channel" | "where" | "source" | "params">, over: Record<string, number> = {}): { answer: UseAnswer; result?: Outcome } {
  const op = OPS.find((o) => opName(o) === name);
  if (!op) throw new Error(`登録に無い演算：${name}`);
  const answer = checkUse(name, { ...req, channel: "public", where: s.where, source: s.source, params: { ...Object.fromEntries(Object.entries(op.params).map(([k, p]) => [k, p.value])), ...over } });
  if (!answer.ok) return { answer };
  return { answer, result: run(op, s, over) };
}
