// 値の無い所の「—」の直書きを、構文木から拾う（改善レビュー 12/10 R-01、全体レビュー S-01〜S-05・FH-01 と同じ型）。
// 拾うのは、文字列・JSX の文字・式の無いテンプレートが、前後の空白を除いて「—」だけのもの。
// 識別子は「ファイル#囲む関数」（行は動くので使わない：外部レビュー ER-01。calc-sites と同じ）。
import { readFileSync } from "node:fs";
import { relative } from "node:path";
import { type Node, sourceFiles, walkWithFns } from "../wpe/calcSites";

export const DASH = "—";

const isDash = (s: unknown) => typeof s === "string" && s.trim() === DASH;

/** 1つのファイルの中の「—」だけの値を、囲む関数ごとに数える。 */
export function dashSitesIn(path: string, src: string): Record<string, number> {
  const out: Record<string, number> = {};
  walkWithFns(path, src, (node: Node, fn: string) => {
    let hit = false;
    if (node.type === "Literal" && isDash(node.value)) hit = true;
    else if (node.type === "JSXText" && isDash(node.value)) hit = true;
    else if (node.type === "TemplateLiteral") {
      const q = node.quasis as { value: { cooked: string | null } }[];
      const ex = node.expressions as unknown[];
      if (ex.length === 0 && q.length === 1 && isDash(q[0].value.cooked)) hit = true;
    }
    if (hit) {
      const k = `${path}#${fn}`;
      out[k] = (out[k] ?? 0) + 1;
    }
  });
  return out;
}

/** src の .tsx・.ts すべて（試験・研究の画面は除かない：画面に出るものはすべて対象）。 */
export function allDashSites(): Record<string, number> {
  const out: Record<string, number> = {};
  for (const abs of sourceFiles("src")) {
    const p = relative(".", abs);
    Object.assign(out, dashSitesIn(p, readFileSync(abs, "utf8")));
  }
  return out;
}
