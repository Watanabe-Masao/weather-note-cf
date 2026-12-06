// 再現の証拠を作る、確かめる側（WPE M1a 完了審査の補修 2、12/6、MC-04・MF-01）。Node で動く（ファイルと git を読む）。
//
// 「再現できる」は、呼ぶ側の申告（保存した・コミットはこれ）ではなく、ここが確かめた事実から作る：
//   1. 保存物のファイルが実際にあり、読める（無ければ証拠を作らない）。
//   2. ファイルの SHA-256 が、記録した値と同じ（記録が無ければ、今の値を記録として返す）。
//   3. コードの版（コミット）が、このリポジトリに実際にある（git cat-file）。
//   4. 計算に使う資産（演算・パターン・組み合わせ・基準）の名前と版が、今の台帳にある（版が変われば、今のコードで当時の計算はできない）。
//   5. 保存物の中身から入力の系列を作り（load）、その指紋を証拠に入れる。今の入力と同じかは、由来を作るとき（reproducibilityOf）に照らす。
// 固定の fixture も、同じ道を通す（basis: "fixture"）。証拠を作る issueEvidence は、ここからしか呼ばない（試験が見張る）。
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { assetsOf } from "../../shared/wpe/assets";
import { inputDigest } from "../../shared/wpe/digest";
import { issueEvidence, type ReproEvidence } from "../../shared/wpe/provenance";
import type { Series } from "../../shared/wpe/types";

export interface SavedInput {
  basis: ReproEvidence["basis"];
  /** 保存物のパス（リポジトリの相対）。 */
  file: string;
  /** 記録したファイルの SHA-256（無ければ確かめず、今の値を証拠に入れる）。 */
  sha256?: string;
  /** 記録したコードの版。 */
  commit: string;
  /** 計算に使う資産の名前（id@版）。 */
  assets: readonly string[];
  /** 保存物の中身（バイト）から、入力の名前 → 系列を作る。保存物の外のデータを混ぜない。 */
  load: (bytes: Buffer) => Record<string, Series>;
  /** リポジトリの場所（git を走らせる所）。書かなければ今の作業の場所。 */
  repo?: string;
}

export type Verified = { ok: true; evidence: ReproEvidence } | { ok: false; why: string };

const commitExists = (commit: string, repo?: string): boolean => {
  if (!/^[0-9a-f]{7,40}$/.test(commit)) return false;
  try {
    execFileSync("git", ["cat-file", "-e", `${commit}^{commit}`], { cwd: repo, stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
};

/** 保存物を確かめ、再現の証拠を作る。確かめられなければ、そのわけを返す（証拠は作らない）。 */
export function verifySaved(x: SavedInput): Verified {
  if (!existsSync(x.file)) return { ok: false, why: `保存物が無い（${x.file}）` };
  const bytes = readFileSync(x.file);
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  if (x.sha256 !== undefined && x.sha256 !== sha256) return { ok: false, why: `保存物の中身が記録と違う（${x.file}：SHA-256 ${sha256.slice(0, 12)}… 記録 ${x.sha256.slice(0, 12)}…）` };
  if (!commitExists(x.commit, x.repo)) return { ok: false, why: `コードの版（${x.commit}）がリポジトリに無い` };
  if (!x.assets.length) return { ok: false, why: "計算に使う資産が書かれていない" };
  const names = new Set(assetsOf().map((a) => a.name));
  const unknown = x.assets.filter((a) => !names.has(a));
  if (unknown.length) return { ok: false, why: `今の台帳に無い資産（版が変わった・消えた）：${unknown.join("・")}` };
  let inputs: Record<string, Series>;
  try {
    inputs = x.load(bytes);
  } catch (e) {
    return { ok: false, why: `保存物から入力を作れない（${(e as Error).message}）` };
  }
  if (!Object.keys(inputs).length) return { ok: false, why: "保存物から作った入力が無い" };
  const digests = Object.fromEntries(Object.entries(inputs).map(([k, s]) => [k, inputDigest(s).digest]));
  return { ok: true, evidence: issueEvidence({ basis: x.basis, ref: x.file, sha256, commit: x.commit, digests, assets: [...x.assets] }) };
}
