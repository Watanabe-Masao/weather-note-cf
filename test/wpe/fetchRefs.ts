// 取りに行く関数（fetch）の参照を、呼び出しと「別名・渡し」に分けて見つける（外部レビュー第5回 R5-02、2026-12-02）。
// 決めた書き方：fetch は、その場で呼ぶ（fetch(…)・window.fetch(…)・globalThis.fetch(…)・self.fetch(…)）。
//   window["fetch"](…) のような文字での参照も呼び出しとして見つける。
//   それ以外の参照（const f = fetch・引数の既定値 = fetch・fetch.bind(…) など、別名にする・渡す）は "alias" として数え、一覧に理由が無ければ落とす。
//   型の中（typeof fetch）・オブジェクトのキー・メソッドの名前・x.fetch のプロパティの名前は参照に数えない。
// 構文木の上で分かる範囲だけ（あらゆる書き方を追う静的解析はしない）。
import { type Node, walkWithFns } from "./calcSites";

export const GLOBALS = new Set(["window", "globalThis", "self"]);

/** fetch を指す式か：fetch・window.fetch・window["fetch"]（globalThis・self も）。 */
export function isFetchRef(n: Node | undefined): boolean {
  if (!n) return false;
  if (n.type === "Identifier") return n.name === "fetch";
  if (n.type === "MemberExpression" && GLOBALS.has((n.object as Node)?.name as string)) {
    const p = n.property as Node;
    return n.computed ? p?.type === "Literal" && p.value === "fetch" : p?.name === "fetch";
  }
  return false;
}

/** ファイルの、fetch を呼ばずに参照している場所（関数の名前と行）。 */
export function fetchAliasesIn(path: string, src: string): { fn: string; line: number }[] {
  const called = new WeakSet<object>();
  const skip = new WeakSet<object>();
  const out: { fn: string; line: number }[] = [];
  walkWithFns(path, src, (node: Node, fn, line) => {
    if (node.type === "CallExpression" && isFetchRef(node.callee as Node)) called.add(node.callee as object);
    // 名前であって参照でない物
    if (node.key && typeof node.key === "object" && !node.computed) skip.add(node.key as object);
    if (node.type === "MemberExpression" && !node.computed) skip.add(node.property as object);
    if (node.type === "TSTypeQuery") skip.add(node.exprName as object);
    if (node.type === "MemberExpression" && isFetchRef(node)) {
      skip.add(node.object as object);
      if (!called.has(node)) out.push({ fn, line });
    } else if (node.type === "Identifier" && node.name === "fetch" && !skip.has(node) && !called.has(node)) out.push({ fn, line });
  });
  return out;
}
