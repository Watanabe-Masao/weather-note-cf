// 再現の証拠を作る、確かめる側（WPE M1a 完了審査の補修 2、12/6、MC-04・MF-01。限定の確認の補修 4、12/7、MR-01・MR-02）。
// Node で動く（ファイルと git を読む）。
//
// 「再現できる」は、呼ぶ側の申告（保存した・コミットはこれ・こう読める）ではなく、ここが確かめた事実から作る：
//   1. 読み取りは、ここに登録した読み取り（READERS）だけ。呼ぶ側の関数は受け取らない（MR-01）。保存物の形ごとに1つ。
//   2. 保存物のファイルが実際にあり、SHA-256 が記録と同じ（記録は必須）。
//   3. コードの版（コミット）が、このリポジトリに実際にある（git cat-file）。
//   4. 計算に使う資産（演算・パターン・組み合わせ・基準）の名前と版が、今の台帳にある。資産が使う構成資産・参照値（依存をたどった全部）も、
//      すべて書いてある（MR-02）。
//   5. 記録した演算の指紋が、今の実行コードの指紋と同じ（MR-02）。コミットの文字だけでは、実行するコードが同じとは言えない。
//   6. 保存物の中身から、登録した読み取りで入力（と条件）を作り、その入力と条件で演算を実際に走らせられることを確かめる（最終確認 最終-02）。
//      入力の指紋と条件を証拠に入れる。今の入力・実際の条件と同じかは、由来を作るとき（reproducibilityOf）に照らす（条件は既定を補って比べる、最終-01）。
// 演算の指紋の記録（saved.json の prints）を書き直すのは、新しいコードで保存物の再現を確かめ直したときだけ（最終確認 5章①）。
//   上書きではなく「確かめ直した」記録として扱い、何を確かめたかを PR に書く（当初の記録は Git の履歴に残る）。
//   「古いコミットそのものを実行して確かめた」とは言わない（確かめるのは、記録した指紋 = 今の実行コード まで）。
// 固定の fixture も、保存した研究のデータも、同じ道を通す。証拠を作る issueEvidence は、ここからしか呼ばない（試験が見張る）。
// 登録した保存物の一覧は saved.json（何を・どの読み取りで・どのコードで確かめるか）。verifyRegistered はそこから読む。
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { assetsOf, depsClosure } from "../../shared/wpe/assets";
import { inputDigest } from "../../shared/wpe/digest";
import { opName, run } from "../../shared/wpe/op";
import { issueEvidence, type ReproEvidence } from "../../shared/wpe/provenance";
import { OPS } from "../../shared/wpe/registry";
import type { Series, Val } from "../../shared/wpe/types";
import { opPrints } from "./opPrints";

/** 保存物1つの記録（saved.json の1行）。読み取りは名前で指す（関数は渡さない）。 */
export interface SavedEntry {
  /** 一覧の中の名前。 */
  id: string;
  basis: ReproEvidence["basis"];
  /** 保存物のパス（リポジトリの相対）。 */
  file: string;
  /** 記録したファイルの SHA-256（必須）。 */
  sha256: string;
  /** 登録した読み取りの名前（READERS）。 */
  reader: string;
  /** 確かめたコードの版（main にあるコミット）。 */
  commit: string;
  /** 計算に使う資産の名前（id@版）。構成資産・参照値も全部。 */
  assets: readonly string[];
  /** 記録した演算の指紋（演算の名前 → 指紋。assets の演算は全部）。 */
  prints: Readonly<Record<string, string>>;
}

/** 読み取りの結果：入力の名前 → 系列と、計算の条件（実際のパラメータ）。 */
export interface Restored {
  inputs: Record<string, Series>;
  params: Record<string, number>;
}

const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === "object" && !Array.isArray(x);
const fail = (why: string): never => {
  throw new Error(why);
};

/** 系列の形を確かめる（保存物から読んだ物は、型を信じない）。 */
function seriesOf(x: unknown, name: string): Series {
  if (!isObj(x)) return fail(`${name}：系列ではない`);
  for (const k of ["var", "key", "unit", "grain"] as const) if (typeof x[k] !== "string") fail(`${name}：${k} が文字でない`);
  if (!Array.isArray(x.points) || !x.points.length) fail(`${name}：点が無い`);
  for (const p of x.points as unknown[]) {
    if (!isObj(p) || typeof p.t !== "string" || !isObj(p.val)) fail(`${name}：点の形が違う`);
    const val = (p as { val: Record<string, unknown> }).val;
    if ("v" in val ? typeof val.v !== "number" || !Number.isFinite(val.v) : typeof val.none !== "string") fail(`${name}：値の形が違う（${(p as { t: string }).t}）`);
  }
  if (x.frame !== undefined && (!isObj(x.frame) || typeof x.frame.from !== "string" || typeof x.frame.to !== "string")) fail(`${name}：期間の形が違う`);
  return x as unknown as Series;
}

/**
 * 登録した読み取り（MR-01）。保存物の形ごとに1つ。保存物の外のデータを混ぜない。足すときは、ここに書く（呼ぶ側からは足せない）。
 * - wpe-case@1：固定の fixture の事例（`test/wpe/saved/`）。資産・事例の名前・条件・入力の系列を、そのまま JSON で持つ。
 * - amedas-hourly-temp@1：アメダスの地点の時別の保存物（`research/wpe-prep/amedas_*.json`、キーは YYYYMMDDhhmmss、temp は [値, 品質]）。
 *     正時の気温だけを 1 時間の系列にする（研究で使った読み方と同じ）。地点はファイルの名前から。
 *     保存物に対象の期間（frame）の記録が無いので、時間で数える演算（temp.change など）は走らない。再現を実証するまで、
 *     このデータは一覧（saved.json）に載せず、本番と同じく traceable のまま（最終確認 最終-02 の B）。
 */
const READERS: Readonly<Record<string, (bytes: Buffer, file: string) => Restored>> = {
  "wpe-case@1": (bytes) => {
    const raw: unknown = JSON.parse(bytes.toString("utf8"));
    if (!isObj(raw) || raw.format !== "wpe-case@1") return fail("形の名前が wpe-case@1 でない");
    if (!isObj(raw.inputs) || !Object.keys(raw.inputs).length) return fail("入力が無い");
    const params = raw.params ?? {};
    if (!isObj(params) || Object.values(params).some((v) => typeof v !== "number" || !Number.isFinite(v))) return fail("条件の形が違う");
    const inputs = Object.fromEntries(Object.entries(raw.inputs).map(([k, s]) => [k, seriesOf(s, k)]));
    return { inputs, params: params as Record<string, number> };
  },
  "amedas-hourly-temp@1": (bytes, file) => {
    const raw: unknown = JSON.parse(bytes.toString("utf8"));
    if (!isObj(raw)) return fail("アメダスの保存物の形でない");
    const keys = Object.keys(raw).filter((k) => /^\d{14}$/.test(k) && k.slice(10, 12) === "00").sort();
    if (!keys.length) return fail("正時の記録が無い");
    const iso = (k: string) => `${k.slice(0, 4)}-${k.slice(4, 6)}-${k.slice(6, 8)}T${k.slice(8, 10)}:00`;
    const points = keys.map((k) => {
      const temp = (raw[k] as { temp?: unknown } | undefined)?.temp;
      const val: Val = Array.isArray(temp) && typeof temp[0] === "number" ? { v: temp[0], unit: "℃", q: "normal", src: "JMA-amedas" } : { none: "absent" };
      return { t: iso(k), val };
    });
    const where = /amedas_(\d+)_/.exec(file)?.[1];
    return { inputs: { series: { var: "hour.temp", key: "temp", unit: "℃", grain: "1h", ...(where ? { where } : {}), origin: "obs", points } as Series }, params: {} };
  },
};
export const READER_NAMES: readonly string[] = Object.keys(READERS);

/** 読み取りを走らせる（試験と、由来を作る側が、同じ読み方で今の入力を作るため）。登録に無ければ投げる。 */
export function restore(reader: string, bytes: Buffer, file: string): Restored {
  if (!Object.hasOwn(READERS, reader)) throw new Error(`登録していない読み取り（${reader}）`);
  return READERS[reader](bytes, file);
}

export type Verified = { ok: true; evidence: ReproEvidence } | { ok: false; why: string };

const commitExists = (commit: string): boolean => {
  if (!/^[0-9a-f]{7,40}$/.test(commit)) return false;
  try {
    execFileSync("git", ["cat-file", "-e", `${commit}^{commit}`], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
};

/** 保存物を確かめ、再現の証拠を作る。確かめられなければ、そのわけを返す（証拠は作らない）。 */
export function verifySaved(x: SavedEntry): Verified {
  if (!Object.hasOwn(READERS, x.reader)) return { ok: false, why: `登録していない読み取り（${x.reader}）` };
  if (!existsSync(x.file)) return { ok: false, why: `保存物が無い（${x.file}）` };
  const bytes = readFileSync(x.file);
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  if (!/^[0-9a-f]{64}$/.test(x.sha256 ?? "")) return { ok: false, why: `保存物の SHA-256 の記録が無い（${x.file}）` };
  if (x.sha256 !== sha256) return { ok: false, why: `保存物の中身が記録と違う（${x.file}：SHA-256 ${sha256.slice(0, 12)}… 記録 ${x.sha256.slice(0, 12)}…）` };
  if (!commitExists(x.commit)) return { ok: false, why: `コードの版（${x.commit}）がリポジトリに無い` };
  if (!x.assets.length) return { ok: false, why: "計算に使う資産が書かれていない" };
  const list = assetsOf();
  const names = new Set(list.map((a) => a.name));
  const unknown = x.assets.filter((a) => !names.has(a));
  if (unknown.length) return { ok: false, why: `今の台帳に無い資産（版が変わった・消えた）：${unknown.join("・")}` };
  // 構成資産・参照値（依存をたどった全部）も、書いてある（MR-02）
  const missing = [...new Set(x.assets.flatMap((a) => depsClosure(list, a)))].filter((d) => !x.assets.includes(d)).sort();
  if (missing.length) return { ok: false, why: `使う構成資産・参照値が書かれていない：${missing.join("・")}` };
  // 記録した演算の指紋 = 今の実行コードの指紋（MR-02）
  const now = new Map(opPrints().map((p) => [p.name, p.print]));
  const ops = x.assets.filter((a) => now.has(a));
  const noRecord = ops.filter((a) => !x.prints?.[a]);
  if (noRecord.length) return { ok: false, why: `演算の指紋の記録が無い：${noRecord.join("・")}` };
  const differ = ops.filter((a) => x.prints[a] !== now.get(a));
  if (differ.length) return { ok: false, why: `記録した演算の指紋と、今の実行コードの指紋が違う：${differ.map((a) => `${a}（記録 ${x.prints[a]}・今 ${now.get(a)}）`).join("・")}` };
  let restored: Restored;
  try {
    restored = restore(x.reader, bytes, x.file);
  } catch (e) {
    return { ok: false, why: `保存物から入力を作れない（${(e as Error).message}）` };
  }
  // 戻した入力と条件で、演算を実際に走らせられる（最終確認 最終-02）。対象の期間が無い・条件が範囲の外などで走らないなら、証拠を作らない。
  for (const a of ops) {
    const op = OPS.find((o) => opName(o) === a)!;
    const series = restored.inputs.series;
    if (!series) return { ok: false, why: `保存物から ${a} の入力（series）を作れない` };
    try {
      run(op, series, restored.params as never);
    } catch (e) {
      return { ok: false, why: `保存物から ${a} を実行できない（${(e as Error).message}）` };
    }
  }
  const digests = Object.fromEntries(Object.entries(restored.inputs).map(([k, s]) => [k, inputDigest(s).digest]));
  return {
    ok: true,
    evidence: issueEvidence({
      basis: x.basis,
      ref: x.file,
      sha256,
      commit: x.commit,
      digests,
      assets: [...x.assets],
      prints: Object.fromEntries(ops.map((a) => [a, now.get(a)!])),
      params: { ...restored.params },
    }),
  };
}

/** 登録した保存物の一覧（saved.json）。 */
export function savedEntries(): SavedEntry[] {
  return JSON.parse(readFileSync(resolve(__dirname, "saved.json"), "utf8")) as SavedEntry[];
}

/** 一覧の名前で確かめる（呼ぶ側は名前しか渡さない）。 */
export function verifyRegistered(id: string): Verified {
  const e = savedEntries().find((x) => x.id === id);
  return e ? verifySaved(e) : { ok: false, why: `登録していない保存物（${id}）` };
}
