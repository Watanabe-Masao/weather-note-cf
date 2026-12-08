// 公開の入口と用途の制御（WPE M1a PR 5、設計 第3版 5章、設計審査 MD-06・09・10・14・15、中間審査 MI-13・14、反証 T18〜T20、2026-12-06）。
// 完了審査の補修 1（12/6、MC-02・03、MF-02・03・06・07・10、渡辺さんの条件）：保証は、呼ぶ側の言葉ではなく、確かめられる事実から導く。
//   - データの用途は、入力の系列から導く（観測・予報・推定の別、対象の期間の終わりと取得の時刻）。呼ぶ側の指定は、それと照らす入口でしかない。
//   - 地点・取得の仕様も、入力の系列から読む（呼ぶ側が言わない）。
//   - 段 2・3 の演算は、公開の印に関係なく、直接は公開しない。依存は「公開」か「承認した資産の中でだけ使ってよい（componentOf）」のどちらか。
//   - 研究の状態が failed・on-hold・superseded の資産は、公開の経路で使わない。
//
// 解析の資産を、利用者に結果を出す経路（公開：Worker の API・将来の MCP・名前での実行）から使うときは、ここを通す。
// 研究と内部の試験からの実行（channel: "internal"）は、公開の承認・段・状態では断らない。
//   ただし、データの用途（入力の事実）と、主張の用途は、経路によらず確かめて断る。検証状態は実際の条件（範囲・値）で下げる。
// 画面（src）は今、段 1 の公開した演算を直接 import している。それが公開したものだけかは、試験（assets.test.ts の届く範囲）が見張る。
//   画面からこの入口を呼ぶには、台帳（assets.ts）が段 2 のコードまで import しないよう分ける必要がある（M3a で画面につなぐときに）。
//
// 答えは、気象の3値（成立・不成立・不明）の外側に置く（MD-06・M1A-06：使えないことを「不成立」にしない）：
//   - refused（断る）：入力から導いた用途と合わない・許していない用途、公開の経路で未公開・段 2 以上・使わない状態の資産、
//     公開していない依存、研究済みの資産（依存を含む）を確かめた範囲の外で公開に使う。
//   - ok：使ってよい。effective は、実際の条件での検証状態（確かめた範囲の外・研究で選んだ閾値と違う値なら provisional に下げる）。
//   - 登録に無い資産・入力の無い呼び出し・知らない経路：呼ぶ側の誤りとして投げる。
import { type Asset, type AssetMeta, assetsOf, type ClaimUse, type DataUse, depsClosure, type Verification } from "./assets";
import { isoOf, MS_H, strictMsOf } from "./grid";
import { opName, run } from "./op";
import { OPS } from "./registry";
import type { Outcome, Series } from "./types";

import { sourceOf } from "./vars";

/** 出どころとして知っているもの（shared/wpe/types.ts の Series.origin）。これ以外は断る。 */
const KNOWN_ORIGINS: ReadonlySet<string> = new Set(["obs", "fc", "est"]);

export interface UseRequest {
  /** public：利用者に出す（Worker・MCP・名前での実行）。internal：研究・内部の試験。 */
  channel: "public" | "internal";
  /** 呼ぶ側の言う用途。入力から導いた用途（dataUseOf）と違えば断る。 */
  dataUse: DataUse;
  claimUse: ClaimUse;
  /** 入力の系列（1つ以上）。用途・地点・取得の仕様は、ここから読む。 */
  inputs: readonly Series[];
  /** 取得の時刻（日本時間の ISO。正本管理の応答の fetchedAt）。実行の時刻と、系列の asOf.cutoff と合わせ、いちばん早いものを使う。 */
  fetchedAt?: string;
  /** 実行の時刻（日本時間の ISO）。試験のため。書かなければ今。 */
  now?: string;
  /** 実際に使うパラメータ（研究で選んだ閾値と照らす）。 */
  params?: Readonly<Record<string, number>>;
  /**
   * 構成資産（依存）に実際に効いた値（資産の名前 → 値。組み合わせが借りる研究済みのパターンの閾値など）。
   * 研究で選んだ値を持つ依存は、ここと照らす（M1a 完了審査 MF-06 の残り、M3a で閉じる）。公開の経路で書いていなければ断る（既定で通さない）。
   */
  componentParams?: Readonly<Record<string, Readonly<Record<string, number>>>>;
}

export type UseRefusal = "data-use" | "frame" | "claim-use" | "unpublished" | "stage" | "status" | "unpublished-dependency" | "out-of-scope" | "component-params" | "unknown-meaning";

export type UseAnswer =
  | { ok: true; asset: string; verification: Verification; effective: Verification; notes: string[] }
  | { ok: false; asset: string; refused: UseRefusal; why: string };

const ASSETS = (): Asset[] => assetsOf();
/** 公開の経路で使わない研究の状態（MF-07）。 */
export const NOT_PUBLIC: readonly Verification[] = ["failed", "on-hold", "superseded"];

/** 今の日本時間（ISO、分まで）。 */
export const jstNow = (): string => isoOf(Date.now() + 9 * MS_H);

/** 系列の対象の期間の終わり（ms、日本時間を UTC として数えた値）。frame が無ければ、点の時刻（日は翌日の 0 時、時刻はその時刻＝区間の終わり）のいちばん遅いもの。 */
function endOf(s: Series): number | null {
  if (s.frame) return strictMsOf(s.frame.to);
  let end: number | null = null;
  for (const p of s.points) {
    const e = /^\d{4}-\d{2}-\d{2}$/.test(p.t) ? strictMsOf(`${p.t}T00:00`) + 24 * MS_H : strictMsOf(p.t);
    if (end === null || e > end) end = e;
  }
  return end;
}

/**
 * 入力の系列から、データの用途を導く（渡辺さんの条件・MC-02・MF-02）。導けなければ理由。
 * - 予報（fc）だけ → forecast。観測（obs）だけ → 対象の期間が取得の時刻までに終わっていれば past-observed、終わっていなければ today-partial。
 * - 推定（est）・出どころ不明（origin が無い）・観測と予報の混ざり・期間の分からない系列は、どの用途にもしない。
 * 取得の時刻は、呼ぶ側の fetchedAt・系列の asOf.cutoff・実行の時刻のうち、いちばん早いもの（遅い時刻を言われても、確定日に広げない）。
 */
export function dataUseOf(inputs: readonly Series[], fetchedAt?: string, now: string = jstNow()): { use: DataUse } | { why: string } {
  if (!inputs.length) return { why: "入力の系列が無い" };
  // 出どころは知っている3つ（obs・fc・est）を列挙して判定し、それ以外は断る（12/7 M1a 限定の確認 MR-03：型だけに頼ると、
  // 知らない文字が過去の観測として通った）。既定で通さない。
  const unknown = inputs.filter((s) => !KNOWN_ORIGINS.has(s.origin as string));
  if (unknown.length) return { why: `出どころ（観測・予報・推定）の分からない系列がある（${unknown.map((s) => `${s.var}：${String(s.origin ?? "無し")}`).join("・")}）` };
  const origins = new Set(inputs.map((s) => s.origin as string));
  if (origins.has("est")) return { why: `推定の系列がある（${inputs.filter((s) => s.origin === "est").map((s) => s.var).join("・")}）` };
  if (origins.size > 1) return { why: "観測と予報の系列が混ざっている" };
  if (origins.has("fc")) return { use: "forecast" };
  const times = [now, fetchedAt, ...inputs.map((s) => s.asOf?.cutoff)].filter((x): x is string => !!x).map(strictMsOf);
  const at = Math.min(...times);
  // 観測の点は、取得の時刻（fetchedAt・cutoff・実行の時刻のいちばん早いもの）より後であってはいけない（MR-03：
  // 取得のあとの時刻の観測値が混ざっていても today-partial として通っていた）。
  //   時刻の点：値の時刻（区間の終わり）が取得の時刻以下。日の点：その日が取得の時刻までに始まっている（今日の途中の日は可）。
  for (const s of inputs) {
    for (const p of s.points) {
      const day = /^\d{4}-\d{2}-\d{2}$/.test(p.t);
      const t = strictMsOf(day ? `${p.t}T00:00` : p.t);
      if (day ? t >= at : t > at) return { why: `${s.var}：観測の点 ${p.t} が取得の時刻（${isoOf(at)}）より後` };
    }
  }
  let latest = -Infinity;
  for (const s of inputs) {
    const e = endOf(s);
    if (e === null) return { why: `対象の期間が分からない系列がある（${s.var}：frame も点も無い）` };
    latest = Math.max(latest, e);
  }
  return { use: latest <= at ? "past-observed" : "today-partial" };
}

/**
 * 系列の点が、言った対象の期間（frame：[from, to)）の中にあるか（12/6 22:16 渡辺さん：期間の終わりだけを早く書くと、
 * 期間の外の点が残ったまま「過去の観測」と判定され、計算にも入っていた）。中に無い点があれば、最初のその点のわけを返す。
 *   - 時刻の点：値の時刻は区間の終わり（vars.ts の stamp: end。12時の降水量は 11〜12時）なので、from < t ≦ to が中。
 *     to ちょうどの点（期間の最後の1時間）は中、from ちょうどの点（前の時間の値）は外。
 *   - 日の点（YYYY-MM-DD）：その日の 0時〜翌日 0時が、期間の中に収まれば中。
 * frame の無い系列は、点そのものが期間なので確かめない。
 */
export function frameProblem(s: Series): string | null {
  if (!s.frame) return null;
  const from = strictMsOf(s.frame.from);
  const to = strictMsOf(s.frame.to);
  if (!(from < to)) return `${s.var}：対象の期間の始まり（${s.frame.from}）が終わり（${s.frame.to}）より前でない`;
  for (const p of s.points) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(p.t)) {
      const d0 = strictMsOf(`${p.t}T00:00`);
      if (d0 < from || d0 + 24 * MS_H > to) return `${s.var}：日 ${p.t} は対象の期間（${s.frame.from}〜${s.frame.to}）の外`;
    } else {
      const t = strictMsOf(p.t);
      if (t <= from || t > to) return `${s.var}：点 ${p.t} は対象の期間（${s.frame.from}〜${s.frame.to}、値の時刻は区間の終わり）の外`;
    }
  }
  return null;
}

/** 資産を、確かめた範囲（地点・取得の仕様とその版）の中で使うか。地点と取得の仕様は入力の系列から読む。範囲が無い資産は true。 */
function inScope(name: string, m: AssetMeta, inputs: readonly Series[]): { ok: boolean; why?: string } {
  if (!m.scope) return { ok: true };
  for (const s of inputs) {
    if (s.where === undefined || !m.scope.where.includes(s.where)) return { ok: false, why: `${name}：地点 ${s.where ?? "（無し）"} は確かめた範囲（${m.scope.where.join("・")}）の外` };
    if (s.source !== m.scope.source) return { ok: false, why: `${name}：取得の仕様 ${s.source ?? "（無し）"} は確かめた範囲（${m.scope.source}）の外` };
  }
  const spec = sourceOf(m.scope.source)?.spec;
  if (spec !== m.scope.spec) return { ok: false, why: `${name}：取得の仕様 ${m.scope.source} の版が、確かめた版（${m.scope.spec}）から変わった（今 ${spec}）` };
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

/**
 * 依存の研究済みの値と、構成資産に実際に効いた値が同じか（MF-06）。
 * missing：研究で選んだ値を持つのに、実際の値を書いていない依存（値の名前が1つでも無い・有限の数でないものも）。differ：値が分かっていて、違う依存（理由つき）。
 */
function componentParamsOf(deps: readonly { name: string; a?: Asset }[], req: UseRequest): { missing: string[]; differ: string[] } {
  const missing: string[] = [];
  const differ: string[] = [];
  for (const d of deps) {
    const rp = d.a?.meta?.researchParams;
    if (!rp || !Object.keys(rp).length) continue;
    const got = req.componentParams?.[d.name];
    // 研究で選んだ値の名前が、どれも有限の数で書いてあること。1つでも無い・数でないなら「分からない」（違う、とは別：M3a 第1回実装審査 R01）
    const unknown = Object.keys(rp).filter((k) => typeof got?.[k] !== "number" || !Number.isFinite(got[k]));
    if (!got || unknown.length) {
      missing.push(got ? `${d.name}（${unknown.join("・")}）` : d.name);
      continue;
    }
    for (const [k, v] of Object.entries(rp)) if (!Object.is(got[k], v)) differ.push(`${d.name} の ${k}=${got[k]} は研究で選んだ値（${v}）と違う`);
  }
  return { missing, differ };
}

/** 資産をこの用途で使ってよいか。登録に無い資産・入力の無い呼び出しは投げる。 */
export function checkUse(asset: string, req: UseRequest, list: readonly Asset[] = ASSETS()): UseAnswer {
  const a = list.find((x) => x.name === asset);
  if (!a?.meta) throw new Error(`登録に無い資産：${asset}`);
  const m = a.meta;
  if (req.channel !== "public" && req.channel !== "internal") throw new Error(`経路が分からない：${String(req.channel)}`);
  if (!req.inputs?.length) throw new Error(`${asset}：入力の系列が無い（用途は入力から確かめる）`);
  // 言った期間と、実際に計算する点が同じか（計算の前に。経路によらない）
  for (const s of req.inputs) {
    const why = frameProblem(s);
    if (why) return { ok: false, asset, refused: "frame", why };
  }
  const derived = dataUseOf(req.inputs, req.fetchedAt, req.now);
  if ("why" in derived) return { ok: false, asset, refused: "data-use", why: derived.why };
  if (derived.use !== req.dataUse) return { ok: false, asset, refused: "data-use", why: `入力は ${derived.use}（言われた用途は ${req.dataUse}）` };
  if (!m.dataUses.includes(derived.use)) return { ok: false, asset, refused: "data-use", why: `データの用途 ${derived.use} は許していない（${m.dataUses.join("・")}）` };
  if (!m.claimUses.includes(req.claimUse)) return { ok: false, asset, refused: "claim-use", why: `主張の用途 ${req.claimUse} は許していない（${m.claimUses.join("・")}）` };
  // 自分と依存の、確かめた範囲（MF-06：依存の資産の範囲も照らす）
  const deps = depsClosure(list, asset).map((d) => ({ name: d, a: list.find((x) => x.name === d) }));
  const scopes = [{ name: asset, m }, ...deps.flatMap((d) => (d.a?.meta ? [{ name: d.name, m: d.a.meta }] : []))].map((x) => ({ ...x, r: inScope(x.name, x.m, req.inputs) }));
  const params = sameParams(m, req);
  const comp = componentParamsOf(deps, req);
  if (req.channel === "public") {
    if (a.kind === "op" && (a.stage ?? 1) > 1) return { ok: false, asset, refused: "stage", why: `段 ${a.stage} の演算は、直接は公開しない` };
    if (NOT_PUBLIC.includes(m.verification)) return { ok: false, asset, refused: "status", why: `研究の状態が ${m.verification}` };
    if (!m.published) return { ok: false, asset, refused: "unpublished", why: "公開の承認が無い" };
    // 依存の材料は「公開した段 1」か、「componentOf に書いた資産が、この実行で使う資産（自分か依存）の中にある」もの
    //   （材料の材料：temp.fallSharp → temp.change → ref.tempRiseNormal。依存はどれも同じ確かめを受けるので、輪の外へは広がらない）。
    const inRun = new Set([asset, ...deps.map((d) => d.name)]);
    const hidden = deps.filter((d) => !d.a?.meta || NOT_PUBLIC.includes(d.a.meta.verification) || !((d.a.meta.published && (d.a.kind !== "op" || (d.a.stage ?? 1) === 1)) || d.a.meta.componentOf?.some((c) => inRun.has(c)))).map((d) => d.name);
    if (hidden.length) return { ok: false, asset, refused: "unpublished-dependency", why: `公開していない資産を使う（${hidden.join("・")}）` };
    const out = scopes.find((x) => x.m.verification === "validated" && !x.r.ok);
    if (out) return { ok: false, asset, refused: "out-of-scope", why: out.r.why! };
    if (comp.missing.length) return { ok: false, asset, refused: "component-params", why: `研究で選んだ値を持つ構成資産の、実際の値が分からない（${comp.missing.join("・")}）` };
  }
  const notes = [...scopes.map((x) => x.r.why), params.why, ...comp.differ, ...comp.missing.map((n) => `${n} の実際の値は照らしていない`)].filter((x): x is string => !!x);
  const effective: Verification = m.verification === "validated" && (scopes.some((x) => !x.r.ok) || !params.ok || comp.differ.length > 0) ? "provisional" : m.verification;
  return { ok: true, asset, verification: m.verification, effective, notes };
}

/** 名前で演算を実行する公開の入口：用途（入力から）・公開・段・依存を確かめてから走らせる。断ったら結果を返さない（気象の答えにしない）。 */
export function runPublic(
  name: string,
  s: Series,
  req: Pick<UseRequest, "dataUse" | "claimUse" | "fetchedAt" | "now">,
  over: Record<string, number> = {},
): { answer: UseAnswer; result?: Outcome } {
  const op = OPS.find((o) => opName(o) === name);
  if (!op) throw new Error(`登録に無い演算：${name}`);
  const answer = checkUse(name, { ...req, channel: "public", inputs: [s], params: { ...Object.fromEntries(Object.entries(op.params).map(([k, p]) => [k, p.value])), ...over } });
  if (!answer.ok) return { answer };
  return { answer, result: run(op, s, over) };
}
