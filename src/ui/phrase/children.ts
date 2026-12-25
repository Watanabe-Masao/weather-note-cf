// 部品の子の文字に、折ってよい所の印を入れる。「最高は<b>12</b>℃」のように文が分かれていても、続きの 1 つの文として切れ目を決める。
import { isValidElement, type ReactNode } from "react";
import { BREAK, cutsOf, hold } from "./cuts";

/** 文の途中に入る飾り。中の文字も続きの文として読む（印は、その飾りを作るときに中へ入る）。 */
const INLINE = new Set(["b", "strong", "small", "span", "em", "i"]);
/** 印を入れない物：選択肢・図の中の字・そのまま見せる字。 */
const RAW = new Set(["option", "title", "textarea", "text", "tspan", "desc", "style", "script", "code", "pre"]);
/** 中の文字の分からない部品。文をここで切る。 */
const OTHER = "\uFFFC";
const JA = /[\u3040-\u30ff\u3400-\u9fff]/;

function plain(n: ReactNode): string | null {
  if (n == null || typeof n === "boolean") return "";
  if (typeof n === "string" || typeof n === "number") return String(n);
  if (!Array.isArray(n)) return null;
  const parts = n.map(plain);
  return parts.includes(null) ? null : parts.join("");
}

function textIn(n: ReactNode): string {
  const t = plain(n);
  if (t != null) return t;
  if (isValidElement<{ children?: ReactNode }>(n) && typeof n.type === "string" && INLINE.has(n.type)) return plain(n.props.children)?.replaceAll(BREAK, "") || OTHER;
  return OTHER;
}

/** 文 s は、続きの文の from 番目から。印は、その前で折ってよい字の前に入れる（s の終わりが切れ目なら終わりにも）。 */
function put(s: string, from: number, cuts: readonly number[]): string {
  let out = "";
  let p = 0;
  for (const c of cuts) {
    const i = c - from;
    if (i <= 0 || i > s.length) continue;
    out += s.slice(p, i) + BREAK;
    p = i;
  }
  return out + s.slice(p);
}

/** type の部品に渡す props。文字の子があれば印を入れた物に替える。印の要らないときは、同じ props をそのまま返す。 */
export function withBreaks<P extends object>(type: unknown, props: P): P {
  // 自作の部品は触らない：渡した文字は、その部品が最後に描く所（host の要素か Fragment）で印が入る
  if (typeof type === "string" ? RAW.has(type) : typeof type !== "symbol") return props;
  const children = (props as { children?: ReactNode }).children;
  if (typeof children === "string") {
    if (!JA.test(children)) return props;
    const next = put(hold(children), 0, cutsOf(children));
    return next === children ? props : { ...props, children: next };
  }
  if (!Array.isArray(children) || !children.some((c) => typeof c === "string" && c !== "")) return props;
  const texts = children.map(textIn);
  const all = texts.join("");
  if (!JA.test(all)) return props;
  const cuts = cutsOf(all);
  const held = hold(all);
  if (!cuts.length && held === all) return props;
  let from = 0;
  const next = children.map((c: ReactNode, i) => {
    const at = from;
    from += texts[i]!.length;
    return typeof c === "string" ? put(held.slice(at, from), at, cuts) : c;
  });
  return { ...props, children: next };
}
