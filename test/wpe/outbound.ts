// 外へ取りに行く場所の見張り（外部レビュー第2回 R2-05・承認の注意①、2026-12-02）：依存の図に載っていない取得経路を見つけて止める。
//
// Worker（worker/src）と、Worker も使う共通のコード（shared）の構文木から、次の「外へ出る場所」を「ファイル#関数:名前」の識別子で集める：
//   fetch       … fetch(…) の呼び出し（window.・globalThis.・self. を付けても、["fetch"] でも）
//   alias       … fetch を呼ばずに参照する所（別名・渡し・既定値。第5回 R5-02、test/wpe/fetchRefs.ts）
//   retrying    … retryingFetch(…)（取り直しつきの取得、worker/src/retry.ts）
//   host:名前   … "https://名前/…" の文字（取りに行く先。テンプレート文字列の頭も）
// 一覧（outbound.json）の各識別子は、どれかの取得の仕様（shared/wpe/vars.ts の SOURCES の id）か、WPE の外（"outside"、理由つき）。
// 一覧に無い識別子・数が増えた識別子・"new" のままの識別子は試験が落とす。取得の仕様の入口（code.entry）とも突き合わせる。
// 「気象の取得を足したのに登録していない」「今の入口を迂回して別の関数から取る」は、どちらも新しい識別子になって止まる。
import { readFileSync } from "node:fs";
import { relative } from "node:path";
import { sourceFiles, walkWithFns, type Node } from "./calcSites";
import { fetchAliasesIn, isFetchRef } from "./fetchRefs";

export const OUT_ROOT = "worker/src";
/** 見る範囲。shared は第5回 R5-02 で足した（Worker の見張りが shared の関数の既定値の fetch で外へ取りに行っていた）。 */
export const OUT_ROOTS = [OUT_ROOT, "shared"];
const SKIP = [/\.test\.ts$/, /\/test\//];

export interface OutSite {
  file: string;
  fn: string;
  name: string;
  line: number;
}

export const outKey = (s: Pick<OutSite, "file" | "fn" | "name">) => `${s.file}#${s.fn}:${s.name}`;

const hostOf = (text: string): string | null => {
  const m = /^https:\/\/([^/?#`$]+)/.exec(text);
  return m ? m[1] : null;
};

/** 1つのファイルの外へ出る場所。 */
export function outSitesIn(path: string, src = readFileSync(path, "utf8")): OutSite[] {
  const file = relative(".", path);
  const out: OutSite[] = [];
  walkWithFns(path, src, (node: Node, fn, line) => {
    if (node.type === "CallExpression") {
      const callee = node.callee as Node;
      if (isFetchRef(callee)) out.push({ file, fn, name: "fetch", line });
      if (callee?.type === "Identifier" && callee.name === "retryingFetch") out.push({ file, fn, name: "retrying", line });
    }
    if (node.type === "Literal" && typeof node.value === "string") {
      const h = hostOf(node.value);
      if (h) out.push({ file, fn, name: `host:${h}`, line });
    }
    if (node.type === "TemplateLiteral") {
      const q = (node.quasis as Node[] | undefined)?.[0];
      const raw = ((q?.value as { cooked?: string; raw?: string } | undefined)?.cooked ?? "") as string;
      const h = hostOf(raw);
      if (h) out.push({ file, fn, name: `host:${h}`, line });
    }
  });
  for (const a of fetchAliasesIn(path, src)) out.push({ file, fn: a.fn, name: "alias", line: a.line });
  return out;
}

export function allOutSites(): OutSite[] {
  return OUT_ROOTS.flatMap((r) => sourceFiles(r))
    .filter((f) => !SKIP.some((r) => r.test(f.replace(/\\/g, "/"))))
    .flatMap((f) => outSitesIn(f));
}

export interface OutListed {
  n: number;
  /**
   * 取得の仕様の id（SOURCES）か、"outside"（WPE の外：通知・控え・使用量・ほかの気象データでまだ変数にしていない物）か、"new"（未分類＝落ちる）。
   * 1つの取得から2つの取得の仕様を作るとき（アメダスの観測から、時別の行と日別の速報）は並べる。
   */
  use: string | string[];
  why?: string;
}

export function outCounts(sites: OutSite[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const s of sites) out[outKey(s)] = (out[outKey(s)] ?? 0) + 1;
  return Object.fromEntries(Object.entries(out).sort(([a], [b]) => (a < b ? -1 : 1)));
}

/** 一覧の use を並びに。 */
export const usesOf = (x: Pick<OutListed, "use">): string[] => (Array.isArray(x.use) ? x.use : [x.use]);
